// Concurrency: the thread lifecycle. The demo follows a thread through its Thread.State values and
// shows the classic mistakes: run() instead of start(), BLOCKED versus WAITING, swallowed interrupts,
// and daemon threads that die with the JVM.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const STATE = { id: 'state', lane: 'side', label: 'Thread.State', sub: 'what getState() returns' };

const SCENARIOS = [
  {
    id: 'states', label: 'From NEW to TERMINATED',
    intro: 'A worker thread is created, started, sleeps for 100 ms, does some work and finishes. The main thread checks its state at each point.',
    nodes: [
      { id: 'new', label: 'new Thread(task)', sub: 'NEW' },
      { id: 'start', label: 'start()', sub: 'RUNNABLE' },
      { id: 'sleep', label: 'Thread.sleep(100)', sub: 'TIMED_WAITING' },
      { id: 'work', label: 'back to work', sub: 'RUNNABLE' },
      { id: 'done', label: 'run() returns', sub: 'TERMINATED' },
      STATE,
    ],
    steps: [
      { node: 'new', text: 'Creating a Thread object does not create an OS thread yet. The state is NEW.' },
      { node: 'start', text: 'start() creates the real thread, which will call run(). The state is RUNNABLE, which covers both running and ready to run.', kind: 'ok' },
      { node: 'sleep', text: 'While sleeping with a timeout, the state is TIMED_WAITING. The thread uses no CPU.' },
      { node: 'work', text: 'When the time is up, the thread is RUNNABLE again and the scheduler gives it a core.' },
      { node: 'done', text: 'When run() returns or throws, the thread is TERMINATED. It can never be started again.', kind: 'ok' },
      { node: 'state', text: 'There are six states: NEW, RUNNABLE, BLOCKED, WAITING, TIMED_WAITING and TERMINATED. Thread dumps show them.', kind: 'tx' },
    ],
    outcome: { text: 'Thread finished: TERMINATED', ok: true, facts: [['States', '6 in Thread.State'], ['Restart', 'not possible after TERMINATED']] },
    code: `Thread t = new Thread(() -> {
    try { Thread.sleep(100); } catch (InterruptedException e) { return; }
    compute();
});
System.out.println(t.getState());   // NEW
t.start();
Thread.sleep(10);
System.out.println(t.getState());   // TIMED_WAITING (sleeping)
t.join();
System.out.println(t.getState());   // TERMINATED`,
  },
  {
    id: 'run', label: 'run() instead of start()',
    intro: 'A developer wants to send an email in the background and writes new Thread(task).run().',
    nodes: [
      { id: 'create', label: 'new Thread(task)', sub: 'NEW' },
      { id: 'call', label: '.run()', sub: 'a normal method call' },
      { id: 'caller', label: 'runs on the caller', sub: 'request thread blocked' },
      { id: 'never', label: 'thread never started', sub: 'still NEW' },
      STATE,
    ],
    steps: [
      { node: 'create', text: 'The Thread object is created as before.' },
      { node: 'call', text: 'run() is just the method that holds the task. Calling it directly runs it like any other method.', kind: 'warn' },
      { node: 'caller', text: 'The email is sent on the request thread, which waits for it. Nothing happens in the background.', kind: 'bad' },
      { node: 'never', text: 'The Thread object was never started and is still NEW.', kind: 'bad' },
      { node: 'state', text: 'Only start() creates a new thread. In real code, hand tasks to an ExecutorService instead of creating threads by hand.', kind: 'tx' },
    ],
    outcome: { text: 'Ran on the caller, no new thread', ok: false, facts: [['start()', 'new thread calls run()'], ['run()', 'plain method call']] },
    code: `new Thread(() -> mailer.send(msg)).run();     // runs here, now
new Thread(() -> mailer.send(msg)).start();   // runs on a new thread

// better: a managed executor
executor.submit(() -> mailer.send(msg));`,
  },
  {
    id: 'blocked', label: 'BLOCKED on a monitor',
    intro: 'Two threads call a synchronized method on the same object. T1 enters first and takes 2 s.',
    nodes: [
      { id: 't1', label: 'T1 enters', sub: 'holds the monitor' },
      { id: 't2', label: 'T2 tries to enter', sub: 'monitor taken' },
      { id: 'wait', label: 'T2 BLOCKED', sub: 'waiting for the lock' },
      { id: 'go', label: 'T1 exits, T2 enters', sub: 'RUNNABLE' },
      STATE,
    ],
    steps: [
      { node: 't1', text: 'T1 acquires the object\'s monitor and runs the method.', kind: 'ok' },
      { node: 't2', text: 'T2 calls the same synchronized method on the same object.' },
      { node: 'wait', text: 'T2 cannot enter and is BLOCKED. It cannot be interrupted out of this wait and has no timeout.', kind: 'warn' },
      { node: 'go', text: 'When T1 leaves the method, the monitor is released and T2 acquires it.', kind: 'ok' },
      { node: 'state', text: 'BLOCKED only means waiting to enter a synchronized block. Waiting on a ReentrantLock shows as WAITING instead.', kind: 'tx' },
    ],
    outcome: { text: 'T2 BLOCKED on the monitor', ok: true, facts: [['BLOCKED', 'waiting for a synchronized monitor'], ['Lock.lock()', 'shows as WAITING']] },
    code: `"T2" #31 BLOCKED (on object monitor)
    at com.acme.Inventory.reserve(Inventory.java:40)
    - waiting to lock <0x000000071a2b3c48> (a com.acme.Inventory)
"T1" #30 TIMED_WAITING (sleeping)
    - locked <0x000000071a2b3c48> (a com.acme.Inventory)`,
  },
  {
    id: 'waitnotify', label: 'wait() and notify()',
    intro: 'A consumer waits for a queue to become non-empty using wait() inside a synchronized block. A producer adds an item and calls notifyAll().',
    nodes: [
      { id: 'check', label: 'consumer: queue empty', sub: 'inside synchronized' },
      { id: 'wait', label: 'wait()', sub: 'WAITING, monitor released' },
      { id: 'produce', label: 'producer adds item', sub: 'notifyAll()' },
      { id: 'wake', label: 'consumer wakes', sub: 'reacquires, re-checks' },
      STATE,
    ],
    steps: [
      { node: 'check', text: 'The consumer holds the monitor and sees that the queue is empty.' },
      { node: 'wait', text: 'wait() releases the monitor and the thread becomes WAITING. sleep() would keep the monitor; wait() gives it up.', kind: 'warn' },
      { node: 'produce', text: 'Because the monitor is free, the producer can enter, add an item and call notifyAll().' },
      { node: 'wake', text: 'The consumer must reacquire the monitor before it continues, then checks the condition again in a loop, since wake-ups can be spurious or stale.', kind: 'ok' },
      { node: 'state', text: 'In new code, a BlockingQueue does all of this for you.', kind: 'tx' },
    ],
    outcome: { text: 'Consumer woke after notifyAll', ok: true, facts: [['wait()', 'releases the monitor'], ['Always', 'wait in a while loop']] },
    code: `synchronized (queue) {
    while (queue.isEmpty()) {       // while, not if
        queue.wait();
    }
    item = queue.remove();
}

// simpler and safer
BlockingQueue<Item> q = new ArrayBlockingQueue<>(100);
Item item = q.take();`,
  },
  {
    id: 'interrupt', label: 'Swallowed interrupt',
    intro: 'A polling worker sleeps 1 s between polls and catches InterruptedException with an empty block. On shutdown, the executor interrupts its threads.',
    nodes: [
      { id: 'loop', label: 'while (true) poll()', sub: 'sleep 1 s' },
      { id: 'intr', label: 'interrupt()', sub: 'during sleep' },
      { id: 'catch', label: 'catch: empty', sub: 'flag already cleared' },
      { id: 'forever', label: 'keeps looping', sub: 'shutdown hangs' },
      STATE,
    ],
    steps: [
      { node: 'loop', text: 'The worker polls and sleeps in an endless loop.' },
      { node: 'intr', text: 'shutdownNow() calls interrupt() on the thread. Interruption is a request to stop, not a kill.' },
      { node: 'catch', text: 'sleep() throws InterruptedException and clears the interrupted flag. The empty catch throws the request away.', kind: 'bad' },
      { node: 'forever', text: 'The loop carries on as if nothing happened. awaitTermination times out, and the application cannot stop cleanly.', kind: 'bad' },
      { node: 'state', text: 'Either stop (return or rethrow), or restore the flag with Thread.currentThread().interrupt() so callers can see it.', kind: 'tx' },
    ],
    outcome: { text: 'Interrupt lost, thread keeps running', ok: false, facts: [['sleep/wait/join', 'throw and clear the flag'], ['Fix', 'stop, or re-interrupt']] },
    code: `while (!Thread.currentThread().isInterrupted()) {
    poll();
    try {
        Thread.sleep(1000);
    } catch (InterruptedException e) {
        Thread.currentThread().interrupt();   // restore the flag
        return;                               // and stop
    }
}`,
  },
  {
    id: 'daemon', label: 'Daemon threads',
    intro: 'A batch program starts a background thread that writes a summary file and marks it as a daemon. main() finishes first.',
    nodes: [
      { id: 'main', label: 'main() returns' },
      { id: 'check', label: 'only daemons left?', sub: 'yes' },
      { id: 'exit', label: 'JVM exits', sub: 'daemon stopped mid-write' },
      { id: 'fix', label: 'join(), or non-daemon', sub: 'work completes' },
      STATE,
    ],
    steps: [
      { node: 'main', text: 'The main thread finishes its work and returns.' },
      { node: 'check', text: 'The JVM keeps running while at least one non-daemon thread is alive. Daemon threads do not count.', kind: 'warn' },
      { node: 'exit', text: 'Only the daemon is left, so the JVM exits. The daemon is stopped wherever it is; finally blocks do not run, and the file is half written.', kind: 'bad' },
      { node: 'fix', text: 'Use daemon threads only for helpers that may be abandoned. For real work, use a normal thread or wait for it with join().', kind: 'ok' },
      { node: 'state', text: 'Threads inherit daemon status from the thread that creates them. setDaemon must be called before start().', kind: 'tx' },
    ],
    outcome: { text: 'JVM exits, daemon work cut off', ok: false, facts: [['JVM stays up', 'while a non-daemon thread lives'], ['Virtual threads', 'always daemon']] },
    code: `Thread writer = new Thread(this::writeSummary);
writer.setDaemon(true);    // abandoned when main returns
writer.start();
// fix: writer.join();  or leave it non-daemon`,
  },
];

