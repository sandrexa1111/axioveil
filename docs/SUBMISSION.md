# AXIOVEIL Devpost entry

| Field | Submission text |
| --- | --- |
| Project name | AXIOVEIL — The Confidential Intelligence Runtime |
| Tagline | Intelligence without disclosure. |
| Platform | Web (Chrome) |
| Public source | https://github.com/sandrexa1111/axioveil |
| Working app | https://axioveil-hybrid-2026.web.app |
| Video | Add the verified public YouTube URL after video approval and publication. |
| License | Apache-2.0 |

## Inspiration

Procurement teams repeatedly evaluate supplier quotes against an internal budget, risk threshold and mandatory checks. A cloud model can help define that policy without seeing any of the numbers it will eventually evaluate. AXIOVEIL separates those two jobs.

## What it does

AXIOVEIL compiles a public objective and a fixed field vocabulary into an inspectable decision program. Gemini Nano finds relevant evidence in each private report, and the browser verifies the cited lines and derives typed facts. Users review those facts and run the same policy across offers. The runtime shows the rule that drove the outcome, what would need to change, and whether risk uncertainty could change the recommendation. Missing or contradictory evidence calls for review.

## How we built it

We use Firebase AI Logic for Web (Firebase JS SDK 13.4.0). The compiler calls Gemini 4 Hydrogen with an App Check-protected Firebase project and displays the generated JSON. For private documents, the SDK runs Chrome’s on-device model with `ONLY_ON_DEVICE` and a separate configuration without a usable cloud endpoint. The browser validates the model-written program before executing it. The TypeScript rule engine can evaluate different scenarios offline. It computes exact changes over its bounded integer domains and keeps mandatory compliance fixed.

## Challenges

We gave the model a vocabulary for the decision without giving it the confidential values. The local extractor selects evidence lines, while deterministic checks verify the citation, units and conflicts. This lets the runtime flag an unresolved fact instead of treating a model guess as a number. We also preserve the distinction between a model’s rule explanation and the trace produced by executing that rule.

## Accomplishments

We recorded a genuine Gemini cloud compile and device inference in Chrome 158, where Chrome identified its Gemini Nano 4 component. One captured workflow made one successful cloud generation request and made zero further external requests while running private inference and changing scenarios. The test canaries were absent from the observed requests. A separate fresh offline report returned five cited fields. The deterministic runtime matched all 14 held-out synthetic outcomes. In a separate five-case browser comparison, AXIOVEIL matched all five expected decisions. Direct local reasoning matched two. Direct cloud reasoning returned two correct decisions and three request errors. Reproduction and measurement scope are available in the public repository’s evidence notes.

## What we learned

The reusable artifact is the policy. A capable cloud model can create it once. The private device can use it repeatedly to check evidence, compare proposals and explore how close a decision is to changing.

## Judge access

Open the hosted app and explore **Original offer**, **Revised offer** and **Missing certificate**. The public Spark build ships the actual validated Hydrogen program captured from development and evaluates it locally. It offers genuine live Nano extraction in a compatible desktop Chrome and an editable, labeled synthetic workflow on other devices. Fresh cloud compilation is demonstrated in the video and can be reproduced with an authorized Firebase project using the source instructions. No sign-in is needed to explore the hosted app.

## Technologies and disclosure

Firebase AI Logic, Firebase App Check, Firebase Hosting, Gemini 4 Hydrogen, Gemini Nano 4 in Chrome, React, TypeScript and Vite. Built during BuildHybridAI with Codex under entrant direction. AXIOVEIL developed from an earlier same-window BOUNDARY prototype. The reports and benchmarks are synthetic. Source is Apache-2.0.
