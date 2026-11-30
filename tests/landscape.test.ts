import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDecisionLandscape } from '../src/landscape.ts';
import { analyzeCounterfactual, DEMO_POLICY, evaluatePolicy, mapPolicyLandscape, validatePolicy } from '../src/policy.ts';

const facts = { price: 4_850_000, budget: 4_500_000, risk: 72, riskCap: 65, compliance: true };

test('landscape maps every price and risk interval to the exact local outcome', () => {
  const policy = validatePolicy({
    ...DEMO_POLICY,
    rules: [{ id: 'price-review', when: { left: { slot: 'price' }, op: 'eq', right: { constant: 4 } },
      outcome: 'review', explanation: 'A specially quoted amount requires a second approval.' }, ...DEMO_POLICY.rules],
  });
  const anchors = { budget: 6, riskCap: 4, compliance: true };
  const landscape = mapPolicyLandscape(policy, anchors, { price: { min: 0, max: 9 }, risk: { min: 0, max: 7 } });
  assert.equal(landscape.status, 'exact');
  assert.equal(landscape.evaluatedRegions, landscape.prices.length * landscape.risks.length);
  assert.deepEqual(landscape.boundaries, [{ field: 'price', value: 4 }, { field: 'price', value: 5 },
    { field: 'price', value: 7 }, { field: 'risk', value: 5 }]);
  for (let price = 0; price <= 9; price++) {
    for (let risk = 0; risk <= 7; risk++) {
      const p = landscape.prices.findIndex(({ min, max }) => min <= price && price <= max);
      const r = landscape.risks.findIndex(({ min, max }) => min <= risk && risk <= max);
      assert.equal(landscape.cells[p][r], evaluatePolicy(policy, { ...anchors, price, risk }).outcome);
    }
  }
});

test('private anchors distinguish an unknown landscape from an immutable all-reject region', () => {
  const ranges = { price: { min: 0, max: 100 }, risk: { min: 0, max: 100 } };
  const unknown = mapPolicyLandscape(DEMO_POLICY, { ...facts, compliance: undefined }, ranges);
  assert.equal(unknown.status, 'unknown');
  assert.deepEqual(unknown.cells, []);
  const blocked = mapPolicyLandscape(DEMO_POLICY, { compliance: false }, ranges);
  assert.equal(blocked.status, 'exact');
  assert.deepEqual(blocked.cells, [['reject']]);
  assert.deepEqual(blocked.boundaries, []);
  assert.equal(mapPolicyLandscape(DEMO_POLICY, facts, { ...ranges, risk: { min: -1, max: 100 } }).status, 'unknown');
});

test('plot range includes the confirmed active point and exact target without drifting after local edits', () => {
  const first = createDecisionLandscape(DEMO_POLICY, facts, analyzeCounterfactual(DEMO_POLICY, facts), 8);
  assert.deepEqual(first.active, { price: 4_850_000, risk: 72 });
  assert.deepEqual(first.target, { price: 4_500_000, risk: 65 });
  assert.deepEqual(first.uncertainty, { min: 64, max: 80 });
  assert.deepEqual(first.boundaries, [{ field: 'price', value: 4_500_001 }, { field: 'risk', value: 66 }]);
  assert.deepEqual(first.segments, [
    { field: 'price', value: 4_500_001, span: { min: 0, max: 100 } },
    { field: 'risk', value: 66, span: { min: first.range.price.min, max: 4_500_000 } },
  ]);
  const changed = { ...facts, price: 4_400_000, risk: 3 };
  const second = createDecisionLandscape(DEMO_POLICY, changed, analyzeCounterfactual(DEMO_POLICY, changed), 8);
  assert.deepEqual(second.range, first.range);
  assert.equal(second.current, 'approve');
  assert.equal(second.target, undefined);
  assert.deepEqual(second.uncertainty, { min: 0, max: 11 });
});
