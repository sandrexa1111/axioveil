import { ArrowRight, Braces, Cloud, Cpu, FileText, GitBranch, ListChecks, LockKeyhole, ShieldCheck } from 'lucide-react';
import type { DeviceState } from './ai';
import './observatory-proof.css';

export type CompileMode = 'live' | 'replay' | 'reference';
export type ProgramPhase = 'idle' | 'compiling' | 'validated' | 'applied';
export type EvidenceMode = 'device' | 'manual' | 'fixture' | 'none';

export interface IntelligenceBoundaryProps {
  compileMode: CompileMode;
  phase: ProgramPhase;
  deviceState: DeviceState;
  evidenceMode: EvidenceMode;
  extracting?: boolean;
  evaluated?: boolean;
  canCompile?: boolean;
  onInspect?: () => void;
}

const deviceStatuses: Record<DeviceState, string> = {
  checking: 'Checking Chrome model',
  available: 'Ready to interpret a report',
  downloadable: 'Chrome model setup available',
  downloading: 'Chrome model setup in progress',
  unavailable: 'Chrome model unavailable',
};

export function IntelligenceBoundary({
  compileMode, phase, deviceState, evidenceMode, extracting = false, evaluated = false, canCompile = false, onInspect,
}: IntelligenceBoundaryProps) {
  const cloudState = phase === 'compiling' ? 'Compiling the public objective'
    : compileMode === 'replay' ? 'Recorded Gemini compilation'
    : compileMode === 'live' && phase !== 'idle' ? 'Gemini returned a policy'
    : compileMode === 'live' ? 'Waiting for prompt approval'
    : 'Prewritten policy in use';
  const crossing = phase === 'validated' ? 'Validated · awaiting application'
    : phase === 'applied' ? 'Validated · in private runtime'
    : phase === 'compiling' ? 'Waiting for cloud response'
    : 'Example policy available';
  const deviceStateText = extracting ? 'Extracting source-cited facts'
    : evidenceMode === 'device' ? 'Source-cited device result received'
    : deviceStatuses[deviceState];
  const localInput = evidenceMode === 'manual' ? 'Manually entered facts'
    : evidenceMode === 'fixture' ? 'Synthetic fixture facts'
    : evidenceMode === 'device' ? 'Reviewed device evidence'
    : 'Waiting for facts';

  return (
    <section className="ob-boundary" aria-labelledby="ob-boundary-heading">
      <header className="ob-section-head">
        <div>
          <p className="ob-kicker"><GitBranch size={13} aria-hidden="true" /> Inference architecture</p>
          <h2 id="ob-boundary-heading">The intelligence boundary</h2>
        </div>
        {onInspect && <button className="ob-text-action" type="button" onClick={onInspect}><Braces size={15} aria-hidden="true" /> {canCompile ? 'Review or compile policy' : 'Inspect public input'}</button>}
      </header>
      <figure className="ob-flow" aria-label="Public objective and field definitions generate a declarative policy that crosses into the private device. Evidence interpretation and decisions run inside the private device.">
        <div className="ob-environment ob-cloud">
          <p className="ob-environment-label"><Cloud size={16} aria-hidden="true" /> Public cloud</p>
          <ol className="ob-stages">
            <li className="ob-stage ob-stage-on">
              <span className="ob-stage-icon"><FileText size={15} aria-hidden="true" /></span>
              <div><strong>Public objective</strong><span>Allowed variable names and types</span></div>
            </li>
            <li className={'ob-stage' + (phase === 'compiling' || compileMode !== 'reference' ? ' ob-stage-on' : '')}>
              <span className="ob-stage-icon"><Cloud size={15} aria-hidden="true" /></span>
              <div><strong>Firebase AI Logic</strong><span>{cloudState}</span></div>
            </li>
          </ol>
        </div>
        <div className="ob-crossing">
          <span className="ob-cross-track" aria-hidden="true" />
          <div className="ob-cross-payload">
            <p><ShieldCheck size={19} aria-hidden="true" /><ArrowRight className="ob-flow-arrow" size={17} aria-hidden="true" /></p>
            <strong>Policy JSON</strong>
            <span>{crossing}</span>
          </div>
        </div>
        <div className="ob-environment ob-device">
          <p className="ob-environment-label"><LockKeyhole size={15} aria-hidden="true" /> Private device</p>
          <ol className="ob-stages">
            <li className={'ob-stage' + (extracting || evidenceMode === 'device' ? ' ob-stage-on' : '')}>
              <span className="ob-stage-icon"><Cpu size={15} aria-hidden="true" /></span>
              <div><strong>Chrome Nano inference</strong><span>{deviceStateText}</span></div>
            </li>
            <li className={'ob-stage' + (evaluated ? ' ob-stage-on' : '')}>
              <span className="ob-stage-icon"><Braces size={15} aria-hidden="true" /></span>
              <div><strong>Deterministic evaluation</strong><span>{localInput}</span></div>
            </li>
            <li className={'ob-stage' + (evaluated ? ' ob-stage-on' : '')}>
              <span className="ob-stage-icon"><ListChecks size={15} aria-hidden="true" /></span>
              <div><strong>Decision and alternatives</strong><span>{evaluated ? 'Local reasoning trace available' : 'Waiting for local evaluation'}</span></div>
            </li>
          </ol>
        </div>
        <figcaption className="ob-boundary-caption">Only the declarative policy crosses into the device. Source reports and case values remain in the private workspace.</figcaption>
      </figure>
    </section>
  );
}
