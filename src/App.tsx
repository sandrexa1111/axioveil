import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity, ArrowDownToLine, ArrowRight, BookOpen, Braces, Check, ChevronDown, CircleAlert,
  Cloud, Cpu, FileInput, Fingerprint, GitBranch, Layers3, LockKeyhole, Play, ShieldCheck, X,
} from 'lucide-react';
import { cloudConfig, compileProcurementProgram, compilePrompt, extractProcurementEvidence, prepareDevice, readDeviceStatus } from './ai';
import type { CompiledProgramResult, CompilerObjective, DeviceState, ExtractedEvidenceResult } from './ai';
import compiledDemo from './compiledDemo.json';
import { DEMO_POLICY, FIELDS, analyzeAssurance, analyzeCounterfactual, evaluatePolicy, validatePolicy } from './policy';
import type { Facts } from './policy';
import { lineLabel, makeRawDocument, MAX_SOURCE_CHARS } from './privacy';
import { FIELD_LABELS, PRIVATE_FIELDS, WORLDS, formatFact, formatMoney } from './worlds';
import type { PrivateField } from './worlds';

type InputValues = Record<PrivateField, string>;
type ScenarioId = typeof WORLDS[number]['id'] | 'custom';
type EvidenceReceipt = ExtractedEvidenceResult;
type EvidenceRef = { lineId: number; quote: string };
type WorldState = {
  source: string;
  values: InputValues;
  refs: Partial<Record<PrivateField, EvidenceRef>>;
  candidates?: EvidenceReceipt;
  receipt?: EvidenceReceipt;
  origin: 'fixture' | 'human' | 'nano';
  riskBand: number;
};

const blankValues: InputValues = { price: '', budget: '', risk: '', riskCap: '', compliance: '' };
const outcomeLabels = { approve: 'Meets policy', review: 'Needs review', reject: 'Outside policy' };
const operations = { gt: '>', gte: '≥', lt: '<', lte: '≤', eq: '=', ne: '≠' };
const recordedProgram = {
  ...compiledDemo,
  source: 'cloud',
  program: validatePolicy(compiledDemo.program),
} as const satisfies CompiledProgramResult & { compiledAt: string };

function toInput(facts: Facts): InputValues {
  return {
    price: facts.price === undefined ? '' : String(facts.price / 100),
    budget: facts.budget === undefined ? '' : String(facts.budget / 100),
    risk: facts.risk === undefined ? '' : String(facts.risk),
    riskCap: facts.riskCap === undefined ? '' : String(facts.riskCap),
    compliance: facts.compliance === undefined ? '' : facts.compliance ? 'yes' : 'no',
  };
}

function toFacts(values: InputValues): Facts {
  const facts: Facts = {};
  for (const field of ['price', 'budget', 'risk', 'riskCap'] as const) {
    const value = values[field].trim();
    const money = field === 'price' || field === 'budget';
    if (money ? !/^\d{1,10}(?:\.\d{1,2})?$/.test(value) : !/^\d{1,3}$/.test(value)) continue;
    const number = money ? Math.round(Number(value) * 100) : Number(value);
    if (number <= FIELDS[field].max) facts[field] = number;
  }
  if (values.compliance === 'yes' || values.compliance === 'no') facts.compliance = values.compliance === 'yes';
  return facts;
}

function initialWorlds(): Record<ScenarioId, WorldState> {
  const fresh = {} as Record<ScenarioId, WorldState>;
  for (const world of WORLDS) {
    const source = makeRawDocument(world.source);
    const refs: WorldState['refs'] = {};
    for (const [field, id] of Object.entries(world.sourceLines)) {
      refs[field as PrivateField] = { lineId: id, quote: source.lines[id - 1].text };
    }
    fresh[world.id] = { source: world.source, values: toInput(world.facts), refs, origin: 'fixture', riskBand: world.uncertainty };
  }
  fresh.custom = { source: '', values: { ...blankValues }, refs: {}, origin: 'human', riskBand: 5 };
  return fresh;
}

