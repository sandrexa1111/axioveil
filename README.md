# BOUNDARY

Turn a disputed supplier charge into a handover the next shift can verify. Review the original report on-device, follow findings back to individual source lines, and share only approved excerpts for cloud-assisted escalation.

## Try the supplier case

1. Open BOUNDARY in desktop Google Chrome and load the built-in synthetic report.
2. Prepare the browser’s local model, then run the private analysis. Open a cited source line and compare its evidence with the finding or question.
3. If you need a second pass, choose the excerpts that matter and open the cloud review. Check replacements, edit the excerpt and review the exact prompt before approval. The approved text can use either hybrid routing or a cloud-only resolution plan.
4. Check the response’s inference source. Review and edit the handover before exporting it.

The supplied case is fictional. Any cloud-enabled configuration must comply with its provider’s terms. Keep confidential source material on the private route and check suggestions with the underlying records. [Firebase AI Logic data governance](https://firebase.google.com/docs/ai-logic/data-governance)

## Run locally

Use Node.js 22.12+ and desktop Google Chrome 139+ with the Prompt API and sufficient model resources. Chrome’s current guidance specifies at least 22 GB of free disk space on the profile volume, compatible hardware and a network connection for the model’s initial download. For the relevant Chrome flags and setup, follow Firebase’s current Web guide. [Firebase Web hybrid guide](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started) · [Chrome Prompt API requirements](https://developer.chrome.com/docs/ai/prompt-api)

```sh
npm ci
npm run dev
```

Open the localhost URL printed by Vite. The offline application shell is part of the production build. To exercise it locally, run the preview, first open the workspace online and prepare the model, then disconnect the tab and try a new private request.

```sh
npm run typecheck
npm test
npm run build
npm run preview
```

## Configure Firebase AI Logic

1. Add a Web app to your Firebase project and launch the **AI Services → AI Logic** setup for the Gemini API provider you plan to use. The guided setup enables the required APIs, authorizes the managed service account and configures the Web app’s Firebase API key allowlist for AI Logic. [Firebase AI Logic setup](https://firebase.google.com/docs/ai-logic/get-started)
2. Copy `.env.example` to `.env.local` and supply your own Firebase web configuration, App Check site key, Gemini provider and model. A Firebase web key identifies a project. Restrict it to the appropriate Firebase APIs and domains. Keep service credentials and any App Check debug token out of source and release assets. [Firebase API keys](https://firebase.google.com/docs/projects/api-keys)
3. Register the deployed domain with reCAPTCHA Enterprise, register the Web app in App Check, and confirm Firebase AI Logic enforcement. For localhost, use a privately registered App Check debug token in a development build. [Firebase AI Logic App Check](https://firebase.google.com/docs/ai-logic/app-check) · [App Check Web setup](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider)
4. For hosting, build with the intended public web configuration, then use `firebase deploy --only hosting --project YOUR_PROJECT_ID` from the project root. `firebase.json` serves the `dist` output. Check the published URL as a guest before sharing it. [Firebase Hosting quickstart](https://firebase.google.com/docs/hosting/quickstart)

Gemini 4 Neon requires Blaze on both providers. Gemini 4 Hydrogen is available in the Gemini Developer API free tier, subject to the provider’s terms and geographic restrictions. A public cloud-enabled deployment should use a configuration authorized for its audience. [Firebase model catalog](https://firebase.google.com/docs/ai-logic/models) · [Gemini Developer API terms](https://ai.google.dev/gemini-api/terms)

## How the routes work

```mermaid
flowchart LR
    report[Original report] --> local[Firebase AI Logic ONLY_ON_DEVICE]
    local --> nano[Chrome on-device model]
    report --> review[Review selected excerpts]
    review --> approved[Approve exact text]
    approved --> hybrid[Firebase AI Logic PREFER_ON_DEVICE]
    approved --> deep[Firebase AI Logic ONLY_IN_CLOUD]
    hybrid --> nano
    hybrid --> cloud[Configured Gemini cloud model]
    deep --> cloud
    nano --> handover[Source-linked handover]
    cloud --> handover
```

- **Private analysis** passes the original document to the SDK’s `ONLY_ON_DEVICE` route. A missing local model yields a local error.
- **Cloud review** starts with chosen source lines. On-device rules suggest email, phone and reference replacements. Reviewers can remove or rewrite content. Approval is bound to the exact text and expires after five minutes. Editing the underlying packet revokes approval. The redaction rules are an aid and can miss names and other identifiers.
- **Hybrid and cloud analysis** accept approved excerpts. Hybrid lets Firebase AI Logic choose the available inference route, while the cloud action uses the configured cloud model. The workspace reads the response’s `inferenceSource`. [Firebase Web routing](https://firebase.google.com/docs/ai-logic/hybrid/web/configuration-options)
- **Offline shell** caches built application assets. A private inference still requires a prepared and capable Chrome profile. Cloud-backed requests need a connection, and model output should be checked before acting on it.

## License and attribution

Apache License 2.0. BOUNDARY was developed with Codex under entrant direction. The built-in case is original synthetic data. React, Firebase, Vite, TypeScript, Lucide and Manrope retain their own licenses. See the pinned package versions in `package-lock.json` and the respective package notices. [Apache-2.0 license](LICENSE)
