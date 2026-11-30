import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  analyzeAssurance, analyzeCounterfactual, DEMO_POLICY, evaluatePolicy, validatePolicy,
  type Outcome, type Policy,
} from '../src/policy.ts';
import { BENCHMARK_CASES } from './benchmarkCases.ts';

const baseline = { price: 82_500, budget: 80_000, risk: 72, riskCap: 65, compliance: true };

for (const { description, facts, expected } of BENCHMARK_CASES) {
  test(`held-out procurement outcome: ${description}`, () => {
    assert.equal(evaluatePolicy(DEMO_POLICY, facts).outcome, expected);
  });
}

test('trace marks all blocking constraints and applies only the first matching rule', () => {
  const current = evaluatePolicy(DEMO_POLICY, baseline);
  assert.equal(current.appliedRule, 'budget-limit');
  assert.deepEqual(current.trace.map(({ id, matched, applied }) => [id, matched, applied]), [
    ['budget-limit', true, true], ['risk-limit', true, false],
  ]);
  assert.deepEqual(current.trace[0].left, { slot: 'price', value: 82_500 });
  assert.deepEqual(current.trace[0].right, { slot: 'budget', offset: 0, value: 80_000 });
});

test('a separately validated policy changes precedence and applies a bounded private threshold offset', () => {
  const policy = validatePolicy({
    ...DEMO_POLICY,
    rules: [DEMO_POLICY.rules[1], {
      ...DEMO_POLICY.rules[0],
      when: { left: { slot: 'price' }, op: 'gt', right: { slot: 'budget', offset: -2_000 } },
      explanation: 'Preserve a reserve for delivery.',
    }],
  });
  assert.equal(evaluatePolicy(policy, baseline).outcome, 'review');
  assert.equal(evaluatePolicy(policy, { ...baseline, price: 78_001, risk: 65 }).outcome, 'reject');
  const approving = evaluatePolicy(policy, { ...baseline, price: 78_000, risk: 65 });
  assert.equal(approving.outcome, 'approve');
  assert.equal(approving.trace[1].right.value, 78_000);
  assert.deepEqual(analyzeCounterfactual(policy, baseline).changes.map(({ to }) => to), [78_000, 65]);
});

function mutateRule(when: unknown, id = 'budget-limit'): unknown {
  return {
    ...DEMO_POLICY,
    rules: [{ ...DEMO_POLICY.rules[0], id, when }, DEMO_POLICY.rules[1]],
  };
}

const invalidPolicies: Array<{ description: string; value: unknown; expected: RegExp }> = [
  { description: 'nested injected executable key', value: { ...DEMO_POLICY, execute: 'fetch("https://example.invalid")' }, expected: /Unknown properties/ },
  { description: 'forbidden network operand', value: mutateRule({ left: { slot: 'price' }, op: 'gt', right: { network: 'https://example.invalid' } }), expected: /Unknown properties/ },
  { description: 'arbitrary executable operator', value: mutateRule({ ...DEMO_POLICY.rules[0].when, op: 'eval' }), expected: /gt, gte, lt/ },
  { description: 'unknown confidential variable', value: mutateRule({ ...DEMO_POLICY.rules[0].when, left: { slot: 'identity' } }), expected: /allowed procurement/ },
  { description: 'numeric unit type mismatch', value: mutateRule({ ...DEMO_POLICY.rules[0].when, right: { slot: 'riskCap' } }), expected: /equal units/ },
  { description: 'wrong monetary unit', value: mutateRule({ ...DEMO_POLICY.rules[0].when, right: { constant: 4.50 } }), expected: /bounded integer in cents/ },
  { description: 'malformed arithmetic offsets', value: mutateRule({ ...DEMO_POLICY.rules[0].when, right: { slot: 'budget', offset: [1, 100] } }), expected: /Offsets must be bounded/ },
  { description: 'unbounded numeric offset', value: mutateRule({ ...DEMO_POLICY.rules[0].when, right: { slot: 'budget', offset: 1e24 } }), expected: /Offsets must be bounded/ },
  { description: 'impossible predicate', value: mutateRule({ ...DEMO_POLICY.rules[0].when, op: 'lt', right: { constant: 0 } }), expected: /cannot match/ },
  { description: 'always true predicate', value: mutateRule({ ...DEMO_POLICY.rules[0].when, op: 'gte', right: { constant: 0 } }), expected: /matches every/ },
  { description: 'weakened mandatory rail', value: mutateRule({ ...DEMO_POLICY.rules[0].when, right: { slot: 'budget', offset: 1 } }), expected: /both the budget/ },
  { description: 'redefining immutable compliance', value: mutateRule(DEMO_POLICY.rules[0].when, 'mandatory-compliance'), expected: /built-in gate/ },
  { description: 'try alternate compliance comparator', value: mutateRule({ left: { slot: 'compliance' }, op: 'eq', right: { constant: false } }), expected: /immutable runtime gate/ },
  { description: 'ambiguous repeated predicates', value: { ...DEMO_POLICY, rules: [...DEMO_POLICY.rules, { ...DEMO_POLICY.rules[0], id: 'duplicate' }] }, expected: /earlier condition/ },
  { description: 'excessive complexity', value: { ...DEMO_POLICY, rules: Array(13).fill(DEMO_POLICY.rules[0]) }, expected: /two and twelve/ },
];

for (const { description, value, expected } of invalidPolicies) {
  test(`rejects unsafe input: ${description}`, () => {
    assert.throws(() => validatePolicy(value), expected);
  });
}