function errorMessage(error: unknown) {
  if (error instanceof Error && error.message) return error.message;
  return 'This action could not be completed.';
}

function programName(compiled: CompiledProgramResult | null) {
  return compiled ? 'Program ' + compiled.requestId.slice(0, 8).toUpperCase() : 'Example program';
}

export function App() {
  const [worlds, setWorlds] = useState(initialWorlds);
  const [worldId, setWorldId] = useState<ScenarioId>('original');
  const [compiled, setCompiled] = useState<CompiledProgramResult | null>(cloudConfig.ready ? null : recordedProgram);
  const [programPending, setProgramPending] = useState<CompiledProgramResult | null>(null);
  const [compiledCount, setCompiledCount] = useState(0);
  const [approved, setApproved] = useState(false);
  const [objective, setObjective] = useState<CompilerObjective>('standard');
  const [compiling, setCompiling] = useState(false);
  const [extracting, setExtracting] = useState<ScenarioId | null>(null);
  const [device, setDevice] = useState<DeviceState>('checking');
  const [download, setDownload] = useState(0);
  const [online, setOnline] = useState(navigator.onLine);
  const [error, setError] = useState('');
  const [sourceOpen, setSourceOpen] = useState(false);
  const [activeCitation, setActiveCitation] = useState<number | null>(null);
  const [modal, setModal] = useState<'compile' | 'inspect' | null>(null);
  const modalRef = useRef<HTMLDialogElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const localRequest = useRef(0);
  const compileRequest = useRef<AbortController | null>(null);
  const devicePreparing = useRef(false);
  const selected = worlds[worldId];
  const evidenceReceipt = selected.candidates ?? selected.receipt;
  const program = compiled?.program ?? DEMO_POLICY;
  const inspected = programPending ?? compiled;
  const inspectedProgram = inspected?.program ?? DEMO_POLICY;
  const facts = useMemo(() => toFacts(selected.values), [selected.values]);
  const assessment = useMemo(() => {
    const evaluation = evaluatePolicy(program, facts);
    const counterfactual = analyzeCounterfactual(program, facts);
    const risk = facts.risk;
    const assurance = analyzeAssurance(program, facts, risk === undefined ? {} : { risk: {
      min: Math.max(0, risk - selected.riskBand), max: Math.min(100, risk + selected.riskBand),
    } });
    return { evaluation, counterfactual, assurance };
  }, [program, facts, selected.riskBand]);

  useEffect(() => {
    let live = true;
    const syncNetwork = () => setOnline(navigator.onLine);
    const syncDevice = () => {
      void readDeviceStatus().then((state) => { if (live) setDevice(state); })
        .catch(() => { if (live) setDevice('unavailable'); });
    };
    syncDevice();
    const timer = setInterval(syncDevice, 4500);
    window.addEventListener('online', syncNetwork);
    window.addEventListener('offline', syncNetwork);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener('online', syncNetwork);
      window.removeEventListener('offline', syncNetwork);
    };
  }, []);

  useEffect(() => {
    const dialog = modalRef.current;
    if (modal && dialog && !dialog.open) dialog.showModal();
    if (!modal && dialog?.open) dialog.close();
  }, [modal]);

  useEffect(() => {
    if (sourceOpen && activeCitation !== null) {
      document.getElementById('evidence-' + activeCitation)?.scrollIntoView({ block: 'nearest' });
    }
  }, [activeCitation, sourceOpen]);

  function patchWorld(id: ScenarioId, patch: (value: WorldState) => WorldState) {
    setWorlds((current) => ({ ...current, [id]: patch(current[id]) }));
  }

  function switchWorld(id: ScenarioId) {
    setWorldId(id);
    setSourceOpen(false);
    setActiveCitation(null);
    setError('');
  }

  function closeDialog() {
    compileRequest.current?.abort();
    setApproved(false);
    setProgramPending(null);
    setModal(null);
  }

  async function runCompiler() {
    if (!approved || !online || !cloudConfig.ready || compileRequest.current) return;
    const controller = new AbortController();
    compileRequest.current = controller;
    setError('');
    setCompiling(true);
    setApproved(false);
    try {
      const result = await compileProcurementProgram(true, controller.signal, objective);
      if (controller.signal.aborted) return;
      setProgramPending(result);
      setCompiledCount((count) => count + 1);
      setModal('inspect');
    } catch (failure) {
      if (!controller.signal.aborted) setError(errorMessage(failure));
    } finally {
      setCompiling(false);
      if (compileRequest.current === controller) compileRequest.current = null;
    }
  }

  async function prepare() {
    if (devicePreparing.current) return;
    devicePreparing.current = true;
    setError('');
    setDownload(0);
    setDevice('downloading');
    try {
      await prepareDevice(setDownload);
      setDevice('available');
    } catch (failure) {
      setDevice(await readDeviceStatus());
      setError(errorMessage(failure));
    } finally {
      devicePreparing.current = false;
    }
  }

  async function extract() {
    if (extracting || device !== 'available' || !selected.source.trim()) return;
    const id = worldId;
    const source = selected.source;
    const tick = ++localRequest.current;
    setExtracting(id);
    setError('');
    try {
      const candidates = await extractProcurementEvidence(makeRawDocument(source));
      if (tick === localRequest.current) {
        patchWorld(id, (state) => state.source === source ? { ...state, candidates } : state);
      }
    } catch (failure) {
      if (tick === localRequest.current) setError(errorMessage(failure));
    } finally {
      setExtracting(null);
    }
  }

  function confirmEvidence() {
    const candidates = selected.candidates;
    if (!candidates) return;
    const next: Facts = {};
    const refs: WorldState['refs'] = {};
    for (const name of PRIVATE_FIELDS) {
      const item = candidates.values[name];
      if (!item || candidates.conflicts.includes(name)) continue;
      if (name === 'compliance' && typeof item.value === 'boolean') next.compliance = item.value;
      if (name !== 'compliance' && typeof item.value === 'number') next[name] = item.value;
      refs[name] = item;
    }
    patchWorld(worldId, (state) => ({ ...state, values: toInput(next), refs, origin: 'nano', candidates: undefined, receipt: candidates }));
  }

  function editSource(source: string) {
    localRequest.current++;
    patchWorld('custom', (state) => ({ ...state, source, values: { ...blankValues }, refs: {}, origin: 'human', candidates: undefined, receipt: undefined }));
    if (worldId !== 'custom') switchWorld('custom');
  }

  function editValue(field: PrivateField, text: string) {
    patchWorld(worldId, (state) => ({
      ...state,
      values: { ...state.values, [field]: text },
      refs: { ...state.refs, [field]: undefined },
    }));
  }

  function cite(lineId: number) {
    setActiveCitation(lineId);
    setSourceOpen(true);
  }

  function showModal(kind: 'compile' | 'inspect') {
    setError('');
    setApproved(false);
    setModal(kind);
  }

  function exportProgram() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(inspectedProgram, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.download = 'axioveil-policy.json';
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const { evaluation, counterfactual, assurance } = assessment;
  const statusText = device === 'available' ? 'Device model ready'
    : device === 'downloadable' ? 'Model setup available'
    : device === 'downloading' ? 'Preparing local model'
    : device === 'checking' ? 'Checking device model'
    : 'Device model unavailable';

  return (
    <>
      <header className="topbar">
        <div className="frame topbar-inner">
          <a className="brand" href="./" aria-label="AXIOVEIL home">
            <span className="brand-mark"><Layers3 size={19} strokeWidth={1.8} /></span><span>AXIOVEIL</span>
          </a>
          <div className="top-status"><span className={'status-dot ' + (online ? 'green' : '')} />{online ? 'Online' : 'Offline'}<i /><Cpu size={14} /> {statusText}</div>
        </div>
      </header>
      <main className="frame workspace">
        <section className="intro">
          <div>
            <p className="eyebrow">THE CONFIDENTIAL INTELLIGENCE RUNTIME</p>
            <h1>Intelligence without disclosure<span>.</span></h1>
            <p>Compile an abstract procurement policy in the cloud. Run it against private evidence and explore what would change the outcome on this device.</p>
          </div>
          <div className="intro-icon"><Layers3 size={68} strokeWidth={.75} aria-hidden="true" /></div>
        </section>

        <div className="boundary-bar" aria-label="Policy and evidence trust boundary">
          <div><span className="stage-icon cloud-tone"><Cloud size={20} /></span>
            <div><strong>Axiom compiler</strong><span>{compiled === recordedProgram ? 'Recorded Gemini cloud program' : compiled ? compiled.modelVersion ?? compiled.model : 'Public policy definitions only'}</span></div></div>
          <GitBranch className="flow-connector" size={18} />
          <div><span className="stage-icon teal-tone"><Braces size={19} /></span>
            <div><strong>Validated program</strong><span>{programName(compiled)}</span></div></div>
          <ArrowRight className="flow-connector" size={18} />
          <div><span className="stage-icon teal-tone"><LockKeyhole size={18} /></span>
            <div><strong>Veil runtime</strong><span>Private facts and decisions</span></div></div>
          <button className="button blue" onClick={() => showModal('compile')}><Cloud size={16} /> {cloudConfig.ready ? 'Compile policy' : 'Review cloud input'} <ArrowRight size={15} /></button>
        </div>

        {error && !modal && <div className="alert" role="alert"><CircleAlert size={18} /><span>{error}</span>
          <button aria-label="Dismiss error" onClick={() => setError('')}><X size={16} /></button></div>}

        <section className="world-picker" aria-label="Choose a private scenario">
          <div><h2>Private decision worlds</h2><p>Switch scenarios and keep the same program.</p></div>
          <div className="tabs">
            {WORLDS.map((world) => <button key={world.id} aria-pressed={worldId === world.id} onClick={() => switchWorld(world.id)}>
              <span>{world.short}</span>{world.name}
            </button>)}
            <button aria-pressed={worldId === 'custom'} onClick={() => switchWorld('custom')}><FileInput size={14} /> Own report</button>
          </div>
        </section>

        <div className="decision-grid">
          <section className="panel evidence-panel">
            <div className="panel-header">
              <div><h2>Private evidence</h2><p>{worldId === 'custom' ? 'Enter a report or review fields directly' : WORLDS.find((world) => world.id === worldId)?.title}</p></div>
              <span className="tag green-tag"><LockKeyhole size={12} /> On device</span>
            </div>
            <div className="source-status">
              <div><FileInput size={17} /><span>{selected.origin === 'fixture' ? 'Synthetic report · pre-entered facts'
                : selected.origin === 'nano' ? 'Reviewed Nano extraction · uncited edits are manual' : 'Manual evidence'}</span></div>
              <button className="text-button" aria-expanded={sourceOpen} onClick={() => setSourceOpen(!sourceOpen)}>Source <ChevronDown size={15} /></button>
            </div>
            {(sourceOpen || worldId === 'custom') && <div className="source-body">
              {worldId === 'custom' ? <>
                <textarea aria-label="Private procurement report" maxLength={MAX_SOURCE_CHARS} placeholder="Paste the private procurement report…" value={selected.source}
                  onChange={(event) => editSource(event.target.value)} spellCheck={false} autoComplete="off" />
                <input type="file" accept=".txt,text/plain" hidden ref={importRef} onChange={async (event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (!file) return;
                  if (!file.name.toLowerCase().endsWith('.txt') || file.size > MAX_SOURCE_CHARS * 4) {
                    setError('Choose a plain-text file within the source size limit.');
                    return;
                  }
                  try {
                    const source = await file.text();
                    makeRawDocument(source);
                    editSource(source);
                  } catch (failure) { setError(errorMessage(failure)); }
                }} />
                <button className="text-button" onClick={() => importRef.current?.click()}>Import TXT</button>
                {activeCitation !== null && selected.source.split(/\r\n?|\n/)[activeCitation - 1] && <p id={'evidence-' + activeCitation} className="cited-quote">
                  <span>{lineLabel(activeCitation)}</span>{selected.source.split(/\r\n?|\n/)[activeCitation - 1]}
                </p>}
              </> : <ol className="source-lines">
                {selected.source.split('\n').map((line, index) => <li key={index} id={'evidence-' + (index + 1)} className={activeCitation === index + 1 ? 'highlight' : ''}>
                  <span>{lineLabel(index + 1)}</span>{line}
                </li>)}
              </ol>}
            </div>}

            <div className="fact-fields">
              {PRIVATE_FIELDS.map((field) => {
                const ref = selected.refs[field];
                const unsupported = selected.values[field] !== '' && facts[field] === undefined;
                const suffix = field === 'price' || field === 'budget' ? 'EUR' : '/ 100';
                return <div className="fact-row" key={field}>
                  <div><label htmlFor={'fact-' + field}>{FIELD_LABELS[field]}</label>
                    {ref ? <button className="citation" title={ref.quote} onClick={() => cite(ref.lineId)}>{lineLabel(ref.lineId)}</button>
                      : <small>{selected.values[field] === '' ? 'Missing' : 'Manual'}</small>}</div>
                  {field === 'compliance'
                    ? <select id={'fact-' + field} value={selected.values[field]} onChange={(event) => editValue(field, event.target.value)}>
                      <option value="">Unknown</option><option value="yes">Verified</option><option value="no">Failed</option>
                    </select>
                    : <span className={'fact-input' + (unsupported ? ' invalid' : '')}>
                      <input id={'fact-' + field} aria-invalid={unsupported} type="text" inputMode="decimal" value={selected.values[field]} maxLength={14}
                        placeholder="Unknown" onChange={(event) => editValue(field, event.target.value)} /><span>{suffix}</span>
                    </span>}
                </div>;
              })}
            </div>
            {selected.candidates && <div className="review-evidence">
              <h3>Review Nano’s evidence</h3>
              {PRIVATE_FIELDS.map((field) => {
                const candidate = selected.candidates?.values[field];
                const conflict = selected.candidates?.conflicts.includes(field);
                return <div className="candidate" key={field}><strong>{FIELD_LABELS[field]}</strong>
                  <span>{!candidate || conflict ? conflict ? 'Conflicting evidence' : 'No verified quote' : formatFact(field, candidate.value)}</span>
                  {candidate && !conflict && <button title={candidate.quote} className="citation"
                    onClick={() => cite(candidate.lineId)}>{lineLabel(candidate.lineId)}</button>}
                </div>;
              })}
              <button className="button teal" onClick={confirmEvidence}><Check size={16} /> Use reviewed evidence</button>
            </div>}
            <div className="evidence-actions">
              <button className="button teal" disabled={extracting !== null || !selected.source.trim() || device !== 'available'} onClick={() => void extract()}>
                <Cpu size={17} /> {extracting === worldId ? 'Extracting evidence…' : 'Extract with Nano'}
              </button>
              {device === 'downloadable' && <button className="button neutral" onClick={() => void prepare()}><ArrowDownToLine size={16} /> Prepare local model</button>}
              {device === 'downloading' && <span className="inline-status">Chrome model download {download > 0 ? Math.round(download * 100) + '%' : 'queued'}</span>}
              {(device === 'unavailable' || device === 'downloading') && <details className="runtime-help">
                <summary>Device setup</summary><p>Use eligible desktop Chrome. Enable Gemma 4 for Built-in AI and Prompt API multimodal input in <code>chrome://flags</code>. Check progress and disk requirements in <code>chrome://on-device-internals</code>.</p>
              </details>}
              {evidenceReceipt && <span className="inline-status"><Fingerprint size={13} /> On device · {(evidenceReceipt.elapsedMs / 1000).toFixed(1)} s</span>}
            </div>
          </section>

          <section className="panel outcome-panel">
            <div className="panel-header">
              <div><h2>Decision and assurance</h2><p>Evaluated locally against the active program</p></div>
              <button className="text-button program-button" onClick={() => showModal('inspect')}><Braces size={16} /> Inspect program</button>
            </div>
            <div className={'verdict ' + evaluation.outcome} aria-live="polite">
              <div><span className="status-dot" /><span>POLICY OUTCOME</span></div>
              <h3>{outcomeLabels[evaluation.outcome]}</h3><p>{evaluation.reason}</p>
            </div>

            <div className="reasoning">
              <div className="reasoning-title"><GitBranch size={17} /><h3>What would change it?</h3>
                {counterfactual.status === 'exact' && <span className="tag green-tag">Exact</span>}</div>
              {counterfactual.changes.length > 0 ? <ul className="changes">
                {counterfactual.changes.map(({ field, from, to, delta }) => <li key={field}>
                  <div><strong>{FIELD_LABELS[field]}</strong><span>{formatFact(field, from)} <ArrowRight size={12} /> {formatFact(field, to)}</span></div>
                  <span className="delta">{field === 'price' ? formatMoney.format(Math.abs(delta) / 100) : Math.abs(delta) + ' points'} lower</span>
                </li>)}
              </ul> : <p>{counterfactual.reason}</p>}
              {counterfactual.changes.length > 1 && <p className="joint-change">Both changes are required for this outcome.</p>}
            </div>

            <div className="reasoning assurance">
              <div className="reasoning-title"><Activity size={17} /><h3>Risk uncertainty</h3>
                <span className={'tag ' + (assurance.status === 'stable' ? 'green-tag' : 'yellow-tag')}>{assurance.status === 'stable' ? 'Stable' : assurance.status === 'sensitive' ? 'Sensitive' : 'Unknown'}</span>
              </div>
              <label htmlFor="risk-band">Risk range <strong>± {selected.riskBand} points</strong></label>
              <input id="risk-band" type="range" min="0" max="20" step="1" value={selected.riskBand}
                onChange={(event) => patchWorld(worldId, (world) => ({ ...world, riskBand: Number(event.target.value) }))} />
              <p>{assurance.alternatives.length > 0 ? 'Possible outcomes in range: ' + [assurance.current, ...assurance.alternatives].map((outcome) => outcomeLabels[outcome]).join(', ') + '.' : assurance.reason}</p>
              {assurance.boundaries.length > 0 && <p className="joint-change">
                Outcome changes at {assurance.boundaries.map(({ field, value }) => formatFact(field, value)).join(', ')}.
              </p>}
            </div>
            <details className="rule-trace">
              <summary><BookOpen size={16} /> Inspect evaluated rules</summary>
              {evaluation.trace.length ? <ol>{evaluation.trace.map((rule) => <li key={rule.id}><span className={'trace-state ' + (rule.matched ? 'matched' : '')}>
                {rule.applied ? 'Applied' : rule.matched ? 'Also matched' : 'Skipped'}</span><span><strong>{rule.explanation}</strong>
                <small>{formatFact(rule.left.slot, rule.left.value)} {operations[rule.op]} {formatFact(rule.left.slot, rule.right.value)}</small></span></li>)}</ol> :
                <p>{evaluation.missing.length ? 'Missing fields: ' + evaluation.missing.map((field) => FIELD_LABELS[field]).join(', ') : evaluation.reason}</p>}
            </details>
          </section>
        </div>

        <footer className="footnote">
          <span><ShieldCheck size={16} /> {compiled === recordedProgram ? 'Recorded Gemini program · No live cloud calls in this build' : compiledCount ? compiledCount + ' validated cloud ' + (compiledCount === 1 ? 'program' : 'programs') + ' this session' : 'Example policy is prewritten'} · Private scenarios stay in this tab.</span>
          <span>Firebase AI Logic <i /> Desktop Chrome</span>
        </footer>
      </main>

      <dialog ref={modalRef} className="dialog" onCancel={closeDialog} aria-labelledby="dialog-title">
        <div className="dialog-top">
          <span className={'stage-icon ' + (modal === 'compile' ? 'cloud-tone' : 'teal-tone')}>{modal === 'compile' ? <Cloud size={20} /> : <Braces size={20} />}</span>
          <div><h2 id="dialog-title">{modal === 'compile' ? 'Review the cloud request' : 'Validated decision program'}</h2>
            <p>{modal === 'compile' ? 'A live compile sends only the public policy instruction.' : inspected === recordedProgram
              ? 'Recorded Gemini response, revalidated in this browser.'
              : inspected ? 'Returned by Firebase AI Logic and validated locally.' : 'Prewritten example for exploring the private runtime.'}</p></div>
          <button className="icon-button" aria-label="Close" onClick={closeDialog}><X size={19} /></button>
        </div>
        {modal === 'compile' ? <>
          {cloudConfig.ready && <label className="objective-picker">Public objective
            <select value={objective} disabled={compiling} onChange={(event) => {
              setObjective(event.target.value === 'risk-buffer' ? 'risk-buffer' : 'standard');
              setApproved(false);
            }}>
              <option value="standard">Budget and risk limits</option>
              <option value="risk-buffer">Review within five points of the risk limit</option>
            </select>
          </label>}
          <pre aria-label="Exact compiler prompt">{compilePrompt(objective)}</pre>
          <label className="consent"><input type="checkbox" checked={approved} disabled={compiling} onChange={(event) => setApproved(event.target.checked)} />
            <span>I approve sending the displayed public policy instruction to Firebase AI Logic.</span></label>
          {!cloudConfig.ready && <p className="field-notice">This hosted build uses the recorded program. Live compilation requires a configured developer build and Firebase App Check.</p>}
          {!online && <p className="field-notice">Connect to the internet to compile a fresh policy.</p>}
          {error && <p className="field-notice" role="alert">{error}</p>}
          <div className="dialog-actions">
            <button className="button blue" disabled={!approved || compiling || !cloudConfig.ready || !online} onClick={() => void runCompiler()}><Play size={15} />{compiling ? 'Compiling…' : 'Compile with Gemini'}</button>
            <button className="button neutral" onClick={() => setModal('inspect')}>View active program</button>
          </div>
        </> : <>
          {inspected && <div className="model-receipt"><span>Cloud · {inspected.modelVersion ?? inspected.model}</span>
            <span>{(inspected.elapsedMs / 1000).toFixed(1)} s</span><span>{inspected.promptBytes} prompt bytes</span><span>{programName(inspected)}</span></div>}
          <pre aria-label="Active program JSON">{JSON.stringify(inspectedProgram, null, 2)}</pre>
          <div className="dialog-actions">
            {programPending ? <button className="button teal" onClick={() => {
              setCompiled(programPending);
              closeDialog();
            }}><Check size={16} /> Use validated program</button> :
              <button className="button teal" onClick={closeDialog}><Check size={16} /> Return to worlds</button>}
            <button className="button neutral" onClick={exportProgram}><ArrowDownToLine size={16} /> Export program</button>
          </div>
        </>}
      </dialog>
    </>
  );
}
