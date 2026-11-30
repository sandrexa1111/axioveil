# Verification evidence

Tests used synthetic reports. Results refer to the recorded runs listed below.

| Verification | Observed |
| --- | --- |
| Cloud policy compilation | Real Firebase AI Logic SDK compilation, App Check debug attestation on loopback, Gemini 4 Hydrogen, source reported as cloud. The archived compiler request took 8.04 s and produced the validated policy in [compiledDemo.json](../src/compiledDemo.json). The server did not supply a separate model-version string. |
| Local evidence | Real Firebase AI Logic SDK device inference, desktop Chrome 158.0.8127.37. Chrome's diagnostics indicated `gemma4_component` 2026.11.3.1140 ready and `prompt_api_gemma4` available. The SDK reported device inference. Five source-cited fields were verified in 2.44 s in an online run with zero recorded page requests during extraction. |
| Offline evidence | The same Chrome device route read a different synthetic report during network emulation while `navigator.onLine` was false. Five distinct source-cited fields were verified in 1.65 s with zero observed page requests during extraction. |
| Private world changes | The demo capture observed one successful cloud generation POST and no further external application requests during private extraction and world changes. None of the checked synthetic canaries appeared in observed request URLs or bodies. The cloud request body measured 2,540 bytes, including SDK transport fields. The public prompt measured 2,320 UTF-8 bytes. |
| Production Chrome | Checked the signed-out hosted release at 1440 × 900 and 390 × 844. A separate hosted run on the prepared Chrome profile returned five cited fields with the device receipt, zero requests during extraction, and no page errors. Verified policy outcomes, keyboard scenario selection, citations, program export, empty local/session report storage, cached app-shell offline reload and fresh local recalculation. Chrome without the device model exposed a disabled Nano action and kept manual evaluation available. |
| Deterministic benchmark | 14 of 14 held-out synthetic policy cases matched independently specified outcomes using the bundled example policy and pre-typed facts. Counterfactual tests also compared threshold partitioning against exhaustive evaluation over a bounded 63-point grid. |
| Security tests | Malformed and unsafe policy objects, unknown fields, wrong units, missing values, conflicting evidence, injection-shaped text and unsupported extraction formats were covered by unit tests. |

Timings are observations from a single Apple Silicon Mac. A valid route receipt can contain no usable evidence if the selected lines fail verification. The runtime marks unsupported fields as unknown and requests review. Page-level traffic inspection supports the application's request boundary. It does not attest to network activity outside that observation scope.

## Five-case live comparison

The same five held-out synthetic reports were evaluated in real Chrome. Cloud-only used Gemini 4 Hydrogen through Firebase AI Logic. Local-only asked the Chrome model for a decision directly. AXIOVEIL reused the validated program from an earlier live compile and ran Nano evidence selection followed by the deterministic policy.

| Route | Correct | Wrong | Request errors | Cloud inference POSTs during comparison |
| --- | ---: | ---: | ---: | ---: |
| Cloud-only | 2 | 0 | 3 | 5 |
| Local-only | 2 | 3 | 0 | 0 |
| AXIOVEIL, reusing the recorded program | 5 | 0 | 0 | 0 |

Cloud-only sent 1,277 UTF-8 bytes of synthetic report text in 5,962 total SDK request-body bytes. AXIOVEIL’s earlier single compilation contained zero report bytes and had a 2,540-byte SDK request body. The three cloud errors count as unavailable outcomes. This is a small one-run comparison, and the scores describe these fixtures and observed conditions.

## Reproduce

1. Run `npm ci`, `npm run typecheck`, `npm test`, then `node --experimental-strip-types tests/benchmark.mjs`.
2. Open the app in eligible desktop Chrome. Use `chrome://on-device-internals` to check the model component and Prompt API readiness. Run a fresh report with **Extract with Nano**, verify the source-line evidence, and repeat with a different report while Chrome DevTools is set to Offline.
3. For live cloud compilation, configure the loopback developer build using the [README](../README.md). Open the Network panel, put a unique synthetic canary in **Own report**, inspect and approve the exact public compiler prompt, then run **Compile with Gemini**. Filter for `generateContent` and check the request body. Switch worlds and edit a private variable with the same program active. Confirm that no second generation request occurs.
4. The model comparator in [liveModelBenchmark.ts](../tests/liveModelBenchmark.ts) is developer-build-only. It takes no arbitrary report parameter and uses checked-in synthetic cases. In DevTools on the configured loopback app, run `await (await import('/tests/liveModelBenchmark.ts')).runSyntheticModelBenchmark(true, 5)` if your approved provider permits sending those synthetic fixtures. Both direct model baselines are separate from the production application.

## Observatory release

The Decision Landscape uses the same validated policy and exact integer partitions as the counterfactual and assurance routines. The plot holds budget, risk cap and mandatory compliance fixed. Each shaded rectangle is classified by the runtime. An absent fixed input produces an unknown plot. A failed mandatory compliance gate covers the usable price and risk range with rejection.

The 56-test suite includes three new independent checks for exact boundaries, missing or failed compliance evidence, and agreement with runtime classifications. For the shipped synthetic original offer, the initiating values are €48,700 and risk 72. The nearest point that meets policy under the configured lexicographic objective is €45,000 and risk 65. At the revised offer, risk 61 is within policy and risk 66 triggers review.

The recorded cloud policy and the earlier filmed live cloud response came from separate developer requests for the same public objective. The redesign does not replace the recorded artifact or mislabel the hosted path as live compilation.

The deployed observatory passed the browser flow at viewport widths 320, 390, 768 and 1440. A fresh hosted Nano run returned five verified citations with no observed application requests during the extraction. A separate prepared browser run set Chrome offline and extracted five cited fields from a different report. The live Hydrogen compiler retest returned the documented Spark daily-quota error, so the video and public application use the previously captured cloud evidence as labeled.
