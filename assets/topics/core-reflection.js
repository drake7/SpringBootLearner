// Java core: annotations and reflection. The demo follows how frameworks read code at run time:
// annotation retention, how Spring finds annotated beans, meta-annotations, strong encapsulation
// of JDK internals, reflection cost, and reading records.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const META = { id: 'meta', lane: 'side', label: 'Class metadata', sub: 'what reflection can see' };

const SCENARIOS = [
  {
    id: 'retention', label: 'Annotation not visible',
    intro: 'A team writes @interface Audited {} and an aspect that checks method.isAnnotationPresent(Audited.class). It never finds the annotation.',
    nodes: [
      { id: 'declare', label: '@interface Audited', sub: 'no @Retention' },
      { id: 'compile', label: 'stored in class file', sub: 'retention CLASS' },
      { id: 'runtime', label: 'not loaded at run time' },
      { id: 'fix', label: '@Retention(RUNTIME)', sub: '+ @Target' },
      META,
    ],
    steps: [
      { node: 'declare', text: 'Without @Retention, an annotation gets the default retention policy, CLASS.' },
      { node: 'compile', text: 'CLASS means the compiler writes it into the class file, but the JVM does not have to expose it.' },
      { node: 'meta', text: 'Reflection only sees annotations with RUNTIME retention.', kind: 'warn' },
      { node: 'runtime', text: 'isAnnotationPresent returns false, so the aspect does nothing, silently.', kind: 'bad' },
      { node: 'fix', text: 'Declare @Retention(RetentionPolicy.RUNTIME) and a @Target such as METHOD so misuse is a compile error.', kind: 'ok' },
    ],
    outcome: { text: 'Annotation ignored at run time', ok: false, facts: [['Default retention', 'CLASS'], ['For reflection', 'RUNTIME']] },
    code: `@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.METHOD)
public @interface Audited {
    String action();
}`,
  },
  {
    id: 'scan', label: 'How Spring finds beans',
    intro: 'A class is annotated @Service in a package below the @SpringBootApplication class. Nobody registers it by hand.',
    nodes: [
      { id: 'scan', label: 'component scan', sub: 'package and below' },
      { id: 'read', label: 'reads class metadata', sub: 'finds @Component' },
      { id: 'define', label: 'bean definition', sub: 'constructor chosen' },
      { id: 'create', label: 'instance created', sub: 'dependencies injected' },
      META,
    ],
    steps: [
      { node: 'scan', text: 'At startup Spring scans the application\'s package and sub-packages for class files.' },
      { node: 'read', text: 'It reads annotation metadata, for most classes without loading them, to find @Component and annotations built on it.' },
      { node: 'meta', text: '@Service is itself annotated with @Component, a meta-annotation, so Spring treats it as a component.', kind: 'tx' },
      { node: 'define', text: 'A bean definition records the class and how to build it, using reflection to find the constructor.' },
      { node: 'create', text: 'The constructor is invoked reflectively with the required beans. Annotations are just data until a framework reads them.', kind: 'ok' },
    ],
    outcome: { text: 'Annotations as data read by Spring', ok: true, facts: [['@Service', 'meta-annotated with @Component'], ['Found by', 'component scanning']] },
    code: `@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
@Component                                // meta-annotation
public @interface Service { ... }`,
  },
  {
    id: 'composed', label: 'Your own composed annotation',
    intro: 'Every REST controller repeats @RestController and @RequestMapping("/api/v1"). The team wants one annotation.',
    nodes: [
      { id: 'repeat', label: 'same annotations everywhere' },
      { id: 'compose', label: '@ApiController', sub: 'meta-annotated' },
      { id: 'alias', label: '@AliasFor', sub: 'expose attributes' },
      { id: 'works', label: 'Spring merges them' },
      META,
    ],
    steps: [
      { node: 'repeat', text: 'Repeated annotation combinations are easy to get slightly wrong.' },
      { node: 'compose', text: 'A new annotation carries @RestController and @RequestMapping as meta-annotations.' },
      { node: 'alias', text: '@AliasFor lets an attribute of your annotation set an attribute of a meta-annotation, such as the path.' },
      { node: 'meta', text: 'Spring\'s merged annotation support walks meta-annotations, so it sees the combination.', kind: 'ok' },
      { node: 'works', text: 'Plain Java reflection does not do this merging; it is a Spring feature.', kind: 'tx' },
    ],
    outcome: { text: 'One annotation, merged by Spring', ok: true, facts: [['Mechanism', 'meta-annotations'], ['Attributes', '@AliasFor']] },
    code: `@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
@RestController
@RequestMapping
public @interface ApiController {
    @AliasFor(annotation = RequestMapping.class, attribute = "path")
    String[] value() default {};
}

@ApiController("/api/v1/orders")
class OrderController { ... }`,
  },
  {
    id: 'encapsulation', label: 'Reflecting into the JDK',
    intro: 'An old library calls setAccessible(true) on a private field of java.util.ArrayList. After moving to Java 25 it fails at startup.',
    nodes: [
      { id: 'call', label: 'field.setAccessible(true)', sub: 'java.base private field' },
      { id: 'modules', label: 'java.base does not open it', sub: 'strong encapsulation' },
      { id: 'error', label: 'InaccessibleObjectException' },
      { id: 'fix', label: 'upgrade the library', sub: '--add-opens as a stopgap' },
      META,
    ],
    steps: [
      { node: 'call', text: 'Reflection can normally bypass private access with setAccessible(true).' },
      { node: 'modules', text: 'The module system lets the JDK decide which packages are open for deep reflection. java.util is not.', kind: 'warn' },
      { node: 'meta', text: 'Since JDK 17 internals are strongly encapsulated, with no global switch to turn it off.' },
      { node: 'error', text: 'setAccessible throws InaccessibleObjectException.', kind: 'bad' },
      { node: 'fix', text: 'Upgrade to a version that uses public APIs. As a temporary measure, --add-opens java.base/java.util=ALL-UNNAMED opens that package.', kind: 'ok' },
    ],
    outcome: { text: 'JDK internals closed to reflection', ok: false, facts: [['Since', 'JDK 17, strong encapsulation'], ['Stopgap', '--add-opens']] },
    code: `java --add-opens java.base/java.util=ALL-UNNAMED -jar app.jar   # temporary only`,
  },
  {
    id: 'cost', label: 'Reflection in a hot path',
    intro: 'A mapper copies 40 fields per object by looking up each Method with getMethod("get" + name) for every object, a million objects per minute.',
    nodes: [
      { id: 'lookup', label: 'getMethod per call', sub: 'search + security checks' },
      { id: 'slow', label: 'CPU spent on lookups' },
      { id: 'cache', label: 'look up once, cache', sub: 'Method or MethodHandle' },
      { id: 'gen', label: 'or generate code', sub: 'compile time mapping' },
      META,
    ],
    steps: [
      { node: 'lookup', text: 'Finding a method by name searches the class metadata and creates a new Method object each time.' },
      { node: 'slow', text: 'Repeated a million times, the lookups dominate the profile.', kind: 'bad' },
      { node: 'meta', text: 'Invoking a cached Method is much cheaper; since JDK 18 core reflection is built on method handles, which the JIT optimises well.' },
      { node: 'cache', text: 'Look up once per class and keep the Method or MethodHandle in a map.', kind: 'ok' },
      { node: 'gen', text: 'Mapping libraries that generate plain code at compile time avoid reflection entirely and catch mismatches early.', kind: 'tx' },
    ],
    outcome: { text: 'Lookups dominate the cost', ok: false, facts: [['Expensive', 'repeated lookups'], ['Cheaper', 'cached handles or generated code']] },
    code: `private static final MethodHandle GET_TOTAL;
static {
    try {
        GET_TOTAL = MethodHandles.lookup().findVirtual(Order.class, "total", MethodType.methodType(BigDecimal.class));
    } catch (ReflectiveOperationException e) { throw new ExceptionInInitializerError(e); }
}`,
  },
  {
    id: 'records', label: 'Reading a record',
    intro: 'A small CSV writer wants to print any record\'s components in declaration order, with names.',
    nodes: [
      { id: 'check', label: 'type.isRecord()' },
      { id: 'components', label: 'getRecordComponents()', sub: 'ordered' },
      { id: 'accessor', label: 'component.getAccessor()', sub: 'invoke for value' },
      { id: 'csv', label: 'name=value columns' },
      META,
    ],
    steps: [
      { node: 'check', text: 'Class.isRecord tells you the class is a record.' },
      { node: 'components', text: 'getRecordComponents returns the components in declaration order, with names and generic types.' },
      { node: 'meta', text: 'This is reliable metadata, unlike guessing getters from method names.', kind: 'ok' },
      { node: 'accessor', text: 'Each component has an accessor Method you can invoke to read the value.' },
      { node: 'csv', text: 'Jackson and other libraries use the same API to support records without extra configuration.', kind: 'tx' },
    ],
    outcome: { text: 'Records describe themselves', ok: true, facts: [['API', 'getRecordComponents()'], ['Order', 'declaration order']] },
    code: `static String toCsv(Record r) throws ReflectiveOperationException {
    StringJoiner row = new StringJoiner(",");
    for (RecordComponent c : r.getClass().getRecordComponents())
        row.add(String.valueOf(c.getAccessor().invoke(r)));
    return row.toString();
}`,
  },
];

