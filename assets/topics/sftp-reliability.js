// Batch and file transfer: reliable file transfer. The demo follows files that are half written,
// signalled by marker files, corrupted, sent twice, archived after processing, and interrupted.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const SERVER = { id: 'server', lane: 'side', label: 'SFTP server', sub: 'partner /outbox' };

const SCENARIOS = [
  {
    id: 'partial', label: 'Picking up a half-written file',
    intro: 'The partner writes settlement.csv straight into /outbox. Your poller runs every 30 seconds and catches the file while the partner is still writing it.',
    nodes: [
      { id: 'writing', label: 'partner writing', sub: '40 MB of 90 MB' },
      { id: 'list', label: 'poller lists /outbox', sub: 'settlement.csv visible' },
      { id: 'fetch', label: 'download', sub: 'gets 40 MB' },
      { id: 'import', label: 'import', sub: 'last line cut off' },
      SERVER,
    ],
    steps: [
      { node: 'writing', text: 'The partner opens settlement.csv under its final name and streams rows into it.' },
      { node: 'server', text: 'Directory listings show the file as soon as it exists, whatever its size.' },
      { node: 'list', text: 'The pattern filter matches *.csv, and the accept-once filter has never seen it.' },
      { node: 'fetch', text: 'The adapter downloads the 40 MB that exist so far and marks the file as seen.', kind: 'bad' },
      { node: 'import', text: 'Half the rows are imported. When the partner finishes, the file is ignored or imported again, depending on the filter.', kind: 'bad' },
    ],
    outcome: { text: 'Half a file imported', ok: false, facts: [['Cause', 'final name used while writing'], ['Seen by', 'any listing']] },
    code: `# what the listing returned at 02:00:30
-rw-r--r--  1 partner  41943040  settlement.csv     # still growing`,
  },
  {
    id: 'marker', label: 'Waiting for a marker file',
    intro: 'You agree a contract with the partner: write settlement.csv, then create an empty settlement.csv.complete when it is finished.',
    nodes: [
      { id: 'upload', label: 'partner uploads', sub: 'data file first' },
      { id: 'done', label: 'creates .complete', sub: 'after the last byte' },
      { id: 'filter', label: 'marker filter', sub: 'needs both files' },
      { id: 'fetch', label: 'download data file', sub: 'complete' },
      SERVER,
    ],
    steps: [
      { node: 'upload', text: 'While the partner uploads, only settlement.csv exists.' },
      { node: 'filter', text: 'SftpSystemMarkerFilePresentFileListFilter passes a file only when its marker is also present, so the poller skips it.' },
      { node: 'done', text: 'The partner closes the data file and then creates settlement.csv.complete.' },
      { node: 'server', text: 'The next listing shows both files.' },
      { node: 'fetch', text: 'The filter now passes the data file, and it is downloaded in full.', kind: 'ok' },
    ],
    outcome: { text: 'Only complete files picked up', ok: true, facts: [['Contract', 'marker after data'], ['Alternatives', 'rename from .tmp, or a minimum age']] },
    code: `ChainFileListFilter<SftpClient.DirEntry> filter = new ChainFileListFilter<>();
filter.addFilter(new SftpSimplePatternFileListFilter("*.csv"));
filter.addFilter(new SftpSystemMarkerFilePresentFileListFilter(
        new SftpSimplePatternFileListFilter("*.csv"), ".complete"));
filter.addFilter(new SftpPersistentAcceptOnceFileListFilter(store, "partner:"));`,
  },
  {
    id: 'checksum', label: 'Verifying a checksum',
    intro: 'The partner also publishes settlement.csv.sha256. A network glitch during a previous transfer had corrupted a file without anyone noticing.',
    nodes: [
      { id: 'fetch', label: 'download both', sub: 'data + .sha256' },
      { id: 'hash', label: 'hash local copy', sub: 'SHA-256' },
      { id: 'compare', label: 'compare', sub: 'mismatch' },
      { id: 'reject', label: 'move to /error', sub: 'alert, no import' },
      SERVER,
    ],
    steps: [
      { node: 'server', text: 'The data file and its checksum file are listed together.' },
      { node: 'fetch', text: 'Both are downloaded to the local directory.' },
      { node: 'hash', text: 'The service streams the local copy through a SHA-256 digest.' },
      { node: 'compare', text: 'The value differs from the published one, so the file is not what the partner sent.' },
      { node: 'reject', text: 'Nothing is imported. The file is quarantined and an alert asks for a resend.', kind: 'ok' },
    ],
    outcome: { text: 'Corrupt file rejected', ok: true, facts: [['Check', 'size, checksum, row count trailer'], ['Before', 'any database write']] },
    code: `String actual = HexFormat.of().formatHex(sha256(localFile));
String expected = Files.readString(checksumFile).trim().split("\\\\s+")[0];
if (!actual.equalsIgnoreCase(expected)) {
    throw new CorruptFileException(localFile.getName());
}`,
  },
  {
    id: 'resend', label: 'The same file sent twice',
    intro: 'After an outage the partner re-uploads yesterday\'s settlement.csv, unchanged. It has a new modified time.',
    nodes: [
      { id: 'upload', label: 'partner re-uploads', sub: 'same content' },
      { id: 'filter', label: 'accept-once filter', sub: 'new mtime, accepted' },
      { id: 'ledger', label: 'check import ledger', sub: 'file id already done' },
      { id: 'skip', label: 'skip and archive', sub: 'no duplicates' },
      SERVER,
    ],
    steps: [
      { node: 'upload', text: 'The partner sends the same file again.' },
      { node: 'server', text: 'Its modified time is new, so the listing looks like a different file.' },
      { node: 'filter', text: 'The accept-once filter keys on name and modified time, so it lets the file through. That is by design.' },
      { node: 'ledger', text: 'The importer reads the file id from the header (or hashes the content) and finds it in its imported_files table.' },
      { node: 'skip', text: 'The file is archived as a duplicate. No row is written twice.', kind: 'ok' },
    ],
    outcome: { text: 'Second copy recognized', ok: true, facts: [['Filter', 'avoids re-downloads, not duplicates'], ['Dedup', 'file id or content hash']] },
    code: `create table imported_files (
    file_key   varchar(128) primary key,   -- header id or SHA-256
    file_name  varchar(255) not null,
    imported_at timestamp not null
);`,
  },
  {
    id: 'archive', label: 'Archiving after processing',
    intro: 'The partner\'s /outbox keeps growing, and every poll lists thousands of old files.',
    nodes: [
      { id: 'fetch', label: 'download and import', sub: 'one file' },
      { id: 'ok', label: 'import succeeds', sub: 'transaction committed' },
      { id: 'mv', label: 'gateway mv', sub: 'to /archive/2026-11-30' },
      { id: 'clean', label: 'inbox stays small', sub: 'only pending files' },
      SERVER,
    ],
    steps: [
      { node: 'fetch', text: 'A file is downloaded and handed to the importer.' },
      { node: 'ok', text: 'Only after the import commits does the flow move on.' },
      { node: 'mv', text: 'An outbound gateway with the mv command renames the remote file into a dated archive folder. Failures go to /error instead.' },
      { node: 'server', text: 'A rename on the same server is cheap and does not copy data.' },
      { node: 'clean', text: 'Listings stay fast, and anyone can see at a glance what is still pending.', kind: 'ok' },
    ],
    outcome: { text: 'Inbox holds only pending files', ok: true, facts: [['Order', 'import, then move'], ['Never', 'delete before commit']] },
    code: `.handle(Sftp.outboundGateway(sftp, AbstractRemoteFileOutboundGateway.Command.MV,
            "headers['file_remoteDirectory'] + '/' + headers['file_remoteFile']")
        .renameExpression("'/archive/' + T(java.time.LocalDate).now() + '/' + headers['file_remoteFile']"))`,
  },
  {
    id: 'retry', label: 'Connection drops mid-download',
    intro: 'The VPN to the partner drops halfway through a 2 GB download.',
    nodes: [
      { id: 'fetch', label: 'download starts', sub: 'local file.writing' },
      { id: 'drop', label: 'connection lost', sub: 'IOException' },
      { id: 'cleanup', label: 'temp file discarded', sub: 'not seen as done' },
      { id: 'again', label: 'next poll retries', sub: 'complete copy' },
      SERVER,
    ],
    steps: [
      { node: 'fetch', text: 'The inbound adapter writes the download to a local name with a .writing suffix and renames it only when complete.' },
      { node: 'server', text: 'The session breaks at 1 GB.' },
      { node: 'drop', text: 'The poll fails with an exception, which goes to the error channel and is logged.' },
      { node: 'cleanup', text: 'Nothing downstream sees the half file, and with a resettable filter the file is not marked as processed.' },
      { node: 'again', text: 'The next poll fetches it again from the start and completes.', kind: 'ok' },
    ],
    outcome: { text: 'Download retried cleanly', ok: true, facts: [['Local temp', '.writing suffix'], ['Filter', 'must forget failed files']] },
    code: `// local file is renamed only after the last byte arrives
Sftp.inboundAdapter(sftp)
    .localDirectory(new File("/data/in"))
    .temporaryFileSuffix(".writing")     // the default
    .remoteDirectory("/outbox")`,
  },
];

