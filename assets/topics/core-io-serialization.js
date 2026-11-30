// Java core: I/O, NIO and serialization. The demo follows bytes between disk and memory: buffering,
// charsets, large files, atomic writes, Java serialization and serialVersionUID, and deserializing
// untrusted data.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const OS = { id: 'os', lane: 'side', label: 'Operating system', sub: 'files, system calls' };

const SCENARIOS = [
  {
    id: 'buffer', label: 'Unbuffered reads',
    intro: 'A checksum tool reads a 200 MB file with FileInputStream.read(), one byte per call.',
    nodes: [
      { id: 'read', label: 'in.read()', sub: 'one byte' },
      { id: 'syscall', label: 'a system call each time', sub: '200 million calls' },
      { id: 'slow', label: 'minutes instead of seconds' },
      { id: 'buffered', label: 'read into a byte[]', sub: 'or BufferedInputStream' },
      OS,
    ],
    steps: [
      { node: 'read', text: 'FileInputStream.read() with no arguments asks the operating system for a single byte.' },
      { node: 'os', text: 'Every call crosses into the kernel. The fixed cost per call dwarfs the one byte transferred.', kind: 'warn' },
      { node: 'syscall', text: '200 million crossings for a 200 MB file.', kind: 'bad' },
      { node: 'slow', text: 'The tool is CPU bound on system call overhead, not on the disk.', kind: 'bad' },
      { node: 'buffered', text: 'Read blocks into an array (8 KB or more), wrap the stream in BufferedInputStream, or use Files and InputStream.transferTo.', kind: 'ok' },
    ],
    outcome: { text: 'System call per byte', ok: false, facts: [['Cost', 'one kernel call per read()'], ['Fix', 'read blocks, buffer']] },
    code: `try (InputStream in = Files.newInputStream(path)) {
    byte[] buf = new byte[64 * 1024];
    for (int n; (n = in.read(buf)) != -1; ) digest.update(buf, 0, n);
}`,
  },
  {
    id: 'charset', label: 'Charsets',
    intro: 'A partner sends a CSV with the name Müller encoded as UTF-8. An old service on a Windows server reads it with new FileReader(file) and shows MÃ¼ller.',
    nodes: [
      { id: 'bytes', label: 'bytes C3 BC for ü', sub: 'UTF-8' },
      { id: 'decode', label: 'decoded as Windows-1252', sub: 'platform default' },
      { id: 'garbled', label: '"MÃ¼ller"' },
      { id: 'explicit', label: 'name the charset', sub: 'UTF_8 is default since 18' },
      OS,
    ],
    steps: [
      { node: 'bytes', text: 'Text in a file is bytes. ü is two bytes in UTF-8.' },
      { node: 'os', text: 'Before Java 18, readers and writers without a charset used the platform default, which on Windows was often Windows-1252.', kind: 'warn' },
      { node: 'decode', text: 'Each of the two bytes is decoded as a separate Windows-1252 character.' },
      { node: 'garbled', text: 'Ã and ¼ appear instead of ü, and the data is saved like that.', kind: 'bad' },
      { node: 'explicit', text: 'Since Java 18 the default is UTF-8 everywhere (JEP 400), but always state the charset for data from outside, and ask partners which one they use.', kind: 'ok' },
    ],
    outcome: { text: 'Mojibake from the wrong charset', ok: false, facts: [['Default since Java 18', 'UTF-8'], ['Rule', 'state the charset explicitly']] },
    code: `try (BufferedReader r = Files.newBufferedReader(path, StandardCharsets.UTF_8)) { ... }

// a partner file in another encoding
Files.newBufferedReader(path, Charset.forName("windows-1252"));`,
  },
  {
    id: 'large', label: 'Large files',
    intro: 'A nightly import calls Files.readAllLines on a 6 GB log with a 2 GB heap.',
    nodes: [
      { id: 'all', label: 'readAllLines', sub: 'every line in a List' },
      { id: 'heap', label: 'heap fills', sub: 'OutOfMemoryError' },
      { id: 'stream', label: 'Files.lines', sub: 'lazy, one line at a time' },
      { id: 'close', label: 'in try-with-resources', sub: 'closes the file' },
      OS,
    ],
    steps: [
      { node: 'all', text: 'readAllLines and readAllBytes load the entire file into memory. Fine for small configs.' },
      { node: 'os', text: 'The file is larger than the whole heap; as strings it would be even bigger.' },
      { node: 'heap', text: 'The JVM fails with OutOfMemoryError partway through.', kind: 'bad' },
      { node: 'stream', text: 'Files.lines returns a lazy Stream that reads as you consume it, keeping memory flat.', kind: 'ok' },
      { node: 'close', text: 'The stream holds an open file, so put it in try-with-resources.', kind: 'tx' },
    ],
    outcome: { text: 'OutOfMemoryError on a big file', ok: false, facts: [['Whole file', 'readAllLines, readAllBytes'], ['Streaming', 'Files.lines, BufferedReader']] },
    code: `try (Stream<String> lines = Files.lines(path, StandardCharsets.UTF_8)) {
    lines.filter(l -> l.contains("ERROR")).forEach(this::index);
}`,
  },
  {
    id: 'atomic', label: 'Atomic file replacement',
    intro: 'A service rewrites prices.json every minute while another process reads it. Sometimes the reader sees a half-written file.',
    nodes: [
      { id: 'direct', label: 'write prices.json in place', sub: 'truncate, then write' },
      { id: 'partial', label: 'reader sees half a file' },
      { id: 'temp', label: 'write prices.json.tmp', sub: 'same directory' },
      { id: 'move', label: 'move ATOMIC_MOVE', sub: 'rename replaces it' },
      OS,
    ],
    steps: [
      { node: 'direct', text: 'Writing in place truncates the file, then fills it over some milliseconds.' },
      { node: 'partial', text: 'A reader opening it during that window parses broken JSON.', kind: 'bad' },
      { node: 'temp', text: 'Write the new content to a temporary file in the same directory, and flush it.' },
      { node: 'os', text: 'Renaming within one file system is atomic: readers see either the old file or the new one.', kind: 'ok' },
      { node: 'move', text: 'Files.move with ATOMIC_MOVE does that rename. The same idea protects file transfers: upload under a temporary name, then rename.', kind: 'tx' },
    ],
    outcome: { text: 'Readers never see a partial file', ok: true, facts: [['Write', 'temp file, same directory'], ['Publish', 'atomic rename']] },
    code: `Path tmp = Files.createTempFile(dir, "prices", ".tmp");
Files.writeString(tmp, json, StandardCharsets.UTF_8);
Files.move(tmp, dir.resolve("prices.json"),
           StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);`,
  },
  {
    id: 'svuid', label: 'serialVersionUID',
    intro: 'A Serializable Session class without serialVersionUID gets a new field. Sessions stored in a cache by the old version fail to load.',
    nodes: [
      { id: 'old', label: 'old Session bytes', sub: 'computed UID A' },
      { id: 'change', label: 'class changed', sub: 'computed UID B' },
      { id: 'fail', label: 'InvalidClassException' },
      { id: 'fix', label: 'declare the UID', sub: 'or avoid Java serialization' },
      OS,
    ],
    steps: [
      { node: 'old', text: 'Java serialization writes a class identifier, serialVersionUID, with the data.' },
      { node: 'change', text: 'If you do not declare one, it is computed from the class structure, so adding a field changes it.', kind: 'warn' },
      { node: 'os', text: 'The cached bytes were written with the old identifier.' },
      { node: 'fail', text: 'Reading them with the new class throws InvalidClassException, and every user is logged out after the deploy.', kind: 'bad' },
      { node: 'fix', text: 'Declare private static final long serialVersionUID, or better, store JSON with an explicit schema you control.', kind: 'ok' },
    ],
    outcome: { text: 'Old data unreadable after deploy', ok: false, facts: [['Cause', 'computed serialVersionUID changed'], ['Prefer', 'JSON or another explicit format']] },
    code: `class Session implements Serializable {
    @Serial private static final long serialVersionUID = 1L;
    private String userId;
    private Instant created;
}`,
  },
  {
    id: 'untrusted', label: 'Deserializing untrusted data',
    intro: 'An endpoint accepts a Base64 blob and passes it to ObjectInputStream.readObject() to restore a "filter" object.',
    nodes: [
      { id: 'input', label: 'attacker-crafted bytes' },
      { id: 'readobject', label: 'readObject()', sub: 'instantiates any class' },
      { id: 'gadget', label: 'gadget chain runs', sub: 'during deserialization' },
      { id: 'fix', label: 'JSON or a filter', sub: 'ObjectInputFilter allowlist' },
      OS,
    ],
    steps: [
      { node: 'input', text: 'The bytes can name any Serializable class on the classpath.' },
      { node: 'readobject', text: 'Deserialization creates those objects and runs their readObject and related methods before your code checks anything.', kind: 'warn' },
      { node: 'gadget', text: 'Combinations of library classes ("gadget chains") can be arranged so that this code runs commands. This has caused many remote code execution vulnerabilities.', kind: 'bad' },
      { node: 'os', text: 'The attacker gets whatever the JVM process can do on the server.', kind: 'bad' },
      { node: 'fix', text: 'Never deserialize untrusted Java serialization. Use JSON into specific classes; if you must, set an ObjectInputFilter allowing only expected classes.', kind: 'ok' },
    ],
    outcome: { text: 'Remote code execution risk', ok: false, facts: [['Never', 'readObject on untrusted input'], ['Use', 'JSON, ObjectInputFilter']] },
    code: `ObjectInputFilter filter = ObjectInputFilter.Config.createFilter(
    "com.example.Filter;java.base/*;!*");   // allow these, reject everything else
in.setObjectInputFilter(filter);`,
  },
];

