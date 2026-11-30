import { performance } from 'node:perf_hooks';
import { BENCHMARK_CASES } from './benchmarkCases.ts';
import { analyzeAssurance, analyzeCounterfactual, DEMO_POLICY, evaluatePolicy, validatePolicy } from '../src/policy.ts';

const samplePolicy = JSON.stringify(DEMO_POLICY);
const validationStarted = performance.now();
const policy = validatePolicy(JSON.parse(samplePolicy));
const validationMs = performance.now() - validationStarted;

const checks = BENCHMARK_CASES.map(({ id, facts, expected }) => {
  const result = evaluatePolicy(policy, facts);
  return { id, expected, actual: result.outcome, correct: result.outcome === expected };
});

const quantile = (sorted, fraction) => Number(sorted[Math.floor((sorted.length - 1) * fraction)].toFixed(6));
const measure = (operation) => {
  const cases = BENCHMARK_CASES.length;
  const batchRuns = 100;
  const samples = 20;
  const run = () => {
    let observed = 0;
    const started = performance.now();
    for (let n = 0; n < batchRuns; n++) {
      for (const { facts } of BENCHMARK_CASES) observed += operation(facts);
    }
    if (observed < 0) throw new Error('Unexpected local measurement result.');
    return (performance.now() - started) / (batchRuns * cases);
  };
  for (let n = 0; n < 5; n++) run();
  const sorted = Array.from({ length: samples }, run).sort((a, b) => a - b);
  return { callsPerSample: batchRuns * cases, samples, p50MsPerCall: quantile(sorted, .5), p95MsPerCall: quantile(sorted, .95) };
};

const correct = checks.filter((entry) => entry.correct).length;
console.log(JSON.stringify({
  experiment: 'Deterministic runtime only, prewritten sample program and synthetic held-out facts',
  environment: { node: process.version, platform: process.platform, architecture: process.arch },
  programValidationMs: Number(validationMs.toFixed(4)),
  cases: { total: checks.length, correct, failed: checks.length - correct, outcomes: checks },
  utf8BytesInSyntheticSourceDataset: BENCHMARK_CASES.reduce((sum, entry) => sum + Buffer.byteLength(entry.source), 0),
  runtime: measure((facts) => evaluatePolicy(policy, facts).trace.length),
  counterfactual: measure((facts) => analyzeCounterfactual(policy, facts).evaluatedRegions),
  assurance: measure((facts) => analyzeAssurance(policy, facts, facts.risk === undefined || facts.risk > 100 ? {} : {
    risk: { min: Math.max(0, facts.risk - 10), max: Math.min(100, facts.risk + 10) },
  }).evaluatedRegions),
  geminiCloudOnlyBaseline: 'unexecuted by this JavaScript process',
  geminiLocalOnlyBaseline: 'unexecuted by this JavaScript process',
  axioveilModelWorkflow: 'unexecuted by this JavaScript process',
}, null, 2));
if (correct !== checks.length) process.exitCode = 1;
