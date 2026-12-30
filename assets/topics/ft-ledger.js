// Fintech: double-entry ledgers and money amounts.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const LEDGER = { id: 'ledger', lane: 'side', label: 'Ledger', sub: 'append-only entries' };

const SCENARIOS = [
  {
    id: 'transfer', label: 'A transfer',
    intro: 'Ana sends Ben $40.00. Both hold balances with us, so we owe each of them money.',
    nodes: [
      { id: 'req', label: 'transfer request', sub: '4000 cents, key T-91' },
      { id: 'debit', label: 'debit Ana', sub: '-4000' },
      { id: 'credit', label: 'credit Ben', sub: '+4000' },
      { id: 'check', label: 'sum = 0?', sub: 'before commit' },
      LEDGER,
    ],
    steps: [
      { node: 'req', text: 'The amount arrives as whole cents with a unique key.' },
      { node: 'debit', text: 'One entry lowers what we owe Ana.' },
      { node: 'credit', text: 'A second entry raises what we owe Ben by the same amount.' },
      { node: 'check', text: 'The two entries must add up to zero. If not, nothing is saved.' },
      { node: 'ledger', text: 'Both entries are written in one database transaction, under one journal id.', kind: 'ok' },
    ],
    outcome: { text: 'Two entries, sum zero', ok: true, facts: [['Money created', 'none'], ['Balance', 'the sum of the entries']] },
  },
  {
    id: 'fee', label: 'Splitting with rounding',
    intro: 'A $100.00 payment is shared equally by three sellers. 10000 cents does not divide by 3.',
    nodes: [
      { id: 'amount', label: '10000 cents' },
      { id: 'divide', label: '3333 each', sub: '9999 in total' },
      { id: 'rest', label: '1 cent left' },
      { id: 'give', label: '3334, 3333, 3333', sub: 'fixed order' },
      LEDGER,
    ],
    steps: [
      { node: 'amount', text: 'Start from the whole amount in cents.' },
      { node: 'divide', text: 'Integer division gives each seller 3333.' },
      { node: 'rest', text: 'One cent has no owner. Rounding each share separately would lose it.', kind: 'warn' },
      { node: 'give', text: 'A written rule gives the leftover cents out, here to the first seller.' },
      { node: 'ledger', text: 'The shares add up to exactly 10000, so the journal balances.', kind: 'ok' },
    ],
    outcome: { text: 'Every cent has an owner', ok: true, facts: [['Rule', 'allocate, do not round each share'], ['Order', 'fixed, so a re-run matches']] },
  },
  {
    id: 'reverse', label: 'Fixing a mistake',
    intro: 'Support finds that a $25.00 fee was charged by mistake last week.',
    nodes: [
      { id: 'wrong', label: 'wrong entry', sub: 'fee -2500' },
      { id: 'update', label: 'UPDATE the row?', sub: 'history changes' },
      { id: 'reverse', label: 'reversal journal', sub: '+2500, links to J-17' },
      { id: 'balance', label: 'balance is right' },
      LEDGER,
    ],
    steps: [
      { node: 'wrong', text: 'The entry was part of last week\'s statement and reports.' },
      { node: 'update', text: 'Editing it would make old reports wrong and hide who changed what.', kind: 'bad' },
      { node: 'reverse', text: 'A new journal moves the money back and points at the original.' },
      { node: 'ledger', text: 'Both journals stay. Anyone can see the mistake and the correction.', kind: 'tx' },
      { node: 'balance', text: 'The balance today is correct, and last week\'s reports can still be reproduced.', kind: 'ok' },
    ],
    outcome: { text: 'Corrected without editing history', ok: true, facts: [['Rule', 'never UPDATE or DELETE entries'], ['Link', 'reversal points to the original']] },
  },
  {
    id: 'hot', label: 'One very busy account',
    intro: 'Every card payment also writes to the same fee account, and payments become slow at 500 per second.',
    nodes: [
      { id: 'pay', label: '500 payments/s' },
      { id: 'lock', label: 'same balance row', sub: 'everyone waits' },
      { id: 'split', label: 'insert entries only', sub: 'no shared row' },
      { id: 'sum', label: 'roll up the balance', sub: 'every few seconds' },
      LEDGER,
    ],
    steps: [
      { node: 'pay', text: 'Each payment updates the customer balance and the fee balance.' },
      { node: 'lock', text: 'The fee balance is one row, so its lock puts all payments in a queue.', kind: 'bad' },
      { node: 'split', text: 'For the fee account we stop updating a balance and only insert entries.' },
      { node: 'ledger', text: 'Inserts do not block each other.', kind: 'tx' },
      { node: 'sum', text: 'A job adds up new entries. The fee balance is a few seconds old, which is fine because nobody spends from it.', kind: 'ok' },
    ],
    outcome: { text: 'No shared lock on the fee account', ok: true, facts: [['Works for', 'accounts nobody spends from'], ['Not for', 'customer balances']] },
  },
];

