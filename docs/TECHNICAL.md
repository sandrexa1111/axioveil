# AXIOVEIL execution model

The cloud compiler receives a public task and a fixed procurement vocabulary. Its output is a versioned declarative policy. The browser validates that policy, resolves facts from private inputs and evaluates rule conditions in order. Chrome’s on-device interpreter supplies evidence candidates. The compiler has no case-specific value input.

## Decision language v1

The field registry and units are defined in [`src/policy.ts`](../src/policy.ts). Monetary inputs are integer EUR cents. Risk inputs are integers from 0 to 100. Compliance is a boolean that the runtime evaluates before the generated program.

| Field | Unit | Counterfactual scope |
| --- | --- | --- |
| `price` | EUR cents | Negotiable |
| `budget` | EUR cents | Fixed |
| `risk` | Points | Negotiable |
| `riskCap` | Points | Fixed |
| `compliance` | Boolean | Fixed and checked before program evaluation |

The policy has `version: 1`, two to twelve ordered `rules`, and an explicit `fallback` of `approve`, `review` or `reject`. A rule has a unique lowercase `id`, a comparison `when`, a short `explanation`, and an `outcome` of `review` or `reject`. The comparison operates on a numeric field and either a same-unit field with an optional bounded offset or a bounded integer constant. The operator vocabulary is `gt`, `gte`, `lt`, `lte`, `eq`, `ne`.

This is the built-in sample policy structure. Its presence in the repo establishes a reproducible fixture. A live compile generates a separate policy artifact.

```json
{
  "version": 1,
  "rules": [
    {
      "id": "budget-limit",
      "when": { "left": { "slot": "price" }, "op": "gt", "right": { "slot": "budget" } },
      "outcome": "reject",
      "explanation": "The proposed price exceeds the internal budget."
    },
    {
      "id": "risk-limit",
      "when": { "left": { "slot": "risk" }, "op": "gt", "right": { "slot": "riskCap" } },
      "outcome": "review",
      "explanation": "The supplier risk exceeds the permitted score."
    }
  ],
  "fallback": "approve"
}
```

The validator rejects unknown properties and fields, invalid units, duplicate rule IDs, unconditional comparators, impossible comparisons and shadowed rule ranges detectable in the same comparison domain. It requires budget and risk rails even if the compiler proposes additional rules. The runtime rejects a confirmed compliance failure before applying the policy, and returns `review` for missing or invalid evidence. Then it applies the first matching rule or the explicit fallback. Schema validation checks formal constraints. The reviewer still needs to verify that the rule meanings implement the intended public policy.

## Evidence

The local model selects the source line for each field. [`src/evidence.ts`](../src/evidence.ts) checks the line and field association, derives the typed value with a deterministic parser, and quotes the original line with character offsets. It checks supported passages for conflicts even when only one is selected. An absent, invalid or ambiguous citation leaves a field unresolved. These checks cover supported report formats and do not establish that the underlying supplier statement is correct.

## Counterfactuals and assurance

For the supported policy language, only `price` and `risk` are negotiable. They have different units and each can be compared only to fixed values with the same unit. In each dimension, the evaluator splits the allowed integer interval at the comparison threshold and at its successor so strict, non-strict and equality conditions remain constant within every region. The Cartesian product of these regions therefore has a fixed rule outcome within each cell. A representative member suffices to test that cell.

For the target outcome, the current counterfactual domain permits reductions from the current price and risk values down to their field minima, while every other fact remains fixed. The ordering is fewest changed fields, then smallest price reduction, then smallest risk reduction. This is a discrete policy calculation under specified bounds. Real contractual feasibility and costs remain a human decision.

Assurance uses the same region partition over provided price and risk intervals containing the current values. It identifies whether the current outcome is constant over that finite domain, and which variable boundaries can change it. A failed mandatory condition remains fixed in these calculations. Missing evidence yields an unknown analysis state.

## Threat model and verification

- **Model-written programs** may contain unsupported or misleading elements. Apply strict parsing and business rails before execution. Render explanations as text and require policy review.
- **Private input** may contain false facts or prompt injection. Look for exact local evidence and agreement with typed parsers. Keep document wording outside the cloud request. Repeat browser tests with a new synthetic document and deliberately conflicting evidence.
- **Cloud requests** may legally or operationally require tight handling. The public objective can itself reveal policy information. Verify exact compiler payload, private synthetic canary absence and the count of cloud inference requests across scenario changes. Treat SDK source metadata, configured model and browser component identity as distinct observations.
- **Client environment** is trusted to run the delivered browser application. Application-level request separation provides no guarantee about untrusted operating systems, browser extensions or deliberate exfiltration by a modified client.

The runtime benchmark should use held-out synthetic cases with expected outcomes independently determined from the policy. Distinguish direct cloud reasoning, direct local reasoning and compiled execution. Cloud-only comparisons may use synthetic data when the provider is authorized. Report case counts, exact metric definitions, executed or skipped conditions, and observed rather than estimated transfer and timing.
