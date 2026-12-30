// Data for /canada: 50 employers in Canada to prepare for, with sources.
// `stated` = the company says it. `reported` = candidates say it. `post` = what a job post asked for.
// `titleOnly` = we saw that a role exists, but could not read the post itself.
export const CHECKED = '30 December 2026';

export const PREP = {
  java: ['Java and Spring in depth', ['spring-proxies', 'data-transactional', 'cc-virtual-threads', 'jvm-gc']],
  ledger: ['Ledgers and money', ['ft-ledger', 'ft-reconciliation']],
  pay: ['Payment flows', ['ft-payment-flows', 'web-idempotency', 'ft-saga-outbox']],
  rails: ['Canadian payment rails', ['ft-canada-rails']],
  risk: ['Fraud, identity and compliance', ['ft-risk-compliance', 'sec-jwt-oauth2']],
  rel: ['Reliability and incidents', ['ft-reliability', 'inc-pool-exhausted', 'mp-observability']],
  events: ['Kafka and events', ['mp-kafka', 'mp-kafka-delivery', 'ft-saga-outbox']],
  k8s: ['Services on Kubernetes', ['mp-platform', 'mp-graceful-shutdown']],
  lead: ['Leadership stories', ['st-stories', 'st-role']],
  design: ['Design and trade-offs', ['st-design-doc', 'ft-reliability']],
  migrate: ['Migrations across teams', ['st-migration']],
};

const LINKEDIN = ['LinkedIn Top Companies in Canada 2026', 'https://www.fintech.ca/2026/05/05/big-banks-annual-list-top-companies-linkedin/'];
const LEVELS = ['levels.fyi: Canada software pay', 'https://www.levels.fyi/leaderboard/Software-Engineer/All-Levels/country/Canada'];
const BUILTIN_FIN = ['Built In: fintech companies in Canada', 'https://builtin.com/articles/fintech-companies-canada'];

