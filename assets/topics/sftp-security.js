// Batch and file transfer: securing SFTP. The demo follows host key checks, unknown keys,
// leaked passwords, mounted keys, session limits and key rotation.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const SERVER = { id: 'server', lane: 'side', label: 'SFTP server', sub: 'partner host' };

const SCENARIOS = [
  {
    id: 'unknown', label: 'Accepting any host key',
    intro: 'To get past "Server key did not validate" in test, someone set allowUnknownKeys(true). It shipped to production. An attacker on the network path answers instead of the partner.',
    nodes: [
      { id: 'connect', label: 'connect to partner', sub: 'DNS or route hijacked' },
      { id: 'key', label: 'unknown host key', sub: 'accepted silently' },
      { id: 'auth', label: 'client authenticates', sub: 'upload proceeds' },
      { id: 'leak', label: 'files to the attacker', sub: 'payroll data' },
      SERVER,
    ],
    steps: [
      { node: 'connect', text: 'The service opens SSH to sftp.partner.example, which now resolves to the attacker.' },
      { node: 'server', text: 'The impostor presents its own host key.' },
      { node: 'key', text: 'With unknown keys allowed, the client does not compare it with a known key.', kind: 'bad' },
      { node: 'auth', text: 'Authentication succeeds against the impostor, and the upload starts.' },
      { node: 'leak', text: 'The attacker receives the files and can relay them on so nothing looks wrong.', kind: 'bad' },
    ],
    outcome: { text: 'Files sent to an impostor', ok: false, facts: [['Setting', 'allowUnknownKeys(true)'], ['Attack', 'man in the middle']] },
    code: `DefaultSftpSessionFactory f = new DefaultSftpSessionFactory(true);
f.setAllowUnknownKeys(true);   // fine for a throwaway test server, never for a real one`,
  },
  {
    id: 'knownhosts', label: 'Verifying the host key',
    intro: 'The partner sent their host key fingerprint over a separate channel. You stored their public key in a known_hosts file.',
    nodes: [
      { id: 'connect', label: 'connect', sub: 'SSH handshake' },
      { id: 'compare', label: 'compare with known_hosts', sub: 'exact match' },
      { id: 'auth', label: 'authenticate', sub: 'private key' },
      { id: 'ok', label: 'transfer', sub: 'to the real partner' },
      SERVER,
    ],
    steps: [
      { node: 'connect', text: 'The client opens the connection.' },
      { node: 'server', text: 'The server proves it holds the private host key that matches its public key.' },
      { node: 'compare', text: 'The client checks that public key against the known_hosts resource. An impostor\'s key would fail here and the connection would close.' },
      { node: 'auth', text: 'Only then does the client offer its own credentials.' },
      { node: 'ok', text: 'Files go only to the server you meant.', kind: 'ok' },
    ],
    outcome: { text: 'Server identity verified', ok: true, facts: [['Default', 'unknown keys rejected'], ['Source of truth', 'fingerprint from the partner']] },
    code: `f.setKnownHostsResource(new FileSystemResource("/var/run/secrets/sftp/known_hosts"));
// allowUnknownKeys stays false (the default)`,
  },
  {
    id: 'password', label: 'A password in the repository',
    intro: 'The SFTP password was put in application.yml "just for now". The repository is shared with a contractor.',
    nodes: [
      { id: 'commit', label: 'password committed', sub: 'application.yml' },
      { id: 'clone', label: 'repo cloned', sub: 'laptops, CI caches' },
      { id: 'login', label: 'anyone logs in', sub: 'from anywhere' },
      { id: 'rotate', label: 'emergency rotation', sub: 'history still has it' },
      SERVER,
    ],
    steps: [
      { node: 'commit', text: 'The password goes into version control, where it lives in every clone and in history forever.' },
      { node: 'clone', text: 'It spreads to laptops, CI caches and backups.' },
      { node: 'login', text: 'Anyone with a copy can log in as your service.' },
      { node: 'server', text: 'Password login gives the partner no way to tell your service from someone else.', kind: 'bad' },
      { node: 'rotate', text: 'The fix is an urgent rotation, plus cleaning history, which never fully removes it.', kind: 'bad' },
    ],
    outcome: { text: 'Password leaked through git', ok: false, facts: [['Exposure', 'every clone and backup'], ['Lasting', 'git history']] },
    code: `partner:
  sftp:
    password: Summer2026!     # do not do this`,
  },
  {
    id: 'mountedkey', label: 'A key from a mounted secret',
    intro: 'Production uses an Ed25519 key pair. The private key lives in the platform\'s secret store and is mounted as a file into the pod.',
    nodes: [
      { id: 'vault', label: 'secret store', sub: 'key never in git' },
      { id: 'mount', label: 'mounted read-only', sub: '/var/run/secrets/sftp' },
      { id: 'load', label: 'setPrivateKey(Resource)', sub: 'loaded at start' },
      { id: 'ok', label: 'key authentication', sub: 'public key on server' },
      SERVER,
    ],
    steps: [
      { node: 'vault', text: 'Operators create the key pair and keep the private key in the secret store. The partner receives only the public key.' },
      { node: 'mount', text: 'The platform mounts it into the container with tight file permissions.' },
      { node: 'load', text: 'Configuration points at the file path, not the key content.' },
      { node: 'server', text: 'The server checks the signature against the public key it was given.' },
      { node: 'ok', text: 'Nothing secret is in the repository, and access can be revoked by removing one public key.', kind: 'ok' },
    ],
    outcome: { text: 'Key from a mounted secret', ok: true, facts: [['Repo holds', 'a file path'], ['Revoke', 'remove the public key']] },
    code: `partner:
  sftp:
    private-key: file:/var/run/secrets/sftp/id_ed25519
    private-key-passphrase: \${SFTP_KEY_PASSPHRASE:}   # from the environment if used`,
  },
  {
    id: 'pool', label: 'Limiting sessions',
    intro: 'A batch job uploads 500 files in parallel. The partner\'s server allows 10 sessions per account and starts refusing logins.',
    nodes: [
      { id: 'burst', label: '500 uploads at once', sub: 'parallel threads' },
      { id: 'cache', label: 'CachingSessionFactory', sub: 'size 8' },
      { id: 'wait', label: 'extra callers wait', sub: 'up to a timeout' },
      { id: 'ok', label: 'steady uploads', sub: 'never over the limit' },
      SERVER,
    ],
    steps: [
      { node: 'burst', text: 'Without a limit, each thread would open its own SSH session.' },
      { node: 'cache', text: 'A CachingSessionFactory with a cache size of 8 hands out at most 8 sessions and reuses them.' },
      { node: 'wait', text: 'Thread 9 waits for a free session; after the wait timeout it fails clearly instead of hanging.' },
      { node: 'server', text: 'The partner never sees more than 8 sessions, below its limit of 10.' },
      { node: 'ok', text: 'Uploads run steadily, and the account is not locked out for abuse.', kind: 'ok' },
    ],
    outcome: { text: 'Sessions capped below the limit', ok: true, facts: [['Cache size', 'below the partner limit'], ['Wait timeout', 'fail, don\'t hang']] },
    code: `CachingSessionFactory<SftpClient.DirEntry> cached = new CachingSessionFactory<>(factory, 8);
cached.setSessionWaitTimeout(30_000);    // milliseconds
factory.setTimeout(15_000);              // connect and read timeout`,
  },
  {
    id: 'rotation', label: 'Rotating keys',
    intro: 'Security policy says the SFTP key must be rotated every year, and the partner needs a week to install a new public key.',
    nodes: [
      { id: 'newkey', label: 'generate new pair', sub: 'old still active' },
      { id: 'both', label: 'partner trusts both', sub: 'overlap window' },
      { id: 'switch', label: 'switch secret', sub: 'rolling restart' },
      { id: 'remove', label: 'remove old key', sub: 'after confirming' },
      SERVER,
    ],
    steps: [
      { node: 'newkey', text: 'Create the new key pair while the old one keeps working.' },
      { node: 'server', text: 'The partner adds the new public key next to the old one.' },
      { node: 'both', text: 'During the overlap either key logs in, so there is no deadline panic.' },
      { node: 'switch', text: 'Update the mounted secret and restart pods one by one; check the next transfers succeed.' },
      { node: 'remove', text: 'Ask the partner to remove the old public key, and destroy the old private key.', kind: 'ok' },
    ],
    outcome: { text: 'Rotated with no outage', ok: true, facts: [['Trick', 'two keys trusted at once'], ['Finish', 'remove the old key']] },
    code: `ssh-keygen -t ed25519 -f id_ed25519_2027 -C "acme-upload 2027"
# send id_ed25519_2027.pub to the partner; keep the private key in the secret store`,
  },
];

