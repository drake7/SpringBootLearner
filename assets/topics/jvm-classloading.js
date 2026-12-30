// JVM: class loading. The demo follows a class from first use to ready: delegation,
// linking, static initialisation, failures, class loader leaks and Spring Boot's fat JAR.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const PARENT = { id: 'parent', lane: 'side', label: 'Parent loader', sub: 'asked first' };

const SCENARIOS = [
  {
    id: 'delegate', label: 'Loading a class by delegation',
    intro: 'Code in the payments service uses com.acme.FeeCalculator for the first time, and also java.util.UUID.',
    nodes: [
      { id: 'app', label: 'application loader', sub: 'classpath / module path' },
      { id: 'boot', label: 'bootstrap loader', sub: 'java.base' },
      { id: 'found', label: 'FeeCalculator defined', sub: 'by the app loader' },
      { id: 'uuid', label: 'java.util.UUID', sub: 'always from the JDK' },
      PARENT,
    ],
    steps: [
      { node: 'app', text: 'The application class loader is asked for com.acme.FeeCalculator.' },
      { node: 'parent', text: 'It first delegates to its parent (the platform loader), which asks the bootstrap loader.' },
      { node: 'boot', text: 'The bootstrap loader does not have it, so the request falls back down the chain.' },
      { node: 'found', text: 'The application loader finds the .class file and defines the class.', kind: 'ok' },
      { node: 'uuid', text: 'For java.util.UUID the bootstrap loader answers first, so an app JAR cannot replace core JDK classes.', kind: 'ok' },
    ],
    outcome: { text: 'Parent first, then the app loader', ok: true, facts: [['Order', 'bootstrap, platform, application'], ['Why', 'core classes cannot be spoofed']] },
    code: `ClassLoader cl = FeeCalculator.class.getClassLoader();   // app loader
ClassLoader core = String.class.getClassLoader();        // null = bootstrap`,
  },
  {
    id: 'phases', label: 'Load, link, initialise',
    intro: 'The first call to FeeCalculator.rateFor() triggers every phase before the method can run.',
    nodes: [
      { id: 'load', label: 'loading', sub: 'bytes to Class object' },
      { id: 'verify', label: 'verification', sub: 'bytecode is safe' },
      { id: 'prepare', label: 'preparation', sub: 'statics set to defaults' },
      { id: 'init', label: 'initialisation', sub: 'static blocks run' },
      PARENT,
    ],
    steps: [
      { node: 'parent', text: 'Delegation decides which loader defines the class.' },
      { node: 'load', text: 'Loading reads the bytes and creates the Class object.' },
      { node: 'verify', text: 'Linking starts: the verifier checks the bytecode is type-safe.' },
      { node: 'prepare', text: 'Static fields get default values (0, null). Symbolic references are resolved, often lazily.' },
      { node: 'init', text: 'On first active use (new, static method call, non-constant static field), static initialisers run once, under a lock.', kind: 'ok' },
    ],
    outcome: { text: 'Initialised once, on first use', ok: true, facts: [['Phases', 'load, link, init'], ['Thread-safe', 'JVM locks class init']] },
    code: `class FeeCalculator {
    static final Map<String, BigDecimal> RATES = loadRates();   // runs at initialisation
    static BigDecimal rateFor(String type) { return RATES.get(type); }
}`,
  },
  {
    id: 'initfail', label: 'A static initialiser throws',
    intro: 'FeeCalculator reads a config file in a static block. In one environment the file is missing.',
    nodes: [
      { id: 'first', label: 'first call', sub: 'static block throws' },
      { id: 'eiie', label: 'ExceptionInInitializerError', sub: 'real cause inside' },
      { id: 'second', label: 'later calls', sub: 'class marked failed' },
      { id: 'ncdfe', label: 'NoClassDefFoundError', sub: 'Could not initialize class' },
      PARENT,
    ],
    steps: [
      { node: 'parent', text: 'The class loads and links fine.' },
      { node: 'first', text: 'Initialisation runs the static block, which throws because the file is missing.' },
      { node: 'eiie', text: 'The first caller gets ExceptionInInitializerError wrapping the real exception.', kind: 'bad' },
      { node: 'second', text: 'The JVM marks the class as failed and will not retry.' },
      { node: 'ncdfe', text: 'Every later caller gets NoClassDefFoundError "Could not initialize class". Search the logs for the first error.', kind: 'bad' },
    ],
    outcome: { text: 'First error hidden by later ones', ok: false, facts: [['First', 'ExceptionInInitializerError'], ['Then', 'NoClassDefFoundError']] },
    code: `// avoid I/O in static initialisers; make it a Spring bean that fails startup clearly
@Bean FeeRates feeRates(@Value("classpath:fees.json") Resource file) { ... }`,
  },
  {
    id: 'conflict', label: 'Two versions of one library',
    intro: 'After a dependency upgrade, a call fails with NoSuchMethodError, although the code compiled.',
    nodes: [
      { id: 'compile', label: 'compiled against', sub: 'jackson 2.x new API' },
      { id: 'tree', label: 'dependency tree', sub: 'older version wins' },
      { id: 'runtime', label: 'loaded at runtime', sub: 'old class' },
      { id: 'nsme', label: 'NoSuchMethodError', sub: 'method missing' },
      PARENT,
    ],
    steps: [
      { node: 'compile', text: 'Our library was compiled against a newer version that has the method.' },
      { node: 'tree', text: 'Maven or Gradle resolved an older version from another dependency.' },
      { node: 'parent', text: 'Only one copy of a class name per loader is used: the first one found on the classpath.' },
      { node: 'runtime', text: 'The old class is loaded.' },
      { node: 'nsme', text: 'The call links to a method that does not exist. Fix the versions with the Boot BOM or a dependency constraint.', kind: 'bad' },
    ],
    outcome: { text: 'Old class wins at runtime', ok: false, facts: [['Check', 'mvn dependency:tree'], ['Fix', 'align versions with the BOM']] },
    code: `./mvnw dependency:tree -Dincludes=com.fasterxml.jackson.core
./gradlew dependencyInsight --dependency jackson-databind`,
  },
  {
    id: 'leak', label: 'A class loader that cannot die',
    intro: 'A plugin module is reloaded several times a day with a new class loader. Metaspace grows after each reload.',
    nodes: [
      { id: 'reload', label: 'new loader', sub: 'loads plugin classes' },
      { id: 'ref', label: 'static reference', sub: 'in a shared registry' },
      { id: 'pinned', label: 'old loader pinned', sub: 'all its classes kept' },
      { id: 'oom', label: 'Metaspace OOM', sub: 'after many reloads' },
      PARENT,
    ],
    steps: [
      { node: 'reload', text: 'Each reload creates a new class loader and loads the plugin classes again.' },
      { node: 'ref', text: 'The plugin registers a listener in a registry owned by the parent loader and never removes it.' },
      { node: 'parent', text: 'The long-lived parent now references an object whose class came from the old loader.' },
      { node: 'pinned', text: 'One object keeps its class, which keeps its loader, which keeps every class it loaded.', kind: 'bad' },
      { node: 'oom', text: 'Metaspace is only freed when a loader becomes unreachable, so it fills up.', kind: 'bad' },
    ],
    outcome: { text: 'Old loaders leak metaspace', ok: false, facts: [['Chain', 'object, class, loader'], ['Find', 'heap dump, path to GC root']] },
    code: `jcmd <pid> VM.classloader_stats
jcmd <pid> VM.metaspace`,
  },
  {
    id: 'fatjar', label: 'Spring Boot\'s executable JAR',
    intro: 'java -jar payments.jar starts a Spring Boot app whose dependencies are JARs inside the JAR.',
    nodes: [
      { id: 'launcher', label: 'JarLauncher', sub: 'Main-Class in manifest' },
      { id: 'nested', label: 'BOOT-INF/lib/*.jar', sub: 'nested JARs' },
      { id: 'loader', label: 'LaunchedClassLoader', sub: 'reads nested JARs' },
      { id: 'main', label: 'your main()', sub: 'Start-Class' },
      PARENT,
    ],
    steps: [
      { node: 'launcher', text: 'The standard Java launcher cannot read JARs inside JARs, so the manifest starts Boot\'s launcher.' },
      { node: 'loader', text: 'It creates a class loader that reads BOOT-INF/classes and each nested JAR.' },
      { node: 'nested', text: 'Dependencies are read in place, without unpacking.' },
      { node: 'parent', text: 'JDK classes still come from the parent loaders as usual.' },
      { node: 'main', text: 'Finally it calls your application\'s main method, named Start-Class in the manifest.', kind: 'ok' },
    ],
    outcome: { text: 'Nested JARs loaded by Boot', ok: true, facts: [['Entry', 'JarLauncher'], ['Faster start', 'extract layers, CDS / AOT cache']] },
    code: `java -Djarmode=tools -jar payments.jar extract   # unpacked layout for faster startup and Docker layers`,
  },
];