export const GROUPS = [
  {
    id: 'pay', title: 'Fintech and payments', blurb: 'The closest match for payment and ledger experience. Most of them use other languages than Java, so ask whether you can interview in Java.',
    list: [
      { name: 'Stripe', where: 'Toronto, or remote in Ontario', post: 'Staff role in risk engineering: 10+ years, CA$208,000 to 312,000.', links: [['Staff job post', 'https://stripe.com/careers/listing/staff-software-engineer-risk-engineering/8120494?gh_jid=8120494']],
        reported: 'A staff candidate in Toronto (September 2025) had a screen, then several coding rounds and a behavioural panel of about an hour each. Prep sites also describe a round where you work with an unknown code base.', rlinks: [['Candidate report', 'https://www.jointaro.com/interviews/companies/stripe/experiences/staff-software-engineer-toronto-ontario-september-1-2025-no-offer-negative-a7353ffe'], ['Prep guide', 'https://www.aced.io/companies/stripe']], prep: ['pay', 'risk', 'ledger'] },
      { name: 'Wealthsimple', rtr: true, where: 'Remote in Canada', post: 'Staff role in observability (now closed): Kotlin and Ruby, 8+ years.', links: [['Staff job post', 'https://careers.inovia.vc/companies/wealthsimple/jobs/87371830-staff-software-engineer-observability-platform']],
        reported: 'An older report (Toronto, April 2021): recruiter, one-hour technical screen, a coding task that grows step by step, a review of a past project, and a culture interview. A design question was about matching orders.', rlinks: [['Candidate reports', 'https://www.glassdoor.com.au/Interview/Wealthsimple-Staff-Software-Developer-Interview-Questions-EI_IE908271.0,12_KO13,37.htm']], prep: ['ledger', 'rel', 'lead'] },
      { name: 'Affirm', where: 'Remote in Canada, except Quebec', post: 'Staff role on the ledger team: Python or Kotlin, 8+ years, CA$181,000 to 241,000.', links: [['Staff job post', 'https://job-boards.greenhouse.io/affirm/jobs/7800319003']], prep: ['ledger', 'events', 'design'] },
      { name: 'Block (Square, Cash App)', where: 'Toronto or remote', post: 'Staff role in cards: about 12 years, and use of AI coding tools.', links: [['Staff job post', 'https://block.xyz/careers/jobs/5196196008']], stated: 'Says that it may use automated AI tools to evaluate applications.', prep: ['pay', 'risk', 'design'] },
      { name: 'Brex', where: 'Vancouver, 3 days in the office', post: 'Staff role in banking: 8+ years, and influence without authority.', links: [['Staff job post', 'https://www.brex.com/careers/8618063002']], prep: ['ledger', 'pay', 'lead'] },
      { name: 'Coinbase', where: 'Remote', stated: 'In March 2024: recruiter, online tests including CodeSignal, up to four interviews, and a work trial. An older post (2021) describes pair programming, manager interviews and system design.', links: [['How to interview (2024)', 'https://www.coinbase.com/blog/how-to-interview-at-coinbase'], ['Engineering interviews (2021)', 'https://www.coinbase.com/blog/how-coinbase-interviews-for-engineering-roles'], LEVELS], prep: ['ledger', 'risk', 'design'] },
      { name: 'Relay', where: 'Waterloo region and Toronto area', post: 'Senior role: TypeScript, Node and AWS, CA$175,500 to 214,500.', stated: '45-minute first call, 60 minutes of live coding, 60 minutes with two engineering leaders, a take-home system design with a 60-minute review, and a 45-minute talk in person with leadership.', links: [['Job post with the process', 'https://jobs.generalcatalyst.com/companies/relay-2-55ff0b72-3815-4654-a7c2-9ddffe26b2d6/jobs/100277265-senior-software-engineer-ii-multiple-teams']], prep: ['pay', 'design', 'lead'] },
      { name: 'KOHO', rtr: true, where: 'Remote', post: 'Staff backend role (now closed): Go, CA$170,000 to 210,000.', links: [['Staff job post', 'https://jobs.drivecapital.com/companies/koho-financial/jobs/37026940-staff-developer-backend']], prep: ['rails', 'pay', 'ledger'] },
      { name: 'Neo Financial', where: 'Calgary, in the office', post: 'Staff role: TypeScript, Node, MongoDB and AWS, 9+ years. It names idempotency, distributed transactions and event sourcing.', links: [['Staff job post', 'https://ats.rippling.com/neo-financial/jobs/96225f8a-ec1a-43ca-bf02-9fd811660bb3']], prep: ['pay', 'ledger', 'events'] },
      { name: 'Float', where: 'Toronto, partly in the office', post: 'Full-stack role: Python and Django, with TypeScript and React as a plus. Not a staff post.', stated: 'Says that it may use AI in hiring, and that people decide.', links: [['Job post', 'https://careers.inovia.vc/companies/float-2-ec794b77-e166-477b-9a69-8e747aa86dd9/jobs/69399149-full-stack-development']], prep: ['pay', 'rails', 'risk'] },
      { name: 'Questrade and Questbank', rtr: true, where: 'Toronto area', titleOnly: 'Principal software engineer at Questbank.', links: [['Listing', 'https://www.careerbeacon.com/en/job-4/3221948/questrade-financial-group/principal-software-engineer-questbank']], prep: ['rails', 'ledger', 'migrate'] },
      { name: 'Interac', where: 'Toronto', post: 'Senior role (now closed): Java, Spring Boot and Kubernetes.', links: [['Job post', 'https://builtin.com/job/senior-software-developer/8852240']], java: true, prep: ['java', 'rails', 'rel'] },
      { name: 'Moneris', where: 'Toronto, partly in the office', post: 'API architect (closed in December 2026): .NET, Java or Node, Azure and NoSQL, 7+ years.', java: true, links: [['Job post', 'https://builtintoronto.com/job/api-architect/10623325']], prep: ['pay', 'risk', 'design'] },
      { name: 'Nuvei', where: 'Ask about the city', titleOnly: 'Backend team lead for Java.', java: true, links: [['Listing', 'https://www1.communitech.ca/companies/nuvei/jobs/51714481-be-team-lead-java']], prep: ['java', 'pay', 'risk'] },
      { name: 'Shopify', where: 'Remote', stated: 'A guide from July 2022 describes a "Life Story" talk (1 hour), a coding task (40 minutes), pair programming (75 to 90 minutes) and a technical deep dive (60 minutes). The careers page now asks you to show what you have built instead of a resume.', links: [['Interview guide', 'https://shopify.engineering/nail-your-technical-shopify-interview'], ['Careers questions', 'https://www.shopify.com/careers/faq']], prep: ['lead', 'pay', 'design'] },
      { name: 'Lightspeed', where: 'Ottawa, Toronto or remote', post: 'Staff role: React with Node, Java or Go.', java: true, links: [['Staff job post', 'https://job-boards.greenhouse.io/lightspeedhq/jobs/7189462']], prep: ['pay', 'java', 'design'] },
      { name: 'Mastercard', where: 'Vancouver', post: 'Lead engineer: Java and Spring. The post has no date.', java: true, links: [['Job post', 'https://www.cs.ubc.ca/job/lead-software-engineer']], prep: ['java', 'pay', 'risk'] },
      { name: 'Visa', where: 'Ask about Canadian locations', titleOnly: 'Staff Java engineer. We could not confirm a Canadian location.', java: true, links: [['Listing', 'https://smartrecruiters.com/Visa/744000052608547']], prep: ['java', 'pay', 'risk'] },
      { name: 'Adyen', where: 'Toronto office. Ask whether engineering roles are based there', java: true, post: 'Its engineering posts are often for Java. The ones we saw did not name Canada.', links: [BUILTIN_FIN], prep: ['pay', 'ledger', 'rel'] },
      { name: 'Remitly', where: 'Burnaby, Tuesday to Thursday in the office', post: 'Principal role on identity checks: 10+ years, KYC and OAuth.', links: [['Principal job post', 'https://careers.remitly.com/job/23354037/principal-engineer-verification-platform/']], prep: ['risk', 'rails', 'design'] },
      { name: 'Trulioo', where: 'Vancouver', titleOnly: 'Staff and architect roles.', links: [['Listing', 'https://app.welcometothejungle.com/jobs/aaTO1OBq/company']], prep: ['risk', 'rel', 'design'] },
      { name: 'Kraken', where: 'Remote. Ask whether the role is open in Canada', post: 'Senior staff platform role (closed in April 2026): C++, Go or Rust, 10+ years.', links: [['Staff job post', 'https://builtin.com/job/senior-staff-software-engineer-rust-platform/8888144'], LEVELS], prep: ['ledger', 'risk', 'rel'] },
      { name: 'Payments Canada', where: 'Ottawa area', titleOnly: 'Senior solution architect.', links: [['Listing', 'https://www.jobs.ca/job/48fa2938-d71f-4b45-b5a7-859f7bb323ce']], prep: ['rails', 'rel', 'design'] },
      { name: 'Paramount Commerce', where: 'Remote, head office in Toronto', post: 'Senior role: Go and Kubernetes, 8+ years, payments experience, CA$145,000 to 190,000.', stated: 'Uses AI tools to help with resume screening, notes and scheduling. People make the decisions.', rtr: true, links: [['Job post', 'https://jobs.workable.com/jobs/b47ac0d6-11e9-49ec-b3bf-321d8596f7a1.md']], prep: ['rails', 'pay', 'k8s'] },
      { name: 'Intuit', where: 'Toronto', post: 'Staff backend role: Java for 8+ years, GraphQL, AWS, Kubernetes and AI-assisted coding.', java: true, links: [['Staff job post', 'https://jobs.intuit.com/job/toronto/staff-software-developer-backend-engineering/27595/99493492496']], prep: ['java', 'k8s', 'lead'] },
    ],
  },
  {
    id: 'bank', title: 'Banks, insurers and markets', blurb: 'The most Java and Spring. Titles differ: "Lead", "Principal", "Senior Manager" or "VP" can mean staff-level work, so ask about scope and pay.',
    list: [
      { name: 'RBC', where: 'Toronto and other cities', titleOnly: 'Staff engineer.', reported: 'Senior developers between July and October 2026 describe a call with the manager, two technical panels and a final talk with a director. Another had one panel of six people.', rlinks: [['Candidate reports', 'https://www.glassdoor.co.uk/Interview/RBC-Sr-Developer-Interview-Questions-EI_IE3358.0,3_KO4,16.htm']], links: [LINKEDIN], prep: ['java', 'rails', 'lead'] },
      { name: 'TD', where: 'Toronto and other cities', titleOnly: 'Staff software engineer.', stated: 'Three steps: explore, apply, interview. The interview may be in person.', links: [['TD: getting started', 'https://careers.td.com/getting-started'], ['Listing', 'https://www.careerbeacon.com/en/job-22/3565516/td-bank/staff-software-engineer'], LINKEDIN], prep: ['java', 'rails', 'lead'] },
      { name: 'Scotiabank', where: 'Toronto', stated: 'Six steps: apply, first talk by phone or video, a test for some roles, interview, checks, references. AI is not allowed during recruitment.', links: [['How to apply', 'https://www.scotiabank.com/careers/en/careers/how-to-apply.html']],
        reported: 'A senior developer in Toronto (March 2026) had a panel of two, a panel in the office about production problems, and a talk with a senior director.', rlinks: [['Candidate reports', 'https://www.glassdoor.ie/Interview/Scotiabank-Senior-Software-Developer-Interview-Questions-EI_IE11013.0,10_KO11,36.htm']], prep: ['java', 'rel', 'lead'] },
      { name: 'BMO', where: 'Toronto', post: 'Senior developer for payment systems (August 2026, now closed): Java, Spring Boot and AWS, 7+ years of Java, $75,900 to 141,900.', java: true, links: [['Job post', 'https://builtintoronto.com/job/senior-software-developer-java-aws-payment-systems/10211262'], LINKEDIN], prep: ['java', 'rails', 'pay'] },
      { name: 'CIBC', where: 'Toronto', post: 'Senior consultant, backend (now closed): Java, Spring Boot and system design, 10+ years.', java: true, links: [['Job post', 'https://builtin.com/job/sr-consultant-back-end-developer/9236483'], LINKEDIN], prep: ['java', 'design', 'pay'] },
      { name: 'National Bank', where: 'Montreal, partly in the office', post: 'Senior lead backend (December 2026): Java, Spring, Kafka and AWS. French and English.', java: true, links: [['Job post (French)', 'https://emplois.bnc.ca/en_CA/careers/JobDetail/P6I80-DEVELOPPEUR-PRINCIPAL-BACK-END/32872'], LINKEDIN], prep: ['java', 'events', 'rails'] },
      { name: 'Desjardins', where: 'Montreal or Lévis', post: 'Java tech lead: Java, Spring and Angular. French is required.', java: true, links: [['Job post', 'https://desjardins-workplace.relevance.studio/en/job-detail/1-138d3dc2e36d100421470621e1f30000-java-tech-lead-montreal-levis'], LINKEDIN], prep: ['java', 'migrate', 'lead'] },
      { name: 'Capital One', where: 'Toronto', reported: 'A lead engineer (June 2026, place not given): a CodeSignal test, then a "Power Day" of four rounds: case, behavioural, system design and technical.', rlinks: [['Candidate report', 'https://www.glassdoor.ca/Interview/Capital-One-Interview-E3736-RVW104358578.htm']], links: [LINKEDIN], prep: ['design', 'lead', 'pay'] },
      { name: 'Citi', where: 'Mississauga, partly in the office', post: 'Lead Java engineer, vice president: Java, Spring, Kafka, Kubernetes and Python for AI, CA$120,800 to 170,800.', java: true, links: [['Job post', 'https://jobs.citi.com/job/mississauga/lead-java-engineer-vice-president/287/104602926688'], LINKEDIN], prep: ['java', 'events', 'k8s'] },
      { name: 'Morgan Stanley', where: 'Montreal, partly in the office', post: 'Java tech lead (August 2026, now closed): 10+ years, with 3 to 5 in technical leadership, event-driven systems.', java: true, links: [['Job post', 'https://jobs.anitab.org/companies/morgan-stanley/jobs/89723038-java-tech-lead-cash-confirmations-hybrid'], LINKEDIN], prep: ['java', 'rel', 'design'] },
      { name: 'Manulife', where: 'Toronto or Waterloo', post: 'Lead full-stack (now closed): Java, Spring Boot and Azure, 10+ years, CA$113,000 to 210,000.', java: true, links: [['Job post', 'https://jobs.anitab.org/companies/john-hancock-manulife/jobs/98784699-lead-full-stack-engineer']], prep: ['java', 'migrate', 'risk'] },
      { name: 'Sun Life', where: 'Toronto, partly in the office', post: 'Staff engineer at its PinnacleCare unit: Java and React, 8+ years.', java: true, links: [['Staff job post', 'https://www.theladders.com/job/staff-engineer-pinnaclecare-toronto-on_87064076']], prep: ['java', 'design', 'lead'] },
      { name: 'Intact', where: 'Montreal and one more city, partly in the office', post: 'Principal, software engineering (now closed): Java, Spring Boot, cloud and finance systems, 10+ years, $161,600 to 197,500.', java: true, links: [['Job post', 'https://simplify.jobs/p/4129119c-9375-41ce-adff-72fe2396b4a2/Principal-Software-Engineering']], prep: ['java', 'migrate', 'lead'] },
      { name: 'TMX Group', where: 'Toronto', titleOnly: 'Senior full-stack Java developer.', java: true, links: [['Listing', 'https://builtin.com/job/senior-full-stack-java-developer/7600284']], prep: ['java', 'rel', 'events'] },
      { name: 'CPP Investments', where: 'Toronto', post: 'Lead engineer, finance systems: Python, C++ or Java.', java: true, links: [['Job post', 'https://www.smartrecruiters.com/CPPInvestmentsInvestissementsRPC/744000060017740-lead-engineer-finance-systems-enterprise-systems-technology']], prep: ['java', 'ledger', 'design'] },
    ],
  },
  {
    id: 'tech', title: 'Large tech companies', blurb: 'Clear levels and often higher pay, but harder coding and design rounds. Your level depends strongly on your leadership stories.',
    list: [
      { name: 'Amazon', where: 'Vancouver, Toronto', stated: 'For SDE III: a 60-minute phone screen, then five interviews of 55 minutes. Each has questions about the Leadership Principles. They want real code, not pseudocode, and answer within five business days.', links: [['SDE III guide', 'https://atoz.amazon/en-us/jobs/hiring-process/interview-prep/software-development-engineer-iii'], LINKEDIN], prep: ['lead', 'design', 'rel'] },
      { name: 'Google', where: 'Waterloo, Toronto', post: 'Staff role in Google Cloud, Waterloo (now closed): Java or C++.', java: true, links: [['Staff job post', 'https://jobs.anitab.org/companies/google-24698/jobs/76964582-staff-software-developer-google-cloud']], reported: 'In 2026 the press reported a trial that lets candidates use Gemini in one round, for junior and mid-level roles in some US areas.', rlinks: [['News report', 'https://finance.yahoo.com/sectors/technology/articles/asking-kid-math-test-without-151500986.html']], prep: ['design', 'lead', 'rel'] },
      { name: 'Meta', where: 'Toronto, Vancouver. Ask about remote', reported: 'A prep guide for staff (E6): a phone screen, one or two coding rounds, two design rounds, a behavioural round, perhaps a talk about a past project, and team matching.', rlinks: [['Prep guide', 'https://www.hellointerview.com/guides/meta/e6']], links: [LEVELS], prep: ['design', 'lead', 'migrate'] },
      { name: 'Microsoft', where: 'Vancouver', titleOnly: 'Engineering roles on the Microsoft AI site.', links: [['Vancouver roles', 'https://microsoft.ai/job-region/vancouver-canada/']], prep: ['design', 'lead', 'rel'] },
      { name: 'DoorDash', where: 'Toronto', post: 'Staff backend role: Postgres, Redis and RabbitMQ, with Java or Kotlin as a plus.', java: true, stated: 'In March 2026 it wrote that a 60-minute working session with AI tools replaces its coding rounds. Using AI is required there.', links: [['Staff job post', 'https://careersatdoordash.com/jobs/staff-software-engineer-backend/8072115'], ['How they interview with AI', 'https://careersatdoordash.com/?p=15763']], prep: ['pay', 'events', 'design'] },
      { name: 'Instacart', where: 'Ask about Canadian locations', stated: 'AI rules differ by round, and the interviewer tells you. In non-technical talks, do not use AI unless they ask you to.', links: [['AI guide for candidates', 'https://www.instacart.careers/ai-usage-guide'], LEVELS], prep: ['pay', 'design', 'lead'] },
      { name: 'Okta', where: 'Toronto, partly in the office', post: 'Staff role (November 2026): Java, Kotlin or Go, 8+ years, CA$160,000 to 220,000.', java: true, links: [['Staff job post', 'https://jobs.anitab.org/companies/okta/jobs/100248942-staff-software-engineer'], LINKEDIN], prep: ['java', 'risk', 'rel'] },
      { name: 'ServiceNow', where: 'Toronto, partly in the office', post: 'Staff systems engineer: Go, Python or Java, CA$125,700 to 220,000. It needs a federal security screening (Reliability Status).', java: true, links: [['Staff job post', 'https://builtintoronto.com/job/staff-systems-engineer/10541910'], LINKEDIN], prep: ['rel', 'k8s', 'java'] },
      { name: 'SAP', where: 'Several Canadian cities', links: [['SAP jobs in Canada', 'https://jobs.sap.com/go/Career-Fair-Canada/8852901/'], LINKEDIN], prep: ['java', 'migrate', 'design'] },
      { name: 'Faire', where: 'Ask about the city', titleOnly: 'Staff engineer.', links: [['Listing', 'https://job-boards.greenhouse.io/faire/jobs/8964438002'], LEVELS], prep: ['pay', 'design', 'lead'] },
    ],
  },
];

