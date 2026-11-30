import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowDownToLine, ArrowLeft, ArrowRight, ArrowUpRight, Check, ChevronRight, Cloud, Cpu,
  FileInput, FileText, Fingerprint, GitBranch, Info, ListChecks, LockKeyhole, RotateCcw,
  ScanLine, ShieldCheck, Trash2, Wifi, WifiOff,
} from 'lucide-react';
import { analyzePrivate, analyzeReviewed, cloudConfig, prepareDevice, readDeviceStatus } from './ai';
import type { AnalysisResult, DeviceState } from './ai';
import {
  approvePacket, composePacket, findCandidates, lineLabel, makeRawDocument, MAX_PACKET_CHARS,
  MAX_SOURCE_CHARS, reviewedPrompt, revokePacket,
} from './privacy';
import type { ReviewedPacket } from './privacy';
import { SAMPLE_LINES, SAMPLE_REPORT, SAMPLE_TITLE } from './sample';

type Stage = 'source' | 'review' | 'handover';
type Route = 'private' | 'deep' | 'hybrid';
type Run = { route: Route; result: AnalysisResult };
const DRAFT_KEY = 'boundary.source-draft.v1';
const stages = [
  { id: 'source', title: 'Private source', icon: FileText },
  { id: 'review', title: 'Review packet', icon: ShieldCheck },
  { id: 'handover', title: 'Handover', icon: ListChecks },
] as const;

function readSavedSource() {
  try {
    return localStorage.getItem(DRAFT_KEY);
  } catch {
    return null;
  }
}

function toHandover(run: Run) {
  const { result } = run;
  const cite = (lines: number[]) => lines.length ? ` [${lines.map(lineLabel).join(', ')}]` : ' [inference]';
  const bullets = (items: AnalysisResult['facts']) => items.map((item) => '- ' + item.text + cite(item.lines)).join('\n');
  return [
    '# Operations handover',
    result.decision ? 'Decision: ' + result.decision.text + cite(result.decision.lines) : '',
    result.summary,
    '## Evidence\n' + bullets(result.facts),
    '## Open questions\n' + bullets(result.questions),
    '## Next actions\n' + bullets(result.actions),
    'Inference source: ' + sourceLabel(result.source),
    'Model: ' + result.model,
    'Verify cited lines against the material used for this run.',
  ].filter(Boolean).join('\n\n');
}

function sourceLabel(source: AnalysisResult['source']) {
  if (source === 'device') return 'On device';
  if (source === 'cloud') return 'In cloud';
  return 'Unknown source';
}

function reportError(error: unknown) {
  return error instanceof Error ? error.message : 'This action could not be completed. Try again.';
}

