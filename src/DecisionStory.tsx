import { ArrowDownRight, ArrowRight, ArrowUpRight, CircleCheck, CircleMinus, GitBranch, ShieldCheck } from 'lucide-react';
import { evaluatePolicy, type Assurance, type Counterfactual, type Evaluation, type Facts, type Outcome, type Policy } from './policy';
import { FIELD_LABELS, WORLDS, formatFact, formatMoney } from './worlds';

export const outcomeLabels: Record<Outcome, string> = { approve: 'Meets policy', review: 'Needs review', reject: 'Outside policy' };
export const operations = { gt: '>', gte: '≥', lt: '<', lte: '≤', eq: '=', ne: '≠' };

export const shortMoney = new Intl.NumberFormat('en-IE', {
  style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 2,
});

export function changeMagnitude(field: 'price' | 'risk', delta: number) {
  return field === 'price' ? shortMoney.format(Math.abs(delta) / 100) : Math.abs(delta) + ' pts';
}

type DecisionLeadProps = {
  evaluation: Evaluation;
  counterfactual: Counterfactual;
  facts: Facts;
  caseName: string;
  awaitingEvidence?: boolean;
  actual?: { facts: Facts; evaluation: Evaluation };
  nextAction: string;
  onNext: () => void;
  onTest?: () => void;
};

export function DecisionLead({ evaluation, counterfactual, facts, caseName, awaitingEvidence, actual, nextAction, onNext, onTest }: DecisionLeadProps) {
  const title = outcomeLabels[evaluation.outcome];
  const flagged = evaluation.trace.filter((rule) => rule.matched).length;
  const gates = evaluation.appliedRule === 'mandatory-compliance' ? 'Mandatory compliance'
    : evaluation.missing.length ? 'Required evidence'
    : flagged ? flagged + (flagged === 1 ? ' policy condition flagged' : ' policy conditions flagged') : 'All required checks cleared';
  if (awaitingEvidence) {
    return <section className="decision-panel awaiting-evidence" id="offer-result" aria-label="Current decision">
      <div className="decision-head"><p className="overline"><span className="signal-dot" /> Current decision</p></div>
      <div className="decision-verdict" aria-live="polite">
        <h2>Awaiting evidence</h2>
        <p>Your decision and the changes that could make the offer pass will appear here as you enter facts.</p>
      </div>
    </section>;
  }
  return (
    <section className={'decision-panel ' + evaluation.outcome} id="offer-result" aria-label="Current decision">
      <div className="decision-head">
        <p className={'overline' + (actual ? ' what-if-label' : '')}><span className="signal-dot" /> {actual ? 'What-if preview' : 'Current decision'}</p>
        <span className="case-label">{caseName}</span>
      </div>
      <div className="decision-verdict" aria-live="polite">
        <h2>{title}</h2>
        <p>{evaluation.reason}</p>
      </div>
      <div className="decision-inputs" aria-label={actual ? 'Hypothetical supplier values' : 'Current supplier values'}>
        <div><small>Quoted price</small><strong>{facts.price === undefined ? '—' : shortMoney.format(facts.price / 100)}</strong></div>
        <div><small>Supplier risk</small><strong>{facts.risk === undefined ? '—' : facts.risk}<em>{facts.risk !== undefined && '/100'}</em></strong></div>
      </div>
      {actual && <p className="original-values">Source offer <strong>{outcomeLabels[actual.evaluation.outcome]}</strong>
        {' · '}{formatFact('price', actual.facts.price)}{' · Risk '}{formatFact('risk', actual.facts.risk)}</p>}
      <div className="counterfactual">
        <div className="counterfactual-head"><GitBranch size={16} /><h3>What would change the decision?</h3></div>
        {counterfactual.changes.length > 0 ? <>
          <div className="change-grid">
            {counterfactual.changes.map(({ field, delta, to }) => (
              <div className="change-item" key={field}>
                <span><ArrowDownRight size={16} /> {changeMagnitude(field, delta)}</span>
                <small>{field === 'price' ? 'Price' : 'Risk'} to {field === 'price' ? shortMoney.format(to / 100) : to + ' pts'}</small>
              </div>
            ))}
          </div>
          <p>{counterfactual.changes.length > 1 ? 'Both changes are required.' : 'This change reaches “Meets policy”.'} <span>Exact on supported inputs.</span></p>
        </> : <p>{counterfactual.status === 'already' ? 'These terms clear all required policy checks.' : counterfactual.reason}</p>}
      </div>
      <div className="decision-tail">
        <button className="button primary-action" onClick={onTest ?? onNext}>
          {onTest ? 'Test these changes' : nextAction}<ArrowRight size={17} />
        </button>
        {onTest ? <button className="button quiet decision-secondary" onClick={onNext}>{nextAction}</button>
          : <span className="decision-gate"><ShieldCheck size={14} /> {gates}</span>}
      </div>
    </section>
  );
}

type WorldId = typeof WORLDS[number]['id'];
export type WorldComparison = { id: WorldId; facts: Facts; evaluation: Evaluation; counterfactual: Counterfactual; assurance: Assurance };

