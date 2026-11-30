# AXIOVEIL Devpost entry

| Field | Submission text |
| --- | --- |
| Project name | AXIOVEIL — The Confidential Intelligence Runtime |
| Tagline | Intelligence without disclosure. |
| Platform | Web (Chrome) |
| Project history | New project created during BuildHybridAI 2026. Its first in-window checkpoint was named BOUNDARY. |
| Public source | https://github.com/sandrexa1111/axioveil |
| Working app | https://axioveil-hybrid-2026.web.app/ |
| Video | Add the owner-approved public YouTube URL after confirming it in a signed-out browser. |
| License | Apache-2.0 |

## What it does

AXIOVEIL turns cloud intelligence into an inspectable program that can reason over confidential evidence on a private device. In our procurement demonstration, a €48,700 pump replacement sits outside policy. AXIOVEIL shows why, calculates that the quote must drop by €3,700 and risk must improve by seven points, then evaluates a revised offer under the same policy. The revised offer meets policy at the recorded risk score. A score of 66 would still send it to human review.

The procurement reviewer can check every usable fact against its source and explore an alternative in the browser. The private quote, budget, risk scores and compliance evidence stay outside the cloud compiler request. The reviewer retains the final decision.

## Inspiration

A procurement team applies the same budget, risk and compliance policy to many supplier proposals. A cloud model can give the team a usable program for that policy from a public objective and a small set of typed field names. The device can then apply the program to each proposal repeatedly without sending its confidential values back to the cloud.

## How we built it

The Axiom Compiler uses Gemini 4 Hydrogen through the Firebase AI Logic Web SDK 13.4.0 with Firebase App Check. Its inspectable input is an approved public objective from a fixed set and a registry of allowed fields. It returns constrained JSON with typed comparisons, rule precedence and a fallback. The TypeScript runtime validates the program and checks required safety rails before applying it.

For report interpretation, Firebase AI Logic uses `ONLY_ON_DEVICE` with Chrome’s built-in model and a separate configuration without a usable cloud endpoint. Nano selects candidate evidence lines. Local code checks the cited passage, units and contradictory values before offering facts for human confirmation. The browser then evaluates the policy, computes the exact outcome regions over bounded integer price and risk inputs, and records the applicable rule. Mandatory compliance stays fixed during counterfactual analysis.

## What we verified

In one recorded Chrome workflow, a real Gemini 4 Hydrogen request produced a validated program. The test recorded one successful cloud generation request, zero further external application requests during private interpretation and scenario changes, and zero matches for the tested synthetic canaries in observed request bodies and URLs. A separate fresh offline report produced five source-cited fields. Chrome 158 exposed the device model as `gemma4_component` with the `prompt_api_gemma4` feature available, and Firebase reported device inference.

The 56 automated tests include independent checks of exact landscape boundaries and mandatory compliance. The deterministic policy matched all 14 held-out synthetic outcomes with pre-typed facts. In a separate five-report Chrome comparison, AXIOVEIL reused the recorded program and matched five expected decisions. Direct local reasoning matched two and gave three wrong answers. Direct cloud reasoning returned two correct answers and three request errors. These measurements describe the documented runs and fixtures. [Evidence, methods and reproduction](https://github.com/sandrexa1111/axioveil/blob/main/docs/EVIDENCE.md)

## Challenges and learning

A convincing decision requires traceable evidence as well as a valid program. Unverified values stay unknown, and a missing mandatory record sends the case to review. Counterfactuals separate an exact policy boundary from an operational action: an analyst can negotiate a price or request a new risk assessment, while the tool leaves fixed compliance outside the simulation.

## Judge access

Open the hosted app and explore **Original offer**, **Revised offer** and **Missing certificate**. Each runs in the browser against the same validated policy. Move the price and risk marker in the Decision Landscape, review risk assurance, and open the decision receipt to inspect the cited evidence.

The public Spark build includes the real, previously compiled Hydrogen program and labels its origin. Fresh cloud compilation was verified through an authorized loopback development configuration. The public build offers live local inference in compatible Chrome and an editable synthetic workspace without sign-in. For live Nano extraction, prepare a recent desktop Chrome profile as documented. For fresh cloud compilation, reproduce the setup in an authorized Firebase project. [Browser and Firebase setup](https://github.com/sandrexa1111/axioveil#quick-start)

## Technologies and disclosure

Firebase AI Logic, Firebase App Check, Firebase Hosting, Gemini 4 Hydrogen, Gemini Nano in Chrome, React, TypeScript and Vite. Built during BuildHybridAI with Codex under entrant direction. The procurement records and benchmark inputs are synthetic. The source is available under Apache-2.0.

## Final release check

- [ ] Entrant confirms eligibility and Devpost registration directly.
- [ ] Hosted application and current repository commit open in a signed-out browser. Confirm active program provenance and the Chrome prerequisites from that build.
- [ ] Add the actual cover image from the reviewed build and the approved public English YouTube demo. Check visibility and runtime under three minutes.
- [ ] Review the hosted/loopback distinction and exact claims against the actual footage and test evidence. Keep review access available until the end of judging.
- [ ] Obtain final submission approval, then verify the Devpost confirmation before 00:00 Vilnius on 1 December. [Official rules](https://firebasehybridaihackathon.devpost.com/rules)
