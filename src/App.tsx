import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine, ArrowRight, ArrowUpRight, Braces, Check, ChevronDown, CircleAlert,
  Cloud, Copy, Cpu, FileInput, Fingerprint, Layers3, LockKeyhole, Play, ShieldCheck, X,
} from 'lucide-react';
import { cloudConfig, compileProcurementProgram, compilePrompt, extractProcurementEvidence, prepareDevice, readDeviceStatus } from './ai';
import type { CompiledProgramResult, CompilerObjective, DeviceState, ExtractedEvidenceResult } from './ai';
import compiledDemo from './compiledDemo.json';
import { DEMO_POLICY, FIELDS, analyzeAssurance, analyzeCounterfactual, evaluatePolicy, validatePolicy } from './policy';
import type { Facts } from './policy';
import { lineLabel, makeRawDocument, MAX_SOURCE_CHARS } from './privacy';
import { FIELD_LABELS, PRIVATE_FIELDS, WORLDS, formatFact } from './worlds';
import type { PrivateField } from './worlds';
import { AssuranceStrip, DecisionLead, WorldCompare, describeCondition, operations, outcomeLabels, shortMoney } from './DecisionStory';
import { DecisionLandscape } from './DecisionLandscape';
import { IntelligenceBoundary } from './IntelligenceBoundary';
import { Verification } from './Verification';