export const lesson = {
  prefix: 'tl',
  description: 'The Java thread lifecycle explained: the six Thread.State values, start() versus run(), BLOCKED versus WAITING, wait and notify, interruption and InterruptedException, join, and daemon threads.',
  versions: ['Java 25'],
  basics: {
    what: [
      'A thread is an independent path of execution inside a process. Threads share the heap, so they can work on the same objects, and each has its own stack.',
      'Every Java thread is in one of six states. Knowing them lets you read thread dumps, which are often the fastest way to see why a service is stuck.',
    ],
    how: [
      'new Thread(task) creates a NEW thread object. start() creates the OS thread, which calls run(); the thread is then RUNNABLE, whether it is running or waiting for a CPU.',
      'A thread trying to enter a synchronized block held by another is BLOCKED. A thread in wait(), join() or LockSupport.park() is WAITING, or TIMED_WAITING if a timeout was given, as with sleep(ms).',
      'interrupt() sets a flag on the target thread. Methods like sleep, wait and join notice it, throw InterruptedException and clear the flag. Code must stop or restore the flag.',
      'join() waits for another thread to finish. The JVM exits when only daemon threads remain.',
      'In application code, threads are rarely created by hand: executors and virtual threads manage them for you.',
    ],
    terms: [
      ['NEW', 'Created, not started.'],
      ['RUNNABLE', 'Running, or ready to run. Also shown during most blocking I/O.'],
      ['BLOCKED', 'Waiting to enter a synchronized block or method.'],
      ['WAITING / TIMED_WAITING', 'Waiting for another thread, without or with a timeout.'],
      ['TERMINATED', 'run() has finished. Cannot be restarted.'],
      ['Interrupt', 'A cooperative request to stop, signalled with a flag.'],
      ['Daemon thread', 'A background thread that does not keep the JVM alive.'],
    ],
    example: {
      title: 'Smallest example',
      code: `Thread worker = Thread.ofPlatform().name("worker").start(() -> {
    while (!Thread.currentThread().isInterrupted()) {
        try {
            doWork();
            Thread.sleep(500);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();   // keep the request visible
        }
    }
});

Thread.sleep(2000);
worker.interrupt();          // ask it to stop
worker.join();               // wait until it has
System.out.println(worker.getState());   // TERMINATED`,
    },
    readMore: [
      { title: 'Thread', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Thread.html', note: 'Java 25 API: start, join, interrupt, daemon threads' },
      { title: 'Thread.State', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Thread.State.html', note: 'Java 25 API: the six states and what causes each' },
    ],
  },
  sayIt: 'A Java thread is NEW until start() is called, which creates a real thread that runs run(); calling run() directly just runs it on the caller. While running or ready it is RUNNABLE. Waiting to enter a synchronized block is BLOCKED; waiting in wait, join or park is WAITING, or TIMED_WAITING with a timeout, like sleep. When run() ends it is TERMINATED and cannot be restarted. Stopping is cooperative: interrupt() sets a flag, blocking calls throw InterruptedException and clear it, so I either stop or restore the flag, never swallow it. And the JVM exits when only daemon threads are left, so real work never goes on a daemon thread.',
  demoTitle: 'Follow the thread',
  demoIntro: 'Pick a scenario and step through the states a thread moves through, and the mistakes that leave it stuck or lost.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Thread lifecycle scenarios'),
  code: [
    {
      label: 'Interrupts',
      note: 'An interrupt is a request. Pass it on or act on it.',
      bad: { title: 'Swallowed', code: `try {
    Thread.sleep(1000);
} catch (InterruptedException e) {
    // ignore
}` },
      good: { title: 'Restored or propagated', code: `try {
    Thread.sleep(1000);
} catch (InterruptedException e) {
    Thread.currentThread().interrupt();
    throw new CancellationException("interrupted");
}

// or simply declare it
void pollOnce() throws InterruptedException { Thread.sleep(1000); }` },
    },
    {
      label: 'Waiting',
      note: 'Always wait in a loop that re-checks the condition.',
      bad: { title: 'if around wait()', code: `synchronized (lock) {
    if (!ready) lock.wait();     // spurious or stale wake-up passes through
    use(data);
}` },
      good: { title: 'while around wait()', code: `synchronized (lock) {
    while (!ready) lock.wait();
    use(data);
}` },
    },
    {
      label: 'States',
      lang: 'text',
      code: `NEW ──start()──▶ RUNNABLE ──run() ends──▶ TERMINATED
                   │   ▲
   synchronized    │   │ monitor acquired
   (taken)         ▼   │
                  BLOCKED

                RUNNABLE ⇄ WAITING         wait(), join(), park()
                RUNNABLE ⇄ TIMED_WAITING   sleep(ms), wait(ms), join(ms)`,
    },
  ],
  misconceptions: [
    { wrong: 'run() starts a thread.', right: 'start() does. run() is a normal method call on the current thread.' },
    { wrong: 'RUNNABLE means the thread is using a CPU.', right: 'It means it is running or ready to run. A thread waiting in socket I/O also usually shows as RUNNABLE.' },
    { wrong: 'interrupt() stops a thread.', right: 'It sets a flag. The thread stops only if its code checks the flag or reacts to InterruptedException.' },
    { wrong: 'sleep() and wait() are the same.', right: 'wait() releases the monitor and must be called while holding it; sleep() keeps any monitors it holds.' },
    { wrong: 'A finished thread can be started again.', right: 'Calling start() twice throws IllegalThreadStateException. Create a new thread or, better, submit to an executor.' },
  ],
  followUps: [
    { q: 'What is the difference between BLOCKED and WAITING?', a: 'BLOCKED is waiting to acquire a monitor to enter synchronized code. WAITING is waiting for another thread to do something: notify, finish (join), or unpark, which is how java.util.concurrent locks wait.' },
    { q: 'How do you stop a thread safely?', a: 'Ask it to stop with interrupt() or a volatile flag, and make the thread check it at safe points and leave its work in a consistent state. Thread.stop() was removed because it could stop a thread anywhere, leaving data half updated.' },
    { q: 'Why should InterruptedException not be swallowed?', a: 'Because catching it clears the flag, so code higher up, such as an executor shutting down, can no longer see that the thread was asked to stop.' },
    { q: 'What happens to uncaught exceptions in a thread?', a: 'The thread terminates and the uncaught exception handler runs, which by default prints the stack trace. Other threads keep running. With an executor, the exception is stored in the Future and only appears when you call get().' },
    { q: 'How do virtual threads change the lifecycle?', a: 'They have the same states and API, but are cheap, always daemon threads, and are scheduled by the JVM onto a few carrier threads. Blocking a virtual thread usually unmounts it instead of tying up an OS thread.' },
  ],
  quiz: [
    {
      q: 'What does getState() return for a thread inside Thread.sleep(500)?',
      options: ['WAITING', 'TIMED_WAITING', 'BLOCKED', 'RUNNABLE'],
      answer: 1,
      explain: 'sleep with a time limit is a timed wait.',
    },
    {
      q: 'Thread T2 is trying to enter a synchronized method that T1 is running on the same object. What is T2\'s state?',
      options: ['WAITING', 'TIMED_WAITING', 'RUNNABLE', 'BLOCKED'],
      answer: 3,
      explain: 'BLOCKED means waiting to acquire a monitor for synchronized code.',
    },
    {
      q: 'What happens when you call run() on a new Thread instead of start()?',
      options: ['The task runs on the current thread and no new thread is created', 'A new thread is created', 'IllegalThreadStateException', 'Nothing runs'],
      answer: 0,
      explain: 'run() is an ordinary method. Only start() creates the new thread.',
    },
    {
      q: 'A thread catches InterruptedException from sleep() and does nothing. What is lost?',
      options: ['The thread\'s stack', 'The monitor it held', 'The interrupted flag, so callers cannot see the stop request', 'Nothing'],
      answer: 2,
      explain: 'Throwing InterruptedException clears the flag. Restore it with Thread.currentThread().interrupt() or stop.',
    },
    {
      q: 'main() returns while a daemon thread is still writing a file. What happens?',
      options: ['The JVM waits for the daemon', 'The JVM exits and the daemon is stopped mid-work', 'The daemon becomes a normal thread', 'An exception is thrown'],
      answer: 1,
      explain: 'Daemon threads do not keep the JVM alive. They are abandoned at exit, without running finally blocks.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
