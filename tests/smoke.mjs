// Smoke test: loads every route at phone width and checks for console errors, broken
// requests, horizontal overflow, and a working demo → predict → assessment → score flow.
// Prints only problems. Exit code 1 on any problem.
// Run: node tests/smoke.mjs   (uses the preinstalled Playwright + Chromium)
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
// Playwright is resolved like require() so a globally installed copy works without a package.json.
const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', process.env.SITE_ROOT || '.');

// Every route must be listed here. Lesson routes get the full interaction check.
// Built from the registry: every chapter, plus every lesson marked ready.
const { CHAPTERS } = await import(pathToFileURL(path.join(ROOT, 'assets/lessons.js')).href);
const ROUTES = ['/', '/java', '/canada', '/progress', '/backup', ...CHAPTERS.map((c) => `/c/${c.id}`),
  ...CHAPTERS.flatMap((c) => c.lessons.filter((l) => l.ready).map((l) => `/l/${l.id}`))];

// Per-lesson flow checks: open a scenario tab, jump to the end, expect the computed outcome.
const DEMO_CHECKS = {
  'ds-leader-election': [
    { scenario: 'elect', outcome: 'One leader, everyone agrees' },
    { scenario: 'crash', outcome: 'New leader after the timeout' },
    { scenario: 'herd', outcome: 'Herd effect overloads the service' },
    { scenario: 'zombie', outcome: 'Old leader is fenced off' },
  ],
  'ds-service-discovery': [
    { scenario: 'static', outcome: 'Every change needs a new config' },
    { scenario: 'register', outcome: 'New copies get traffic by themselves' },
    { scenario: 'stale', outcome: 'Callers survive an old list' },
    { scenario: 'k8s', outcome: 'Discovery without extra code' },
  ],
  'ds-wire-formats': [
    { scenario: 'json', outcome: '27 bytes, readable by anyone' },
    { scenario: 'proto', outcome: '8 bytes, schema needed' },
    { scenario: 'reuse', outcome: 'Wrong amount without any error' },
    { scenario: 'pool', outcome: '60 ms becomes 20 ms with reuse' },
  ],
  'ds-document-search': [
    { scenario: 'one', outcome: '80 seconds per search' },
    { scenario: 'scatter', outcome: 'Best 10 out of 80 candidates' },
    { scenario: 'idf', outcome: 'Rare words decide the ranking' },
    { scenario: 'slow', outcome: 'Answer in time, maybe incomplete' },
  ],
  'ds-consistent-hashing': [
    { scenario: 'modulo', outcome: '80% of keys move' },
    { scenario: 'ring', outcome: 'Only one slice of keys moves' },
    { scenario: 'virtual', outcome: 'Even load, shared failure' },
    { scenario: 'mongo', outcome: 'Shard key in the query: one shard' },
  ],
  'ds-cloud-regions': [
    { scenario: 'zone', outcome: 'Region survives a lost zone' },
    { scenario: 'scale', outcome: 'Errors until servers are ready' },
    { scenario: 'region', outcome: 'Back in 15 minutes, 2 seconds lost' },
    { scenario: 'active', outcome: 'Account overdrawn by 50' },
  ],
  'cc-spec-first': [
    { scenario: 'prompt', outcome: 'Green tests, wrong rule' },
    { scenario: 'map', outcome: 'Rules with examples, gaps visible' },
    { scenario: 'interview', outcome: 'The agent asks, you decide' },
    { scenario: 'change', outcome: 'Spec, test and code stay together' },
  ],
  'cc-acceptance-tests': [
    { scenario: 'accept', outcome: 'A failing test that defines "done"' },
    { scenario: 'mirror', outcome: 'The test repeats the bug' },
    { scenario: 'ports', outcome: 'Rules tested without Spring' },
    { scenario: 'leak', outcome: 'Rule skipped by the second way in' },
  ],
  'cc-tdd-loop': [
    { scenario: 'cycle', outcome: 'One rule, one small commit' },
    { scenario: 'big', outcome: 'Too large to review' },
    { scenario: 'cheat', outcome: 'Caught by reading the test diff' },
    { scenario: 'loop', outcome: 'Restart beats a third correction' },
  ],
  'cc-project-setup': [
    { scenario: 'short', outcome: 'Only what the code cannot show' },
    { scenario: 'hope', outcome: 'A guideline is not a guarantee' },
    { scenario: 'hook', outcome: 'Blocked every time, with a reason' },
    { scenario: 'skill', outcome: 'One command, same steps for all' },
  ],
  'cc-review': [
    { scenario: 'order', outcome: 'Missing edge case found' },
    { scenario: 'fresh', outcome: 'Fresh eyes find the real gap' },
    { scenario: 'mutant', outcome: 'Survived mutant shows a missing test' },
    { scenario: 'plausible', outcome: 'Any customer can read any account' },
  ],
  'sd-requirements': [
    { scenario: 'jump', outcome: 'Design built on guesses' },
    { scenario: 'features', outcome: 'Three features agreed' },
    { scenario: 'quality', outcome: 'Targets you can design for' },
    { scenario: 'constraints', outcome: 'Fixed decisions are known early' },
  ],
  'sd-quality': [
    { scenario: 'average', outcome: 'p99 misses the target' },
    { scenario: 'saturate', outcome: 'Queue grows without limit' },
    { scenario: 'scale', outcome: 'Load spread, latency flat' },
    { scenario: 'chain', outcome: 'Three nines each, 99.7% together' },
    { scenario: 'failover', outcome: 'Seconds of errors, not hours' },
  ],
  'sd-apis': [
    { scenario: 'rest', outcome: 'Any client can call it' },
    { scenario: 'grpc', outcome: 'Typed, compact internal calls' },
    { scenario: 'long', outcome: 'Fast reply, result later' },
    { scenario: 'break', outcome: 'Old clients broken' },
  ],
  'sd-edge': [
    { scenario: 'static', outcome: 'Origin asked once, then cached' },
    { scenario: 'api', outcome: 'One front door, many copies' },
    { scenario: 'slow', outcome: 'A third of requests are slow' },
    { scenario: 'private', outcome: 'Private data served to a stranger' },
  ],
  'sd-architecture': [
    { scenario: 'tiers', outcome: 'Simple and right for one team' },
    { scenario: 'split', outcome: 'Teams ship independently' },
    { scenario: 'shared', outcome: 'Services that must deploy together' },
    { scenario: 'sync', outcome: 'Email outage breaks payments' },
    { scenario: 'events', outcome: 'Payment succeeds, email catches up' },
  ],
  'sd-databases': [
    { scenario: 'ledger', outcome: 'Relational: transactions and joins' },
    { scenario: 'session', outcome: 'Key-value: one key, very fast' },
    { scenario: 'events', outcome: 'Wide-column: writes scale out' },
    { scenario: 'files', outcome: 'File in object storage, details in SQL' },
    { scenario: 'wrong', outcome: 'Joins rebuilt in application code' },
  ],
  'sd-scale-data': [
    { scenario: 'index', outcome: '4 seconds down to milliseconds' },
    { scenario: 'replica', outcome: 'User misses their own write' },
    { scenario: 'shard', outcome: 'One account, one shard' },
    { scenario: 'hot', outcome: 'One hot shard takes every write' },
    { scenario: 'cap', outcome: 'Choose per kind of data' },
  ],
  'sd-big-data': [
    { scenario: 'batch', outcome: 'Exact, but hours later' },
    { scenario: 'stream', outcome: 'Alert within a second' },
    { scenario: 'late', outcome: 'Count by event time, wait a little' },
    { scenario: 'lambda', outcome: 'Fresh and exact, two codebases' },
    { scenario: 'kappa', outcome: 'Replay the log to fix history' },
  ],
  'sd-forum': [
    { scenario: 'read', outcome: 'Reads rarely reach the database' },
    { scenario: 'rank', outcome: 'Sorting per request melts the database' },
    { scenario: 'vote', outcome: 'One row per vote, counter in batches' },
    { scenario: 'comments', outcome: 'Load the tree in pieces' },
  ],
  'sd-marketplace': [
    { scenario: 'browse', outcome: 'Copies for browsing, truth at checkout' },
    { scenario: 'checkout', outcome: 'Order PAID, stock reserved' },
    { scenario: 'fail', outcome: 'Reservation released, nothing charged' },
    { scenario: 'oversell', outcome: 'Sold one pair twice' },
    { scenario: 'sale', outcome: '1,000 orders, shop stays up' },
  ],
  'sd-image-sharing': [
    { scenario: 'upload', outcome: 'Bytes go around your servers' },
    { scenario: 'pull', outcome: 'Every open repeats the work' },
    { scenario: 'push', outcome: 'Feed read is one lookup' },
    { scenario: 'celebrity', outcome: 'Push for most, pull for stars' },
  ],
  'sd-video': [
    { scenario: 'pipeline', outcome: '6,000 small jobs instead of one' },
    { scenario: 'play', outcome: 'Services decide, the CDN delivers' },
    { scenario: 'adapt', outcome: 'Softer picture, no pause' },
    { scenario: 'origin', outcome: 'No data centre can carry this' },
  ],
  'sd-chat': [
    { scenario: 'online', outcome: 'Stored first, then delivered' },
    { scenario: 'offline', outcome: 'Nothing lost, order kept' },
    { scenario: 'retry', outcome: 'Sent twice, shown once' },
    { scenario: 'crash', outcome: 'Reconnect storm without jitter' },
    { scenario: 'group', outcome: 'One stored message, 40 sends' },
  ],
  'sd-typeahead': [
    { scenario: 'like', outcome: 'Too slow for typing' },
    { scenario: 'lookup', outcome: 'One lookup, no sorting' },
    { scenario: 'build', outcome: 'New table every night' },
    { scenario: 'trend', outcome: 'Trending words within minutes' },
    { scenario: 'race', outcome: 'Old answer replaces the new one' },
  ],
  'sd-ride-sharing': [
    { scenario: 'location', outcome: 'Positions live in memory' },
    { scenario: 'match', outcome: 'Closest by time, not distance' },
    { scenario: 'double', outcome: 'Driver promised to two riders' },
    { scenario: 'trip', outcome: 'Clear states, charged once' },
    { scenario: 'surge', outcome: 'Price fixed when the rider agrees' },
  ],
  'ft-canada-rails': [
    { scenario: 'batch', outcome: 'Cheap, in bulk, returns possible' },
    { scenario: 'rtr', outcome: 'Final in seconds, day and night' },
    { scenario: 'pad', outcome: 'Returned after 70 days' },
    { scenario: 'choose', outcome: 'Pick by speed, size and finality' },
  ],
  'ft-ledger': [
    { scenario: 'transfer', outcome: 'Two entries, sum zero' },
    { scenario: 'fee', outcome: 'Every cent has an owner' },
    { scenario: 'reverse', outcome: 'Corrected without editing history' },
    { scenario: 'hot', outcome: 'No shared lock on the fee account' },
  ],
  'ft-payment-flows': [
    { scenario: 'happy', outcome: 'Captured and settled' },
    { scenario: 'expired', outcome: 'Capture refused, sale at risk' },
    { scenario: 'refund', outcome: '$45 returned, $75 still captured' },
    { scenario: 'chargeback', outcome: 'Tracked until won or lost' },
  ],
  'ft-reconciliation': [
    { scenario: 'match', outcome: '49,990 matched, 10 to explain' },
    { scenario: 'timing', outcome: 'Closed by the next file' },
    { scenario: 'missing', outcome: 'Customer credited, cause fixed' },
    { scenario: 'audit', outcome: 'Answered in one query' },
  ],
  'ft-reliability': [
    { scenario: 'budget', outcome: '70% of the budget spent' },
    { scenario: 'async', outcome: 'Back in 5 minutes, 3 seconds to repair' },
    { scenario: 'sync', outcome: 'No confirmed payment lost' },
    { scenario: 'split', outcome: 'Same $100 paid twice' },
  ],
  'ft-risk-compliance': [
    { scenario: 'onboard', outcome: 'Account open with fitting limits' },
    { scenario: 'fraud', outcome: 'Extra check, then sent' },
    { scenario: 'aml', outcome: 'Reported by the 24-hour total' },
    { scenario: 'pci', outcome: 'Small PCI scope' },
  ],
  'ft-saga-outbox': [
    { scenario: 'dual', outcome: 'Debited, but no payout' },
    { scenario: 'outbox', outcome: 'Event delivered at least once' },
    { scenario: 'compensate', outcome: 'Money returned to the customer' },
    { scenario: 'pivot', outcome: 'Finished by moving forward' },
  ],
  'st-design-doc': [
    { scenario: 'good', outcome: 'Decided, with the reasons written down' },
    { scenario: 'surprise', outcome: 'Three weeks lost' },
    { scenario: 'pushback', outcome: 'Disagreement became a condition' },
    { scenario: 'interview', outcome: 'Calm, clear, open to change' },
  ],
  'st-migration': [
    { scenario: 'steps', outcome: 'Moved without a maintenance window' },
    { scenario: 'bigbang', outcome: 'Stuck between two ledgers' },
    { scenario: 'people', outcome: 'All six moved, old service off' },
    { scenario: 'stop', outcome: 'Late, but with correct balances' },
  ],
  'st-role': [
    { scenario: 'loop', outcome: 'Level decided by design and leadership' },
    { scenario: 'bank', outcome: 'Experience and judgment lead' },
    { scenario: 'down', outcome: 'Right skills, missing evidence' },
    { scenario: 'ai', outcome: 'Practise both ways' },
  ],
  'st-stories': [
    { scenario: 'shape', outcome: 'Clear in about two minutes' },
    { scenario: 'vague', outcome: 'Good work, no evidence' },
    { scenario: 'incident', outcome: 'Leadership under pressure' },
    { scenario: 'follow', outcome: 'Depth proves the story is yours' },
  ],
  'ai-llm': [
    { scenario: 'answer', outcome: "Likely text, one token at a time" },
    { scenario: 'invent', outcome: "Confident and wrong" },
    { scenario: 'ground', outcome: "Facts from you, words from the model" },
    { scenario: 'memory', outcome: "Your service keeps the history" },
  ],
  'ai-first-call': [
    { scenario: 'ok', outcome: "Finished answer, safe to use" },
    { scenario: 'cut', outcome: "HTTP 200, unusable answer" },
    { scenario: 'stream', outcome: "Same total time, much shorter wait" },
    { scenario: 'pool', outcome: "A slow model call blocks payments" },
  ],
  'ai-prompts': [
    { scenario: 'vague', outcome: "The model decided your policy" },
    { scenario: 'clear', outcome: "193 of 200 drafts acceptable" },
    { scenario: 'change', outcome: "An untested prompt change broke a rule" },
    { scenario: 'ship', outcome: "Caught by the build, not by customers" },
  ],
  'ai-structured': [
    { scenario: 'text', outcome: "Works until it does not" },
    { scenario: 'schema', outcome: "Right shape, then checked values" },
    { scenario: 'wrong', outcome: "Take money values from the ledger" },
    { scenario: 'unsure', outcome: "Always offer an honest way out" },
  ],
  'ai-tools': [
    { scenario: 'read', outcome: "The model asks, your code acts" },
    { scenario: 'idor', outcome: "The model chose whose data to read" },
    { scenario: 'refund', outcome: "The model proposes, a person approves" },
    { scenario: 'twice', outcome: "The retry paid again" },
  ],
  'ai-rag': [
    { scenario: 'index', outcome: "Small pieces that make sense alone" },
    { scenario: 'ask', outcome: "An answer with sources" },
    { scenario: 'old', outcome: "Right quote, old document" },
    { scenario: 'acl', outcome: "The search ignored permissions" },
  ],
  'ai-agents': [
    { scenario: 'single', outcome: "Enough for most features" },
    { scenario: 'flow', outcome: "Code decides the path" },
    { scenario: 'agent', outcome: "The model decides the path" },
    { scenario: 'over', outcome: "Freedom where rules were needed" },
  ],
  'ai-mcp': [
    { scenario: 'copy', outcome: "The same tool, four times" },
    { scenario: 'shared', outcome: "Written once, used by all" },
    { scenario: 'token', outcome: "Everyone gets the server's access" },
    { scenario: 'third', outcome: "An unknown server read your data" },
  ],
  'ai-evals': [
    { scenario: 'build', outcome: "\"Good\" is now something you can measure" },
    { scenario: 'average', outcome: "96% overall, 40% on fraud" },
    { scenario: 'judge', outcome: "Code first, then a checked judge" },
    { scenario: 'gate', outcome: "Switch with evidence" },
  ],
  'ai-cost': [
    { scenario: 'plain', outcome: "$48,800 a month" },
    { scenario: 'cache', outcome: "About $10,800, same answers" },
    { scenario: 'broken', outcome: "Paying extra for no hits" },
    { scenario: 'route', outcome: "Choose per task, with the test set" },
  ],
  'ai-reliability': [
    { scenario: 'down', outcome: "Slower work, no lost disputes" },
    { scenario: 'limit', outcome: "A background job blocked the customers" },
    { scenario: 'refuse', outcome: "Handled like any other result" },
    { scenario: 'bad', outcome: "Found by a quality number" },
  ],
  'ai-security': [
    { scenario: 'inject', outcome: "Content became an instruction" },
    { scenario: 'three', outcome: "Private data + strangers + a way out" },
    { scenario: 'design', outcome: "The trick works and achieves nothing" },
    { scenario: 'output', outcome: "Model output is untrusted input" },
  ],
  'ai-when-not': [
    { scenario: 'rule', outcome: "Write the rule" },
    { scenario: 'classic', outcome: "Train a classic model" },
    { scenario: 'llm', outcome: "Messy text, easy to check" },
    { scenario: 'mix', outcome: "Each tool does its own part" },
  ],
  'ai-governance': [
    { scenario: 'level', outcome: "Control that fits the risk" },
    { scenario: 'credit', outcome: "True reasons, saved at decision time" },
    { scenario: 'stamp', outcome: "A click is not oversight" },
    { scenario: 'audit', outcome: "Answered from the record" },
  ],
  'ai-case-disputes': [
    { scenario: 'today', outcome: "400 × 18 min = 120 hours a day" },
    { scenario: 'design', outcome: "Two small AI steps in a fixed flow" },
    { scenario: 'fail', outcome: "Each failure has an answer" },
    { scenario: 'launch', outcome: "18 minutes became 7" },
  ],
  'ai-case-alerts': [
    { scenario: 'today', outcome: "400 hours to find 20 cases" },
    { scenario: 'close', outcome: "One real fraud lost each day" },
    { scenario: 'assist', outcome: "400 hours become 233" },
    { scenario: 'bias', outcome: "Measure the people and the AI together" },
  ],
  'ai-lead': [
    { scenario: 'pick', outcome: "High value, and mistakes are easy to see" },
    { scenario: 'demo', outcome: "\"Not yet\", with a number and a date" },
    { scenario: 'platform', outcome: "Share safety, not product decisions" },
    { scenario: 'stop', outcome: "Stopped on time, with a lesson" },
  ],
  'inc-p99-after-deploy': [
    { scenario: 'timeline', outcome: 'p99 up, median flat' },
    { scenario: 'compare', outcome: 'Slow traces full of queries' },
    { scenario: 'fix', outcome: 'One query per page' },
  ],
  'inc-oom-every-6h': [
    { scenario: 'timeline', outcome: 'OOM every six hours' },
    { scenario: 'cause', outcome: 'A new meter per account id' },
    { scenario: 'fix', outcome: 'Meter count stays flat' },
  ],
  'jvm-g1-zgc': [
    { scenario: 'g1', outcome: 'Pauses kept near the goal' },
    { scenario: 'humongous', outcome: 'Huge arrays force full GCs' },
    { scenario: 'stall', outcome: 'Requests stall waiting for memory' },
  ],
  'jvm-gc': [
    { scenario: 'reach', outcome: 'Unreachable means collectable' },
    { scenario: 'stw', outcome: 'Full GC pauses every request' },
    { scenario: 'premature', outcome: 'Medium-lived data fills old gen' },
  ],
  'jvm-classloading': [
    { scenario: 'delegate', outcome: 'Parent first, then the app loader' },
    { scenario: 'initfail', outcome: 'First error hidden by later ones' },
    { scenario: 'leak', outcome: 'Old loaders leak metaspace' },
  ],
  'jvm-memory': [
    { scenario: 'alloc', outcome: 'Short-lived objects die young' },
    { scenario: 'stack', outcome: 'Stack overflow from a cycle' },
    { scenario: 'warmup', outcome: 'Cold JIT slows the first requests' },
  ],
  'jvm-dumps': [
    { scenario: 'take', outcome: 'Three dumps show the stuck threads' },
    { scenario: 'blocked', outcome: 'One lock holder blocks 180 threads' },
    { scenario: 'deadlock', outcome: 'Transfers deadlocked' },
  ],
  'jvm-leaks': [
    { scenario: 'floor', outcome: 'Floor rises after every GC' },
    { scenario: 'threadlocal', outcome: 'Stale data kept on pooled threads' },
    { scenario: 'bounded', outcome: 'Cache stays bounded' },
  ],
  'jvm-oom': [
    { scenario: 'heap', outcome: 'Heap exhausted by one request' },
    { scenario: 'container', outcome: 'Pod killed, no Java error' },
    { scenario: 'capture', outcome: 'Dump saved, process restarted cleanly' },
  ],
  'test-mockito': [
    { scenario: 'strict', outcome: 'Unused stub flagged' },
    { scenario: 'bigdecimal', outcome: 'Stub silently returns null' },
    { scenario: 'overmock', outcome: 'Test breaks on harmless refactor' },
  ],
  'test-slices': [
    { scenario: 'webmvc', outcome: 'Only the web layer loaded' },
    { scenario: 'embedded', outcome: 'Passes on H2, fails on PostgreSQL' },
    { scenario: 'flush', outcome: 'Constraint never checked' },
  ],
  'test-testcontainers': [
    { scenario: 'serviceconn', outcome: 'Tests run against real PostgreSQL' },
    { scenario: 'stopped', outcome: 'Cached context points at a stopped container' },
    { scenario: 'skipped', outcome: 'Integration tests silently skipped' },
  ],
  'inc-kafka-lag': [
    { scenario: 'rebalance', outcome: 'Rebalance loop, lag climbs' },
    { scenario: 'scale', outcome: 'Extra consumers sit idle' },
    { scenario: 'poison', outcome: 'Bad record parked, partition moves' },
  ],
  'inc-pool-exhausted': [
    { scenario: 'incident', outcome: 'Whole API down from one slow dependency' },
    { scenario: 'split', outcome: 'Connections held for milliseconds' },
    { scenario: 'bigpool', outcome: 'Database refuses new connections' },
  ],
  'inc-tx-not-rolling-back': [
    { scenario: 'checked', outcome: 'Debit kept, credit missing' },
    { scenario: 'selfcall', outcome: 'Each save committed alone' },
    { scenario: 'async', outcome: 'Customer notified of a rolled-back transfer' },
  ],
  'inc-duplicate-payments': [
    { scenario: 'timeout', outcome: 'Customer charged twice' },
    { scenario: 'idemkey', outcome: 'Retry returns the first result' },
    { scenario: 'library', outcome: 'Library retried a charge' },
  ],
  'sec-filter-chain': [
    { scenario: 'order', outcome: 'API answered with a login redirect' },
    { scenario: 'twice', outcome: 'Valid webhooks rejected' },
    { scenario: 'ignoring', outcome: 'Every actuator endpoint exposed' },
  ],
  'sec-csrf-cors': [
    { scenario: 'forged', outcome: 'Forged transfer goes through' },
    { scenario: 'bearer', outcome: 'No ambient credential, no CSRF' },
    { scenario: 'wildcard', outcome: 'Any site reads account data' },
  ],
  'sec-method-security': [
    { scenario: 'selfcall', outcome: 'Check skipped on internal call' },
    { scenario: 'postwrite', outcome: 'Write committed, then 403' },
    { scenario: 'disabled', outcome: 'Annotations silently ignored' },
  ],
  'sec-jwt-oauth2': [
    { scenario: 'validate', outcome: 'Token verified locally' },
    { scenario: 'audience', outcome: 'Token for another API accepted' },
    { scenario: 'revoked', outcome: 'Blocked user still accepted' },
  ],
  'sec-authn-authz': [
    { scenario: 'anonymous', outcome: '401: identify yourself first' },
    { scenario: 'ownership', outcome: 'Another customer\'s balance returned' },
    { scenario: 'order', outcome: 'Customer reaches admin endpoint' },
  ],
  'sftp-security': [
    { scenario: 'unknown', outcome: 'Files sent to an impostor' },
    { scenario: 'mountedkey', outcome: 'Key from a mounted secret' },
    { scenario: 'pool', outcome: 'Sessions capped below the limit' },
  ],
  'sftp-reliability': [
    { scenario: 'partial', outcome: 'Half a file imported' },
    { scenario: 'marker', outcome: 'Only complete files picked up' },
    { scenario: 'resend', outcome: 'Second copy recognized' },
  ],
  'sftp-transfer': [
    { scenario: 'restart', outcome: 'All files imported again' },
    { scenario: 'cluster', outcome: 'One pod per file with a shared store' },
    { scenario: 'outbound', outcome: 'Upload appears complete or not at all' },
  ],
  'batch-scaling': [
    { scenario: 'bottleneck', outcome: 'More threads, same speed' },
    { scenario: 'connections', outcome: 'Threads starved of connections' },
    { scenario: 'partition', outcome: 'Reads and writes in parallel' },
  ],
  'batch-restart': [
    { scenario: 'resourceless', outcome: 'Restart starts from scratch' },
    { scenario: 'skip', outcome: 'Bad lines skipped and recorded' },
    { scenario: 'external', outcome: 'Duplicates at the partner' },
  ],
  'batch-basics': [
    { scenario: 'failure', outcome: 'Only the failing chunk is lost' },
    { scenario: 'params', outcome: 'Completed instance cannot rerun' },
    { scenario: 'boot', outcome: 'Parameters passed the wrong way' },
  ],
  'col-treemap-comparator': [
    { scenario: 'inconsistent', outcome: 'Distinct items silently dropped' },
    { scenario: 'overflow', outcome: 'Overflow reverses the order' },
    { scenario: 'bigdecimal', outcome: 'Sets disagree on duplicates' },
  ],
  'col-iterators': [
    { scenario: 'foreach', outcome: 'ConcurrentModificationException' },
    { scenario: 'secondlast', outcome: 'No exception, element skipped' },
    { scenario: 'snapshot', outcome: 'Iterates the snapshot' },
  ],
  'col-list-costs': [
    { scenario: 'getindex', outcome: 'Quadratic loop' },
    { scenario: 'remove', outcome: 'Adjacent items skipped' },
    { scenario: 'cow', outcome: 'Copy per write overwhelms the JVM' },
  ],
  'col-concurrenthashmap': [
    { scenario: 'checkact', outcome: 'Duplicate loads from a race' },
    { scenario: 'slowcompute', outcome: 'Slow loader blocks other writers' },
    { scenario: 'nulls', outcome: 'Nulls rejected' },
  ],
  'col-hashmap': [
    { scenario: 'collision', outcome: 'Both keys kept, lookup walks the bin' },
    { scenario: 'treeify', outcome: 'Tree bin limits the damage' },
    { scenario: 'presize', outcome: 'Constructor takes buckets, not entries' },
  ],
  'core-io-serialization': [
    { scenario: 'charset', outcome: 'Mojibake from the wrong charset' },
    { scenario: 'large', outcome: 'OutOfMemoryError on a big file' },
    { scenario: 'untrusted', outcome: 'Remote code execution risk' },
  ],
  'core-reflection': [
    { scenario: 'retention', outcome: 'Annotation ignored at run time' },
    { scenario: 'encapsulation', outcome: 'JDK internals closed to reflection' },
    { scenario: 'cost', outcome: 'Lookups dominate the cost' },
  ],
  'core-oop': [
    { scenario: 'fields', outcome: 'Field hidden, method overridden' },
    { scenario: 'constructor', outcome: 'Subclass method sees null field' },
    { scenario: 'composition', outcome: 'Count doubled by inherited code' },
  ],
  'core-generics': [
    { scenario: 'raw', outcome: 'ClassCastException far from the bug' },
    { scenario: 'newt', outcome: 'Pass the type in explicitly' },
    { scenario: 'typetoken', outcome: 'Type kept through a subclass' },
  ],
  'core-exceptions': [
    { scenario: 'swallow', outcome: 'Failures invisible' },
    { scenario: 'cause', outcome: 'Root cause lost' },
    { scenario: 'finally', outcome: 'Exception silently discarded' },
  ],
  'core-pass-by-value': [
    { scenario: 'reassign', outcome: 'Reassignment invisible to caller' },
    { scenario: 'swap', outcome: 'Variables cannot be swapped' },
    { scenario: 'boxed', outcome: 'Boxed value unchanged' },
  ],
  'core-strings': [
    { scenario: 'newstring', outcome: '== false for equal text' },
    { scenario: 'loop', outcome: 'Quadratic copying' },
    { scenario: 'locale', outcome: 'Comparison fails in one locale' },
  ],
  'core-immutability': [
    { scenario: 'nocopy', outcome: 'Caller changed the object' },
    { scenario: 'view', outcome: 'Read-only view still changes' },
    { scenario: 'record', outcome: 'Record changed through its list' },
  ],
  'core-equals-hashcode': [
    { scenario: 'nohashcode', outcome: 'Duplicates in a HashSet' },
    { scenario: 'mutable', outcome: 'Entry lost in the map' },
    { scenario: 'entity', outcome: 'Entity vanishes from a Set after save' },
  ],
  'web-webflux': [
    { scenario: 'blocking', outcome: 'Event loop blocked' },
    { scenario: 'nosubscribe', outcome: 'Nothing happens until subscribe' },
    { scenario: 'choose', outcome: 'Match the stack to the dependencies' },
  ],
  'web-api-design': [
    { scenario: 'missing', outcome: '400 without a version' },
    { scenario: 'offset', outcome: 'Slow deep pages, shifting results' },
    { scenario: 'keyset', outcome: 'Constant cost, stable pages' },
  ],
  'web-exception-handling': [
    { scenario: 'nohandler', outcome: '500 from Boot\'s /error' },
    { scenario: 'leak', outcome: 'Internal details leaked' },
    { scenario: 'filter', outcome: 'Advice never sees filter errors' },
  ],
  'web-idempotency': [
    { scenario: 'retry', outcome: 'Customer charged twice' },
    { scenario: 'concurrent', outcome: 'Second request gets 409 while in flight' },
    { scenario: 'mismatch', outcome: 'Key reuse rejected' },
  ],
  'web-validation': [
    { scenario: 'missingvalid', outcome: 'Constraints silently ignored' },
    { scenario: 'nested', outcome: 'Nested lines not checked' },
    { scenario: 'service', outcome: '500 instead of 400' },
  ],
  'web-request-flow': [
    { scenario: 'media', outcome: '415 Unsupported Media Type' },
    { scenario: 'posthandle', outcome: 'Header added too late' },
    { scenario: 'slash', outcome: '404 for a trailing slash after upgrade' },
  ],
  'cc-virtual-threads': [
    { scenario: 'cpu', outcome: 'No gain for CPU-bound work' },
    { scenario: 'database', outcome: 'Thousands wait for 20 connections' },
    { scenario: 'pooled', outcome: 'Pooling removes the benefit' },
  ],
  'cc-deadlock': [
    { scenario: 'classic', outcome: 'Both threads wait forever' },
    { scenario: 'ordering', outcome: 'Transfers complete' },
    { scenario: 'alien', outcome: 'Deadlock through a listener' },
  ],
  'cc-completablefuture': [
    { scenario: 'commonpool', outcome: 'Common pool blocked by I/O' },
    { scenario: 'errors', outcome: 'Fallback value used' },
    { scenario: 'lost', outcome: 'Failure never noticed' },
  ],
  'cc-thread-pools': [
    { scenario: 'rules', outcome: '19th task rejected' },
    { scenario: 'maxnever', outcome: 'Never more than 8 threads' },
    { scenario: 'hidden', outcome: 'Exception never logged' },
  ],
  'cc-sync-utilities': [
    { scenario: 'hang', outcome: 'await() hangs forever' },
    { scenario: 'semaphore', outcome: 'At most 5 calls at once' },
    { scenario: 'queue', outcome: 'Producer slowed to consumer speed' },
  ],
  'cc-volatile-jmm': [
    { scenario: 'flag', outcome: 'Worker never sees the stop flag' },
    { scenario: 'publish', outcome: 'Reader sees the full config' },
    { scenario: 'dcl', outcome: 'Another thread may see a half-built object' },
  ],
  'cc-locks': [
    { scenario: 'race', outcome: 'Total below 2,000,000' },
    { scenario: 'finally', outcome: 'Lock never released' },
    { scenario: 'upgrade', outcome: 'Thread waits for itself forever' },
  ],
  'cc-thread-lifecycle': [
    { scenario: 'run', outcome: 'Ran on the caller, no new thread' },
    { scenario: 'blocked', outcome: 'T2 BLOCKED on the monitor' },
    { scenario: 'interrupt', outcome: 'Interrupt lost, thread keeps running' },
  ],
  'mp-platform': [
    { scenario: 'heap', outcome: 'Heap capped at 256 MB of 1 GiB' },
    { scenario: 'oomkill', outcome: 'OOMKilled, exit code 137' },
    { scenario: 'layers', outcome: 'Only the 200 KB application layer changes' },
  ],
  'mp-graceful-shutdown': [
    { scenario: 'race', outcome: 'Errors on every deploy' },
    { scenario: 'prestop', outcome: 'Zero errors during rollout' },
    { scenario: 'liveness', outcome: 'Every pod restarted at once' },
  ],
  'mp-observability': [
    { scenario: 'broken', outcome: 'Trace breaks at payments' },
    { scenario: 'cardinality', outcome: 'Millions of time series' },
    { scenario: 'sampling', outcome: '90% of traces not kept' },
  ],
  'mp-caching': [
    { scenario: 'self', outcome: 'Cache never used' },
    { scenario: 'stale', outcome: '3 pods show the old price' },
    { scenario: 'unbounded', outcome: 'Heap fills up, OutOfMemoryError' },
  ],
  'mp-kafka-delivery': [
    { scenario: 'defaults', outcome: 'Record skipped after 10 quick attempts' },
    { scenario: 'dualwrite', outcome: 'Order saved, event never sent' },
    { scenario: 'eos', outcome: 'Output and offset committed together' },
  ],
  'mp-kafka': [
    { scenario: 'idle', outcome: '2 consumers idle' },
    { scenario: 'crash', outcome: 'Records 100-139 processed twice' },
    { scenario: 'newgroup', outcome: 'New group skips old records' },
  ],
  'mp-circuit-breaker': [
    { scenario: 'open', outcome: 'Calls rejected in microseconds' },
    { scenario: 'lowtraffic', outcome: 'Never opens at low traffic' },
    { scenario: 'clienterr', outcome: 'Breaker opened by 404s' },
  ],
  'mp-timeouts-retries': [
    { scenario: 'notimeout', outcome: 'All 200 threads stuck waiting' },
    { scenario: 'storm', outcome: '27 calls for one request' },
    { scenario: 'idem', outcome: 'Charged once thanks to the idempotency key' },
  ],
  'core-design-patterns': [
    { scenario: 'singleton', outcome: "Requests see each other's data" },
    { scenario: 'strategy', outcome: 'Card strategy chosen without if/else' },
    { scenario: 'observer', outcome: 'No email for a rolled-back order' },
  ],
  'data-locking': [
    { scenario: 'optimistic', outcome: 'ObjectOptimisticLockingFailureException' },
    { scenario: 'pessimistic', outcome: 'Stock 8, T2 waited' },
    { scenario: 'deadlock', outcome: 'Deadlock: one transaction aborted' },
  ],
  'data-hikari': [
    { scenario: 'slowtx', outcome: 'Request timed out after 30000ms' },
    { scenario: 'oversize', outcome: 'Database refuses new connections' },
    { scenario: 'poollock', outcome: 'Every thread waits for a second connection' },
  ],
  'data-isolation': [
    { scenario: 'nonrepeat', outcome: '100, then 50' },
    { scenario: 'lost', outcome: 'Stock 9 instead of 8' },
    { scenario: 'skew', outcome: 'Nobody on call' },
  ],
  'data-n-plus-one': [
    { scenario: 'lazy', outcome: '51 queries' },
    { scenario: 'batch', outcome: '2 queries' },
    { scenario: 'paging', outcome: 'Paging done in memory' },
  ],
  'data-spring-data': [
    { scenario: 'typo', outcome: 'Startup fails: No property emial found' },
    { scenario: 'assigned', outcome: 'Extra SELECT before every INSERT' },
    { scenario: 'modifying', outcome: 'Stale value read' },
  ],
  'data-jpa-mapping': [
    { scenario: 'owning', outcome: 'order_id saved as null' },
    { scenario: 'eager', outcome: '101 SELECTs' },
    { scenario: 'hash', outcome: 'contains() is false' },
  ],
  'data-persistence-context': [
    { scenario: 'cache', outcome: '1 SELECT' },
    { scenario: 'detached', outcome: 'Change lost' },
    { scenario: 'lazy', outcome: 'LazyInitializationException' },
  ],
  'data-jdbc': [
    { scenario: 'prepared', outcome: '2 rows' },
    { scenario: 'leak', outcome: 'Pool exhausted' },
    { scenario: 'autocommit', outcome: 'Debit kept, credit missing' },
  ],
  'boot-actuator': [
    { scenario: 'exposure', outcome: '404 Not Found' },
    { scenario: 'down', outcome: '503 Service Unavailable' },
    { scenario: 'liveness', outcome: 'Every pod restarted' },
  ],
  'boot-config-profiles': [
    { scenario: 'precedence', outcome: '7070' },
    { scenario: 'envvar', outcome: 'Default 3 used' },
    { scenario: 'import', outcome: 'ConfigDataLocationNotFoundException' },
  ],
  'boot-starters-startup': [
    { scenario: 'run', outcome: 'ApplicationReadyEvent' },
    { scenario: 'listener', outcome: 'Listener never called' },
    { scenario: 'lazy', outcome: 'Fails on first request' },
  ],
  'boot-auto-config': [
    { scenario: 'default', outcome: 'Embedded H2 DataSource' },
    { scenario: 'backoff', outcome: 'Your DataSource is used' },
    { scenario: 'scanned', outcome: 'NoUniqueBeanDefinitionException' },
  ],
  'mj-pattern-matching': [
    { scenario: 'guard', outcome: 'big 42' },
    { scenario: 'null', outcome: 'NullPointerException' },
    { scenario: 'fall', outcome: 'three' },
  ],
  'mj-records-sealed': [
    { scenario: 'equals', outcome: 'true' },
    { scenario: 'shallow', outcome: '[ana, bo]' },
    { scenario: 'newtype', outcome: 'Compile error' },
  ],
  'mj-optional': [
    { scenario: 'chain', outcome: 'Unknown' },
    { scenario: 'eager', outcome: 'Database called even though the value was present' },
    { scenario: 'get', outcome: 'NoSuchElementException: No value present' },
  ],
  'mj-collectors': [
    { scenario: 'group', outcome: '{ana=2, bo=1}' },
    { scenario: 'dup', outcome: 'IllegalStateException: Duplicate key ana' },
    { scenario: 'null', outcome: 'NullPointerException' },
  ],
  'mj-streams': [
    { scenario: 'lazy', outcome: 'Optional[20] after reading 2 elements' },
    { scenario: 'noterm', outcome: 'Nothing printed' },
    { scenario: 'reuse', outcome: 'IllegalStateException' },
  ],
  'mj-lambdas': [
    { scenario: 'plain', outcome: 'One instance, reused' },
    { scenario: 'mutate', outcome: 'Compile error' },
    { scenario: 'mref', outcome: 'NullPointerException at creation' },
  ],
  'spring-aop': [
    { scenario: 'ok', outcome: 'OrderId returned' },
    { scenario: 'noreturn', outcome: 'AopInvocationException' },
    { scenario: 'order', outcome: 'AccessDeniedException; logging never ran' },
  ],
  'spring-proxies': [
    { scenario: 'jdk', outcome: 'Call intercepted (JDK proxy)' },
    { scenario: 'final', outcome: 'NullPointerException in a final method' },
    { scenario: 'type', outcome: 'BeanNotOfRequiredTypeException' },
  ],
  'spring-circular': [
    { scenario: 'ctor', outcome: 'BeanCurrentlyInCreationException' },
    { scenario: 'allowed', outcome: 'Context starts' },
    { scenario: 'extract', outcome: 'Context starts, no cycle' },
  ],
  'spring-lifecycle': [
    { scenario: 'full', outcome: 'Bean ready, then cleanly destroyed' },
    { scenario: 'npe', outcome: 'BeanCreationException (NullPointerException)' },
    { scenario: 'tx', outcome: 'Seed runs without a transaction' },
  ],
  'spring-scopes': [
    { scenario: 'trap', outcome: 'Everyone shares cart #1' },
    { scenario: 'provider', outcome: 'New cart per call' },
    { scenario: 'noreq', outcome: 'ScopeNotActiveException' },
  ],
  'spring-ioc-di': [
    { scenario: 'one', outcome: 'Context starts' },
    { scenario: 'two', outcome: 'NoUniqueBeanDefinitionException' },
    { scenario: 'qualifier', outcome: 'Context starts' },
    { scenario: 'missing', outcome: 'NoSuchBeanDefinitionException' },
  ],
  'data-transactional': [
    { scenario: 'happy', outcome: '200 OK', table: { orders: '✓ Committed', audit_log: '✓ Committed' } },
    { scenario: 'self', outcome: 'IllegalStateException', table: { orders: '✓ Committed' } },
    { scenario: 'swallow', outcome: 'UnexpectedRollbackException', table: { orders: '✗ Rolled back' } },
    { scenario: 'new', outcome: 'IllegalStateException', table: { orders: '✗ Rolled back', audit_log: '✓ Committed' } },
    { scenario: 'nested', outcome: 'NestedTransactionNotSupportedException' },
  ],
};

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.xml': 'application/xml', '.txt': 'text/plain', '.json': 'application/json' };
async function tryFile(p) { try { const s = await stat(p); return s.isFile() ? p : null; } catch { return null; } }

