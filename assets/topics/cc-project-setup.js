// Setting up a Spring Boot project for Claude Code: CLAUDE.md, rules, skills, hooks and permissions.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const RUN = { id: 'run', lane: 'side', label: 'Claude Code', sub: 'reads files, runs tools' };

const SCENARIOS = [
  {
    id: 'short', label: 'A short CLAUDE.md',
    intro: 'Claude Code reads the file CLAUDE.md at the start of every session.',
    nodes: [
      { id: 'cmd', label: 'commands', sub: 'run one test class' },
      { id: 'conv', label: 'conventions', sub: 'money is BigDecimal' },
      { id: 'trap', label: 'traps', sub: 'tests need Docker' },
      { id: 'skip', label: 'left out', sub: 'folder overview' },
      RUN,
    ],
    steps: [
      { node: 'cmd', text: 'The most useful line is how to check the work.' },
      { node: 'conv', text: 'Write down decisions that the code alone does not explain.' },
      { node: 'trap', text: 'Things that cost you an hour once also belong here.' },
      { node: 'skip', text: 'The agent sees the folders by itself. Each extra line takes attention from the others.', kind: 'warn' },
      { node: 'run', text: 'Every session starts with the few facts that matter.', kind: 'ok' },
    ],
    outcome: { text: 'Only what the code cannot show', ok: true, facts: [['Where', 'in the root of the repository'], ['Test for a line', 'would the agent get it wrong without it?']] },
  },
  {
    id: 'hope', label: 'A rule it may forget',
    intro: 'CLAUDE.md says: "Never change old Flyway migrations." After three weeks, it happens anyway.',
    nodes: [
      { id: 'line', label: 'line in the file', sub: 'followed almost always' },
      { id: 'edit', label: 'V7 is edited', sub: 'seemed useful' },
      { id: 'check', label: 'checksum error', sub: 'start fails' },
      { id: 'hook', label: 'needs a hook', sub: 'not a longer sentence' },
      RUN,
    ],
    steps: [
      { node: 'line', text: 'The text guides the model. It does not force it.' },
      { node: 'run', text: 'In a long session the agent decides that a small correction is fine.', kind: 'warn' },
      { node: 'edit', text: 'An old migration is changed.', kind: 'bad' },
      { node: 'check', text: 'Flyway compares checksums, and the application no longer starts on existing databases.', kind: 'bad' },
      { node: 'hook', text: 'Capital letters will not fix this. A rule without exceptions must be enforced by a program.' },
    ],
    outcome: { text: 'A guideline is not a guarantee', ok: false, facts: [['Guideline', 'CLAUDE.md'], ['Guarantee', 'hook, deny rule, CI']] },
  },
  {
    id: 'hook', label: 'A hook stops it',
    intro: 'Now a small script runs before each edit.',
    nodes: [
      { id: 'want', label: 'agent wants to edit', sub: 'V7__fee.sql' },
      { id: 'pre', label: 'PreToolUse hook', sub: 'checks the path' },
      { id: 'no', label: 'exit code 2', sub: 'blocked, with a reason' },
      { id: 'new', label: 'creates V12', sub: 'a new migration' },
      RUN,
    ],
    steps: [
      { node: 'want', text: 'The agent starts an edit.' },
      { node: 'run', text: 'Before the tool runs, Claude Code calls your script.', kind: 'tx' },
      { node: 'pre', text: 'The path is inside db/migration, and the file already exists.' },
      { node: 'no', text: 'Exit code 2 blocks the edit, and the message goes back to the agent.' },
      { node: 'new', text: 'It reads the reason and adds a new migration.', kind: 'ok' },
    ],
    outcome: { text: 'Blocked every time, with a reason', ok: true, facts: [['Before an edit', 'PreToolUse'], ['When it wants to finish', 'Stop']] },
  },
  {
    id: 'skill', label: 'A workflow as a skill',
    intro: 'You type the same instructions for each new rule: read the spec, one failing test, least code, commit.',
    nodes: [
      { id: 'again', label: 'same text', sub: 'every day' },
      { id: 'file', label: 'SKILL.md', sub: '.claude/skills/tdd/' },
      { id: 'call', label: '/tdd rule 3' },
      { id: 'team', label: 'whole team', sub: 'same steps' },
      RUN,
    ],
    steps: [
      { node: 'again', text: 'Each time you forget a different detail.' },
      { node: 'file', text: 'Write the steps down once and commit the file.' },
      { node: 'call', text: 'Now one short command starts the workflow.' },
      { node: 'run', text: 'The full text is loaded only when the skill is used, so other work is not affected.', kind: 'tx' },
      { node: 'team', text: 'Everybody works the same way, and improvements reach all of them.', kind: 'ok' },
    ],
    outcome: { text: 'One command, same steps for all', ok: true, facts: [['CLAUDE.md', 'facts for every session'], ['Skill', 'steps for one kind of work']] },
  },
];

