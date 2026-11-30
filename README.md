# AXIOVEIL

**The Confidential Intelligence Runtime**

**Intelligence without disclosure.**

Compile a procurement policy with cloud Gemini. Apply the validated program to confidential supplier evidence in Chrome. Explore what changes the decision without sending a new scenario to the cloud.

[Open the hosted demo](https://axioveil-hybrid-2026.web.app) · [Reproduce the evidence](docs/EVIDENCE.md)

## Guided demo

AXIOVEIL opens on **Your supplier report**. Enter your quote, budget, risk score, risk limit and compliance status, or paste or import a TXT report for Nano in a prepared desktop Chrome. Review the facts and export a local decision receipt. Select **Add a second offer** to compare two independent reports under the same policy. If the second report shares the first offer's budget and risk limit, copy the available limits into the blank fields.

Select **Try sample walkthrough** for the synthetic procurement case. **Test these changes** previews the terms that make the original offer pass. **Compare revised offer**, then **Test risk at 66**, shows where that offer switches to review. You can also move the Decision Landscape marker with the pointer or arrow keys. Receipts label hypothetical values and omit their source citations.

[Competition eligibility and release checks](docs/ELIGIBILITY.md)

## The procurement case

The public task defines what to check, such as price, supplier risk, and a mandatory compliance record. The private documents hold the actual quote, internal budget, risk estimate, and records for each proposal. A cloud-generated program describes the decision rules over named fields. A local model interprets the documents and the deterministic browser runtime applies the rules to their values.

Compile intelligence. Execute privately. Verify decisions.

## Quick start

Use Node.js 22.12+ and recent desktop Google Chrome. Chrome’s Prompt API needs compatible hardware and at least 22 GB of free space on the profile volume before the initial model download. The model also needs an unmetered connection to download. Chrome manages the installed model. View its state at `chrome://on-device-internals`. On the tested Chrome build, we enabled **Gemma 4 for Built-in AI** and **Prompt API for Gemini Nano multimodal input** in `chrome://flags`, restarted Chrome, and prepared the model from the app. [Firebase Web hybrid guide](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started) · [Chrome Prompt API requirements](https://developer.chrome.com/docs/ai/prompt-api)

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. The three synthetic worlds share a program recorded from a Gemini 4 Hydrogen response and validated again on load. Their pre-entered facts are labeled. To replace those facts with live evidence, prepare Chrome’s device model, click **Extract with Nano**, and review the cited source lines. To produce a new policy, configure the local developer build below.

## Execution boundary

```mermaid
flowchart LR
    objective[Public decision objective] --> compiler[Cloud Gemini via Firebase AI Logic]
    fields[Allowed field definitions] --> compiler
    compiler --> validator[Local program validation]
    validator --> execute[Deterministic browser runtime]
    docs[Private scenario documents] --> extract[Chrome on-device model via Firebase AI Logic]
    extract --> evidence[Local evidence validation]
    evidence --> execute
    execute --> result[Decision and rule trace]
    execute --> test[Private counterfactuals]
```

The compiler operates on a public objective and an explicit field registry. The browser treats the returned program as untrusted, checks the supported language and executes accepted rules over locally held evidence. A reviewer can inspect what the compiler receives and which rule was evaluated. The policy’s own field names and constraints may be sensitive in some organizations. Keep them out of the public objective when they are confidential.

The private extraction path uses Firebase AI Logic’s `ONLY_ON_DEVICE` mode. A separate local configuration has no usable cloud endpoint or production project credentials. The cloud compiler uses an independent App Check protected Firebase configuration. Values extracted from private scenarios are outside its request interface. The SDK’s `inferenceSource` identifies where an observed AI response ran. [Firebase Web routing](https://firebase.google.com/docs/ai-logic/hybrid/web/configuration-options)

The boundary applies to application requests. Private reports and findings stay in tab memory. This assumes a trusted browser, extensions and host. The compile screen accepts only an allowlisted public objective. Use synthetic records in the public demo. The output is a recommendation under the supplied rules. Review the procurement decision and the evidence before acting.

The decision language, evidence checks, counterfactual bounds and threat model are documented in [the execution model](docs/TECHNICAL.md).

## Connect Firebase

1. Add a Web app to a Firebase project and run **AI Services → AI Logic** setup for the intended Gemini API provider. Follow Firebase’s guided setup so it enables the required APIs and authorizes its managed service account. [Firebase AI Logic setup](https://firebase.google.com/docs/ai-logic/get-started)
2. Copy `.env.example` to `.env.development.local` for a loopback developer build. Configure `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, and `VITE_FIREBASE_APPCHECK_SITE_KEY`. Select `VITE_FIREBASE_AI_BACKEND` as `developer` or `agent-platform`, and set `VITE_FIREBASE_AI_MODEL` to the model the project can use. For the Agent Platform provider set `VITE_FIREBASE_AI_LOCATION` to the approved location. Use a public Firebase web configuration for the dedicated app and scope the Firebase key to the appropriate APIs. [Firebase API keys](https://firebase.google.com/docs/projects/api-keys)
3. Register the production hostname with reCAPTCHA Enterprise, register the web app with Firebase App Check, and check enforcement for Firebase AI Logic. For localhost only, `VITE_FIREBASE_APPCHECK_DEBUG=true` in a Vite development build enables Firebase’s browser-generated debug token. Register the token privately in the console. [Firebase AI Logic App Check](https://firebase.google.com/docs/ai-logic/app-check) · [App Check Web setup](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider)
4. Build with `npm run build`. The shipping Firebase Hosting configuration serves the recorded-policy release with a same-origin network policy. Run `npx firebase-tools@latest deploy --only hosting --project YOUR_PROJECT_ID`. A cloud-enabled deployment requires an authorized backend and explicit App Check and network policy setup. [Firebase Hosting quickstart](https://firebase.google.com/docs/hosting/quickstart)

Gemini 4 Neon requires Blaze on both providers. Gemini 4 Hydrogen is available on the Gemini Developer API free tier subject to the provider terms, which restrict public API clients using unpaid service in the EEA, Switzerland and the United Kingdom. Use a provider and plan approved for the intended audience. [Firebase model catalog](https://firebase.google.com/docs/ai-logic/models) · [Gemini Developer API terms](https://ai.google.dev/gemini-api/terms)

## Verify a build

```sh
npm run typecheck
npm test
npm run build
npm run preview
node --experimental-strip-types tests/benchmark.mjs
```

See [verification results and reproduction steps](docs/EVIDENCE.md). Test the developer build with a synthetic canary in a private document. During a live cloud compile, inspect the Firebase AI Logic request and confirm the canary and private values are absent. Reuse the resulting program while switching scenarios and changing a negotiable private value. Check that the new local result uses the same program and that no new AI Logic cloud inference request occurs. Test the offline shell on a warmed production build after the local model is ready.

## License and attribution

Apache License 2.0. AXIOVEIL was developed with Codex under entrant direction. Procurement fixtures are original synthetic data. Dependencies retain their own licenses. See the locked versions in `package-lock.json` and their package notices. [Apache-2.0 license](LICENSE)