export const lesson = {
  prefix: 'io',
  description: 'Java I/O, NIO and serialization explained: streams versus readers, buffering, charsets and the UTF-8 default from Java 18, reading large files, atomic writes with Files.move, serialVersionUID, and why deserializing untrusted data is dangerous.',
  versions: ['Java 25'],
  basics: {
    what: [
      'Java I/O moves data between your program and files, sockets or memory. Streams (InputStream, OutputStream) carry bytes; readers and writers carry characters and need a charset.',
      'NIO, mostly through the Files and Path classes, is the modern API for working with files. Java serialization turns objects into bytes and back, and is rarely the right choice today.',
    ],
    how: [
      'Use Files and Path: Files.newBufferedReader, Files.newInputStream, Files.lines, Files.writeString, Files.copy, Files.move.',
      'Always buffer: read and write in blocks, not single bytes.',
      'State the charset when reading or writing text from outside. Since Java 18 the default is UTF-8, but partners may send other encodings.',
      'Stream large files instead of loading them fully, and close every stream with try-with-resources.',
      'Avoid Java serialization for storage or network formats. Prefer JSON, Protobuf or similar, and never deserialize untrusted bytes with ObjectInputStream.',
    ],
    terms: [
      ['InputStream / OutputStream', 'Byte-oriented I/O.'],
      ['Reader / Writer', 'Character-oriented I/O using a charset.'],
      ['Charset', 'The mapping between characters and bytes, such as UTF-8.'],
      ['Buffering', 'Moving data in blocks to reduce system calls.'],
      ['Atomic move', 'A rename that readers see either fully before or fully after.'],
      ['Serialization', 'Converting an object graph to bytes and back.'],
    ],
    example: {
      title: 'Smallest example',
      code: `Path in = Path.of("orders.csv");
Path out = Path.of("totals.csv");

try (Stream<String> lines = Files.lines(in, StandardCharsets.UTF_8);
     BufferedWriter w = Files.newBufferedWriter(out, StandardCharsets.UTF_8)) {
    for (String line : (Iterable<String>) lines.skip(1)::iterator) {
        w.write(toTotal(line));
        w.newLine();
    }
}`,
    },
    readMore: [
      { title: 'Files', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/nio/file/Files.html', note: 'Java 25 API: reading, writing, copying and moving files' },
      { title: 'JEP 400', url: 'https://openjdk.org/jeps/400', note: 'OpenJDK: UTF-8 by default' },
      { title: 'ObjectInputFilter', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/io/ObjectInputFilter.html', note: 'Java 25 API: filtering deserialization' },
      { title: 'Serialization filtering', url: 'https://docs.oracle.com/en/java/javase/25/core/serialization-filtering1.html', note: 'Java 25 core libraries guide: why and how to filter' },
    ],
  },
  sayIt: 'For files I use NIO\'s Files and Path API. Bytes go through streams and text through readers and writers with an explicit charset, because data from partners is not always UTF-8, although UTF-8 has been the default since Java 18. I always read in buffered blocks, since unbuffered single-byte reads cost a system call each, and I stream large files with Files.lines in try-with-resources instead of loading them into memory. To replace a file safely I write a temp file in the same directory and do an atomic move, so readers never see half a file. I avoid Java serialization: it breaks when serialVersionUID changes and, more importantly, deserializing untrusted bytes can execute code through gadget chains, so I use JSON, and if Java serialization is unavoidable I set an ObjectInputFilter allowlist.',
  demoTitle: 'Follow the bytes',
  demoIntro: 'Pick a scenario and step through how data moves between the disk and the JVM, and what can go wrong.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'I/O and serialization scenarios'),
  code: [
    {
      label: 'Reading text',
      note: 'Buffered, explicit charset, closed.',
      bad: { title: 'Platform default, never closed', code: `BufferedReader r = new BufferedReader(new FileReader("partner.csv"));
String line = r.readLine();` },
      good: { title: 'Files API', code: `try (BufferedReader r = Files.newBufferedReader(Path.of("partner.csv"), StandardCharsets.UTF_8)) {
    String header = r.readLine();
    for (String line; (line = r.readLine()) != null; ) process(line);
}` },
    },
    {
      label: 'Copying',
      note: 'Let the library move the bytes.',
      code: `Files.copy(source, target, StandardCopyOption.REPLACE_EXISTING);

try (InputStream in = url.openStream();
     OutputStream out = Files.newOutputStream(target)) {
    in.transferTo(out);                       // buffered copy
}`,
    },
    {
      label: 'Instead of serialization',
      code: `record Session(String userId, Instant created, Set<String> roles) {}

String json = objectMapper.writeValueAsString(session);         // explicit, readable format
Session back = objectMapper.readValue(json, Session.class);     // only this type is created`,
    },
  ],
  misconceptions: [
    { wrong: 'A Reader without a charset always uses UTF-8.', right: 'Only since Java 18. Older runtimes used the platform default, and files from outside may use any encoding.' },
    { wrong: 'BufferedReader makes reading a huge file safe.', right: 'Buffering reduces system calls; memory is safe only if you process line by line instead of collecting everything.' },
    { wrong: 'Java serialization is a good format for caches and messages.', right: 'It is fragile across versions, Java-only and dangerous with untrusted data. Use an explicit format.' },
    { wrong: 'Validating the object after readObject keeps you safe.', right: 'The harmful code runs during deserialization, before readObject returns.' },
    { wrong: 'Overwriting a file in place is atomic.', right: 'Readers can see a truncated or partial file. Write a temp file and move it into place.' },
  ],
  followUps: [
    { q: 'What does NIO add over classic java.io?', a: 'Path and Files for file operations, channels and buffers, non-blocking sockets with selectors, memory-mapped files, file attributes and a WatchService for directory changes.' },
    { q: 'When would you memory-map a file?', a: 'For large files read randomly, such as indexes, where letting the OS page data in is faster than explicit reads. It has limits on size per mapping and unmapping is not under your control.' },
    { q: 'What is transient?', a: 'A field modifier that excludes the field from Java serialization, for example caches or secrets.' },
    { q: 'How do you watch a directory for new files?', a: 'With WatchService: register the directory for ENTRY_CREATE, then poll or take keys. Treat a new file as possibly still being written, which is why senders should rename when done.' },
    { q: 'Why is flush not the same as fsync?', a: 'flush moves data from Java buffers to the OS. To be sure it reached the disk, use FileChannel.force or open with StandardOpenOption.SYNC or DSYNC.' },
  ],
  review: [
    {
      title: 'Report download crashes the service',
      brief: 'Since reports grew past 1 GB, downloading one makes the service run out of memory and restart. Small reports are fine.',
      evidence: [
        { label: 'ReportController.java', code: `@GetMapping("/reports/{id}")
ResponseEntity<byte[]> download(@PathVariable String id) throws IOException {
  byte[] body = Files.readAllBytes(storage.pathOf(id));
  return ResponseEntity.ok().contentType(MediaType.TEXT_PLAIN).body(body);
}` },
        { label: 'Log', lang: 'log', code: `java.lang.OutOfMemoryError: Java heap space
  at java.nio.file.Files.readAllBytes(Files.java:...)
  -Xmx1g` },
      ],
      diagnosis: {
        prompt: 'What is wrong?',
        options: [
          { text: 'readAllBytes loads the whole file into one byte array on the heap; a 1 GB report cannot fit in a 1 GB heap.', points: 50, why: 'Right. The stack trace points straight at it.' },
          { text: 'The disk is too slow.', points: 5, why: 'Slowness would not cause OutOfMemoryError.' },
          { text: 'The content type is wrong.', points: 0, why: 'It does not affect memory.' },
          { text: 'There is a memory leak elsewhere.', points: 15, why: 'Only large downloads fail, and the trace is in readAllBytes.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Return the file as a streamed resource, for example ResponseEntity<Resource> with a FileSystemResource (or PathResource), so it is copied to the response in small chunks.', points: 50, why: 'Best. Memory stays flat no matter the file size.' },
          { text: 'Raise the heap to 4 GB.', points: 10, why: 'Works until reports grow or several downloads run at once.' },
          { text: 'Compress the file in memory first.', points: 15, why: 'Still loads it fully.' },
          { text: 'Limit report size.', points: 20, why: 'Changes the product instead of fixing the code.' },
        ],
      },
      explain: 'Stream large data; do not hold it in memory.',
    },
    {
      title: 'Customer names garbled after a partner change',
      brief: 'A partner moved to a new system. Since then names with accents arrive as "Ren� Dupont" with a replacement character. Plain ASCII names are fine.',
      evidence: [
        { label: 'PartnerImport.java', code: `try (BufferedReader r = Files.newBufferedReader(file)) {   // UTF-8 by default
  r.lines().map(Customer::parse).forEach(repo::save);
}` },
        { label: 'Hex dump of the file', lang: 'text', code: `52 65 6E E9 20 44 75 70 6F 6E 74     R e n ? _ D u p o n t
(E9 is é in Windows-1252 / ISO-8859-1; it is not valid UTF-8 on its own)` },
      ],
      diagnosis: {
        prompt: 'Why are the names broken?',
        options: [
          { text: 'The new partner system writes Windows-1252, but the import decodes as UTF-8, so the single byte E9 is invalid and replaced with �.', points: 50, why: 'Right. The hex dump shows a one-byte é.' },
          { text: 'The database column is too short.', points: 5, why: 'The name length is unchanged.' },
          { text: 'The JVM default changed to UTF-16.', points: 0, why: 'The default is UTF-8.' },
          { text: 'Customer.parse strips accents.', points: 10, why: 'It worked before the partner change.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Agree the encoding with the partner, decode with that charset explicitly (or require UTF-8 in the contract), and fail the import on malformed input instead of silently replacing characters.', points: 50, why: 'Best. Correct now, and detects the next change instead of corrupting data.' },
          { text: 'Read as ISO-8859-1 for everyone.', points: 20, why: 'Fixes this partner, breaks UTF-8 partners.' },
          { text: 'Strip accents from names.', points: 0, why: 'Corrupts real data.' },
          { text: 'Repair names later in the database.', points: 10, why: 'The replaced bytes are already lost.' },
        ],
      },
      explain: 'Encodings are part of the contract. Name the charset and reject malformed input.',
    },
    {
      title: 'Security scan flags the session store',
      brief: 'A security scan reports critical remote code execution risk in an internal service that stores user preferences in a cookie.',
      evidence: [
        { label: 'PrefsCookie.java', code: `byte[] data = Base64.getDecoder().decode(cookie.getValue());
try (ObjectInputStream in = new ObjectInputStream(new ByteArrayInputStream(data))) {
  Preferences prefs = (Preferences) in.readObject();
  ...
}` },
        { label: 'Scan finding', lang: 'text', code: `CWE-502: Deserialization of untrusted data
Source: HTTP cookie "prefs"   Sink: ObjectInputStream.readObject` },
      ],
      diagnosis: {
        prompt: 'Why is this critical?',
        options: [
          { text: 'Cookies are controlled by the client. readObject will instantiate any Serializable class named in the bytes, and gadget chains on the classpath can run code during deserialization.', points: 50, why: 'Right. The cast happens only after the damage.' },
          { text: 'Base64 is not encryption.', points: 15, why: 'True, but the danger is deserialization, not secrecy.' },
          { text: 'Cookies are too small.', points: 0, why: 'Unrelated.' },
          { text: 'Preferences does not declare serialVersionUID.', points: 5, why: 'A compatibility issue, not a security one.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Store preferences as JSON parsed into a specific record (signed if integrity matters), and remove ObjectInputStream from request handling.', points: 50, why: 'Best. Only the expected type can be created.' },
          { text: 'Add an ObjectInputFilter allowing only Preferences and basic JDK types.', points: 35, why: 'Strong mitigation if serialization must stay.' },
          { text: 'Encrypt the cookie.', points: 25, why: 'Helps if keys are safe, but keeps a dangerous sink.' },
          { text: 'Catch ClassCastException.', points: 0, why: 'Too late; the code already ran.' },
        ],
      },
      explain: 'Never deserialize untrusted Java serialization. Use formats that only create the types you ask for.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