export const lesson = {
  prefix: 'ar',
  description: 'Java annotations and reflection explained: retention policies, how Spring scans and reads annotations, meta-annotations and @AliasFor, strong encapsulation and --add-opens, reflection performance with MethodHandles, and reading records reflectively.',
  versions: ['Java 25', 'Spring Boot 4.x'],
  basics: {
    what: [
      'Annotations are metadata attached to code, like @Override or @Transactional. On their own they do nothing; a compiler, tool or framework must read them.',
      'Reflection is the API for inspecting and using classes, methods, fields and annotations at run time. Frameworks like Spring, Hibernate and Jackson rely on it.',
    ],
    how: [
      'An annotation\'s @Retention decides where it exists: SOURCE (compiler only), CLASS (class file, the default) or RUNTIME (visible through reflection).',
      '@Target limits where it may be placed, such as TYPE, METHOD or FIELD.',
      'Reflection starts from a Class object: getDeclaredMethods, getDeclaredFields, getAnnotation, getRecordComponents and so on.',
      'Private members can be accessed with setAccessible(true) in your own code, but the module system blocks deep reflection into JDK internals.',
      'Lookups are relatively costly; cache Method or MethodHandle objects instead of looking them up repeatedly.',
    ],
    terms: [
      ['Annotation', 'Metadata on a declaration, written @Name.'],
      ['Retention', 'How long an annotation is kept: SOURCE, CLASS or RUNTIME.'],
      ['Meta-annotation', 'An annotation placed on another annotation, like @Component on @Service.'],
      ['Reflection', 'Inspecting and invoking code at run time through Class, Method and Field.'],
      ['MethodHandle', 'A typed, directly executable reference to a method, optimised by the JIT.'],
      ['Strong encapsulation', 'JDK internals closed to reflection unless explicitly opened.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.METHOD)
@interface Timed {}

class Jobs {
    @Timed void nightly() { ... }
}

for (Method m : Jobs.class.getDeclaredMethods())
    if (m.isAnnotationPresent(Timed.class)) System.out.println("timed: " + m.getName());`,
    },
    readMore: [
      { title: 'Annotations', url: 'https://docs.oracle.com/javase/tutorial/java/annotations/index.html', note: 'The Java Tutorials: declaring and using annotations' },
      { title: 'java.lang.reflect', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/reflect/package-summary.html', note: 'Java 25 API: the reflection package' },
      { title: 'JEP 403', url: 'https://openjdk.org/jeps/403', note: 'OpenJDK: strongly encapsulate JDK internals' },
      { title: 'Classpath scanning', url: 'https://docs.spring.io/spring-framework/reference/core/beans/classpath-scanning.html', note: 'Spring Framework reference: stereotypes, meta-annotations, composed annotations' },
    ],
  },
  sayIt: 'Annotations are metadata; they only matter when something reads them. For a framework to see one at run time it needs RUNTIME retention, because the default is CLASS, and a @Target to prevent misuse. Spring scans packages, reads annotation metadata, and treats annotations like @Service as components because they are meta-annotated with @Component; I can build composed annotations the same way with @AliasFor. Reflection lets frameworks find constructors, fields and methods and invoke them, but it has limits: since JDK 17 JDK internals are strongly encapsulated, so old libraries may need --add-opens until upgraded. It also has costs, so in hot paths I cache Method or MethodHandle objects, or use code generation. For records, getRecordComponents gives reliable, ordered metadata.',
  demoTitle: 'Follow the metadata',
  demoIntro: 'Pick a scenario and step through how annotations and reflection are used, and where they fail.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Annotations and reflection scenarios'),
  code: [
    {
      label: 'Declare',
      note: 'Retention and target first.',
      bad: { title: 'Invisible at run time', code: `public @interface FeatureFlag {
    String value();
}` },
      good: { title: 'Visible and restricted', code: `@Retention(RetentionPolicy.RUNTIME)
@Target({ElementType.TYPE, ElementType.METHOD})
@Documented
public @interface FeatureFlag {
    String value();
    boolean defaultOn() default false;
}` },
    },
    {
      label: 'Read in Spring',
      note: 'Use Spring\'s utilities, which understand proxies and meta-annotations.',
      code: `// finds the annotation on the method, on interfaces it implements, and through meta-annotations
FeatureFlag flag = AnnotatedElementUtils.findMergedAnnotation(method, FeatureFlag.class);

// the real class behind a Spring proxy
Class<?> target = AopUtils.getTargetClass(bean);`,
    },
    {
      label: 'Retention',
      lang: 'text',
      code: `SOURCE    compiler and annotation processors only     @Override, @SuppressWarnings
CLASS     in the class file, not via reflection        default; bytecode tools
RUNTIME   available through reflection                 @Transactional, @Entity, @JsonProperty`,
    },
  ],
  misconceptions: [
    { wrong: 'Annotations change what code does by themselves.', right: 'They are inert metadata. A processor or framework must read them and act.' },
    { wrong: 'Every annotation is visible through reflection.', right: 'Only RUNTIME retention. The default, CLASS, is not visible.' },
    { wrong: 'setAccessible(true) can open anything.', right: 'Since JDK 17 it cannot reach into JDK internals unless the package is opened with --add-opens.' },
    { wrong: 'Reflection is too slow to use.', right: 'Repeated lookups are slow; invoking cached handles is fast enough for frameworks. Avoid lookups in hot loops.' },
    { wrong: 'getMethods() and getDeclaredMethods() return the same thing.', right: 'getMethods returns public methods including inherited ones; getDeclaredMethods returns all methods declared in that class only.' },
  ],
  followUps: [
    { q: 'What is an annotation processor?', a: 'A compiler plug-in that reads SOURCE or CLASS annotations during compilation and can generate code or report errors, as Lombok-style tools, MapStruct and Spring\'s configuration metadata processor do.' },
    { q: 'How does Spring AOT relate to reflection?', a: 'For native images, Spring computes bean definitions at build time and records reflection hints, because GraalVM needs to know in advance which classes are accessed reflectively.' },
    { q: 'Why might @Transactional on a private method be ignored?', a: 'Spring applies it through a proxy that can only intercept calls that go through the proxy; private methods and calls from inside the same class bypass it.' },
    { q: 'What is the difference between Class.forName and ClassLoader.loadClass?', a: 'Class.forName initialises the class by default, running static initialisers; loadClass only loads it.' },
    { q: 'How do you read generic type information reflectively?', a: 'Through getGenericType, getGenericReturnType or getGenericSuperclass, which return ParameterizedType for declarations like List<Order>.' },
  ],
  quiz: [
    {
      q: 'What is the default retention of a custom annotation with no @Retention?',
      options: ['RUNTIME', 'CLASS', 'SOURCE', 'There is no default'],
      answer: 1,
      explain: 'CLASS: stored in the class file but not available through reflection.',
    },
    {
      q: 'Why does Spring treat a class annotated with @Service as a bean?',
      options: ['@Service extends @Component', 'Spring scans for every annotation', 'The compiler registers it', '@Service is meta-annotated with @Component'],
      answer: 3,
      explain: 'Annotations cannot extend each other; Spring follows meta-annotations.',
    },
    {
      q: 'An old library fails on Java 25 with InaccessibleObjectException. What is the cause?',
      options: ['Deep reflection into a JDK package that is not opened', 'A missing annotation', 'A ClassCastException in disguise', 'Too many threads'],
      answer: 0,
      explain: 'JDK internals are strongly encapsulated; --add-opens is a temporary workaround.',
    },
    {
      q: 'Which practice reduces reflection overhead in a hot path?',
      options: ['Calling setAccessible on every call', 'Using getMethods instead of getDeclaredMethods', 'Caching Method or MethodHandle objects', 'Catching exceptions'],
      answer: 2,
      explain: 'Lookups are the expensive part; reuse the result.',
    },
    {
      q: 'Which API returns a record\'s components in declaration order?',
      options: ['getDeclaredFields()', 'getRecordComponents()', 'getMethods()', 'getConstructors()'],
      answer: 1,
      explain: 'Field order from getDeclaredFields is not guaranteed; record components are.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