type InputValues = Record<PrivateField, string>;
const PRIVATE_OFFERS = [
  { id: 'custom', name: 'Offer A' }, { id: 'private-revised', name: 'Offer B' },
] as const;
type PrivateOfferId = typeof PRIVATE_OFFERS[number]['id'];
type ScenarioId = typeof WORLDS[number]['id'] | PrivateOfferId;
type Simulation = { worldId: ScenarioId; price: number; risk: number };
type EvidenceReceipt = ExtractedEvidenceResult & { offline: boolean };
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
  for (const { id } of PRIVATE_OFFERS) {
    fresh[id] = { source: '', values: { ...blankValues }, refs: {}, origin: 'human', riskBand: 5 };
  }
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
  const [worldId, setWorldId] = useState<ScenarioId>('custom');
  const [comparing, setComparing] = useState(false);
  const [simulation, setSimulation] = useState<Simulation | null>(null);
  const [compiled, setCompiled] = useState<CompiledProgramResult | null>(cloudConfig.ready ? null : recordedProgram);
  const [programPending, setProgramPending] = useState<CompiledProgramResult | null>(null);
  const [cloudAttempts, setCloudAttempts] = useState(0);
  const [attemptsAtApply, setAttemptsAtApply] = useState(0);
  const [approved, setApproved] = useState(false);
  const [objective, setObjective] = useState<CompilerObjective>('standard');
  const [compiling, setCompiling] = useState(false);
  const [extracting, setExtracting] = useState<ScenarioId | null>(null);
  const [device, setDevice] = useState<DeviceState>('checking');
  const [download, setDownload] = useState(0);
  const [online, setOnline] = useState(navigator.onLine);
  const [error, setError] = useState('');
  const [sourceOpen, setSourceOpen] = useState(false);
  const [evidenceOpen, setEvidenceOpen] = useState(true);
  const [focusedRule, setFocusedRule] = useState('');
  const [receiptNote, setReceiptNote] = useState('');
  const [activeCitation, setActiveCitation] = useState<number | null>(null);
  const [modal, setModal] = useState<'compile' | 'inspect' | 'receipt' | null>(null);
  const modalRef = useRef<HTMLDialogElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const localRequests = useRef<Partial<Record<ScenarioId, number>>>({});
  const compileRequest = useRef<AbortController | null>(null);
  const devicePreparing = useRef(false);
  const activeSection = useRef<HTMLElement>(null);
  const sourceInput = useRef<HTMLTextAreaElement>(null);
  const priceInput = useRef<HTMLInputElement>(null);
  const selected = worlds[worldId];
  const privateOffer = PRIVATE_OFFERS.find(({ id }) => id === worldId);
  const evidenceReceipt = selected.candidates ?? selected.receipt;
  const canPasteReport = device !== 'unavailable';
  const program = compiled?.program ?? DEMO_POLICY;
  const inspected = programPending ?? compiled;
  const inspectedProgram = inspected?.program ?? DEMO_POLICY;
  const actualFacts = useMemo(() => toFacts(selected.values), [selected.values]);
  const preview = simulation?.worldId === worldId ? simulation : null;
  const facts = useMemo(() => preview ? { ...actualFacts, price: preview.price, risk: preview.risk } : actualFacts, [actualFacts, preview]);
  const assessment = useMemo(() => {
    const evaluation = evaluatePolicy(program, facts);
    const counterfactual = analyzeCounterfactual(program, facts);
    const risk = facts.risk;
    const assurance = analyzeAssurance(program, facts, risk === undefined ? {} : { risk: {
      min: Math.max(0, risk - selected.riskBand), max: Math.min(100, risk + selected.riskBand),
    } });
    return { evaluation, counterfactual, assurance };
  }, [program, facts, selected.riskBand]);

  const summaries = useMemo(() => WORLDS.map(({ id }) => {
    const world = worlds[id];
    const values = toFacts(world.values);
    return {
      id, facts: values, evaluation: evaluatePolicy(program, values),
      counterfactual: analyzeCounterfactual(program, values),
      assurance: analyzeAssurance(program, values, values.risk === undefined ? {} : { risk: {
        min: Math.max(0, values.risk - world.riskBand), max: Math.min(100, values.risk + world.riskBand),
      } }),
    };
  }), [program, worlds]);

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

  function switchWorld(id: ScenarioId, reveal = false) {
    setSimulation(null);
    setWorldId(id);
    setEvidenceOpen(PRIVATE_OFFERS.some((offer) => offer.id === id));
    setSourceOpen(false);
    setActiveCitation(null);
    setFocusedRule('');
    setReceiptNote('');
    setError('');
    if (reveal) activeSection.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  function explorePoint(price: number, risk: number) {
    setFocusedRule('');
    setActiveCitation(null);
    setSimulation(price === actualFacts.price && risk === actualFacts.risk ? null : { worldId, price, risk });
  }

  function usePrivateReport() {
    switchWorld(privateOffer?.id ?? 'custom');
    openPrivateInputs(true);
  }

  function addSecondOffer() {
    setComparing(true);
    switchWorld('private-revised');
    openPrivateInputs(true);
  }

  function useFirstOfferLimits() {
    const first = worlds.custom.values;
    const limits = toFacts(first);
    setSimulation(null);
    patchWorld('private-revised', (state) => ({
      ...state,
      values: {
        ...state.values,
        budget: state.values.budget || (limits.budget === undefined ? '' : first.budget),
        riskCap: state.values.riskCap || (limits.riskCap === undefined ? '' : first.riskCap),
      },
    }));
  }

  function openPrivateInputs(focusSource = false) {
    setEvidenceOpen(true);
    requestAnimationFrame(() => {
      document.getElementById(focusSource ? 'private-source' : 'private-evidence')?.scrollIntoView({ block: 'start' });
      if (focusSource) (sourceInput.current ?? priceInput.current)?.focus({ preventScroll: true });
    });
  }

  function decisionReference(field: PrivateField) {
    const simulatedField = (field === 'price' || field === 'risk') && facts[field] !== actualFacts[field];
    return simulatedField ? undefined : selected.refs[field];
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
      const result = await compileProcurementProgram(true, controller.signal, objective, () => {
        setCloudAttempts((count) => count + 1);
      });
      if (controller.signal.aborted) return;
      setProgramPending(result);
      setModal('inspect');
    } catch (failure) {
      if (!controller.signal.aborted) {
        const message = errorMessage(failure);
        setError(message.includes('[429') ? 'The configured cloud model reached its quota. Your active program remains available.' : message);
      }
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
    const tick = (localRequests.current[id] ?? 0) + 1;
    localRequests.current[id] = tick;
    const startedOffline = !navigator.onLine;
    setExtracting(id);
    setError('');
    try {
      const result = await extractProcurementEvidence(makeRawDocument(source));
      const candidates = { ...result, offline: startedOffline && !navigator.onLine };
      if (tick === localRequests.current[id]) {
        patchWorld(id, (state) => state.source === source ? { ...state, candidates } : state);
      }
    } catch (failure) {
      if (tick === localRequests.current[id]) setError(errorMessage(failure));
    } finally {
      setExtracting(null);
    }
  }

  function confirmEvidence() {
    const candidates = selected.candidates;
    if (!candidates) return;
    const next: Facts = {};
    const refs = { ...selected.refs };
    for (const name of PRIVATE_FIELDS) {
      const item = candidates.values[name];
      if (!item || candidates.conflicts.includes(name)) continue;
      if (name === 'compliance' && typeof item.value === 'boolean') next.compliance = item.value;
      if (name !== 'compliance' && typeof item.value === 'number') next[name] = item.value;
      refs[name] = item;
    }
    const verified = toInput(next);
    const values = { ...selected.values };
    for (const field of PRIVATE_FIELDS) {
      if (candidates.conflicts.includes(field)) {
        values[field] = '';
        delete refs[field];
      } else if (verified[field] !== '') {
        values[field] = verified[field];
      }
    }
    setSimulation(null);
    patchWorld(worldId, (state) => ({ ...state, values, refs, origin: 'nano', candidates: undefined, receipt: candidates }));
  }

  function editSource(source: string) {
    if (!privateOffer) return;
    setSimulation(null);
    localRequests.current[privateOffer.id] = (localRequests.current[privateOffer.id] ?? 0) + 1;
    patchWorld(privateOffer.id, (state) => {
      const values = { ...state.values };
      for (const field of PRIVATE_FIELDS) if (state.refs[field]) values[field] = '';
      return { ...state, source, values, refs: {}, origin: 'human', candidates: undefined, receipt: undefined };
    });
  }

  function editValue(field: PrivateField, text: string) {
    setSimulation(null);
    patchWorld(worldId, (state) => ({
      ...state,
      values: { ...state.values, [field]: text },
      refs: { ...state.refs, [field]: undefined },
    }));
  }

  function cite(lineId: number) {
    setActiveCitation(lineId);
    setSourceOpen(true);
    setEvidenceOpen(true);
  }

  function showModal(kind: 'compile' | 'inspect' | 'receipt') {
    setError('');
    setApproved(false);
    setReceiptNote('');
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
  const statusText = device === 'available' ? 'Nano ready'
    : device === 'downloadable' ? 'Nano setup available'
    : device === 'downloading' ? 'Preparing Nano'
    : device === 'checking' ? 'Checking device'
    : 'Manual entry ready';
  const world = WORLDS.find(({ id }) => id === worldId);
  const caseName = world?.name ?? (comparing ? privateOffer?.name ?? 'Your report' : 'Your report');
  const compileMode = compiled === recordedProgram ? 'replay' : compiled ? 'live' : 'reference';
  const evidenceMode = selected.origin === 'nano' ? 'device' : selected.origin === 'fixture' ? 'fixture' : selected.source || Object.keys(actualFacts).length ? 'manual' : 'none';
  const fieldCount = Object.keys(actualFacts).length;
  const compilePhase = compiling ? 'compiling' : programPending ? 'validated' : compiled ? 'applied' : 'idle';
  const currentRule = evaluation.trace.find(({ id }) => id === focusedRule);
  const exactTarget = !preview && facts.price !== undefined && facts.risk !== undefined && counterfactual.status === 'exact' && counterfactual.changes.length
    ? { price: counterfactual.changes.find(({ field }) => field === 'price')?.to ?? facts.price,
      risk: counterfactual.changes.find(({ field }) => field === 'risk')?.to ?? facts.risk } : null;
  const riskBoundary = assurance.boundaries.find(({ field }) => field === 'risk');
  const riskTrial = !preview && facts.price !== undefined && facts.risk !== undefined && riskBoundary
    ? [riskBoundary.value, riskBoundary.value - 1].find((risk) =>
      risk >= 0 && risk <= 100 && evaluatePolicy(program, { ...facts, risk }).outcome !== evaluation.outcome) : undefined;
  const nextAction = preview ? 'Return to the offer'
    : privateOffer ? evaluation.missing.length ? 'Complete your evidence' : 'Review decision receipt'
    : worldId === 'revised' && riskTrial !== undefined ? 'Test risk at ' + riskTrial
    : worldId === 'revised' ? 'Compare original offer'
    : worldId === 'missing' ? 'Inspect missing evidence' : 'Compare revised offer';

  function nextDecisionAction() {
    if (preview) setSimulation(null);
    else if (privateOffer && !evaluation.missing.length) showModal('receipt');
    else if (privateOffer) openPrivateInputs(true);
    else if (worldId === 'missing') {
      setSourceOpen(true);
      openPrivateInputs();
    }
    else if (worldId === 'revised' && riskTrial !== undefined && facts.price !== undefined) explorePoint(facts.price, riskTrial);
    else switchWorld(worldId === 'revised' ? 'original' : 'revised');
  }

  const receipt = [
    'AXIOVEIL / Private decision receipt',
    'Program: ' + programName(compiled) + ' · v' + program.version +
      (compileMode === 'replay' ? ' · recorded Gemini response' : compileMode === 'live' ? ' · live Gemini response' : ' · reference policy'),
    'Execution: deterministic local runtime',
    'Evidence: ' + (evidenceMode === 'device' ? 'Chrome Nano, reviewed citations' : evidenceMode === 'fixture' ? 'synthetic fixture' : 'manual or incomplete'),
    'Scenario: ' + caseName + (preview ? ' · hypothetical preview. Changed values are uncited.' : ''),
    'Decision: ' + outcomeLabels[evaluation.outcome] + '. ' + evaluation.reason,
    '',
    'Source citations and values',
    ...PRIVATE_FIELDS.map((field) => {
      const ref = decisionReference(field);
      return FIELD_LABELS[field] + ': ' + formatFact(field, facts[field]) +
        (ref ? ` [${lineLabel(ref.lineId)}] ${ref.quote}` : ' · uncited');
    }),
    '',
    'Matched conditions: ' + (evaluation.trace.filter((rule) => rule.matched).map((rule) => rule.explanation).join(' / ') || evaluation.reason),
    'Counterfactual: ' + (counterfactual.changes.map(({ field, to }) => FIELD_LABELS[field] + ' to ' + formatFact(field, to)).join(' AND ') || counterfactual.reason),
    'Assurance: ' + assurance.status + '. ' + assurance.reason,
    '',
    'Sensitive: this receipt may include private facts. Confirm the original evidence before acting.',
  ].join('\n');

  async function copyReceipt() {
    try {
      await navigator.clipboard.writeText(receipt);
      setReceiptNote('Receipt copied to this device’s clipboard.');
    } catch {
      setReceiptNote('Clipboard access is unavailable here. Download the receipt instead.');
    }
  }

  function downloadReceipt() {
    const url = URL.createObjectURL(new Blob([receipt], { type: 'text/plain;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'axioveil-private-decision.txt';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const ruleProvenance = (
    <div className={'detail-column' + (world ? '' : ' report-provenance')}>
      <h3>Decision provenance</h3>
      <p>{evaluation.trace.length ? 'Select an evaluated rule to inspect its evidence.' : evaluation.reason}</p>
      {evaluation.trace.length > 0 && <div className="rule-list">
        {evaluation.trace.map((rule) => <button key={rule.id} type="button" aria-pressed={focusedRule === rule.id}
          className={rule.matched ? 'is-matched' : ''} onClick={() => {
            setFocusedRule(rule.id);
            const ref = decisionReference(rule.left.slot) ?? (rule.right.slot ? decisionReference(rule.right.slot) : undefined);
            setActiveCitation(ref?.lineId ?? null);
            if (ref) { setSourceOpen(true); setEvidenceOpen(true); }
          }}>
          <span><strong>{describeCondition(program.rules.find(({ id }) => id === rule.id)!)}</strong>
            <small>{rule.applied ? 'Decisive · ' + outcomeLabels[rule.outcome] : rule.matched ? 'Also matched · ' + outcomeLabels[rule.outcome] : 'Cleared'}</small></span><ArrowUpRight size={16} />
        </button>)}
      </div>}
      {currentRule && <div className="rule-detail" aria-live="polite">
        <p><strong>{formatFact(currentRule.left.slot, currentRule.left.value)} {operations[currentRule.op]} {formatFact(currentRule.left.slot, currentRule.right.value)}</strong>
          <span> · {currentRule.matched ? 'Matched' : 'Cleared'}</span></p>
        {!currentRule.matched && <p>If matched, this rule recommends “{outcomeLabels[currentRule.outcome]}”.</p>}
        {[currentRule.left.slot, currentRule.right.slot].filter((slot): slot is NonNullable<typeof slot> => Boolean(slot)).map((slot) => {
          const ref = decisionReference(slot);
          return <p key={slot} className="rule-reference"><span>{FIELD_LABELS[slot]}</span>
            {ref ? <button className="citation" onClick={() => cite(ref.lineId)}>{lineLabel(ref.lineId)}</button> : <small>{preview && facts[slot] !== actualFacts[slot] ? 'What-if value' : 'Uncited'}</small>}
            {ref && <q>{ref.quote}</q>}</p>;
        })}
      </div>}
      <button className="button quiet inspect-button" onClick={() => showModal('inspect')}><Braces size={16} /> Inspect decision program</button>
    </div>
  );
  const reportControls = (
    <div className="detail-column" id="private-source">
      <div className="evidence-summary">
        <div><h3>Private source</h3>
          <p>{evidenceMode === 'fixture' ? 'Synthetic report · pre-entered facts'
            : evidenceMode === 'device' ? 'Reviewed Nano extraction · uncited edits are manual' : 'Manual or incomplete evidence'}</p></div>
        <button className="button quiet" aria-expanded={evidenceOpen} aria-controls="private-source-controls"
          onClick={() => setEvidenceOpen(!evidenceOpen)}>{evidenceOpen ? 'Hide inputs' : 'Review inputs'} <ChevronDown size={16} /></button>
      </div>
      {evidenceOpen && <div id="private-source-controls">
        <div className="source-status">
          <div><FileInput size={17} /><span>{world?.title ?? (canPasteReport ? 'Your private document' : 'Offer details')}</span></div>
          {!privateOffer && <button className="text-button" aria-expanded={sourceOpen} onClick={() => setSourceOpen(!sourceOpen)}>Source <ChevronDown size={15} /></button>}
        </div>
        {privateOffer && <p className="source-guide">{device === 'available' ? 'Paste your report or enter facts below. Fill missing fields with values you’ve verified.' : 'Enter the five facts below to get a decision. A prepared desktop Chrome can also extract from report text.'}</p>}
        {(privateOffer ? canPasteReport : sourceOpen) && <div className="source-body">
          {privateOffer ? <>
            <textarea ref={sourceInput} aria-label="Private procurement report" maxLength={MAX_SOURCE_CHARS} placeholder="Paste the private procurement report…" value={selected.source}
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
            <div className="source-actions">
              <button className="button teal" disabled={extracting !== null || !selected.source.trim() || device !== 'available'} onClick={() => void extract()}>
                <Cpu size={17} /> {extracting === worldId ? 'Extracting evidence…' : 'Extract with Nano'}
              </button>
              <button className="text-button" onClick={() => importRef.current?.click()}>Import TXT</button>
            </div>
            {activeCitation !== null && selected.source.split(/\r\n?|\n/)[activeCitation - 1] && <p id={'evidence-' + activeCitation} className="cited-quote">
              <span>{lineLabel(activeCitation)}</span>{selected.source.split(/\r\n?|\n/)[activeCitation - 1]}
            </p>}
          </> : <ol className="source-lines">
            {selected.source.split('\n').map((line, index) => <li key={index} id={'evidence-' + (index + 1)} className={activeCitation === index + 1 ? 'highlight' : ''}>
              <span>{lineLabel(index + 1)}</span>{line}
            </li>)}
          </ol>}
        </div>}

        {worldId === 'private-revised' && (['budget', 'riskCap'] as const).some((field) => !selected.values[field] && toFacts(worlds.custom.values)[field] !== undefined) &&
          <button type="button" className="text-button copy-limits" onClick={useFirstOfferLimits}>Copy available limits from Offer A</button>}
        <div className="fact-fields">
          {PRIVATE_FIELDS.map((field) => {
            const ref = selected.refs[field];
            const unsupported = selected.values[field] !== '' && actualFacts[field] === undefined;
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
                  <input id={'fact-' + field} ref={field === 'price' ? priceInput : undefined} aria-invalid={unsupported} type="text" inputMode={suffix === 'EUR' ? 'decimal' : 'numeric'} value={selected.values[field]} maxLength={14}
                    placeholder="Unknown" onChange={(event) => editValue(field, event.target.value)} /><span>{suffix}</span>
                </span>}
            </div>;
          })}
        </div>
        {privateOffer && <div className={'report-progress ' + evaluation.outcome}>
        <p aria-live="polite"><strong>{fieldCount} of {PRIVATE_FIELDS.length} fields</strong>
          {' · '}{fieldCount ? outcomeLabels[evaluation.outcome] : 'Awaiting facts'}</p>
        {fieldCount > 0 && <a href="#offer-result">View decision <ArrowUpRight size={14} /></a>}
        </div>}
        {selected.candidates && <div className="review-evidence">
          <h3>Review Nano’s evidence</h3>
          {PRIVATE_FIELDS.map((field) => {
            const candidate = selected.candidates?.values[field];
            const conflict = selected.candidates?.conflicts.includes(field);
            return <div className="candidate" key={field}><strong>{FIELD_LABELS[field]}</strong>
                <span>{conflict ? 'Conflicting evidence · verify manually' : candidate ? formatFact(field, candidate.value)
                  : selected.values[field] && !selected.refs[field] ? 'Manual entry kept' : 'No verified quote'}</span>
              {candidate && !conflict && <button title={candidate.quote} className="citation" onClick={() => cite(candidate.lineId)}>{lineLabel(candidate.lineId)}</button>}
            </div>;
          })}
          <button className="button teal" onClick={confirmEvidence}><Check size={16} /> Use reviewed evidence</button>
        </div>}
        <div className="evidence-actions">
        {world && canPasteReport && <button className="button teal" disabled={extracting !== null || !selected.source.trim() || device !== 'available'} onClick={() => void extract()}>
            <Cpu size={17} /> {extracting === worldId ? 'Extracting evidence…' : 'Extract with Nano'}
          </button>}
          {device === 'downloadable' && <button className="button quiet" onClick={() => void prepare()}><ArrowDownToLine size={16} /> Prepare local model</button>}
          {device === 'downloading' && <span className="inline-status">Chrome model download {download > 0 ? Math.round(download * 100) + '%' : 'queued'}</span>}
          {evidenceReceipt && <span className="inline-status"><Fingerprint size={13} /> On device · {(evidenceReceipt.elapsedMs / 1000).toFixed(1)} s</span>}
          {(device === 'unavailable' || device === 'downloading') && <details className="runtime-help">
            <summary>Set up desktop Chrome for extraction</summary><p>Use eligible desktop Chrome for Nano. Enable Gemma 4 for Built-in AI and Prompt API multimodal input in <code>chrome://flags</code>. Check model progress in <code>chrome://on-device-internals</code>.</p>
          </details>}
        </div>
      </div>}
    </div>
  );
  const decisionPanel = (
    <DecisionLead evaluation={evaluation} counterfactual={counterfactual} facts={facts} caseName={caseName}
      awaitingEvidence={!world && fieldCount === 0}
      actual={preview ? { facts: actualFacts, evaluation: evaluatePolicy(program, actualFacts) } : undefined}
      nextAction={nextAction} onNext={nextDecisionAction}
      onTest={exactTarget ? () => explorePoint(exactTarget.price, exactTarget.risk) : undefined} />
  );
  const evidenceSection = (
    <section className={'details-section' + (world ? '' : ' report-entry')} id="private-evidence" aria-labelledby="evidence-heading">
      <header className="section-title">
        <div><p className="overline">Private device</p><h2 id="evidence-heading">{world ? 'Evidence and decision receipt' : 'Your supplier report'}</h2></div>
        <div className="report-actions">
          {!world && !comparing && <button type="button" className="button quiet" onClick={addSecondOffer}>Add a second offer <ArrowRight size={16} /></button>}
          {(world || fieldCount > 0) && <button type="button" className="button quiet" onClick={() => showModal('receipt')}><Fingerprint size={16} /> View decision receipt</button>}
        </div>
      </header>
      {privateOffer && comparing && <section className="private-comparison" aria-labelledby="private-comparison-heading">
        <header><h3 id="private-comparison-heading">Your offers under one policy</h3>
          <span className="generation-count">{cloudAttempts - attemptsAtApply} cloud calls since policy loaded</span></header>
        <div className="private-offers">
          {PRIVATE_OFFERS.map(({ id, name }) => {
            const offerFacts = toFacts(worlds[id].values);
            const outcome = evaluatePolicy(program, offerFacts).outcome;
            const hasFacts = Object.keys(offerFacts).length > 0;
            return <button type="button" className={'private-offer ' + (hasFacts ? outcome : 'empty')} key={id}
              aria-pressed={id === worldId} onClick={() => switchWorld(id)}>
              <span><strong>{name}</strong><ArrowUpRight size={15} /></span>
              <span><b>{hasFacts ? outcomeLabels[outcome] : 'Awaiting facts'}</b>
                {offerFacts.price !== undefined && <> · {shortMoney.format(offerFacts.price / 100)}</>}
                {offerFacts.risk !== undefined && <> · Risk {offerFacts.risk}</>}</span>
            </button>;
          })}
        </div>
      </section>}
      <div className="detail-grid">
        {world ? ruleProvenance : reportControls}
        {world ? reportControls : decisionPanel}
      </div>
    </section>
  );

  return (
    <>
      <header className="topbar">
        <div className="frame topbar-inner">
          <a className="brand" href="./" aria-label="AXIOVEIL home">
            <span className="brand-mark"><Layers3 size={18} strokeWidth={1.8} /></span><span>AXIOVEIL</span>
          </a>
          <nav className="header-links" aria-label="Observatory sections">
            <a href="#decision">Decision</a><a href="#boundary">Boundary</a><a href="#verification">Verification</a>
          </nav>
          <div className="top-status"><span className={'signal-dot ' + (online ? 'is-online' : '')} />
            <span>{online ? 'Online' : 'Offline'}</span><i /><Cpu size={15} />
            <span title={device === 'unavailable' ? 'Nano is unavailable in this browser. You can enter facts directly.' : undefined}>{statusText}</span>
          </div>
        </div>
      </header>

      <main className="frame workspace">
        <section className="case-intro" id="decision" ref={activeSection} aria-labelledby="case-heading">
          <div>
            <p className="overline case-kicker">The confidential intelligence runtime</p>
            <h1 id="case-heading">Private Decision Observatory</h1>
            <p className="case-description">Check your supplier offer against budget, risk and compliance. Your evidence stays in this browser.</p>
            <div className="case-actions" aria-label="Choose a workflow">
              <button type="button" className="button primary-action" aria-pressed={!world} onClick={usePrivateReport}>
                {canPasteReport ? 'Use your report' : 'Enter your offer'} <ArrowRight size={17} />
              </button>
              <button type="button" className="button quiet" aria-pressed={Boolean(world)} onClick={() => switchWorld('original')}>
                Try sample walkthrough
              </button>
            </div>
          </div>
          <div className="case-context">
            {world && <span className="case-context-label">Sample walkthrough · Synthetic data</span>}
            {world && <strong>Emergency pump replacement</strong>}
            <span><span className="signal-dot" /> {compileMode === 'replay' ? 'Recorded Gemini program' : compileMode === 'live' ? 'Live Gemini program loaded' : 'Reference policy'}</span>
          </div>
        </section>

        {error && !modal && <div className="alert" role="alert"><CircleAlert size={18} /><span>{error}</span>
          <button aria-label="Dismiss error" onClick={() => setError('')}><X size={16} /></button></div>}

        {!world && evidenceSection}

        <div className={'observatory-grid' + (world ? '' : ' report-observatory')}>
          {world && decisionPanel}

          {world && <WorldCompare summaries={summaries} activeId={worldId} sessionCloudAttempts={cloudAttempts}
            attemptsSinceApplied={cloudAttempts - attemptsAtApply} programLabel={programName(compiled)} onSelect={(id) => switchWorld(id, true)} />}

          <section className="landscape-panel" id="landscape" aria-label="Decision Landscape">
            <DecisionLandscape policy={program} facts={facts} counterfactual={counterfactual} riskBand={selected.riskBand}
              sourceFacts={preview ? actualFacts : undefined} onPointChange={explorePoint} />
            <AssuranceStrip policy={program} facts={facts} band={selected.riskBand} assurance={assurance}
              onBandChange={(riskBand) => patchWorld(worldId, (state) => ({ ...state, riskBand }))} />
          </section>
          {!world && ruleProvenance}
        </div>

        {world && evidenceSection}

        <section className="details-section" id="boundary" aria-label="The Intelligence Boundary">
          <IntelligenceBoundary compileMode={compileMode} phase={compilePhase} deviceState={device}
            evidenceMode={evidenceMode} extracting={extracting === worldId} evaluated
            canCompile={cloudConfig.ready} onInspect={() => showModal('compile')} />
        </section>

        <section className="details-section" id="verification" aria-label="Verification">
          <Verification compileMode={compileMode} program={compiled ?? undefined}
            deviceRun={evidenceReceipt ? { requestId: evidenceReceipt.requestId, elapsedMs: evidenceReceipt.elapsedMs,
              citedFields: Object.keys(evidenceReceipt.values).length, offline: evidenceReceipt.offline } : undefined} sessionCloudAttempts={cloudAttempts} />
        </section>

        <footer className="footnote"><span><ShieldCheck size={16} /> Private scenarios live in this tab.</span><span>Firebase AI Logic <i /> Desktop Chrome</span></footer>
      </main>

      <dialog ref={modalRef} className="dialog" onCancel={closeDialog} aria-labelledby="dialog-title">
        <div className="dialog-top">
          <span className="stage-icon">{modal === 'compile' ? <Cloud size={20} /> : modal === 'receipt' ? <Fingerprint size={20} /> : <Braces size={20} />}</span>
          <div><h2 id="dialog-title">{modal === 'compile' ? 'Public compiler request' : modal === 'receipt' ? 'Private decision receipt' : 'Validated decision program'}</h2>
            <p>{modal === 'compile' ? 'A live compile sends only this public policy instruction.'
              : modal === 'receipt' ? 'This receipt contains private facts. Check the destination before sharing it.'
              : inspected === recordedProgram ? 'Recorded Gemini response, revalidated in this browser.'
                : inspected ? 'Returned by Firebase AI Logic and validated locally.' : 'Prewritten reference policy.'}</p></div>
          <button className="icon-button" aria-label="Close" onClick={closeDialog}><X size={20} /></button>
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
          <div className="policy-overview"><p>The compiler receives the field names and allowed comparisons. Quote, internal budget, risk and compliance values come from the device after the program is loaded.</p></div>
          <details key="compiler-payload" className="raw-view"><summary>Read the exact cloud payload</summary><pre aria-label="Exact compiler prompt">{compilePrompt(objective)}</pre></details>
          {cloudConfig.ready && <label className="consent"><input type="checkbox" checked={approved} disabled={compiling} onChange={(event) => setApproved(event.target.checked)} />
            <span>I approve sending the displayed public policy instruction to Firebase AI Logic.</span></label>}
          {!cloudConfig.ready && <p className="field-notice">This hosted release uses the recorded program. Live compilation requires an authorized developer build with Firebase App Check.</p>}
          {!online && cloudConfig.ready && <p className="field-notice">Connect to the internet to compile a fresh policy.</p>}
          {error && <p className="field-notice" role="alert">{error}</p>}
          <div className="dialog-actions">
            {cloudConfig.ready && <button className="button blue" disabled={!approved || compiling || !online} onClick={() => void runCompiler()}><Play size={15} />{compiling ? 'Compiling…' : 'Compile with Gemini'}</button>}
            <button className="button quiet" disabled={compiling} onClick={() => setModal('inspect')}>View active program</button>
          </div>
        </> : modal === 'receipt' ? <>
          <pre aria-label="Private decision receipt">{receipt}</pre>
          <div className="dialog-actions">
            <button className="button teal" onClick={() => void copyReceipt()}><Copy size={16} /> Copy sensitive receipt</button>
            <button className="button quiet" onClick={downloadReceipt}><ArrowDownToLine size={16} /> Download receipt</button>
          </div>
          {receiptNote && <p className="field-notice" role="status">{receiptNote}</p>}
        </> : <>
          {inspected && <div className="model-receipt"><span>{inspected === recordedProgram ? 'Recorded cloud' : 'Live cloud'} · {inspected.modelVersion ?? inspected.model}</span>
            <span>{(inspected.elapsedMs / 1000).toFixed(1)} s</span><span>{inspected.promptBytes} public prompt bytes</span><span>{programName(inspected)}</span></div>}
          <ol className="program-rules">
            <li><ShieldCheck size={17} /><div><strong>Required evidence and compliance</strong><small>Mandatory browser checks run before the generated rules.</small></div></li>
            {inspectedProgram.rules.map((rule) => <li key={rule.id}><span className="program-marker"><ArrowRight size={14} /></span>
              <div><strong>{describeCondition(rule)}<span className={'rule-result ' + rule.outcome}>{outcomeLabels[rule.outcome]}</span></strong><small>{rule.explanation}</small></div></li>)}
            <li><Check size={17} /><div><strong>Otherwise · {outcomeLabels[inspectedProgram.fallback]}</strong><small>Applies when no condition matches.</small></div></li>
          </ol>
          <details key="program-json" className="raw-view"><summary>Inspect program JSON</summary><pre aria-label="Active program JSON">{JSON.stringify(inspectedProgram, null, 2)}</pre></details>
          <div className="dialog-actions">
            {programPending ? <button className="button teal" onClick={() => {
              setCompiled(programPending);
              setAttemptsAtApply(cloudAttempts);
              closeDialog();
            }}><Check size={16} /> Use validated program</button> :
              <button className="button teal" onClick={closeDialog}><Check size={16} /> Return to the decision</button>}
            <button className="button quiet" onClick={exportProgram}><ArrowDownToLine size={16} /> Export program</button>
          </div>
        </>}
      </dialog>
    </>
  );
}