// Mimics Vercel: exact file, then cleanUrls (.html), then SPA fallback to index.html (not for /assets).
const server = http.createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const safe = path.normalize(url).replace(/^(\.\.[/\\])+/, '');
  const base = path.join(ROOT, safe);
  if (!base.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  let file = (url === '/' ? await tryFile(path.join(ROOT, 'index.html')) : null)
    || (await tryFile(base)) || (await tryFile(base + '.html'));
  let status = 200;
  if (!file) {
    if (url.startsWith('/assets/')) { res.writeHead(404).end('not found'); return; }
    file = path.join(ROOT, 'index.html');
  }
  res.writeHead(status, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  res.end(await readFile(file));
});
await new Promise((r) => server.listen(0, r));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;

const problems = [];
const fail = (route, msg) => problems.push(`${route}: ${msg}`);

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['clipboard-read', 'clipboard-write'] });

async function checkLesson(page, route, id) {
  const demo = page.locator(`[data-demo="${id}"]`);
  if (!(await demo.count()) || !(await demo.locator('*').count())) { fail(route, 'demo did not render'); return; }
  for (const c of DEMO_CHECKS[id] || []) {
    await demo.locator(`[data-scenario="${c.scenario}"]`).click();
    await demo.locator('[data-ctl="next"]').click();
    if ((await demo.getAttribute('data-step')) !== '0') fail(route, `scenario ${c.scenario}: Step did not advance`);
    await demo.locator('[data-ctl="next"]').click();
    if (!(await demo.locator('.fl-edge.now').count())) fail(route, `scenario ${c.scenario}: no arrow drawn for the current hop`);
    await demo.locator('[data-ctl="end"]').click();
    const out = await demo.locator('[data-outcome]').getAttribute('data-outcome');
    if (out !== c.outcome) fail(route, `scenario ${c.scenario}: outcome "${out}", expected "${c.outcome}"`);
    for (const [t, want] of Object.entries(c.table || {})) {
      const got = (await demo.locator(`td[data-table="${t}"]`).textContent())?.trim();
      if (got !== want) fail(route, `scenario ${c.scenario}: ${t} "${got}", expected "${want}"`);
    }
  }
  // Answer every quiz/predict form (first option), then every review card.
  for (const form of await page.locator('form.qcard').all()) {
    await form.locator('input[type=radio]').first().check();
    await form.locator('button[type=submit]').click();
    if (!(await form.locator('.fb.ok, .fb.bad').count())) fail(route, 'quiz feedback missing');
  }
  for (const card of await page.locator('form.rcard').all()) {
    for (const fs of await card.locator('fieldset').all()) await fs.locator('input[type=radio]').first().check();
    await card.locator('button[type=submit]').click();
    if (!(await card.locator('.fb [class="pts"], .fb .pts').count())) fail(route, 'review score missing');
  }
  const done = await page.locator('.finish[data-complete="true"]').count();
  if (!done) fail(route, 'assessment did not complete');
  const xp = await page.evaluate(() => { try { return JSON.parse(localStorage.getItem('sbjip.progress.v1')).xp; } catch { return null; } });
  if (!(xp > 0)) fail(route, `XP not recorded (got ${xp})`);
  // Code windows: every block has a Copy button and nothing scrolls sideways.
  const code = await page.evaluate(() => [...document.querySelectorAll('pre.code')].map((p) => ({
    copy: !!p.closest('.codebox')?.querySelector('.cb-copy'), wide: p.scrollWidth - p.clientWidth })));
  if (code.some((c) => !c.copy)) fail(route, `${code.filter((c) => !c.copy).length} code blocks without a Copy button`);
  if (code.some((c) => c.wide > 1)) fail(route, `${code.filter((c) => c.wide > 1).length} code blocks scroll sideways`);
  const copyBtn = page.locator('.cb-copy:visible').first();
  await copyBtn.click();
  await page.waitForTimeout(250);
  if (!/Copied ✓/.test(await copyBtn.textContent())) fail(route, `Copy button said "${await copyBtn.textContent()}"`);
  const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
  if (!clip.trim()) fail(route, 'clipboard is empty after Copy');
  // Keyboard: the first scenario tab must be reachable and show a focus style.
  await page.locator('[data-scenario]').first().focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  const outline = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
  if (outline === 'none') fail(route, 'focused control has no visible outline');
}

