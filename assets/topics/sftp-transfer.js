// Batch and file transfer: SFTP with Spring Integration. The demo follows files between a partner\'s
// SFTP server and a Spring Boot service: polling and downloading, uploading, restarts that
// re-download, several instances polling, the outbound gateway, and streaming large files.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const SERVER = { id: 'server', lane: 'side', label: 'SFTP server', sub: 'partner, port 22' };

const SCENARIOS = [
  {
    id: 'inbound', label: 'Polling and downloading',
    intro: 'Every 30 seconds the service checks the partner\'s /outbox for new *.csv files and processes each one.',
    nodes: [
      { id: 'poll', label: 'poller fires', sub: 'every 30 s' },
      { id: 'list', label: 'list remote files', sub: 'pattern filter: *.csv' },
      { id: 'filter', label: 'accept-once filter', sub: 'name + modified time' },
      { id: 'download', label: 'download to local dir', sub: 'message with a File' },
      SERVER,
    ],
    steps: [
      { node: 'poll', text: 'An inbound channel adapter is driven by a poller.' },
      { node: 'server', text: 'It opens an SFTP session and lists the remote directory.' },
      { node: 'list', text: 'A pattern or regex filter keeps only the files you want.' },
      { node: 'filter', text: 'By default a persistent accept-once filter remembers each file by name and modified time, so the same file is not fetched twice while the app runs.' },
      { node: 'download', text: 'New files are copied to a local directory and sent on as messages with a java.io.File payload.', kind: 'ok' },
    ],
    outcome: { text: 'New files fetched and handed on', ok: true, facts: [['Driven by', 'a poller'], ['Output', 'local File messages']] },
    code: `@Bean
IntegrationFlow partnerInbound(SessionFactory<SftpClient.DirEntry> sftp) {
    return IntegrationFlow
        .from(Sftp.inboundAdapter(sftp)
                .remoteDirectory("/outbox")
                .patternFilter("*.csv")
                .localDirectory(new File("/data/inbound")),
              e -> e.poller(Pollers.fixedDelay(Duration.ofSeconds(30))))
        .handle(File.class, (file, headers) -> importer.importFile(file))
        .get();
}`,
  },
  {
    id: 'outbound', label: 'Uploading a file',
    intro: 'At the end of the day the service uploads settlement-2026-11-30.csv to the partner\'s /inbox.',
    nodes: [
      { id: 'send', label: 'message with a File' },
      { id: 'temp', label: 'upload as .writing', sub: 'temporary name' },
      { id: 'rename', label: 'rename when complete' },
      { id: 'mode', label: 'file exists?', sub: 'REPLACE by default' },
      SERVER,
    ],
    steps: [
      { node: 'send', text: 'A message with a File, byte[] or String payload is sent to the outbound adapter.' },
      { node: 'temp', text: 'By default the adapter writes to settlement-2026-11-30.csv.writing while bytes are still arriving.' },
      { node: 'server', text: 'Anyone listing /inbox during the upload sees only the .writing name and ignores it.' },
      { node: 'rename', text: 'After the last byte, the file is renamed to its real name, so the partner never picks up a half-written file.', kind: 'ok' },
      { node: 'mode', text: 'FileExistsMode decides what happens if the name already exists: REPLACE (default), APPEND, IGNORE or FAIL.', kind: 'tx' },
    ],
    outcome: { text: 'Upload appears complete or not at all', ok: true, facts: [['Temp suffix', '.writing'], ['Default mode', 'REPLACE']] },
    code: `@Bean
IntegrationFlow partnerOutbound(SessionFactory<SftpClient.DirEntry> sftp) {
    return f -> f.handle(Sftp.outboundAdapter(sftp, FileExistsMode.FAIL)   // never overwrite
                             .remoteDirectory("/inbox"));
}`,
  },
  {
    id: 'restart', label: 'Re-downloading after a restart',
    intro: 'The service is redeployed. Within a minute it downloads and imports all 300 files still sitting in the partner\'s /outbox again.',
    nodes: [
      { id: 'memory', label: 'accept-once state in memory', sub: 'SimpleMetadataStore' },
      { id: 'lost', label: 'state lost on restart' },
      { id: 'again', label: 'all 300 files "new" again' },
      { id: 'fix', label: 'persistent metadata store', sub: 'or move files after' },
      SERVER,
    ],
    steps: [
      { node: 'memory', text: 'The default accept-once filter keeps its memory in an in-memory metadata store.' },
      { node: 'lost', text: 'A restart empties it.', kind: 'warn' },
      { node: 'server', text: 'The partner never deletes old files, so all 300 are still listed.' },
      { node: 'again', text: 'Every file looks new and is downloaded and imported again.', kind: 'bad' },
      { node: 'fix', text: 'Use a persistent MetadataStore (JDBC or Redis), and better still move or delete remote files once processed, if the partner allows.', kind: 'ok' },
    ],
    outcome: { text: 'All files imported again', ok: false, facts: [['Default memory', 'in-memory store'], ['Fix', 'JDBC or Redis metadata store']] },
    code: `@Bean
ConcurrentMetadataStore metadataStore(DataSource ds) {
    return new JdbcMetadataStore(ds);     // table INT_METADATA_STORE
}

.filter(new SftpPersistentAcceptOnceFileListFilter(metadataStore, "partner-outbox:"))`,
  },
  {
    id: 'cluster', label: 'Two instances polling',
    intro: 'The service is scaled to two pods. Both poll the same remote directory.',
    nodes: [
      { id: 'both', label: 'both list the same file' },
      { id: 'dup', label: 'both download and import', sub: 'without a shared store' },
      { id: 'shared', label: 'shared ConcurrentMetadataStore', sub: 'putIfAbsent' },
      { id: 'one', label: 'exactly one accepts' },
      SERVER,
    ],
    steps: [
      { node: 'both', text: 'Each pod has its own poller and lists the directory independently.' },
      { node: 'server', text: 'The same file is visible to both.' },
      { node: 'dup', text: 'With per-pod memory, both accept the file and it is imported twice.', kind: 'bad' },
      { node: 'shared', text: 'With a shared ConcurrentMetadataStore (JDBC, Redis), the filter uses an atomic putIfAbsent on the file key.' },
      { node: 'one', text: 'Only the pod whose putIfAbsent succeeds processes the file. Leader election (only one pod polls) is the alternative.', kind: 'ok' },
    ],
    outcome: { text: 'One pod per file with a shared store', ok: true, facts: [['Problem', 'duplicates across pods'], ['Fix', 'shared metadata store or leader']] },
    code: `// same JdbcMetadataStore bean on every pod, same key prefix
new SftpPersistentAcceptOnceFileListFilter(sharedStore, "partner-outbox:")`,
  },
  {
    id: 'gateway', label: 'Commands on demand',
    intro: 'A batch job step must, when it runs, list /outbox, download all files, and afterwards move them to /archive.',
    nodes: [
      { id: 'ls', label: 'ls /outbox' },
      { id: 'mget', label: 'mget *.csv', sub: 'download' },
      { id: 'process', label: 'process files' },
      { id: 'mv', label: 'mv to /archive' },
      SERVER,
    ],
    steps: [
      { node: 'ls', text: 'A poller is not always the right model. The outbound gateway runs single commands when your code asks.' },
      { node: 'mget', text: 'mget downloads all matching files in one request-reply call.' },
      { node: 'process', text: 'The job processes the local copies with its own restart and skip handling.' },
      { node: 'mv', text: 'After success, mv moves each remote file to /archive, so it will not be seen again.', kind: 'ok' },
      { node: 'server', text: 'Other commands include get, put, mput, rm and chmod. SftpRemoteFileTemplate offers the same from plain Java code.', kind: 'tx' },
    ],
    outcome: { text: 'Explicit list, fetch and archive', ok: true, facts: [['Gateway', 'ls, get, mget, put, mv, rm'], ['Template', 'SftpRemoteFileTemplate']] },
    code: `SftpRemoteFileTemplate template = new SftpRemoteFileTemplate(sftp);

template.execute(session -> {
    for (SftpClient.DirEntry e : session.list("/outbox")) {
        if (!e.getFilename().endsWith(".csv")) continue;
        try (OutputStream out = Files.newOutputStream(local.resolve(e.getFilename()))) {
            session.read("/outbox/" + e.getFilename(), out);
        }
    }
    return null;
});`,
  },
  {
    id: 'stream', label: 'Large files without a local copy',
    intro: 'Files are 8 GB each and the pod has a 2 GB ephemeral disk.',
    nodes: [
      { id: 'disk', label: 'local copy will not fit' },
      { id: 'streaming', label: 'streaming inbound adapter', sub: 'InputStream payload' },
      { id: 'process', label: 'process while reading' },
      { id: 'close', label: 'close the session', sub: 'after processing' },
      SERVER,
    ],
    steps: [
      { node: 'disk', text: 'The standard inbound adapter downloads the whole file first.', kind: 'warn' },
      { node: 'streaming', text: 'The streaming inbound adapter instead emits a message whose payload is an InputStream over the remote file.' },
      { node: 'server', text: 'The SFTP session stays open while the stream is read.' },
      { node: 'process', text: 'The service parses records as bytes arrive, with constant memory and no local disk.', kind: 'ok' },
      { node: 'close', text: 'The session must be closed when done; a stream transformer, or closing the closeable resource header, does that.', kind: 'tx' },
    ],
    outcome: { text: 'Processed straight from the server', ok: true, facts: [['Adapter', 'Sftp.inboundStreamingAdapter'], ['Remember', 'close the session']] },
    code: `IntegrationFlow.from(Sftp.inboundStreamingAdapter(template)
                         .remoteDirectory("/outbox")
                         .patternFilter("*.csv"),
                     e -> e.poller(Pollers.fixedDelay(Duration.ofMinutes(1))))
    .split(new FileSplitter())          // one message per line, closes the stream at the end
    .handle(lineImporter)
    .get();`,
  },
];