function saveFile(text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'boundary-handover.md';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function App() {
  const [initial] = useState(readSavedSource);
  const [source, setSource] = useState(initial ?? '');
  const [title, setTitle] = useState(initial ? 'Saved local source' : 'Untitled report');
  const [sample, setSample] = useState(false);
  const [remember, setRemember] = useState(initial !== null);
  const [stage, setStage] = useState<Stage>('source');
  const [device, setDevice] = useState<DeviceState>('checking');
  const [progress, setProgress] = useState(0);
  const [online, setOnline] = useState(navigator.onLine);
  const [lineView, setLineView] = useState(false);
  const [evidenceLine, setEvidenceLine] = useState<number | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [packet, setPacket] = useState('');
  const [manualPacket, setManualPacket] = useState(false);
  const [consent, setConsent] = useState(false);
  const [route, setRoute] = useState<'deep' | 'hybrid'>('deep');
  const [pending, setPending] = useState<Route | null>(null);
  const [privateRun, setPrivateRun] = useState<Run | null>(null);
  const [reviewedRun, setReviewedRun] = useState<Run | null>(null);
  const [activeRun, setActiveRun] = useState<Run | null>(null);
  const [handover, setHandover] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const cardTitle = useRef<HTMLHeadingElement>(null);
  const request = useRef(0);
  const approval = useRef<ReviewedPacket | null>(null);
  const cloudRequest = useRef<AbortController | null>(null);
  const pendingRef = useRef(false);
  const saving = useRef(initial !== null);

  let document: ReturnType<typeof makeRawDocument> | null = null;
  let sourceIssue = '';
  try {
    if (source.trim()) document = makeRawDocument(source);
  } catch (failure) {
    sourceIssue = reportError(failure);
  }
  const lines = document?.lines ?? [];
  const report = stage === 'source' ? privateRun : stage === 'review' ? reviewedRun : activeRun;
  const residual = findCandidates(packet).length;
  const automaticChanges = !manualPacket && document && selected.length
    ? composePacket(document, selected).redactions.length : 0;

  useEffect(() => {
    const checkConnection = () => setOnline(navigator.onLine);
    window.addEventListener('online', checkConnection);
    window.addEventListener('offline', checkConnection);
    let active = true;
    void readDeviceStatus().then((next) => {
      if (active) setDevice((current) => current === 'checking' ? next : current);
    }).catch(() => {
      if (active) setDevice((current) => current === 'checking' ? 'unavailable' : current);
    });
    return () => {
      active = false;
      window.removeEventListener('online', checkConnection);
      window.removeEventListener('offline', checkConnection);
    };
  }, []);

  useEffect(() => {
    if (device !== 'downloading' || progress > 0) return;
    const timer = setInterval(() => {
      void readDeviceStatus().then((next) => {
        if (next !== 'downloading' && next !== 'checking') setDevice(next);
      }).catch(() => {});
    }, 4000);
    return () => clearInterval(timer);
  }, [device, progress]);

  useEffect(() => {
    try {
      if (remember && source) localStorage.setItem(DRAFT_KEY, source);
      else if (saving.current) localStorage.removeItem(DRAFT_KEY);
      saving.current = remember;
    } catch {
      setRemember(false);
      setNotice('This browser could not update the saved draft. Check its site storage settings.');
    }
  }, [remember, source]);

  useEffect(() => {
    if (evidenceLine !== null) {
      window.document.getElementById('source-line-' + evidenceLine)?.scrollIntoView({ block: 'nearest' });
    }
  }, [evidenceLine, lineView, stage]);

  function go(next: Stage) {
    setStage(next);
    setError('');
    setNotice('');
    requestAnimationFrame(() => cardTitle.current?.focus({ preventScroll: true }));
  }

  function invalidatePacket() {
    cloudRequest.current?.abort();
    revokePacket(approval.current);
    approval.current = null;
    setConsent(false);
    setReviewedRun(null);
    if (activeRun && activeRun.route !== 'private') {
      setActiveRun(privateRun);
      setHandover(privateRun ? toHandover(privateRun) : '');
    }
    if (cloudRequest.current) request.current++;
  }

  function replaceSource(text: string, name = title, isSample = false) {
    request.current++;
    invalidatePacket();
    setActiveRun(null);
    setPrivateRun(null);
    setHandover('');
    setSelected(isSample ? [...SAMPLE_LINES] : []);
    setPacket('');
    setManualPacket(false);
    setEvidenceLine(null);
    setSource(text.replace(/\r\n?/g, '\n'));
    setTitle(name);
    setSample(isSample);
    setError('');
    setNotice('');
  }

  function openSample() {
    replaceSource(SAMPLE_REPORT, SAMPLE_TITLE, true);
    setLineView(true);
    go('source');
  }

  async function importFile(file?: File) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.txt') || file.size > MAX_SOURCE_CHARS * 4) {
      setError('Choose a UTF-8 .txt file within the source size limit.');
      return;
    }
    try {
      const text = await file.text();
      makeRawDocument(text);
      replaceSource(text, file.name);
      setLineView(false);
    } catch (failure) {
      setError(reportError(failure));
    }
  }

  async function enableModel() {
    if (device === 'downloading') return;
    setError('');
    setProgress(0);
    setDevice('downloading');
    try {
      await prepareDevice(setProgress);
      setDevice('available');
    } catch (failure) {
      setDevice(await readDeviceStatus().catch((): DeviceState => 'unavailable'));
      setError(reportError(failure));
    }
  }

  function review() {
    if (document && selected.length && !packet) {
      try {
        setPacket(composePacket(document, selected).text);
      } catch (failure) {
        go('review');
        setError(reportError(failure));
        return;
      }
    }
    go('review');
  }

  function changeLine(id: number) {
    if (!document) return;
    const next = selected.includes(id) ? selected.filter((line) => line !== id) : [...selected, id];
    invalidatePacket();
    setSelected(next);
    setNotice('');
    setError('');
    try {
      setPacket(next.length ? composePacket(document, next).text : '');
    } catch (failure) {
      setPacket('');
      setError(reportError(failure));
    }
  }

  function editPacket(value: string) {
    invalidatePacket();
    setManualPacket(true);
    setPacket(value);
    setError('');
    setNotice('');
  }

  async function performInference(kind: Route) {
    if (!document || pendingRef.current) return;
    setError('');
    setNotice('');
    const runId = ++request.current;
    pendingRef.current = true;
    setPending(kind);
    let token: ReviewedPacket | null = null;
    try {
      let result: AnalysisResult;
      if (kind === 'private') {
        result = await analyzePrivate(document);
      } else {
        token = approvePacket(packet, { consent, document });
        approval.current = token;
        const controller = new AbortController();
        cloudRequest.current = controller;
        setConsent(false);
        result = await analyzeReviewed(token, kind, controller.signal);
      }
      if (runId !== request.current) return;
      const run = { route: kind, result };
      if (kind === 'private') setPrivateRun(run);
      else setReviewedRun(run);
      setActiveRun(run);
      setHandover(toHandover(run));
    } catch (failure) {
      if (runId === request.current) setError(reportError(failure));
    } finally {
      revokePacket(token);
      if (approval.current === token) approval.current = null;
      cloudRequest.current = null;
      pendingRef.current = false;
      setPending(null);
    }
  }

  function jumpToLine(id: number, run: Run) {
    if (run.route === 'private') {
      setEvidenceLine(id);
      setLineView(true);
      if (stage !== 'source') go('source');
    } else {
      if (stage !== 'review') go('review');
      setNotice('Compare ' + lineLabel(id) + ' in the reviewed packet.');
    }
  }

  const ready = device === 'available';
  const deviceLabel = ready ? 'Local model ready' : device === 'downloadable' ? 'Model download available' :
    device === 'downloading' ? 'Preparing local model' : device === 'checking' ? 'Checking local model' : 'Local model unavailable';

  return (
    <>
      <header className="topbar">
        <div className="frame topbar-inner">
          <a className="brand" href="./" aria-label="Boundary home">
            <span className="brand-mark"><ScanLine size={20} strokeWidth={2.2} /></span>
            <span>boundary<span className="brand-period">.</span></span>
          </a>
          <div className="top-status" aria-label="Environment">
            <span className={online ? 'connected' : 'disconnected'}>
              {online ? <Wifi size={15} /> : <WifiOff size={15} />}{online ? 'Online' : 'Offline'}
            </span>
            <span className="status-divider" />
            <span><ShieldCheck size={16} /> Private by default</span>
          </div>
        </div>
      </header>

      <main className="frame workspace">
        <section className="intro">
          <div>
            <p className="overline"><span /> FIELD OPERATIONS</p>
            <h1>Private handover workspace</h1>
            <p>Resolve a supplier dispute with line-cited evidence. Choose what leaves this device.</p>
          </div>
          <button className="button secondary sample-button" onClick={openSample}>
            <FileInput size={17} /> Load sample case <ArrowUpRight size={15} className="sample-arrow" />
          </button>
        </section>

        <nav className="steps" aria-label="Workspace stages">
          {stages.map(({ id, title: label, icon: Icon }, index) => (
            <button key={id} aria-current={stage === id ? 'step' : undefined} className={stage === id ? 'active' : ''}
              onClick={() => id === 'review' ? review() : go(id)}>
              <Icon size={17} /><span>{label}</span>
              {index < stages.length - 1 && <ChevronRight className="step-arrow" size={15} />}
            </button>
          ))}
        </nav>

        {error && <div className="message error" role="alert"><Info size={17} /><span>{error}</span>
          <button aria-label="Dismiss error" onClick={() => setError('')}>Dismiss</button></div>}
        {notice && <div className="message" role="status"><Info size={17} />{notice}</div>}

        <div className="work-grid">
          <section className="panel primary">
            {stage === 'source' && <>
              <div className="panel-heading">
                <span className="section-icon"><FileText size={20} /></span>
                <div><h2 ref={cardTitle} tabIndex={-1}>Source document</h2><p>Paste a report or import a plain-text file.</p></div>
                <span className="pill local"><LockKeyhole size={12} /> Device only</span>
              </div>
              <div className="editor">
                <div className="editor-bar">
                  <span title={title}><span className="file-dot" />{title}</span>
                  <div className="editor-mode" aria-label="Source view">
                    <button aria-pressed={!lineView} onClick={() => setLineView(false)}>Edit</button>
                    <button aria-pressed={lineView} onClick={() => setLineView(true)}>Lines</button>
                  </div>
                </div>
                {lineView && lines.length ? (
                  <ol className="source-lines" aria-label="Numbered source">
                    {lines.map(({ id, text }) => <li id={'source-line-' + id} key={id} className={id === evidenceLine ? 'highlight' : ''}>
                      <span className="line-number">{lineLabel(id)}</span><span>{text || ' '}</span>
                    </li>)}
                  </ol>
                ) : (
                  <textarea className="source-editor" aria-label="Source report" value={source}
                    placeholder="Paste the service report, invoice excerpt, or shift notes here…"
                    maxLength={MAX_SOURCE_CHARS} spellCheck={false} autoComplete="off"
                    onChange={(event) => replaceSource(event.target.value)} />
                )}
              </div>
              <div className="editor-footer">
                <span>{sample ? 'Synthetic sample' : (lines.length ? `${lines.length} lines` : 'Plain text')} <span className="muted-dot">·</span> {source.length.toLocaleString()} characters</span>
                <div className="text-actions">
                  <input ref={input} type="file" accept=".txt,text/plain" hidden onChange={(event) => {
                    void importFile(event.target.files?.[0]);
                    event.target.value = '';
                  }} />
                  <button onClick={() => input.current?.click()}><FileInput size={15} /> Import TXT</button>
                  <button disabled={!source && !remember} onClick={() => {
                    setRemember(false);
                    replaceSource('', 'Untitled report');
                    setLineView(false);
                  }}><Trash2 size={15} /> Clear</button>
                </div>
              </div>
              {sourceIssue && <p className="field-alert">{sourceIssue}</p>}
              <label className="check-label draft-save">
                <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
                <span>Keep source on this browser <small>Unencrypted local storage.</small></span>
              </label>
              <div className="actions-bar">
                <button className="button primary-button" disabled={!document || !!pending || !ready} onClick={() => void performInference('private')}>
                  <Cpu size={18} /> {pending === 'private' ? 'Analyzing on device…' : 'Analyze privately'}
                </button>
                <button className="button secondary" disabled={!document} onClick={review}>Review cloud packet <ArrowRight size={16} /></button>
              </div>
            </>}

            {stage === 'review' && <>
              <div className="panel-heading">
                <span className="section-icon cloud-icon"><ShieldCheck size={21} /></span>
                <div><h2 ref={cardTitle} tabIndex={-1}>Review outgoing packet</h2><p>Choose the evidence the model needs.</p></div>
                <span className="pill cloud"><Cloud size={13} /> Cloud capable</span>
              </div>
              {document ? <>
                <fieldset className="line-picker" disabled={manualPacket}>
                  <legend>Include source lines <small>{selected.length} selected</small></legend>
                  <div className="line-options">
                    {lines.filter(({ text }) => text.trim()).map(({ id, text }) => (
                      <label className="line-option" key={id}>
                        <input type="checkbox" checked={selected.includes(id)} onChange={() => changeLine(id)} />
                        <span className="line-number">{lineLabel(id)}</span><span>{text}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="packet-heading">
                  <label className="packet-label" htmlFor="packet">Outgoing evidence <small>{packet.length}/{MAX_PACKET_CHARS}</small></label>
                  {manualPacket && <button className="packet-reset" onClick={() => {
                    invalidatePacket();
                    setPacket(selected.length ? composePacket(document, selected).text : '');
                    setManualPacket(false);
                    setNotice('Packet rebuilt from selected source lines. Review it before approving.');
                  }}><RotateCcw size={13} /> Restore selected excerpts</button>}
                </div>
                <textarea id="packet" className="packet-editor" aria-label="Outgoing evidence" value={packet}
                  maxLength={MAX_PACKET_CHARS} spellCheck={false} autoComplete="off"
                  placeholder="Select source lines or enter the minimum shareable context."
                  onChange={(event) => editPacket(event.target.value)} />
                <p className="packet-help">{automaticChanges > 0 ? `${automaticChanges} common identifiers replaced. ` : ''}
                  {residual > 0 ? `${residual} possible identifiers remain. ` : ''}
                  Check for names, locations, and other sensitive details. Share only information you have permission to send.</p>
                <fieldset className="route-picker">
                  <legend>Inference route</legend>
                  <label><input type="radio" name="route" checked={route === 'deep'} disabled={!!pending} onChange={() => { setRoute('deep'); setConsent(false); }} />
                    <Cloud size={18} /><span><strong>Deep cloud</strong><small>Build a follow-up and escalation plan.</small></span></label>
                  <label><input type="radio" name="route" checked={route === 'hybrid'} disabled={!!pending} onChange={() => { setRoute('hybrid'); setConsent(false); }} />
                    <GitBranch size={18} /><span><strong>Prefer device</strong><small>Use cloud when the local model is unavailable.</small></span></label>
                </fieldset>
                <details className="prompt-details">
                  <summary>Inspect exact inference prompt</summary>
                  <pre>{reviewedPrompt(packet, route)}</pre>
                </details>
                <label className="check-label consent">
                  <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} disabled={!packet.trim() || !!pending} />
                  <span>I reviewed this packet and approve sending this exact text to Google if this route uses the cloud.</span>
                </label>
                {!cloudConfig.ready && <p className="field-alert">Cloud access requires a configured Firebase project with App Check.</p>}
                {!online && <p className="field-alert">Cloud needs a network connection. A ready device can still run Prefer device.</p>}
                <div className="actions-bar">
                  <button className="button cloud-button" disabled={!consent || !packet.trim() || !!pending || !cloudConfig.ready || (route === 'deep' && !online)}
                    onClick={() => void performInference(route)}>{route === 'deep' ? <Cloud size={17} /> : <GitBranch size={17} />}
                    {pending === route ? 'Running approved packet…' : route === 'deep' ? 'Run approved packet' : 'Run with fallback'} </button>
                  <button className="button subtle" onClick={() => go('source')}><ArrowLeft size={16} /> Back to source</button>
                </div>
              </> : <Empty icon={<FileText size={25} />} title="Add a source document">
                Load a report first to select and review evidence.
                <button className="button secondary" onClick={() => go('source')}>Open source <ArrowRight size={16} /></button>
              </Empty>}
            </>}

            {stage === 'handover' && <>
              <div className="panel-heading">
                <span className="section-icon"><ListChecks size={21} /></span>
                <div><h2 ref={cardTitle} tabIndex={-1}>Handover draft</h2><p>Verify the evidence and assign the next action.</p></div>
              </div>
              {activeRun ? <>
                <textarea className="handover-editor" aria-label="Editable handover draft" value={handover} onChange={(event) => setHandover(event.target.value)} />
                <div className="actions-bar">
                  <button className="button primary-button" disabled={!handover.trim()} onClick={() => saveFile(handover)}><ArrowDownToLine size={17} /> Export Markdown</button>
                  <button className="button subtle" onClick={() => setHandover(toHandover(activeRun))}><RotateCcw size={17} /> Restore generated draft</button>
                </div>
              </> : <Empty icon={<ListChecks size={27} />} title="No handover drafted">
                Run private analysis or a reviewed packet to create an editable handover.
                <button className="button secondary" onClick={() => go('source')}>Open source <ArrowRight size={16} /></button>
              </Empty>}
            </>}
          </section>

          <aside className="right-stack">
            <section className="panel output">
              <div className="panel-heading">
                <span className="section-icon"><ListChecks size={20} /></span>
                <div><h2>{stage === 'review' ? 'Resolution plan' : 'Decision brief'}</h2>
                  <p>{stage === 'review' ? 'Cloud-capable analysis of approved evidence' : 'Charge disposition, evidence and next steps'}</p></div>
              </div>
              {report ? <Results run={report} onEvidence={jumpToLine} onHandover={() => {
                if (activeRun !== report) {
                  setActiveRun(report);
                  setHandover(toHandover(report));
                }
                go('handover');
              }} stage={stage} /> : (
                <Empty icon={stage === 'review' ? <Cloud size={27} /> : <ScanLine size={27} />}
                  title={pending ? 'Reading the evidence…' : 'No analysis yet'}>
                  {stage === 'review' ? 'Run an approved packet to get a resolution plan with evidence references.' :
                    'Run private analysis to see what the source supports and what still needs checking.'}
                </Empty>
              )}
            </section>

            <section className="panel device-panel">
              <div className="device-header">
                <span className="section-icon small-icon"><Cpu size={19} /></span>
                <div><h2>Inference runtime</h2><p>Firebase AI Logic · Desktop Chrome</p></div>
              </div>
              <div className="runtime-status"><span className={`indicator ${ready ? 'ready' : ''}`} />{deviceLabel}</div>
              {device === 'downloading' && <>
                <progress max={1} value={progress > 0 ? progress : undefined} aria-label="Local model download" />
                <p className="runtime-help">Chrome manages the download. For stalled downloads, check <code>chrome://on-device-internals</code>.</p>
              </>}
              {device === 'downloadable' && <button className="button secondary device-button" onClick={() => void enableModel()}>
                <ArrowDownToLine size={16} /> Prepare local model
              </button>}
              {device === 'unavailable' && <div className="runtime-help">
                Chrome needs an eligible desktop and model availability. <button onClick={() => {
                  setDevice('checking');
                  void readDeviceStatus().then(setDevice).catch(() => setDevice('unavailable'));
                }}>Check again</button>
              </div>}
              <div className="runtime-cloud"><Cloud size={15} />{cloudConfig.ready ? cloudConfig.model + ' · configured' : 'Cloud configuration needed'}</div>
            </section>
          </aside>
        </div>

        <footer className="footnote">
          <span><Fingerprint size={17} /> Source analysis stays on this device. Packet approval is required for cloud-capable runs.</span>
          <span>BOUNDARY <span className="muted-dot">/</span> CHROME WORKSPACE</span>
        </footer>
      </main>
    </>
  );
}

function Empty({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="empty">
      <span className="empty-icon">{icon}</span>
      <strong>{title}</strong>
      <div className="empty-description">{children}</div>
    </div>
  );
}

function Results({ run, onEvidence, onHandover, stage }: {
  run: Run;
  onEvidence: (id: number, run: Run) => void;
  onHandover: () => void;
  stage: Stage;
}) {
  const result = run.result;
  const status = result.decision?.status;
  function citations(ids: number[]) {
    if (!ids.length) return <span className="inferred">Inference</span>;
    return <span className="citations">{ids.map((id) =>
      <button type="button" key={id} title={'Open ' + lineLabel(id)} onClick={() => onEvidence(id, run)}>{lineLabel(id)}</button>
    )}</span>;
  }
  return (
    <div className="results">
      {result.decision && <div className={`decision ${status ?? ''}`}>
        <div><span className="decision-dot" />{status === 'hold' ? 'Hold charge' : status === 'verify' ? 'Verify evidence' :
          status === 'ready' ? 'Ready for human review' : 'Needs a decision'}</div>
        <p>{result.decision.text} {citations(result.decision.lines)}</p>
      </div>}
      <p className="result-summary">{result.summary}</p>
      {([
        ['Evidence', result.facts],
        ['Open questions', result.questions],
        ['Next actions', result.actions],
      ] as const).map(([label, items]) => items.length > 0 &&
        <section className="result-section" key={label}>
          <h3>{label}</h3>
          <ul>{items.map(({ text, lines }, index) => <li key={index}>{text} {citations(lines)}</li>)}</ul>
        </section>)}
      <div className="receipt">
        <div><span><Fingerprint size={15} /> Inference receipt</span>
          <span className={`pill ${result.source === 'cloud' ? 'cloud' : 'local'}`}>
            {result.source === 'device' ? <Cpu size={12} /> : result.source === 'cloud' ? <Cloud size={12} /> : <Info size={12} />}
            {sourceLabel(result.source)}
          </span></div>
        <dl><div><dt>Route</dt><dd>{run.route === 'private' ? 'Device only' : run.route === 'deep' ? 'Cloud only' : 'Prefer device'}</dd></div>
          <div><dt>Model</dt><dd>{result.modelVersion || result.model}</dd></div>
          <div><dt>Elapsed</dt><dd>{(result.elapsedMs / 1000).toFixed(1)} s</dd></div>
          <div><dt>Request</dt><dd title={result.requestId}>{result.requestId.slice(0, 8)}</dd></div></dl>
      </div>
      {stage !== 'handover' && <button className="button secondary handover-button" onClick={onHandover}><Check size={16} /> Open handover draft <ArrowRight size={16} /></button>}
    </div>
  );
}