for (const route of ROUTES) {
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') fail(route, `console error: ${m.text()}`); });
  page.on('pageerror', (e) => fail(route, `page error: ${e.message}`));
  page.on('response', (r) => { if (r.status() >= 400) fail(route, `HTTP ${r.status()} ${r.url()}`); });
  try {
    await page.goto(ORIGIN + route, { waitUntil: 'networkidle' });
    await page.waitForSelector('html[data-ready="true"]', { timeout: 5000 });
    const h1 = await page.locator('main h1').first().textContent();
    if (!h1?.trim()) fail(route, 'no h1');
    if (/not found/i.test(h1)) fail(route, 'rendered the 404 page');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 0) fail(route, `horizontal overflow of ${overflow}px at 390px`);
    const unlabeled = await page.evaluate(() => [...document.querySelectorAll('button, input, select')]
      .filter((el) => !(el.labels?.length || el.getAttribute('aria-label') || el.textContent.trim())).length);
    if (unlabeled) fail(route, `${unlabeled} controls without a label`);
    const m = route.match(/^\/l\/(.+)$/);
    if (m) await checkLesson(page, route, m[1]);
    // Prerendered HTML must carry real content before JS runs.
    const raw = await (await fetch(ORIGIN + route)).text();
    if (!/<!--ssr-->\s*[\s\S]*<h1>/.test(raw)) fail(route, 'prerendered HTML has no h1');
  } catch (e) {
    fail(route, `exception: ${e.message.split("\n").slice(0, 12).join(" | ")}`);
  }
  await page.close();
}

// Sitemap must list every public route.
const sitemap = await readFile(path.join(ROOT, 'sitemap.xml'), 'utf8').catch(() => '');
for (const r of ROUTES.filter((r) => r !== '/progress' && r !== '/backup')) {
  if (!sitemap.includes(`${r === '/' ? '/' : r}</loc>`)) fail(r, 'missing from sitemap.xml');
}

await browser.close();
server.close();
if (problems.length) { console.log(problems.join('\n')); process.exit(1); }