export function WorldCompare({ summaries, activeId, sessionCloudAttempts, attemptsSinceApplied, programLabel, onSelect }: {
  summaries: WorldComparison[]; activeId: string; sessionCloudAttempts: number; attemptsSinceApplied: number; programLabel: string;
  onSelect: (id: WorldId) => void;
}) {
  return (
    <section className="worlds-panel" id="worlds" aria-labelledby="worlds-heading">
      <header className="section-title comparison-title">
        <div><p className="overline">Synthetic examples</p><h2 id="worlds-heading">Compare sample offers</h2></div>
        <span className="generation-count" title={programLabel + ' · ' + sessionCloudAttempts + ' cloud generation calls initiated by this tab'}>
          <span className="signal-dot" /> {attemptsSinceApplied} cloud calls since policy loaded
        </span>
      </header>
      <div className="world-cards" aria-label="Compare private scenarios">
        {WORLDS.map((world) => {
          const summary = summaries.find(({ id }) => id === world.id);
          if (!summary) return null;
          const { evaluation, counterfactual, assurance, facts } = summary;
          const matched = evaluation.trace.filter((rule) => rule.matched).length;
          const passed = evaluation.trace.length - matched;
          const gate = evaluation.appliedRule === 'mandatory-compliance' ? 'Compliance failed' :
            evaluation.missing.length ? FIELD_LABELS[evaluation.missing[0]] + ' unknown' :
            [passed + (passed === 1 ? ' rule cleared' : ' rules cleared'), matched ? matched + ' flagged' : ''].filter(Boolean).join(' · ');
          const next = evaluation.missing.length ? 'Verify missing evidence' :
            counterfactual.changes.length ? counterfactual.changes.map(({ field, delta }) => changeMagnitude(field, delta) + ' lower').join(' + ') :
            assurance.status === 'sensitive' ? 'Sensitive to risk estimate' : assurance.status === 'stable' ? 'Stable in stated range' : assurance.reason;
          return (
            <button type="button" className={'world-card ' + evaluation.outcome}
              key={world.id} aria-pressed={activeId === world.id} onClick={() => onSelect(world.id)}>
              <span className="world-top"><span className="world-letter">{world.short}</span><strong>{world.name}</strong><ArrowUpRight className="world-arrow" size={16} /></span>
              <span className="world-result"><span className="signal-dot" />{outcomeLabels[evaluation.outcome]}</span>
              <span className="world-values"><span> {facts.price === undefined ? 'Unknown price' : shortMoney.format(facts.price / 100)}</span><span>{facts.risk === undefined ? 'Unknown risk' : 'Risk ' + facts.risk}</span></span>
              <span className="world-detail">{gate}</span><span className="world-next">{next}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function AssuranceStrip({ policy, facts, band, assurance, onBandChange }: {
  policy: Policy; facts: Facts; band: number; assurance: Assurance; onBandChange: (band: number) => void;
}) {
  const risk = facts.risk;
  if (risk === undefined || assurance.status === 'unknown') {
    return <section className="assurance-strip" aria-label="Risk uncertainty"><h3>Decision assurance</h3><p>{assurance.reason}</p></section>;
  }
  const start = Math.max(0, risk - band);
  const end = Math.min(100, risk + band);
  const minimum = Math.max(0, start - 5);
  const maximum = Math.min(100, end + 5);
  const width = maximum - minimum + 1;
  const position = (value: number) => ((value - minimum + 0.5) / width) * 100;
  const stripes: { start: number; end: number; outcome: Outcome }[] = [];
  for (let value = minimum; value <= maximum; value++) {
    const { outcome } = evaluatePolicy(policy, { ...facts, risk: value });
    const tail = stripes.at(-1);
    if (tail?.outcome === outcome) tail.end = value;
    else stripes.push({ start: value, end: value, outcome });
  }
  const boundary = assurance.boundaries.find(({ field }) => field === 'risk');
  return (
    <section className="assurance-strip" aria-label="Risk uncertainty">
      <div className="assurance-top">
        <h3>Decision assurance</h3>
        <span className={'assurance-status ' + assurance.status}>{assurance.status === 'sensitive' ? <CircleMinus size={13} /> : <CircleCheck size={13} />}
          {assurance.status === 'sensitive' ? 'Sensitive' : 'Stable'} in {start}–{end}</span>
      </div>
      <div className="risk-strip" role="img" aria-label={
        'Risk ' + risk + ', uncertainty from ' + start + ' to ' + end + (boundary ? ', outcome changes at ' + boundary.value : '') +
        '. Possible outcomes: ' + [assurance.current, ...assurance.alternatives].map((item) => outcomeLabels[item]).join(', ')
      }>
        <div className="risk-bands" aria-hidden="true">
          {stripes.map((stripe) => <span className={stripe.outcome} key={stripe.start} style={{ flexGrow: stripe.end - stripe.start + 1 }} />)}
        </div>
        <span className="risk-interval" aria-hidden="true" style={{ left: position(start) + '%', right: 100 - position(end) + '%' }} />
        <span className="risk-point" aria-hidden="true" style={{ left: position(risk) + '%' }} />
        {boundary && <span className="risk-threshold" aria-hidden="true" style={{ left: (boundary.value - minimum) / width * 100 + '%' }} />}
      </div>
      <p className="assurance-caption">Estimate <strong>{risk}</strong>{boundary ? <> · Outcome changes at <strong>{boundary.value}</strong></> : ''}
        {' · '}{[assurance.current, ...assurance.alternatives].map((outcome) => outcomeLabels[outcome]).join(' / ')}</p>
      <label className="band-control" htmlFor="risk-band">Widen the range <strong>±{band}</strong></label>
      <input id="risk-band" aria-label="Risk uncertainty range in points" type="range" min="0" max="20" step="1" value={band}
        onChange={(event) => onBandChange(Number(event.target.value))} />
    </section>
  );
}

export function describeCondition(rule: Policy['rules'][number]) {
  const { when } = rule;
  const left = when.left.slot;
  const right = 'slot' in when.right ? FIELD_LABELS[when.right.slot] +
    (when.right.offset ? (when.right.offset > 0 ? ' + ' : ' − ') + changeMagnitude(left === 'price' || left === 'budget' ? 'price' : 'risk', when.right.offset) : '')
    : formatFact(left, when.right.constant);
  return FIELD_LABELS[left] + ' ' + operations[when.op] + ' ' + right;
}
