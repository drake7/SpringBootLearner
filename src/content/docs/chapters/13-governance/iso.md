---
title: ISO standards for software
description: What clients mean when they ask for ISO, and your part in it.
sidebar: { order: 1 }
---

A client says: "Suppliers must meet ISO/IEC 27001." You don't need to be an auditor, but you should know what that asks of you.

**ISO** is the International Organization for Standardization. It publishes standards. It doesn't certify anyone. Independent **certification bodies** audit companies against them.

A standard describes what must be controlled, not how to write code. It won't tell you which language or framework to use.

## The ones you'll hear about

| Standard | About | Can you be certified? |
| --- | --- | --- |
| **ISO 9001** | Quality management: work is defined, reviewed and improved | Yes |
| **ISO/IEC/IEEE 90003** | How to apply ISO 9001 to software | No, it's guidance |
| **ISO/IEC 27001** | Information security management | Yes |
| **ISO/IEC 42001** | AI management systems | Yes |
| **ISO 26262** | Safety of electronic systems in road vehicles | Products and processes are assessed |

They answer different questions, so a client may need several. A car maker could ask for 9001 for quality and 26262 for safety. Software can be well made and still unsafe in a vehicle.

:::note[ISO 9001 has a new edition]
[ISO 9001:2026](https://www.iso.org/quality-management/iso-9001-2026) was published in September 2026 and replaces the 2015 edition. Certified companies have three years to move, so you'll meet both for a while. Ask which edition a contract means.
:::

Other names that come up: **SOC 2** is an auditor's report on a service company's controls, common in North America. **HIPAA** and **GDPR** are laws, not standards.

"Certified" and "aligned with" are different claims. A company can follow a standard without being certified. Never say certified unless there's a certificate, and check what its scope covers.

## From a clause to a pull request

| Step | Who | Example, for 27001 |
| --- | --- | --- |
| 1. Clarify the request | Sales, compliance | Which systems? What evidence, and by when? |
| 2. Assess risk, assign owners | Security or compliance lead | Customer files could be read by the wrong staff |
| 3. Turn it into requirements | Project manager, compliance | "Only assigned staff can open a case" |
| 4. Design it | Architect, tech lead | Role-based access, encryption, audit log |
| 5. Build it | Engineers | Code, reviewed in pull requests |
| 6. Test it | QA, security | Prove the wrong user is refused |
| 7. Keep the evidence | Compliance | Approvals, test results, logs |

As the engineer nearest the client, you often translate in both directions.

## Evidence

An auditor's rule of thumb: if it wasn't recorded, it didn't happen. Useful evidence is mostly a by-product of working well:

- Requirements and who approved them
- Risk decisions, including risks accepted on purpose
- Pull requests with reviews
- Test and vulnerability scan results
- Access reviews: who has access, and when it was last checked
- Incident reports and what changed afterwards

Collect it as you go. Rebuilding a year of it the week before an audit is miserable, and inventing it is fraud.

## What to ask a client

- Which standard and edition, and which systems does it cover?
- Do you need a certificate, or evidence that we follow the practices?
- Who decides whether a risk is acceptable?
- Where may data be stored, and for how long?

## Interview questions

<details>
<summary>A client asks if your product is ISO 27001 compliant. How do you answer?</summary>

Certification applies to an organisation's management system within a stated scope, not to a product. Say what's certified and share the certificate, or explain which controls you follow and what evidence you can give. Bring in your compliance team before promising anything in writing.

</details>

<details>
<summary>How does an engineer support compliance day to day?</summary>

Link work to requirements, get reviews, keep test results, restrict access and record decisions. Automate it in the pipeline so the evidence creates itself.

</details>