export const lesson = {
  prefix: 'ft',
  description: 'Reliable SFTP file transfer in Spring Boot with Spring Integration: half-written files, marker files, temporary names, checksums, duplicate files and idempotent imports, archiving after processing, and retrying broken downloads.',
  versions: ['Java 25', 'Spring Boot 4.x', 'Spring Integration 7.x'],
  basics: {
    what: [
      'Moving a file is easy. Moving it exactly once, complete and uncorrupted, between two companies that do not share a transaction, is the hard part.',
      'Most file-transfer incidents are half-read files, duplicates after a resend, and files that vanish or pile up. Each has a standard fix.',
    ],
    how: [
      'Never read a file that may still be written. Agree a completion signal with the partner: write under a temporary name and rename, or publish a marker file after the data.',
      'Verify what arrived: size, checksum, or a trailer with the row count, before anything is imported.',
      'Treat every file as possibly duplicated. Accept-once filters stop re-downloads, but only an import ledger keyed by file id or content hash stops double imports.',
      'Move processed files to an archive folder after the import commits, and failed ones to an error folder, so the inbox shows only pending work.',
      'Expect broken connections. Temporary local names and retries on the next poll make a failed download harmless.',
    ],
    terms: [
      ['Temporary name', 'Write as name.writing, rename when complete.'],
      ['Marker file', 'An empty file that says the data file is finished.'],
      ['Checksum', 'A hash of the content, compared after transfer.'],
      ['Import ledger', 'A table of files already imported.'],
      ['Archive folder', 'Where processed files are moved.'],
      ['Idempotent import', 'Importing the same file twice has no extra effect.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@Transactional
public void importFile(Path file) {
    String key = sha256(file);                       // or a file id from the header
    if (ledger.existsById(key)) {
        log.info("duplicate {}", file.getFileName());
        return;
    }
    settlementLoader.load(file);
    ledger.save(new ImportedFile(key, file.getFileName().toString(), Instant.now()));
}`,
    },
    readMore: [
      { title: 'SFTP inbound channel adapter', url: 'https://docs.spring.io/spring-integration/reference/sftp/inbound.html', note: 'Spring Integration reference: filters and local temporary files' },
      { title: 'SFTP outbound channel adapter', url: 'https://docs.spring.io/spring-integration/reference/sftp/outbound.html', note: 'Spring Integration reference: temporary remote names' },
      { title: 'Metadata store', url: 'https://docs.spring.io/spring-integration/reference/meta-data-store.html', note: 'Spring Integration reference: persistent accept-once state' },
      { title: 'MessageDigest', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/security/MessageDigest.html', note: 'Java SE 25 API: computing checksums' },
    ],
  },
  sayIt: 'For reliable transfer I make sure we never read a file that is still being written, by agreeing a completion signal: the sender writes under a temporary name and renames, or publishes a marker file, and on our side I use a marker filter. I verify what arrived with a checksum or a trailer row count before importing. I assume files can arrive twice, so besides the accept-once filter, which only prevents re-downloads, I keep an import ledger keyed by a file id or content hash in the same transaction as the import. After a successful import I move the remote file to an archive folder, and failures to an error folder, never deleting before commit. Broken downloads are harmless because files land under a temporary local name and the next poll retries.',
  demoTitle: 'Follow the file',
  demoIntro: 'Pick a scenario and step through where a transfer goes wrong and how the fix catches it.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Reliable file transfer scenarios'),
  code: [
    {
      label: 'Sending files',
      note: 'The receiver should only ever see complete files.',
      bad: { title: 'Final name while writing', code: `Sftp.outboundAdapter(sftp, FileExistsMode.REPLACE)
    .remoteDirectory("/inbox")
    .useTemporaryFileName(false)       // partner may read half a file` },
      good: { title: 'Temporary name, then rename', code: `Sftp.outboundAdapter(sftp, FileExistsMode.FAIL)
    .remoteDirectory("/inbox")
    .useTemporaryFileName(true)        // default: name.writing, then rename
    .fileNameGenerator(m -> "payout-" + m.getHeaders().get("batchId") + ".csv")` },
    },
    {
      label: 'Receiving checklist',
      lang: 'text',
      code: `1. Completion signal agreed (rename or marker file)
2. Pattern + marker + persistent accept-once filters
3. Size / checksum / trailer verified before import
4. Import and ledger insert in one transaction
5. Remote mv to /archive after commit, /error on failure
6. Alert on files older than the expected window`,
    },
  ],
  misconceptions: [
    { wrong: 'If a file shows up in the listing, it is complete.', right: 'Listings show files as soon as they exist. You need a completion signal.' },
    { wrong: 'The accept-once filter prevents duplicate imports.', right: 'It prevents downloading the same name and modified time twice. A resend with a new time passes, so dedupe in the import.' },
    { wrong: 'SFTP guarantees the content is intact.', right: 'SSH protects each packet in transit, but files can still be truncated, written partly, or produced wrongly. Check size or checksum end to end.' },
    { wrong: 'Delete remote files as soon as they are downloaded.', right: 'If the import then fails, the file is gone. Move after commit.' },
  ],
  followUps: [
    { q: 'What if the partner cannot create marker files or rename?', a: 'Use a minimum age: only accept files whose modified time is older than a few minutes and whose size is stable across two polls.' },
    { q: 'How do you send a file to several partners reliably?', a: 'Record one transfer row per partner, upload with temporary names, and retry each failed transfer independently until it succeeds.' },
    { q: 'How do you notice a file that never arrived?', a: 'Keep an expected-file schedule and alert when the window passes without one, rather than waiting for someone to ask.' },
    { q: 'Where should the import ledger live?', a: 'In the same database as the imported data, so the ledger row and the data commit together.' },
  ],
  review: [
    {
      title: 'Settlement totals off after a busy night',
      brief: 'On high-volume nights the daily settlement import loads fewer rows than the partner sent. Totals never match on those days.',
      evidence: [
        { label: 'Inbound flow', code: `Sftp.inboundAdapter(sftp)
    .remoteDirectory("/outbox")
    .patternFilter("settlement-*.csv")
    .localDirectory(new File("/data/in"))
// poller: every 10 seconds` },
        { label: 'Partner log', lang: 'log', code: `02:00:01 open settlement-20261129.csv
02:04:37 close settlement-20261129.csv (1,284,113 rows)` },
        { label: 'Our log', lang: 'log', code: `02:00:11 downloaded settlement-20261129.csv (212,004 rows)
02:00:58 import complete` },
      ],
      diagnosis: {
        prompt: 'What is happening?',
        options: [
          { text: 'The partner writes the file under its final name for over four minutes, and the 10-second poller downloads it while it is still being written.', points: 50, why: 'Right. Our download at 02:00:11 is long before the partner closed the file at 02:04:37.' },
          { text: 'The download times out after 212,004 rows.', points: 10, why: 'The log shows a successful download, just of an incomplete file.' },
          { text: 'The pattern filter rejects some rows.', points: 0, why: 'Filters choose files, not rows.' },
          { text: 'The local disk is full.', points: 5, why: 'Nothing in the logs suggests it, and the size matches a growing file.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Agree a completion signal with the partner (a .complete marker or upload under a temp name and rename), add the marker filter, and check the trailer row count before importing.', points: 50, why: 'Best. Only complete files are read, and a mismatch is caught.' },
          { text: 'Poll every 10 minutes instead.', points: 15, why: 'Makes it rarer, not impossible, and delays every import.' },
          { text: 'Sleep 5 minutes after each download.', points: 10, why: 'The download already happened with half the data.' },
          { text: 'Ask the partner to write faster.', points: 0, why: 'Not a fix.' },
        ],
      },
      explain: 'A file is not ready because it appears. Agree how the sender says it is done.',
    },
    {
      title: 'Same payouts paid twice',
      brief: 'The bank uploaded the same payout file twice after their outage. Your service imported both, and 3,100 suppliers were paid twice.',
      evidence: [
        { label: 'Filter', code: `filter.addFilter(new SftpPersistentAcceptOnceFileListFilter(jdbcStore, "bank:"));` },
        { label: 'Metadata store', lang: 'text', code: `bank:payouts-1129.csv  1764460800000
bank:payouts-1129.csv  1764475200000   <- same name, new modified time` },
        { label: 'Importer', code: `@Transactional
void importPayouts(File f) {
    reader.lines(f).forEach(payouts::create);
}` },
      ],
      diagnosis: {
        prompt: 'Why did the persistent filter not stop it?',
        options: [
          { text: 'The filter keys on name and modified time. The resend had a new modified time, so it counted as new. The importer has no duplicate check of its own.', points: 50, why: 'Right. The two store entries differ only by time.' },
          { text: 'The metadata store is in memory.', points: 10, why: 'It is a JDBC store, and both entries are persisted.' },
          { text: 'Two pods imported the same download.', points: 15, why: 'The store shows two distinct accepts, not a race on one.' },
          { text: 'The transaction did not commit.', points: 0, why: 'It committed twice.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Add an import ledger keyed by the file\'s batch id or content hash, inserted in the same transaction as the payouts, and a unique key on payout reference.', points: 50, why: 'Best. A repeat file or repeat line cannot create a second payment.' },
          { text: 'Change the filter to key on name only.', points: 25, why: 'Stops this case but also blocks legitimate corrected files with the same name.' },
          { text: 'Delete files after download.', points: 10, why: 'Does not stop a fresh upload of the same content.' },
          { text: 'Ask the bank never to resend.', points: 0, why: 'Resends are normal after outages.' },
        ],
      },
      explain: 'Filters stop re-downloads; only the import can stop duplicates.',
    },
    {
      title: 'Failed files disappear',
      brief: 'A partner says a file was delivered, but there is no trace of it in your database or on their server.',
      evidence: [
        { label: 'Inbound flow', code: `Sftp.inboundAdapter(sftp)
    .remoteDirectory("/outbox")
    .deleteRemoteFiles(true)
    .localDirectory(new File("/tmp/in"))` },
        { label: 'Log', lang: 'log', code: `03:12:04 downloaded orders-7781.csv
03:12:05 ERROR import failed: DataIntegrityViolationException ...
03:40:00 pod restarted (node drained)` },
      ],
      diagnosis: {
        prompt: 'Where did the file go?',
        options: [
          { text: 'The remote copy was deleted on download, the import failed, and the only local copy in the pod\'s /tmp was lost when the pod restarted.', points: 50, why: 'Right. Every copy was gone within half an hour.' },
          { text: 'The partner never uploaded it.', points: 0, why: 'Our log shows the download.' },
          { text: 'The metadata store skipped it.', points: 5, why: 'It was downloaded, so it passed the filters.' },
          { text: 'A virus scanner removed it.', points: 0, why: 'No evidence.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Stop deleting on download. After a successful import move the remote file to /archive; on failure move it to /error and alert. Keep local files on a persistent volume while processing.', points: 50, why: 'Best. A file is never lost before it is safely imported or flagged.' },
          { text: 'Retry the import three times before deleting.', points: 20, why: 'Data errors fail every time, and the file is still deleted.' },
          { text: 'Copy files to a second /tmp folder.', points: 5, why: 'Still lost with the pod.' },
          { text: 'Log the file contents.', points: 10, why: 'Leaks data into logs and is not a recovery path.' },
        ],
      },
      explain: 'Only move or delete a file after its outcome is committed.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
