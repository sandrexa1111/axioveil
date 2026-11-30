# BOUNDARY Devpost draft

## Project fields

| Field | Draft |
| --- | --- |
| Name | BOUNDARY — Private supplier-dispute handover |
| Tagline | Turn a disputed supplier charge into an evidence-linked handover. You decide what leaves the device. |
| Platform | Web (Chrome) |
| New or existing | New application created in the contest period. |
| Source | Add the verified public GitHub URL after publication. |
| Working build | Add the verified judge link and access instructions after testing the deployed build as a guest. |
| Video | Add the public YouTube URL after checking visibility and English audio or captions. |

## Inspiration

A shift ends with a disputed supplier charge unresolved. The service report, invoice excerpt and dispatch note disagree. The next coordinator needs a short explanation of what conflicts and what record would settle it, while the original report includes contact details and references the escalation does not require. Field teams often need to do that work from places with unreliable connectivity.

## What it does

BOUNDARY gives a field coordinator one workspace for the entire handover. Start with the source report and ask for a private analysis that separates documented facts from open questions. Follow line references back to the original evidence. When additional reasoning would help, choose the excerpts that are relevant, replace identifiers and review the actual text the app will send. Approval applies to the reviewed text. Carry the outstanding decision and evidence into an editable handover for the next shift.

## How we built it

The Chrome app uses React, TypeScript and the Firebase AI Logic Web SDK. It uses `ONLY_ON_DEVICE` for original source text. After review, `PREFER_ON_DEVICE` lets Firebase AI Logic fall back when local inference is unavailable, and `ONLY_IN_CLOUD` requests an escalation analysis directly. Cloud-capable calls take the approved packet. The app identifies where an answer ran using the SDK’s `inferenceSource` field.

## Challenges

Sending less information involves choosing relevant evidence as well as replacing identifiers. A useful escalation keeps distinctions such as which source supplied each amount or date. The reviewer can inspect the actual outgoing text and can revise what it contains before giving approval. Structured model output also has to preserve uncertainty so that the next shift can verify the suggested action against the report.

## Accomplishments

Add results supported by the shipped build and release evidence. Include the actual Chrome and local model version where observable, Firebase response source for the runs shown in the video, the working cloud model identity, and the observed behavior of the reviewed payload and offline path. Include only tests run against the version submitted.

## What we learned

The handover becomes more useful when it identifies the missing evidence that would change a decision. Device readiness and cloud approval belong in the workflow because different data is appropriate for each route.

## Built with and attribution

Firebase AI Logic, Chrome, React, TypeScript and Vite. Include the models and App Check configuration verified in the submitted build. Developed with Codex as an AI coding assistant under entrant direction. Demo material is original synthetic data. Confirm all applicable attribution and pre-existing-work disclosures before submission.

## Judge instructions

Use the published test URL and a recent desktop Google Chrome. Open the built-in synthetic supplier case, prepare the local model when needed, and run a private analysis. Follow its line references, then open cloud review, review the exact outgoing content and approve the sample. Try the hybrid and/or cloud route shown in the video. Use the repository README for self-host setup and the browser’s model requirements. Verify the actual hosted instructions before submission, including guest access through the end of judging.