test('validates data without calling accessor properties or preserving mutable references', () => {
  let called = false;
  const withGetter = {
    ...DEMO_POLICY,
    get fallback() { called = true; return 'approve'; },
  };
  assert.throws(() => validatePolicy(withGetter), /invalid or missing fallback/i);
  assert.equal(called, false);
  const raw = JSON.parse(JSON.stringify(DEMO_POLICY));
  const validated = validatePolicy(raw);
  raw.rules[0].when.right.slot = 'risk';
  assert.deepEqual(validated, DEMO_POLICY);
  assert.ok(Object.isFrozen(validated.rules[0].when.right));
  assert.throws(() => evaluatePolicy(raw as Policy, baseline), /equal units/);
});

test('finds both exact minimum improvements and the nearest attainable decision change', () => {
  const answer = analyzeCounterfactual(DEMO_POLICY, baseline);
  assert.equal(answer.status, 'exact');
  assert.deepEqual(answer.changes, [
    { field: 'price', from: 82_500, to: 80_000, delta: -2_500 },
    { field: 'risk', from: 72, to: 65, delta: -7 },
  ]);
  assert.deepEqual(answer.nearestChange, { outcome: 'review', changes: [answer.changes[0]] });
  assert.deepEqual(answer.blockers, ['budget-limit', 'risk-limit']);
  assert.deepEqual(answer.materialFields, ['price', 'risk']);
  assert.equal(evaluatePolicy(DEMO_POLICY, { ...baseline, price: 80_000, risk: 66 }).outcome, 'review');
  assert.equal(evaluatePolicy(DEMO_POLICY, { ...baseline, price: 80_001, risk: 65 }).outcome, 'reject');
});

test('never proposes modifying compliance, caps, budgets, or inventing missing facts', () => {
  const immutable = analyzeCounterfactual(DEMO_POLICY, { ...baseline, compliance: false });
  assert.equal(immutable.status, 'impossible');
  assert.deepEqual(immutable.changes, []);
  assert.deepEqual(immutable.blockers, ['mandatory-compliance']);
  assert.equal(analyzeCounterfactual(DEMO_POLICY, { ...baseline, compliance: undefined }).status, 'unknown');
  assert.equal(analyzeCounterfactual(DEMO_POLICY, { ...baseline, price: 80_000, risk: 65 }, 'reject').status, 'impossible');
  assert.equal(analyzeCounterfactual(DEMO_POLICY, { ...baseline, price: 80_000, risk: 65 }, 'approve').status, 'already');
});

test('assurance distinguishes stability from a crossed threshold and identifies relevant inputs', () => {
  const price = 79_000;
  const risk = { min: 60, max: 80 };
  const result = analyzeAssurance(DEMO_POLICY, { ...baseline, price }, { risk });
  assert.equal(result.status, 'sensitive');
  assert.equal(result.current, 'review');
  assert.deepEqual(result.alternatives, ['approve']);
  assert.deepEqual(result.drivers, ['risk']);
  assert.deepEqual(result.boundaries, [{ field: 'risk', value: 66 }]);
  const stillReject = analyzeAssurance(DEMO_POLICY, baseline, { risk });
  assert.equal(stillReject.status, 'stable');
  assert.deepEqual(stillReject.drivers, []);
  assert.equal(analyzeAssurance(DEMO_POLICY, baseline, { risk: { min: 60, max: 64 } }).status, 'unknown');
  assert.equal(analyzeAssurance(DEMO_POLICY, { ...baseline, budget: undefined }, { risk }).status, 'unknown');
});

test('threshold partition agrees with exhaustive discrete oracle for mixed equality and reversed-offset conditions', () => {
  const policy = validatePolicy({
    version: 1, fallback: 'approve', rules: [
      { id: 'collision', when: { left: { slot: 'price' }, op: 'eq', right: { constant: 4 } }, outcome: 'review', explanation: 'Check a reserved quote amount.' },
      { id: 'small-reserve', when: { left: { slot: 'budget' }, op: 'lt', right: { slot: 'price', offset: 1 } }, outcome: 'reject', explanation: 'Keep a small delivery reserve.' },
      { id: 'risk-ceiling', when: { left: { slot: 'risk' }, op: 'gt', right: { slot: 'riskCap' } }, outcome: 'review', explanation: 'Escalate when supplier risk crosses the ceiling.' },
    ],
  });
  const oracle = (price: number, risk: number): Outcome => price === 4 ? 'review' : price > 5 ? 'reject' : risk > 3 ? 'review' : 'approve';
  const order: Outcome[] = ['approve', 'review', 'reject'];
  for (let price = 0; price <= 8; price++) {
    for (let risk = 0; risk <= 6; risk++) {
      const facts = { price, budget: 6, risk, riskCap: 3, compliance: true };
      assert.equal(evaluatePolicy(policy, facts).outcome, oracle(price, risk));
      const candidates: Array<{ p: number; r: number; changes: number }> = [];
      for (let p = 0; p <= price; p++) {
        for (let r = 0; r <= risk; r++) {
          if (oracle(p, r) === 'approve') candidates.push({ p, r, changes: Number(p !== price) + Number(r !== risk) });
        }
      }
      const optimum = candidates.sort((a, b) => a.changes - b.changes || b.p - a.p || b.r - a.r)[0];
      const counterfactual = analyzeCounterfactual(policy, facts);
      const changed = { ...facts };
      for (const { field, to } of counterfactual.changes) changed[field] = to;
      assert.equal(changed.price, optimum.p);
      assert.equal(changed.risk, optimum.r);
      const assurance = analyzeAssurance(policy, facts, { price: { min: 0, max: 8 }, risk: { min: 0, max: 6 } });
      assert.deepEqual(assurance.alternatives, order.filter((outcome) => outcome !== oracle(price, risk)));
    }
  }
});