export const lesson = {
  prefix: 'ftled',
  description: 'Double-entry ledgers for fintech interviews: whole-cent amounts, balanced journals, rounding, reversals instead of edits, and busy accounts.',
  versions: ['Fintech', 'Java 25'],
  related: ['data-locking', 'data-isolation', 'web-idempotency', 'inc-duplicate-payments'],
  basics: {
    what: [
      'A ledger is the record of every movement of money. In double-entry, each movement is written at least twice: where the money left and where it arrived.',
      'The entries of one movement always add up to zero. If they do not, there is a bug, and you find it before the money is gone.',
    ],
    how: [
      'Give every pot of money an account: each customer, fees, the bank account, money on its way.',
      'Write each movement as a journal with two or more entries that add up to zero.',
      'Only ever insert. To fix a mistake, write a new journal that reverses the old one.',
      'Store amounts as whole minor units (cents) together with the currency.',
      'Keep a balance next to the entries for speed, and check often that it equals their sum.',
    ],
    terms: [
      ['Journal', 'One business event, made of balanced entries.'],
      ['Entry', 'One amount on one account.'],
      ['Minor unit', 'The smallest unit of a currency: cents for CAD. JPY has none, and some currencies have three decimals.'],
      ['Available balance', 'What can be spent now: the posted balance minus holds.'],
      ['Suspense account', 'A parking place for money you cannot yet explain.'],
      ['Reversal', 'A new journal that undoes an earlier one.'],
    ],
    example: {
      title: 'Smallest ledger', lang: 'sql',
      code: `create table entry (
  id          bigint generated always as identity primary key,
  journal_id  uuid        not null references journal(id),
  account_id  uuid        not null references account(id),
  amount      bigint      not null check (amount <> 0),  -- minor units
  currency    char(3)     not null,
  created_at  timestamptz not null default now()
);
-- journal.request_key is unique, so a retry cannot post twice`,
    },
    readMore: [
      { title: 'java.util.Currency', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Currency.html', note: 'getDefaultFractionDigits gives the number of decimals' },
      { title: 'BigDecimal', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/math/BigDecimal.html', note: 'exact decimals and rounding modes' },
    ],
  },
  sayIt: 'I model money as an append-only, double-entry ledger. Each business event is one journal whose entries add up to zero per currency, written in a single transaction with a unique request key so a retry cannot post twice. Amounts are whole minor units with a currency, never double. I never edit entries: a mistake gets a reversing journal, so old reports stay reproducible. For reads I keep a balance row updated in the same transaction, and a job checks that it equals the sum of the entries. When customers spend, I lock or conditionally update their balance. For accounts nobody spends from, such as fees, I only insert and roll up later.',
  demoTitle: 'Follow the money',
  demoIntro: 'A transfer, a rounding problem, a correction and a busy account.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Ledger scenarios'),
  code: [
    {
      label: 'Spending safely',
      note: 'The check and the update must be one step. Otherwise two payments can spend the same money.',
      bad: { title: 'Read, then write', code: `long balance = accounts.balance(id);
if (balance >= amount) {
    accounts.setBalance(id, balance - amount);  // another payment may have run
}` },
      good: { title: 'One conditional update, plus entries', code: `@Transactional
void post(Journal j) {                 // j.requestKey() is unique
    journals.insert(j);
    int rows = jdbc.sql("""
            update account set balance = balance - ?
            where id = ? and balance >= ?""")
        .params(j.amount(), j.from(), j.amount()).update();
    if (rows == 0) throw new InsufficientFundsException(j.from());
    accounts.add(j.to(), j.amount());
    entries.insert(j.id(), j.from(), -j.amount());
    entries.insert(j.id(), j.to(), j.amount());
}` },
    },
    {
      label: 'Money type',
      code: `record Money(long minor, Currency currency) {

    Money plus(Money other) {
        if (!currency.equals(other.currency))
            throw new IllegalArgumentException("currency mismatch");
        return new Money(Math.addExact(minor, other.minor), currency);
    }

    /** Splits into n parts that add up exactly. Assumes minor >= 0. */
    List<Money> split(int n) {
        long base = minor / n, rest = minor % n;
        return IntStream.range(0, n)
            .mapToObj(i -> new Money(base + (i < rest ? 1 : 0), currency))
            .toList();
    }
}`,
    },
  ],
  misconceptions: [
    { wrong: 'A balance column is enough.', right: 'It tells you the number but not why. The entries are the evidence, and the balance is a shortcut.' },
    { wrong: 'double is fine if I round at the end.', right: 'double cannot store 0.10 exactly, so sums drift. Use whole minor units or BigDecimal.' },
    { wrong: 'A wrong entry should be updated.', right: 'Reverse it with a new journal. Reports already sent must stay reproducible.' },
    { wrong: 'Every currency has two decimals.', right: 'JPY has zero and KWD has three. Take the number from the currency.' },
  ],
  followUps: [
    { q: 'How do you handle currency exchange?', a: 'Each currency balances on its own. A CAD to USD exchange goes through our own CAD and USD accounts, and the journal stores the rate used.' },
    { q: 'How do you show a balance as of last month?', a: 'Sum the entries up to that date, starting from a stored daily snapshot so you do not read the full history.' },
    { q: 'Posted or available balance?', a: 'Posted is what has settled. Available also subtracts holds such as card authorizations. Spending checks use available.' },
    { q: 'How would you shard a ledger?', a: 'By account. A transfer between shards goes through an in-transit account, with one balanced journal on each side, and an alert when money stays in transit too long.' },
  ],
  review: [
    {
      title: 'The books are off by $312.47',
      brief: 'Finance reports that customer balances add up to $312.47 less than the money in the bank. The gap grows a little every day.',
      evidence: [
        { label: 'Payout split', code: `double share = total / sellers.size();
for (Seller s : sellers) {
    s.credit(Math.floor(share * 100) / 100);   // round down to cents
}` },
        { label: 'Sample', lang: 'text', code: `total=100.00 sellers=3 credited=33.33 x 3 = 99.99
total=50.00  sellers=7 credited=7.14 x 7  = 49.98` },
      ],
      diagnosis: {
        prompt: 'Where does the money go?',
        options: [
          { text: 'Each share is rounded down on its own, so the leftover cents of every split are never credited to anyone.', points: 50, why: 'Right. Both samples lose one or two cents.' },
          { text: 'The bank charges a hidden fee.', points: 0, why: 'The samples already show the loss inside our code.' },
          { text: 'double has rounding errors.', points: 20, why: 'True and worth fixing, but the main loss here is the rounding down.' },
          { text: 'Two payouts run at the same time.', points: 5, why: 'The loss appears in a single split.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Split whole cents with a rule for the remainder, post each payout as a journal that must add up to zero, and reverse or top up the past gaps with new journals.', points: 50, why: 'Best. The zero-sum check would have blocked the first bad payout.' },
          { text: 'Use BigDecimal with HALF_UP for each share.', points: 15, why: 'Separate rounding can still lose or create cents.' },
          { text: 'Write off the difference every month.', points: 5, why: 'It hides the bug and any later one.' },
          { text: 'Update the old balances by hand.', points: 5, why: 'No trail, and the bug remains.' },
        ],
      },
      explain: 'Allocate the whole amount, and let the ledger refuse anything that does not add up to zero.',
    },
    {
      title: 'A customer spent the same $80 twice',
      brief: 'A customer with $100 made two $80 payments within 20 ms from two phones. Both succeeded, and the balance is now $20.',
      evidence: [
        { label: 'PaymentService', code: `@Transactional                                   // READ_COMMITTED
public void pay(UUID id, long amount) {
    Account a = repo.findById(id).orElseThrow();
    if (a.getBalance() < amount) throw new InsufficientFundsException(id);
    a.setBalance(a.getBalance() - amount);       // no @Version on Account
    entries.insert(id, -amount);
}` },
        { label: 'Ledger', lang: 'text', code: `balance column : 2000
sum of entries : 10000 - 8000 - 8000 = -6000` },
      ],
      diagnosis: {
        prompt: 'What happened?',
        options: [
          { text: 'Both transactions read 10000 before either wrote, both passed the check, and the second write replaced the first.', points: 50, why: 'Right. A lost update, visible because balance and entries disagree.' },
          { text: '@Transactional did not start a transaction.', points: 10, why: 'It did. READ_COMMITTED does not stop this pattern.' },
          { text: 'The entries table is wrong.', points: 5, why: 'The entries are the truth here: two payments did happen.' },
          { text: 'The app sent the same payment twice.', points: 10, why: 'They were two real payments from two phones.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Subtract with one conditional UPDATE (balance >= amount) in the same transaction as the entries, and alert when the balance differs from the sum of entries.', points: 50, why: 'Best. The database decides who wins, and the check catches the next bug.' },
          { text: 'Add @Version and retry on conflict.', points: 40, why: 'Also correct. It costs more retries on busy accounts.' },
          { text: 'Add synchronized to pay().', points: 5, why: 'It only works inside one JVM.' },
          { text: 'Block a second payment within one second.', points: 5, why: 'It annoys customers and does not close the gap.' },
        ],
      },
      explain: 'Check and subtract in one step, and compare the balance with the entries all the time.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
