# BuildHybridAI 2026 release check

Official cutoff is 30 November 2026 at 14:00 Pacific, which is 00:00 on 1 December in Vilnius. Judging ends at 14:00 Pacific on 16 December. [Rules and schedule](https://firebasehybridaihackathon.devpost.com/rules)

| Requirement | AXIOVEIL |
| --- | --- |
| Eligible entrant and signed-in registration | Entrant must confirm eligibility, accept terms and register directly in Devpost. General profile onboarding is a separate step. |
| Firebase AI Logic and Chrome on-device model | Runtime SDK imports and calls are in the public source. Real Gemini Nano 4-compatible desktop Chrome extraction was observed in the application, including an offline run. |
| Firebase App Check | The live cloud developer demonstration ran through App Check. The rules explicitly allow debug tokens for submissions. The public guest app uses the recorded cloud artifact and sends no cloud inference request. No debug credentials are published. |
| Working project, free judge access | The public site is accessible without sign-in. It runs exact decision evaluation and can run live Nano on a prepared Chrome device. Source and steps for a separately configured live cloud compiler are public. Keep the public judge path available through judging. |
| Cloud compilation and terms | Real Firebase AI Logic with Gemini 4 Hydrogen was recorded in the authorized developer build. The guest release uses the actual saved result and identifies it as recorded. The rules encourage a hosted site but do not expressly resolve this exact split between guest and developer modes. Sponsor and Devpost determine whether access is sufficient. |
| Tool and code disclosure | Built during the contest window, beginning with the BOUNDARY checkpoint. The entry discloses use of Codex and identifies the synthetic records. |
| Public source and license | Public GitHub repository with GitHub-detected Apache-2.0. |
| English demo, public YouTube URL | Record actual running Chrome. Attach the owner-approved, verified public YouTube URL to the entry. |
| Entry submitted before cutoff | Await final entrant approval and verify the submitted status in Devpost. |

The dedicated Firebase project remains on Spark. No billing link, paid API, Google Cloud credit spend or regional workaround was used. The reviewed public mode follows the existing no-billing configuration. Live public Gemini Developer API access for users in the EEA, UK or Switzerland requires a paid service under Google's terms. [Gemini API terms](https://ai.google.dev/gemini-api/terms)

- [Hosted application](https://axioveil-hybrid-2026.web.app/)
- [Public source](https://github.com/sandrexa1111/axioveil)
- [Technical verification and reproducibility](EVIDENCE.md)
- [Fallback release before the redesign](https://axioveil-hybrid-2026--pre-observatory-pko7fchu.web.app/)