export const lesson = {
  prefix: 'ccset',
  description: 'Set up a Spring Boot project for Claude Code: a short CLAUDE.md, rules for parts of the code, skills for repeated workflows, and hooks and deny rules for what must never happen.',
  versions: ['Claude Code', 'Spring Boot 4.x'],
  basics: {
    what: [
      'An AI agent starts each session without knowing your team\'s habits. A few files in the repository tell it what it cannot see in the code.',
      'There are two kinds. Some give guidance, which the agent usually follows. Others are enforced by a program every time.',
    ],
    how: [
      'CLAUDE.md: commands, conventions and traps. Keep it short.',
      'Rules in .claude/rules/: guidance for one part of the code, such as the web layer.',
      'Skills in .claude/skills/: a workflow that you start by name.',
      'Hooks in .claude/settings.json: your scripts, run at fixed moments.',
      'Permissions: what the agent may do, must ask for, or can never do.',
    ],
    terms: [
      ['CLAUDE.md', 'Project notes that are read in every session.'],
      ['Skill', 'A saved set of instructions, started with /name or when it fits.'],
      ['Hook', 'Your command, run by Claude Code at a fixed moment.'],
      ['Deny rule', 'Something that the agent is never allowed to do.'],
      ['Subagent', 'A helper with its own context, for example for reviews.'],
    ],
    example: {
      title: 'CLAUDE.md for a Spring Boot service', lang: 'text',
      code: `# Commands
- One test class: ./mvnw -q test -Dtest=FeePolicyTest
- Everything before a commit: ./mvnw verify

# Conventions
- Money is BigDecimal with 2 decimals, HALF_UP. Never double.
- Business rules live in domain/. No Spring imports there.
- Specs are in doc/specs/. Read the spec before changing a rule.

# Traps
- Integration tests need Docker to be running.`,
    },
    readMore: [
      { title: 'Best practices for Claude Code', url: 'https://code.claude.com/docs/en/best-practices', note: 'What belongs in CLAUDE.md, and what belongs in a hook' },
      { title: 'Hooks guide', url: 'https://code.claude.com/docs/en/hooks-guide', note: 'Block edits, format files, check before finishing' },
    ],
  },
  sayIt: 'I prepare the repository so the agent does not have to guess. CLAUDE.md is short: how to run one test, our conventions such as BigDecimal for money, and known traps. Things that the agent can read from the code do not belong there. For workflows that we repeat I write skills, so the team starts them with one command. And I separate guidance from guarantees. "Prefer constructor injection" can be a line of text. "Never change an old migration" is a hook that blocks the edit, because a model follows text almost always, and almost is not enough there. CI still runs everything, whatever happened on my machine.',
  demoTitle: 'Guidance or guarantee?',
  demoIntro: 'What belongs in a text file, and what needs a program.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Project setup scenarios'),
  code: [
    {
      label: 'Hooks', lang: 'text',
      note: '.claude/settings.json. The first hook protects migrations. The second one does not let the agent finish while tests fail.',
      code: `{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Edit|Write",
        "hooks": [
          { "type": "command",
            "command": "\\"$CLAUDE_PROJECT_DIR\\"/.claude/hooks/protect-migrations.sh" }
        ]
      }
    ],
    "Stop": [
      {
        "hooks": [
          { "type": "command", "command": "./mvnw -q test 1>&2 || exit 2" }
        ]
      }
    ]
  }
}`,
    },
    {
      label: 'The script', lang: 'text',
      note: '.claude/hooks/protect-migrations.sh, made executable. It needs jq. New migration files are allowed.',
      code: `#!/bin/bash
path=$(jq -er '.tool_input.file_path // ""') || {
  echo "Blocked: cannot read the hook input" >&2; exit 2; }
path="\${path//\\\\//}"        # Windows paths

if [[ "$path" == *"/db/migration/"* && -e "$path" ]]; then
  echo "Blocked: never change an existing migration. Add a new one." >&2
  exit 2
fi
exit 0`,
    },
    {
      label: 'A skill', lang: 'text',
      note: '.claude/skills/tdd/SKILL.md, started with /tdd.',
      code: `---
name: tdd
description: Implement one rule of a spec with a failing test first
---
Implement this rule: $ARGUMENTS

1. Read the spec in doc/specs/ and find the examples for the rule.
2. Add one failing test. Run it and show the failure.
3. Write the least code that passes. Run the test class.
4. Clean up while everything stays green.
5. Show the diff and stop. Do not change existing tests.`,
    },
    {
      label: 'What goes in CLAUDE.md', lang: 'text',
      bad: { title: 'Long and vague', code: `- Write clean, high-quality code
- IMPORTANT!!! ALWAYS write tests
- src/main/java contains the Java code
- This is a Spring Boot application
... 300 more lines` },
      good: { title: 'Short and useful', code: `- One test class: ./mvnw -q test -Dtest=FeePolicyTest
- Money: BigDecimal, 2 decimals, HALF_UP
- No Spring imports in domain/
- Integration tests need Docker` },
    },
  ],
  misconceptions: [
    { wrong: 'The longer CLAUDE.md is, the better the results.', right: 'Important lines get lost in a long file. Remove what the agent does right without it.' },
    { wrong: 'Writing NEVER in capitals makes a rule safe.', right: 'It is still text. Use a hook or a deny rule if there is no exception.' },
    { wrong: 'A hook on Edit and Write covers every change.', right: 'A shell command can change files too. Add a deny rule, and check the result in CI.' },
    { wrong: 'These files are personal.', right: 'Commit them. The team shares them and reviews changes. Personal notes go into CLAUDE.local.md.' },
  ],
  followUps: [
    { q: 'What must an agent never see?', a: 'Production passwords and customer data. Keep them out of the repository, deny reading files such as .env, and use test data.' },
    { q: 'Is a Stop hook with all tests a good idea?', a: 'Only while the tests are quick, because it runs each time the agent wants to finish. For slow suites, run the unit tests there and the rest in CI.' },
    { q: 'How do you know what to add to CLAUDE.md?', a: 'When the agent makes the same mistake twice, add one line. When it was right without a line for weeks, remove that line.' },
    { q: 'Do these ideas work with other agents?', a: 'Yes. File names differ, and many tools read a file called AGENTS.md. A clear check, short guidance and enforced limits help everywhere.' },
  ],
  quiz: [
    {
      q: 'Which line is most useful in CLAUDE.md?',
      options: ['"Write good code"', '"This is a Java project"', 'The command that runs one test class', 'A list of all folders'],
      answer: 2, explain: 'It lets the agent check its own work. The others are vague or visible in the code.',
    },
    {
      q: 'Old migrations must never be changed. Where does this rule belong?',
      options: ['In CLAUDE.md, in capitals', 'In a PreToolUse hook that blocks the edit', 'In a code comment', 'In the prompt, every time'],
      answer: 1, explain: 'A rule without exceptions has to be enforced by a program.',
    },
    {
      q: 'What does exit code 2 of a PreToolUse hook do?',
      options: ['Blocks the action and sends the message to the agent', 'Ends the session', 'Runs the tool twice', 'Nothing'],
      answer: 0, explain: 'The agent reads the reason and can choose a better way.',
    },
    {
      q: 'You give the same five instructions every day. What do you create?',
      options: ['A longer CLAUDE.md', 'A new repository', 'A deny rule', 'A skill'],
      answer: 3, explain: 'It is loaded only when you use it, and the whole team can start it by name.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