export const lesson = {
  prefix: 'sh',
  description: 'Securing SFTP in Spring Boot with Spring Integration: host key verification with known_hosts, why allowUnknownKeys is dangerous, key authentication instead of passwords, secrets mounted not committed, CachingSessionFactory limits and timeouts, least-privilege accounts and key rotation.',
  versions: ['Java 25', 'Spring Boot 4.x', 'Spring Integration 7.x'],
  basics: {
    what: [
      'SFTP carries some of a company\'s most sensitive data: payroll, payments, customer records. SSH encrypts it, but only if both sides are who they claim to be.',
      'Two identities matter: the server proves itself with a host key, and your service proves itself with a key or password.',
    ],
    how: [
      'Verify the server: keep the partner\'s public host key in a known_hosts resource and leave allowUnknownKeys at its default of false.',
      'Authenticate with a key pair (Ed25519 or RSA of at least 3072 bits), not a password. The partner gets only your public key.',
      'Keep the private key and any passphrase out of the repository. Mount them from a secret store and point configuration at the file.',
      'Limit sessions with a CachingSessionFactory and set timeouts, so a burst does not exceed the partner\'s limit or hang forever.',
      'Ask for a least-privilege account: locked to its own folder, write-only where possible, and rotate keys with an overlap window.',
    ],
    terms: [
      ['Host key', 'The server\'s key pair that proves its identity.'],
      ['known_hosts', 'File of trusted server public keys.'],
      ['Key authentication', 'Logging in by signing with a private key.'],
      ['Passphrase', 'Password that encrypts the private key file.'],
      ['Chroot', 'Server-side jail limiting an account to one folder.'],
      ['Key rotation', 'Replacing a key pair on a schedule.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@Bean
SessionFactory<SftpClient.DirEntry> partnerSftp(PartnerProps p) {
    DefaultSftpSessionFactory f = new DefaultSftpSessionFactory(true);
    f.setHost(p.host());
    f.setUser(p.user());
    f.setPrivateKey(p.privateKey());              // Resource from a mounted secret
    f.setKnownHostsResource(p.knownHosts());      // unknown keys rejected by default
    f.setTimeout(15_000);
    CachingSessionFactory<SftpClient.DirEntry> cached = new CachingSessionFactory<>(f, 8);
    cached.setSessionWaitTimeout(30_000);
    return cached;
}`,
    },
    readMore: [
      { title: 'SFTP session factory', url: 'https://docs.spring.io/spring-integration/reference/sftp/session-factory.html', note: 'Spring Integration reference: keys, known hosts, caching' },
      { title: 'SFTP adapters', url: 'https://docs.spring.io/spring-integration/reference/sftp.html', note: 'Spring Integration reference: SFTP support overview' },
      { title: 'Externalized configuration', url: 'https://docs.spring.io/spring-boot/reference/features/external-config.html', note: 'Spring Boot reference: config trees for mounted secrets' },
    ],
  },
  sayIt: 'For SFTP security I check both identities. The server must match a known host key that the partner gave us out of band, so allowUnknownKeys stays false; otherwise anyone in the network path can pose as the partner. We authenticate with an Ed25519 key pair, not a password, and the private key lives in a secret store, mounted into the pod as a file that configuration points at, so nothing secret is in git. I wrap the session factory in a CachingSessionFactory sized below the partner\'s session limit, with a wait timeout and a connection timeout so failures are quick. I ask for a least-privilege account locked to one folder, and I rotate keys by having the partner trust old and new keys during an overlap window.',
  demoTitle: 'Follow the connection',
  demoIntro: 'Pick a scenario and step through who is trusted, with what, and where it goes wrong.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'SFTP security scenarios'),
  code: [
    {
      label: 'Host verification',
      note: 'The one line that turns encryption into protection.',
      bad: { title: 'Trust anyone', code: `f.setAllowUnknownKeys(true);` },
      good: { title: 'Trust a known key', code: `f.setKnownHostsResource(new FileSystemResource("/var/run/secrets/sftp/known_hosts"));
// known_hosts line from the partner, checked against their fingerprint:
// sftp.partner.example ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAA...` },
    },
    {
      label: 'Secrets layout',
      lang: 'text',
      code: `In git                          Mounted at runtime
application.yml (paths only)    /var/run/secrets/sftp/id_ed25519
known_hosts (public, optional)  /var/run/secrets/sftp/passphrase
                                (rotated in the secret store)`,
    },
    {
      label: 'Hardening checklist',
      lang: 'text',
      code: `[ ] known_hosts set, allowUnknownKeys false
[ ] Ed25519 key, passphrase if the platform allows
[ ] no secrets in git, logs or error messages
[ ] session cache below partner limit, timeouts set
[ ] account jailed to one folder, minimal rights
[ ] key rotation with overlap, old key removed
[ ] IP allow-list on both sides where possible`,
    },
  ],
  misconceptions: [
    { wrong: 'SSH is encrypted, so host keys do not matter.', right: 'Encryption to an impostor is still a leak. The host key check is what proves you reached the right server.' },
    { wrong: 'A password in an environment-specific yml file is safe.', right: 'If it is in git, it is in every clone and in history. Mount secrets at runtime.' },
    { wrong: 'More sessions always means faster transfers.', right: 'Partners cap sessions per account; exceeding it gets logins refused or the account locked.' },
    { wrong: 'Rotating a key means a planned outage.', right: 'Have the partner trust both keys for a while, switch, then remove the old one.' },
  ],
  followUps: [
    { q: 'How do you get the right host key in the first place?', a: 'From the partner over a separate trusted channel, as a fingerprint you compare with what the server presents. Never trust the first key you see.' },
    { q: 'What if the partner changes their host key?', a: 'Connections fail with a key mismatch. Confirm the change with the partner out of band, then update known_hosts. Never switch on allowUnknownKeys to get past it.' },
    { q: 'Should files be encrypted as well?', a: 'For very sensitive data, yes: PGP-encrypt files so they stay protected at rest on the server and in archives, not only in transit.' },
    { q: 'How do you test SFTP code without a real partner?', a: 'Run an SFTP server in Testcontainers or an embedded Apache MINA SSHD server, with its own test host key in a test known_hosts file.' },
  ],
  quiz: [
    {
      q: 'What does setAllowUnknownKeys(true) do on a production SFTP session factory?',
      options: ['Enables key authentication', 'Accepts any server host key, allowing a man-in-the-middle', 'Turns on compression', 'Caches sessions'],
      answer: 1,
      explain: 'The client stops checking which server it is talking to.',
    },
    {
      q: 'Where should the SFTP private key live?',
      options: ['In application.yml', 'In the Docker image', 'In a Java constant', 'In a secret store, mounted at runtime'],
      answer: 3,
      explain: 'Configuration in git points at the file path; the key never enters the repository or image.',
    },
    {
      q: 'The partner allows 10 sessions per account. How do you stay under it?',
      options: ['A CachingSessionFactory with a cache size below 10 and a wait timeout', 'A longer poll interval', 'A bigger thread pool', 'Password authentication'],
      answer: 0,
      explain: 'The cache size caps concurrent sessions and the timeout stops callers hanging.',
    },
    {
      q: 'The connection fails with a host key mismatch after the partner\'s maintenance. What do you do?',
      options: ['Set allowUnknownKeys(true)', 'Delete known_hosts', 'Confirm the new fingerprint with the partner, then update known_hosts', 'Switch to plain FTP'],
      answer: 2,
      explain: 'A mismatch may be an attack. Verify out of band before trusting a new key.',
    },
    {
      q: 'How do you rotate an SFTP key without an outage?',
      options: ['Replace it at midnight', 'Have the partner trust old and new public keys during an overlap, switch, then remove the old', 'Share one key across all environments', 'Stop all transfers for a day'],
      answer: 1,
      explain: 'Two trusted keys at once removes the need for a synchronized switch.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