export const NO_PROCESS = 'We found no published interview process. Ask the recruiter for the rounds.';
export const RTR_NOTE = 'One of the eight first members of the Real-Time Rail.';

export const INTRO = {
  title: '50 Canadian employers to prepare for',
  lead: 'What they ask for, what is known about their interviews, and which lessons help. For senior and staff engineers, with fintech first.',
  how: [
    'This is our own list, not an official ranking. An employer is here for one or more of these reasons: a recent senior, lead or staff engineering role in Canada, a place on LinkedIn\'s 2026 list of top companies in Canada, a place on the levels.fyi pay list for Canada, or a part in Canada\'s new Real-Time Rail.',
    'Half of the list is fintech and payments. The rest is split between banks, insurers and large tech companies, with Java roles preferred.',
    '"The company says" comes from its own pages. "Candidates say" comes from reports on other sites. Those are single experiences, can be old, and we cannot check them.',
  ],
  facts: [
    ['AI in interviews', 'The rules are opposite from company to company. Scotiabank forbids it, and DoorDash requires it in one round. Ask before each round.', 'https://careersatdoordash.com/?p=15763', 'DoorDash'],
    ['Pay in Ontario', 'Since January 2026, employers with 25 or more people must show the pay or a range in public job posts, unless the pay goes above $200,000.', 'https://www.littler.com/news-analysis/asap/canada-new-ontario-job-posting-requirements-force-january-1-2026', 'Littler'],
    ['Answers in Ontario', 'The same rules say that they must tell you within 45 days of the interview whether a decision was made. They may not ask for "Canadian experience" in the post.', 'https://www.littler.com/news-analysis/asap/canada-new-ontario-job-posting-requirements-force-january-1-2026', 'Littler'],
  ],
  order: [
    ['Start with the level', 'Learn what staff means and choose ten employers from this list.', ['st-role']],
    ['Learn the money topics', 'Most of the employers here move, lend or protect money.', ['ft-ledger', 'ft-payment-flows', 'ft-canada-rails', 'ft-saga-outbox', 'ft-reconciliation', 'ft-risk-compliance', 'ft-reliability']],
    ['Practise leading a design', 'Speak out loud and defend your choices.', ['st-design-doc', 'st-migration']],
    ['Prepare six stories', 'They often decide your level.', ['st-stories']],
    ['Keep coding', 'Three problems a week in DSA Daily, in the language you will use.', []],
  ],
};

export const INTRO_SOURCES = [LINKEDIN, LEVELS, ['Real-Time Rail launch', 'https://www.payments.ca/canada-launches-real-time-rail-bringing-247-payment-infrastructure-national-economy']];
