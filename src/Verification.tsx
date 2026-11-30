import { ArrowUpRight, Check, Cloud, Cpu, FlaskConical, Radio, ShieldCheck } from 'lucide-react';
import type { CompileMode } from './IntelligenceBoundary';
import './observatory-proof.css';

export interface ProgramVerificationReceipt {
  model: string;
  requestId: string;
  elapsedMs: number;
  promptBytes: number;
  compiledAt?: string;
}

export interface DeviceVerificationReceipt {
  requestId: string;
  elapsedMs: number;
  citedFields: number;
  offline?: boolean;
}

export interface VerificationProps {
  compileMode: CompileMode;
  program?: ProgramVerificationReceipt | null;
  deviceRun?: DeviceVerificationReceipt | null;
  sessionCloudAttempts?: number;
}

const evidenceUrl = 'https://github.com/sandrexa1111/axioveil/blob/main/docs/EVIDENCE.md';
const modelScopeUrl = 'https://github.com/sandrexa1111/axioveil/blob/main/docs/TECHNICAL.md#threat-model-and-verification';
const comparison = [
  { route: 'Cloud-only', correct: 2, incorrect: 0, errors: 3, calls: 5 },
  { route: 'Local-only', correct: 2, incorrect: 3, errors: 0, calls: 0 },
  { route: 'AXIOVEIL with prior compile', correct: 5, incorrect: 0, errors: 0, calls: 0 },
];

function seconds(milliseconds: number) {
  return `${(milliseconds / 1000).toFixed(2)} s`;
}

function number(value: number) {
  return value.toLocaleString('en-US');
}

export function Verification({ compileMode, program, deviceRun, sessionCloudAttempts }: VerificationProps) {
  const replay = compileMode === 'replay';
  const cloudTitle = replay ? 'Recorded cloud compilation' : 'Cloud compilation this session';
  const cloudDescription = replay ? 'From the archived developer run.' : 'Firebase AI Logic reported a cloud result.';

  return (
    <section className="ob-verification" aria-labelledby="ob-verification-heading">
      <header className="ob-section-head">
        <div>
          <p className="ob-kicker"><FlaskConical size={13} aria-hidden="true" /> Verification</p>
          <h2 id="ob-verification-heading">Evidence from real runs</h2>
        </div>
        <a className="ob-text-action" href={evidenceUrl} target="_blank" rel="noreferrer">Reproduce the checks <ArrowUpRight size={14} aria-hidden="true" /></a>
      </header>

      <section className="ob-current-proof" aria-labelledby="ob-current-heading">
        <header>
          <h3 id="ob-current-heading"><Radio size={15} aria-hidden="true" /> Current workspace</h3>
          {sessionCloudAttempts !== undefined && <span className="ob-provenance">{number(sessionCloudAttempts)} cloud {sessionCloudAttempts === 1 ? 'attempt' : 'attempts'} this session</span>}
        </header>
        <div className="ob-receipts">
          <article>
            <Cloud size={18} aria-hidden="true" />
            <div>
              <h4>{program ? cloudTitle : 'Cloud compilation'}</h4>
              {program ? <>
                <p>{program.model} <span aria-hidden="true">·</span> {seconds(program.elapsedMs)} <span aria-hidden="true">·</span> {number(program.promptBytes)} public prompt bytes</p>
                <small>{cloudDescription} Receipt <code title={program.compiledAt}>{program.requestId.slice(0, 8).toUpperCase()}</code></small>
              </> : <p>{compileMode === 'reference' ? 'A prewritten example policy is active.' : 'Awaiting a confirmed Firebase cloud receipt.'}</p>}
            </div>
          </article>
          <article>
            <Cpu size={18} aria-hidden="true" />
            <div>
              <h4>Device evidence extraction</h4>
              {deviceRun ? <>
                <p>{number(deviceRun.citedFields)} cited {deviceRun.citedFields === 1 ? 'field' : 'fields'} <span aria-hidden="true">·</span> {seconds(deviceRun.elapsedMs)}{deviceRun.offline ? ' · Offline' : ''}</p>
                <small>Firebase AI Logic reported device inference. Receipt <code>{deviceRun.requestId.slice(0, 8).toUpperCase()}</code></small>
              </> : <p>A new result from Chrome appears here after extraction.</p>}
            </div>
          </article>
        </div>
      </section>

      <section className="ob-recorded-proof" aria-labelledby="ob-recorded-heading">
        <header>
          <h3 id="ob-recorded-heading"><ShieldCheck size={16} aria-hidden="true" /> Recorded verification</h3>
          <span className="ob-provenance">Synthetic reports · desktop Chrome 158</span>
        </header>
        <dl className="ob-proof-metrics">
          <div>
            <dt>Cloud generation requests</dt><dd className="ob-metric-value">1</dd><dd className="ob-metric-description">One compile followed by private world changes</dd>
          </div>
          <div>
            <dt>Source report bytes sent</dt><dd className="ob-metric-value">0</dd><dd className="ob-metric-description">Across the recorded application requests</dd>
          </div>
          <div>
            <dt>Offline Nano citations</dt><dd className="ob-metric-value">5</dd><dd className="ob-metric-description">A fresh report with Chrome set to offline</dd>
          </div>
          <div>
            <dt>Held-out policy cases</dt><dd className="ob-metric-value">14<span>/14</span></dd><dd className="ob-metric-description">Expected deterministic outcomes matched</dd>
          </div>
        </dl>
        <p className="ob-scope"><Check size={15} aria-hidden="true" /><span><strong>56 automated tests passed.</strong> The recorded hybrid run showed zero further external application requests during private operations and zero synthetic canary matches.</span></p>
        <details className="ob-method">
          <summary><span>Five-case live model comparison</span></summary>
          <p>These are results from one run of the same five synthetic reports. AXIOVEIL reused its earlier cloud-generated program. Cloud-only inference sent 1,277 UTF-8 bytes of synthetic report text.</p>
          <div className="ob-comparison" tabIndex={0} role="region" aria-label="Five-case model comparison table">
            <table>
              <thead><tr><th scope="col">Route</th><th scope="col">Correct</th><th scope="col">Wrong</th><th scope="col">Errors</th><th scope="col">Cloud POSTs</th></tr></thead>
              <tbody>{comparison.map(({ route, correct, incorrect, errors, calls }) => <tr key={route}>
                <th scope="row">{route}</th><td>{correct}</td><td>{incorrect}</td><td>{errors}</td><td>{calls}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <p>The archived Gemini 4 Hydrogen request contained 2,320 UTF-8 bytes of public prompt and a 2,540-byte SDK request body.</p>
        </details>
        <p className="ob-scope"><Check size={15} aria-hidden="true" /><span>Request measurements cover the tested browser page. Validate the supplier statements behind each citation before making an operational decision. <a href={modelScopeUrl} target="_blank" rel="noreferrer">Read the threat model <ArrowUpRight size={12} aria-hidden="true" /></a></span></p>
      </section>
    </section>
  );
}