export const lesson = {
  prefix: 'sf',
  description: 'SFTP file transfer with Spring Integration in Spring Boot: session factories, polling inbound adapters, accept-once filters and metadata stores, uploads with temporary names, FileExistsMode, outbound gateway commands, SftpRemoteFileTemplate, multiple instances and streaming large files.',
  versions: ['Java 25', 'Spring Boot 4.x', 'Spring Integration 7.x'],
  basics: {
    what: [
      'SFTP (SSH File Transfer Protocol) is the usual way companies exchange files: bank statements, settlement files, partner feeds. It runs over SSH, encrypted, usually on port 22.',
      'Spring Integration\'s SFTP module turns that into configuration: poll a directory, download new files, upload results, with filters to avoid duplicates.',
    ],
    how: [
      'A DefaultSftpSessionFactory holds the host, port, user and credentials (preferably a private key), plus known host keys. It uses Apache MINA SSHD underneath.',
      'An inbound channel adapter polls a remote directory, filters the listing, downloads new files to a local directory and emits a message per file.',
      'An outbound channel adapter uploads files, writing them under a temporary .writing name and renaming them when complete.',
      'The outbound gateway runs commands on demand (ls, get, mget, put, mv, rm), and SftpRemoteFileTemplate does the same from Java code.',
      'Filters decide which files are new. Use a persistent, shared metadata store so restarts and multiple instances do not process files twice.',
    ],
    terms: [
      ['Session factory', 'Creates SFTP sessions with host, user and keys.'],
      ['Inbound adapter', 'Polls a remote directory and fetches files.'],
      ['Outbound adapter', 'Uploads files to a remote directory.'],
      ['Outbound gateway', 'Runs a remote command and returns the result.'],
      ['FileListFilter', 'Chooses which listed files to process.'],
      ['MetadataStore', 'Key-value store remembering processed files.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@Bean
SessionFactory<SftpClient.DirEntry> sftpSessionFactory(PartnerProps p) {
    DefaultSftpSessionFactory f = new DefaultSftpSessionFactory(true);   // shared session
    f.setHost(p.host());
    f.setPort(22);
    f.setUser(p.user());
    f.setPrivateKey(p.privateKey());                 // a Resource, never in the repo
    f.setKnownHostsResource(p.knownHosts());         // verify the server's key
    return new CachingSessionFactory<>(f);
}`,
    },
    readMore: [
      { title: 'SFTP adapters', url: 'https://docs.spring.io/spring-integration/reference/sftp.html', note: 'Spring Integration reference: SFTP support overview' },
      { title: 'SFTP inbound channel adapter', url: 'https://docs.spring.io/spring-integration/reference/sftp/inbound.html', note: 'Spring Integration reference: filters, local directory, metadata' },
      { title: 'SFTP outbound channel adapter', url: 'https://docs.spring.io/spring-integration/reference/sftp/outbound.html', note: 'Spring Integration reference: temporary names, FileExistsMode' },
      { title: 'Metadata store', url: 'https://docs.spring.io/spring-integration/reference/meta-data-store.html', note: 'Spring Integration reference: persistent and shared stores' },
    ],
  },
  sayIt: 'For SFTP I use Spring Integration. A session factory holds the host, user, private key and known hosts, wrapped in a caching session factory. To receive, an inbound adapter polls the remote directory, filters by pattern, and uses an accept-once filter keyed by name and modified time, so each file is downloaded once and handed on as a message. That filter\'s memory must be a persistent, shared metadata store such as JDBC or Redis, otherwise a restart or a second pod re-imports everything. To send, the outbound adapter uploads under a temporary .writing name and renames when complete, so the partner never reads half a file, and I pick FileExistsMode deliberately. For on-demand work, for example inside a batch job, I use the outbound gateway or SftpRemoteFileTemplate to list, get and then move files to an archive folder. Large files I stream rather than download.',
  demoTitle: 'Follow the file',
  demoIntro: 'Pick a scenario and step through how files move between the SFTP server and the service.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'SFTP transfer scenarios'),
  code: [
    {
      label: 'Filters',
      note: 'Decide what "new" means, and remember it durably.',
      bad: { title: 'Pattern only, memory only', code: `Sftp.inboundAdapter(sftp)
    .remoteDirectory("/outbox")
    .patternFilter("*.csv")          // default accept-once memory is in-memory
    .localDirectory(new File("/data/in"))` },
      good: { title: 'Composite, persistent', code: `ChainFileListFilter<SftpClient.DirEntry> filter = new ChainFileListFilter<>();
filter.addFilter(new SftpSimplePatternFileListFilter("*.csv"));
filter.addFilter(new SftpPersistentAcceptOnceFileListFilter(jdbcMetadataStore, "partner:"));

Sftp.inboundAdapter(sftp)
    .remoteDirectory("/outbox")
    .filter(filter)
    .localDirectory(new File("/data/in"))
    .deleteRemoteFiles(false)` },
    },
    {
      label: 'Boot properties',
      lang: 'yaml',
      code: `partner:
  sftp:
    host: sftp.partner.example
    user: acme-upload
    private-key: file:/var/run/secrets/sftp/id_ed25519    # mounted secret
    known-hosts: file:/var/run/secrets/sftp/known_hosts`,
    },
    {
      label: 'Adapters at a glance',
      lang: 'text',
      code: `Sftp.inboundAdapter            poll, download to local dir, File messages
Sftp.inboundStreamingAdapter   poll, InputStream messages, no local copy
Sftp.outboundAdapter           upload (temp name, rename), FileExistsMode
Sftp.outboundGateway           ls, get, mget, put, mput, mv, rm on demand
SftpRemoteFileTemplate         the same from plain Java code`,
    },
  ],
  misconceptions: [
    { wrong: 'The inbound adapter remembers processed files across restarts by default.', right: 'Its default metadata store is in memory. Configure a persistent store, or move files after processing.' },
    { wrong: 'Scaling to several pods is safe without changes.', right: 'Each pod polls independently. Use a shared ConcurrentMetadataStore or leader election.' },
    { wrong: 'An uploaded file is visible to the partner only when complete.', right: 'Only because the adapter uploads under a temporary name and renames. Disabling that exposes partial files.' },
    { wrong: 'SFTP is FTP over TLS.', right: 'SFTP is a separate protocol over SSH. FTPS is FTP over TLS, with its own adapters.' },
    { wrong: 'The outbound adapter never overwrites files.', right: 'The default FileExistsMode is REPLACE. Choose FAIL or IGNORE if overwriting is wrong.' },
  ],
  followUps: [
    { q: 'How do you test SFTP flows?', a: 'Start an embedded SSHD/SFTP server in tests (Apache MINA SSHD) or a container with Testcontainers, and assert files appear or messages are produced.' },
    { q: 'What does preserveTimestamp do?', a: 'It sets the local file\'s modified time to the remote one, which helps filters that compare timestamps.' },
    { q: 'Why use a CachingSessionFactory?', a: 'Opening an SSH session is slow (handshake, authentication). Caching reuses sessions and can limit how many are open at once.' },
    { q: 'How do you handle files the partner is still writing?', a: 'Agree a convention: they upload under a temporary name and rename, or write a marker file when done. Filter on the final name or the marker.' },
    { q: 'How would you combine SFTP with Spring Batch?', a: 'Download in a tasklet step (or an inbound flow that launches the job with the file path as a parameter), process in a chunk step, then archive the remote file in a final step.' },
  ],
  quiz: [
    {
      q: 'How does the SFTP outbound adapter avoid partners reading half-uploaded files?',
      options: ['It locks the remote directory', 'It uploads under a temporary .writing name and renames when complete', 'It compresses the file first', 'It uploads in one network packet'],
      answer: 1,
      explain: 'The temporary name hides the file until the rename makes it appear complete.',
    },
    {
      q: 'After a redeploy the service re-imports every file still on the server. What is the likely cause?',
      options: ['Wrong private key', 'FileExistsMode.REPLACE', 'Too short a poll interval', 'The accept-once filter used an in-memory metadata store'],
      answer: 3,
      explain: 'Memory is lost on restart; use a persistent metadata store.',
    },
    {
      q: 'Two pods poll the same remote directory. How do you make sure each file is processed once?',
      options: ['A shared ConcurrentMetadataStore with an accept-once filter', 'A longer poll interval', 'preserveTimestamp(true)', 'Separate local directories'],
      answer: 0,
      explain: 'The filter\'s atomic putIfAbsent on a shared store lets only one pod accept each file.',
    },
    {
      q: 'Which component runs commands like ls, mget and mv on demand?',
      options: ['The inbound channel adapter', 'The session factory', 'The SFTP outbound gateway', 'The poller'],
      answer: 2,
      explain: 'Gateways are request-reply: you send a command and get the result back.',
    },
    {
      q: 'What is the default FileExistsMode of the SFTP outbound adapter?',
      options: ['FAIL', 'REPLACE', 'IGNORE', 'APPEND'],
      answer: 1,
      explain: 'Existing files are replaced unless you choose another mode.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
