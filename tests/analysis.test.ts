import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseAnalysisPayload } from '../src/ai.ts';

const lines = new Set([2, 7, 8]);

test('parses a cited handover and marks unsupported references by omitting them', () => {
  const output = {
    summary: 'A callback charge needs verification.',
    facts: [
      { text: ' Two charges are recorded. ', lines: [7, 8, 8, 13, '2', null] },
      { text: 'The supplier may have made a return visit.', lines: [99] },
      { text: '', lines: [2] },
    ],
    questions: [{ text: 'Check the signed work sheet.', lines: [2] }],
    actions: [],
    decision: { status: 'hold', text: 'Hold the disputed line pending a signed sheet.', lines: [8, -1] },
  };
  const result = parseAnalysisPayload('```json\n' + JSON.stringify(output) + '\n```', lines);
  assert.equal(result.summary, output.summary);
  assert.deepEqual(result.facts, [
    { text: 'Two charges are recorded.', lines: [7, 8] },
    { text: 'The supplier may have made a return visit.', lines: [] },
  ]);
  assert.deepEqual(result.decision, { status: 'hold', text: output.decision.text, lines: [8] });
});

test('rejects malformed, incomplete, and oversized model responses', () => {
  assert.throws(() => parseAnalysisPayload('{"summary":', lines), /unreadable handover/);
  assert.throws(() => parseAnalysisPayload('{"summary":"Only a summary"}', lines), /unreadable handover/);
  assert.throws(() => parseAnalysisPayload('x'.repeat(31_000), lines), /unreadable handover/);
});

test('drops invalid decisions and retains markup as inert plain text for the renderer', () => {
  const text = '<img src=x onerror=alert(1)>';
  const result = parseAnalysisPayload(JSON.stringify({
    summary: text, facts: [{ text, lines: [2] }], questions: [], actions: [],
    decision: { status: 'pay-immediately', text, lines: [2] },
  }), lines);
  assert.equal(result.summary, text);
  assert.equal(result.facts[0]?.text, text);
  assert.equal(result.decision, undefined);
});
