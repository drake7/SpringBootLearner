---
title: NIST AI Risk Management Framework
description: Govern, map, measure and manage, using a safety camera as the example.
sidebar: { order: 2 }
---

The **AI RMF** comes from NIST, the US National Institute of Standards and Technology. It helps organisations build AI that people can trust. It's **voluntary guidance**. There's no certificate.

:::note[A new version is on the way]
Version 1.0 is from January 2023. On 9 December 2026, NIST released a [draft successor](https://www.nist.gov/itl/si-risk-management-framework), renamed the SI RMF 2.0, with comments open until 8 February 2027. It's designed to be backwards compatible, so the four functions below remain a good way to think.
:::

## The example

A factory wants cameras that spot workers without a helmet or safety vest. The model is an object detector such as YOLO: give it an image, and it returns boxes labelled person, helmet and vest.

A demo takes a week. Making it something a factory can depend on is where the framework helps.

## Govern: who is responsible?

Decide before anything goes wrong.

| Role | Answers for |
| --- | --- |
| Product owner | What the system is for, and what it isn't for |
| Data scientist | Training data, evaluation, known limits |
| ML engineer | Versions, deployment, monitoring |
| Forward deployed engineer | Fit with the client's site, operational needs, technical evidence |
| Client's safety manager | Accepting the remaining risk, approving use |

The engineer makes risks **visible** and gets the right person to decide. You don't accept a safety risk on the client's behalf.

Risk left over after you've done what you can is **residual risk**. Somebody has to accept it, by name.

## Map: what is this system, and where will it run?

- **Purpose**: alert a supervisor when protective equipment is missing.
- **People affected**: workers being filmed, supervisors, visitors.
- **Setting**: camera height and resolution, lighting, night shifts, dust.
- **Known limits**: people hidden behind machines, poor light, odd angles, helmet colours missing from the training data.
- **Out of scope**: identifying individuals, or disciplining anyone automatically.

Mapping sometimes shows you shouldn't build it, or should build something smaller.

## Measure: how do we know?

Start with the model:

- **Precision**: of the alerts raised, how many were right?
- **Recall**: of the real violations, how many were caught?

They pull against each other. Here a **missed** violation can injure someone, while a **false** alarm wastes a minute. So favour recall, but not without limit: too many false alarms and people stop looking.

Then measure what the model's score hides:

| Question | Measure |
| --- | --- |
| Does it work at night? | Recall split by lighting and by camera |
| Does it work for everyone? | Recall split by helmet colour, clothing and build |
| Is it fast enough? | Time from event to alert |
| Do people act on it? | Alerts acknowledged, and how quickly |
| Is it drifting? | The same scores, every month |

One overall score of 95% can hide 60% on the night shift.

## Manage: what do we do about it?

| Risk | Response |
| --- | --- |
| Helmets missed in low light | Add lighting, collect night images, retrain. Until then, keep manual checks at night |
| A new model version performs worse | Test against a fixed set before release, roll out to one camera, keep a way back |
| Too many false alarms | Require the violation in several frames before alerting |
| A camera goes offline | Alert on silence. "No violations" and "no picture" must look different |

You can **reduce** a risk, **avoid** it by not doing the thing, **transfer** it, or **accept** it. Write down which, who decided, and when you'll look again.

The four aren't steps you finish. A new camera or a new model sends you back to map and measure.

:::note[Added: the same thinking for an LLM app]
For a support assistant: **govern**, who owns wrong answers? **Map**, what can it see, and what happens if a customer relies on a mistake? **Measure**, evals for accuracy, made-up answers and data leaks. **Manage**, show sources, limit which tools it can use, and hand over to a person. NIST publishes a [Generative AI Profile](https://www.nist.gov/itl/ai-risk-management-framework) for this.
:::

## Interview questions

<details>
<summary>The model scores 96%. Why might you still not ship it?</summary>

Ask what the 4% are. If they're night-shift misses, the average hides the dangerous case. Check results for each condition, the cost of each kind of error, and what people do when it's wrong.

</details>

<details>
<summary>How does the AI RMF differ from ISO/IEC 42001?</summary>

The AI RMF is free, voluntary guidance with no certificate. ISO/IEC 42001 is a management system standard that an organisation can be certified against. Many use the first to shape the work and the second to prove it.

</details>