export const lesson = {
  prefix: 'jn',
  description: 'Java class loading in Java 25: bootstrap, platform and application class loaders, parent delegation, loading, linking and initialisation, ExceptionInInitializerError vs NoClassDefFoundError, NoSuchMethodError from version conflicts, class loader leaks and Spring Boot\'s nested JAR launcher.',
  versions: ['Java 25', 'Spring Boot 4.x'],
  basics: {
    what: [
      'A class loader turns .class bytes into a Class object the JVM can use. Classes are loaded lazily, the first time they are needed.',
      'A class is identified by its name plus the loader that defined it, so the same name from two loaders gives two different classes.',
    ],
    how: [
      'The built-in loaders form a chain: bootstrap (core JDK), platform (other JDK modules), and application (your classpath).',
      'A loader asks its parent first and only loads the class itself if the parent cannot. This keeps core classes trusted.',
      'Each class goes through loading, linking (verification, preparation, resolution) and initialisation, where static initialisers run once.',
      'A failing static initialiser gives ExceptionInInitializerError the first time and NoClassDefFoundError afterwards.',
      'Spring Boot\'s executable JAR uses its own launcher and loader to read the nested dependency JARs.',
    ],
    terms: [
      ['Bootstrap loader', 'Loads java.base; shown as null.'],
      ['Parent delegation', 'Ask the parent before loading yourself.'],
      ['Linking', 'Verify, prepare statics, resolve references.'],
      ['Initialisation', 'Run static initialisers on first active use.'],
      ['NoSuchMethodError', 'Code linked against a method the loaded class lacks.'],
      ['Class loader leak', 'An old loader kept alive by one reference.'],
    ],
    example: {
      title: 'Smallest example',
      code: `public class Loaders {
    public static void main(String[] args) {
        System.out.println(Loaders.class.getClassLoader());              // app
        System.out.println(java.sql.Connection.class.getClassLoader());  // platform
        System.out.println(String.class.getClassLoader());               // null (bootstrap)
    }
}
// java -verbose:class Loaders   prints every class as it is loaded`,
    },
    readMore: [
      { title: 'JVM Specification, Chapter 5', url: 'https://docs.oracle.com/javase/specs/jvms/se25/html/jvms-5.html', note: 'Loading, linking and initialising' },
      { title: 'The jcmd command', url: 'https://docs.oracle.com/en/java/javase/25/docs/specs/man/jcmd.html', note: 'Oracle: VM.classloader_stats, VM.metaspace' },
      { title: 'The java command', url: 'https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html', note: 'Oracle: -verbose:class and class path options' },
    ],
  },
  sayIt: 'Classes are loaded lazily by a chain of loaders: bootstrap for java.base, platform for other JDK modules, and the application loader for our code. Each loader delegates to its parent first, so an application cannot replace core classes. A class is then linked, which means verified, statics prepared and references resolved, and initialised on first active use, when static initialisers run exactly once under a JVM lock. If a static initialiser throws, the first caller sees ExceptionInInitializerError and everyone after sees NoClassDefFoundError, so I look for the first error. NoSuchMethodError at runtime usually means two versions of a library and the old one won, which I fix by aligning versions. And because a class keeps its loader alive, one stray reference can leak a whole loader and fill metaspace.',
  demoTitle: 'Follow the class',
  demoIntro: 'Pick a scenario and step through which loader finds the class and what can go wrong.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Class loading scenarios'),
  code: [
    {
      label: 'Static initialisation',
      note: 'Heavy or failing work in a static block hides the real error.',
      bad: { title: 'I/O in a static block', code: `class Fees {
    static final Properties P = new Properties();
    static {
        try (var in = new FileInputStream("/etc/fees.properties")) { P.load(in); }
        catch (IOException e) { throw new UncheckedIOException(e); }   // becomes ExceptionInInitializerError
    }
}` },
      good: { title: 'A bean that fails startup', code: `@ConfigurationProperties("fees")
record FeeProperties(Map<String, BigDecimal> rates) {}   // missing config fails at startup with a clear message` },
    },
    {
      label: 'Lazy holder idiom',
      note: 'Class initialisation is thread-safe, which gives a free lazy singleton.',
      code: `final class RateTable {
    private RateTable() {}
    private static final class Holder { static final RateTable INSTANCE = new RateTable(); }
    static RateTable get() { return Holder.INSTANCE; }   // Holder initialised on first call only
}`,
    },
    {
      label: 'Which error means what',
      lang: 'text',
      code: `ClassNotFoundException        loading by name (Class.forName) found nothing
NoClassDefFoundError          class was there at compile time, missing or failed now
ExceptionInInitializerError   static initialiser threw (first time)
NoSuchMethodError             wrong library version at runtime
ClassCastException A to A     same name, two different loaders`,
    },
  ],
  misconceptions: [
    { wrong: 'All classes are loaded at startup.', right: 'They are loaded on demand. Static initialisers run on first active use.' },
    { wrong: 'Two classes with the same name are the same class.', right: 'Identity is name plus defining loader, which is why "cannot cast A to A" can happen.' },
    { wrong: 'NoClassDefFoundError means the JAR is missing.', right: 'Often the class is present but its static initialiser failed earlier.' },
    { wrong: 'Classes are never unloaded.', right: 'They are unloaded together with their class loader when it becomes unreachable. Classes from the built-in loaders stay.' },
  ],
  followUps: [
    { q: 'Why do frameworks like Tomcat break parent-first delegation?', a: 'A web app loader looks in the app first so each app can use its own library versions, while still delegating java.* classes.' },
    { q: 'What is the thread context class loader?', a: 'A loader attached to each thread that framework code uses to load application classes it cannot see from its own loader, for example in ServiceLoader.' },
    { q: 'How does CDS speed up startup?', a: 'Class Data Sharing stores pre-parsed class metadata in an archive that is mapped at startup instead of loading and verifying each class again.' },
    { q: 'How do modules (JPMS) change loading?', a: 'Each module declares what it exports and requires. Loaders still delegate, but access between packages is checked against the module graph.' },
  ],
  quiz: [
    {
      q: 'Your JAR contains a class named java.lang.String. Which one does the JVM use?',
      options: ['Yours, because the application loader runs first', 'The JDK one, because the loader asks its parent first', 'Whichever was compiled last', 'It fails to start'],
      answer: 1,
      explain: 'Parent delegation means the bootstrap loader answers for java.* classes. The JDK also forbids defining classes in java.* packages from the classpath.',
    },
    {
      q: 'When do a class\'s static initialisers run?',
      options: ['At JVM startup', 'When the JAR is opened', 'At compile time', 'On first active use, such as new or a static method call'],
      answer: 3,
      explain: 'Initialisation is lazy and happens once.',
    },
    {
      q: 'The first call fails with ExceptionInInitializerError. What do later calls get?',
      options: ['NoClassDefFoundError: Could not initialize class', 'The same ExceptionInInitializerError', 'They succeed', 'ClassNotFoundException'],
      answer: 0,
      explain: 'The class is marked as failed. Look for the first error in the logs.',
    },
    {
      q: 'Code compiled fine but fails at runtime with NoSuchMethodError. Most likely cause?',
      options: ['A JIT bug', 'Metaspace is full', 'An older version of a dependency was loaded at runtime', 'Missing -Xss'],
      answer: 2,
      explain: 'Check the dependency tree and align versions.',
    },
    {
      q: 'Why can one object keep megabytes of metaspace alive?',
      options: ['Objects store their bytecode', 'The object references its class, which references its loader and every class that loader defined', 'Metaspace is never freed', 'Static fields are copied into each object'],
      answer: 1,
      explain: 'This is how class loader leaks happen.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
