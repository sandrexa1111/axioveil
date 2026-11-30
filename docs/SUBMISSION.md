# AXIOVEIL Devpost draft

Copy confirmed details from the release evidence before submitting.

| Field | Draft |
| --- | --- |
| Project name | AXIOVEIL — The Confidential Intelligence Runtime |
| Tagline | Intelligence without disclosure. |
| Platform | Web (Chrome) |
| Project history | New application during the contest period. Develops the same-window BOUNDARY workspace into the AXIOVEIL runtime. |
| Source | Add the verified public GitHub URL and tested commit. |
| Working build | Add the verified judge link and guest instructions. |
| Video | Add the verified public YouTube link after authorizing upload. |

## Inspiration

A procurement team would like stronger reasoning about a decision, but its vendor quotes, internal budget and risk scores are confidential. It might evaluate several offers against the same policy. Sending each offer to a model is an expensive way to reuse those rules and discloses values the model does not need to define the policy.

## What it does

AXIOVEIL compiles a public procurement objective into an inspectable decision program. The user sees which fields and conditions the program can use. On the device, Gemini interprets each private proposal and the runtime validates its evidence before applying the same decision program. The user can switch proposals, adjust a negotiable assumption and inspect what change would flip a decision. For a failed mandatory condition, the reviewer must obtain evidence that it is satisfied.

## How we built it

React, TypeScript and Firebase AI Logic for Web. The Axiom Compiler uses cloud Gemini on the approved objective and a bounded field registry. Chrome’s Prompt API, through Firebase AI Logic’s `ONLY_ON_DEVICE` route, interprets private evidence. The local evaluator validates and executes the returned declarative program and records rule outcomes. The program can be applied to several synthetic proposals with no separate cloud analysis of those proposals.

Update this section with the verified Firebase SDK version, deployed App Check setup, configured and observed cloud model identity, and the Chrome component/version confirmed for private inference. Keep modeled behavior and real measurements distinguishable.

## Challenges

An allowed field and a value for that field carry different information and have different permissions. We had to design the compiler boundary, decision language and local extraction independently. A program with the wrong schema, units or supported operations must fail validation. Missing or contradictory evidence must lead to review when it affects the result. Counterfactuals must state their search bounds and hold mandatory conditions fixed.

## Accomplishments

Fill from timestamped, reproducible evidence. Intended proof is one genuine cloud program, two fresh Chrome on-device interpretations, two deterministic results against that same program, a locally calculated threshold change, and an observed cloud-inference request count for both phases. If the public deployment or a model route remains unverified, record the current verification state here. Report fixture-based runtime tests separately from live model measurements.

## What we learned

Policies, evidence and decisions can have different computational homes. The compiler benefits from a capable cloud model. The private interpreter can see source text that never belongs in the compile request. A deterministic runtime can then verify multiple outcomes against the same rules.

## Technology and attribution

Firebase AI Logic, Firebase App Check, Chrome, React, TypeScript and Vite. List only the Gemini variants and Google services verified in the release. Created with Codex under entrant direction. The product scenario and benchmark inputs are synthetic. Confirm any further attribution and incorporated pre-existing-work disclosures.

## Judge instructions

Open the public test URL in recent desktop Google Chrome. Load the fictional procurement case. Inspect the public compiler payload, compile if a live provider is available, then prepare Chrome’s on-device model and read a private proposal. Compare a second proposal under the same program and inspect the cited evidence and counterfactual. Follow the README for local prerequisites, test and deployment instructions. Where a fixture is available, its label identifies its origin.
