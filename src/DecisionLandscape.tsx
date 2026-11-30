import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { createDecisionLandscape, type PlotPoint } from './landscape.ts';
import type { Counterfactual, Facts, Outcome, Policy } from './policy.ts';
import './landscape.css';

type Props = {
  policy: Policy;
  facts: Facts;
  counterfactual: Counterfactual;
  riskBand: number;
  sourceFacts?: Facts;
  onPointChange(price: number, risk: number): void;
};

const outcomes: readonly Outcome[] = ['approve', 'review', 'reject'];
const names = { approve: 'Meets policy', review: 'Needs review', reject: 'Outside policy', unknown: 'Unknown' };
const money = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 });
const axisMoney = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', notation: 'compact', maximumFractionDigits: 2 });
const quote = (amount: number) => money.format(amount / 100);
const pointText = ({ price, risk }: PlotPoint) => `${quote(price)} · ${risk}/100 risk`;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function DecisionLandscape({ policy, facts, counterfactual, riskBand, sourceFacts, onPointChange }: Props) {
  const data = useMemo(() => createDecisionLandscape(policy, facts, counterfactual, riskBand, sourceFacts?.price),
    [policy, facts, counterfactual, riskBand, sourceFacts]);
  const containerRef = useRef<HTMLDivElement>(null);
  const [canvasWidth, setCanvasWidth] = useState(860);
  const titleId = useId();
  const subtitleId = useId();
  const plotId = useId();
  const instructionId = useId();
  const hatchId = useId();
  const markerId = useId();
  const unknownId = useId();

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const resize = new ResizeObserver(([entry]) => setCanvasWidth(Math.max(300, Math.round(entry.contentRect.width))));
    resize.observe(container);
    return () => resize.disconnect();
  }, []);

  const isExact = data.status === 'exact';
  const short = canvasWidth < 500;
  const height = short ? 244 : 303;
  const left = short ? 36 : 52;
  const right = canvasWidth - (short ? 13 : 20);
  const top = 14;
  const bottom = height - 33;
  const plotWidth = right - left;
  const plotHeight = bottom - top;
  const priceRange = data.range.price;
  const riskRange = data.range.risk;
  const fromPrice = (value: number) => left + (value - priceRange.min) / (priceRange.max + 1 - priceRange.min) * plotWidth;
  const fromRisk = (value: number) => bottom - (value - riskRange.min) / (riskRange.max + 1 - riskRange.min) * plotHeight;
  const locate = (point: PlotPoint) => ({ x: fromPrice(point.price + .5), y: fromRisk(point.risk + .5) });
  const active = data.active ? locate(data.active) : undefined;
  const sourcePoint = sourceFacts?.price !== undefined && sourceFacts.risk !== undefined
    ? { price: sourceFacts.price, risk: sourceFacts.risk } : undefined;
  const source = sourcePoint ? locate(sourcePoint) : undefined;
  const target = data.target ? locate(data.target) : undefined;
  const prices = [priceRange.min, Math.round((priceRange.min + priceRange.max) / 2), priceRange.max];
  const risks = [0, 25, 50, 75, 100];
  const priceStep = 10 ** Math.floor(Math.log10(Math.max(100, (priceRange.max - priceRange.min) / 100)));

  function move(price: number, risk: number) {
    if (!isExact) return;
    onPointChange(clamp(price, priceRange.min, priceRange.max), clamp(risk, riskRange.min, riskRange.max));
  }

  function selectPoint(event: MouseEvent<SVGSVGElement>) {
    const transform = event.currentTarget.getScreenCTM();
    if (!transform) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse());
    if (point.x < left || point.x > right || point.y < top || point.y > bottom) return;
    const price = priceRange.min + Math.floor((point.x - left) / plotWidth * (priceRange.max + 1 - priceRange.min));
    const risk = riskRange.min + Math.floor((bottom - point.y) / plotHeight * (riskRange.max + 1 - riskRange.min));
    move(price, risk);
  }

  function navigatePoint(event: KeyboardEvent<SVGSVGElement>) {
    if (!isExact) return;
    const currentPrice = data.active?.price ?? clamp(facts.budget ?? prices[1], priceRange.min, priceRange.max);
    const currentRisk = data.active?.risk ?? clamp(facts.riskCap ?? 50, riskRange.min, riskRange.max);
    const priceDelta = priceStep * (event.shiftKey ? 10 : 1);
    const riskDelta = event.shiftKey ? 10 : 1;
    let change: readonly [number, number];
    switch (event.key) {
      case 'ArrowLeft': change = [currentPrice - priceDelta, currentRisk]; break;
      case 'ArrowRight': change = [currentPrice + priceDelta, currentRisk]; break;
      case 'ArrowDown': change = [currentPrice, currentRisk - riskDelta]; break;
      case 'ArrowUp': change = [currentPrice, currentRisk + riskDelta]; break;
      default: return;
    }
    event.preventDefault();
    move(change[0], change[1]);
  }

  const thresholdPreview = data.boundaries.slice(0, 4);
  const gateIsBlocked = isExact && data.cells.length === 1 && data.cells[0].length === 1 && data.cells[0][0] === 'reject' && facts.compliance === false;
  return (
    <section className="landscape" aria-labelledby={titleId}>
      <header className="landscape__header">
        <div>
          <h2 id={titleId}>Decision landscape</h2>
          <p id={subtitleId}>Vary quoted price and supplier risk with the budget, risk ceiling and compliance held fixed.</p>
        </div>
        <span className={'landscape__badge' + (isExact ? ' landscape__badge--exact' : '')}>
          {isExact ? 'Exact policy regions' : 'Evidence needed'}
        </span>
      </header>

      <div className="landscape__legend" aria-label="Outcome legend">
        {outcomes.map((outcome) => <span key={outcome}><i className={'landscape__swatch landscape__swatch--' + outcome} />{names[outcome]}</span>)}
        {!isExact && <span><i className="landscape__swatch landscape__swatch--unknown" />{names.unknown}</span>}
      </div>

      <div className="landscape__canvas" ref={containerRef}>
        <span className="landscape__risk-label">Supplier risk / 100</span>
        <svg className={'landscape__plot' + (isExact ? ' landscape__plot--interactive' : '')}
          viewBox={`0 0 ${canvasWidth} ${height}`} width={canvasWidth} height={height}
          role={isExact ? 'group' : 'img'} aria-labelledby={plotId} aria-describedby={instructionId}
          tabIndex={isExact ? 0 : undefined} onClick={selectPoint} onKeyDown={navigatePoint}>
          <title id={plotId}>{isExact ? 'Interactive procurement decision landscape' : 'Procurement outcome unknown'}</title>
          <defs>
            <pattern id={hatchId} width="6" height="6" patternUnits="userSpaceOnUse">
              <path d="M-1 1L1 -1M0 6L6 0M5 7L7 5" className="landscape__hatch" />
            </pattern>
            <pattern id={unknownId} width="12" height="12" patternUnits="userSpaceOnUse">
              <path d="M-1 1L1 -1M0 12L12 0M11 13L13 11" className="landscape__unknown-hatch" />
            </pattern>
            <marker id={markerId} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 1 1 L 9 5 L 1 9 z" className="landscape__arrow" />
            </marker>
          </defs>

          <rect x={left} y={top} width={plotWidth} height={plotHeight} className="landscape__plot-base" />
          {!isExact && <rect x={left} y={top} width={plotWidth} height={plotHeight} fill={`url(#${unknownId})`} />}
          {isExact && data.prices.flatMap((priceRegion, i) => data.risks.map((riskRegion, j) => {
            const outcome = data.cells[i][j];
            const x = fromPrice(priceRegion.min);
            const y = fromRisk(riskRegion.max + 1);
            const width = fromPrice(priceRegion.max + 1) - x;
            const regionHeight = fromRisk(riskRegion.min) - y;
            const key = `${i}-${j}`;
            return <g key={key}>
              <rect x={x} y={y} width={width} height={regionHeight} className={'landscape__region landscape__region--' + outcome} />
              {outcome === 'review' && <rect x={x} y={y} width={width} height={regionHeight} fill={`url(#${hatchId})`} />}
            </g>;
          }))}

          {risks.map((value) => <g key={value}>
            <line x1={left} y1={fromRisk(value + .5)} x2={right} y2={fromRisk(value + .5)} className="landscape__grid" />
            <text x={left - 8} y={fromRisk(value + .5)} textAnchor="end" dominantBaseline="central" className="landscape__tick">{value}</text>
          </g>)}
          {prices.map((value, index) => <g key={value}>
            <line x1={fromPrice(value + .5)} y1={top} x2={fromPrice(value + .5)} y2={bottom} className="landscape__grid" />
            <text x={fromPrice(value + .5)} y={bottom + 15} textAnchor={index === 0 ? 'start' : index === 2 ? 'end' : 'middle'}
              className="landscape__tick">{axisMoney.format(value / 100)}</text>
          </g>)}
          <text x={left + plotWidth / 2} y={height - 1} textAnchor="middle" className="landscape__axis-title">Quoted price (EUR)</text>
          <rect x={left} y={top} width={plotWidth} height={plotHeight} className="landscape__border" />
          {data.segments.map(({ field, value, span }) => field === 'price'
            ? <line key={`${field}-${value}-${span.min}`} x1={fromPrice(value)} y1={fromRisk(span.max + 1)} x2={fromPrice(value)} y2={fromRisk(span.min)} className="landscape__threshold" />
            : <line key={`${field}-${value}-${span.min}`} x1={fromPrice(span.min)} y1={fromRisk(value)} x2={fromPrice(span.max + 1)} y2={fromRisk(value)} className="landscape__threshold" />)}

          {!isExact && <text x={left + plotWidth / 2} y={top + plotHeight / 2} textAnchor="middle" className="landscape__unknown-label">Unknown until evidence is verified</text>}
          {isExact && active && data.uncertainty && <g aria-hidden="true" className="landscape__uncertainty">
            <line x1={active.x} y1={fromRisk(data.uncertainty.min + .5)} x2={active.x} y2={fromRisk(data.uncertainty.max + .5)} />
            <path d={`M${active.x - 6} ${fromRisk(data.uncertainty.min + .5)}h12 M${active.x - 6} ${fromRisk(data.uncertainty.max + .5)}h12`} />
          </g>}
          {isExact && active && target && <g aria-hidden="true">
            <line x1={active.x} y1={active.y} x2={target.x} y2={target.y} markerEnd={`url(#${markerId})`} className="landscape__movement" />
            <path d={`M${target.x} ${target.y - 7}l7 7-7 7-7-7z`} className="landscape__target" />
          </g>}
          {isExact && active && source && <g aria-hidden="true">
            <line x1={source.x} y1={source.y} x2={active.x} y2={active.y} className="landscape__source-line" />
            <circle cx={source.x} cy={source.y} r="7" className="landscape__source" />
          </g>}
          {isExact && active && <g aria-hidden="true">
            <circle cx={active.x} cy={active.y} r="8" className="landscape__active" />
            <circle cx={active.x} cy={active.y} r="2.5" className="landscape__active-center" />
          </g>}
        </svg>
      </div>

      <div className="landscape__readings" aria-live="polite">
        <span><i className="landscape__current-icon" /><span>{sourceFacts ? 'What-if' : 'Current'}</span> <strong>{data.active ? pointText(data.active) : 'Awaiting price and risk'}</strong></span>
        {sourcePoint && <span><i className="landscape__source-icon" /><span>Source offer</span> <strong>{pointText(sourcePoint)}</strong></span>}
        {data.target && <span title={counterfactual.objective}><i className="landscape__target-icon" /><span>Nearest {counterfactual.target === 'approve' ? 'qualifying' : counterfactual.target} point</span> <strong>{pointText(data.target)}</strong></span>}
        {isExact && data.uncertainty && <span><i className="landscape__band-icon" /><span>Risk uncertainty</span> <strong>{data.uncertainty.min}–{data.uncertainty.max}</strong></span>}
      </div>
      {thresholdPreview.length > 0 && <p className="landscape__boundary-note">
        <strong>Region boundaries </strong>
        {thresholdPreview.map(({ field, value }) => field === 'price' ? quote(value) : `${value}/100 risk`).join(' · ')}
        {data.boundaries.length > thresholdPreview.length ? ` · +${data.boundaries.length - thresholdPreview.length} more in the plot` : ''}
      </p>}
      <p className="landscape__instruction" id={instructionId}>
        {!isExact || gateIsBlocked ? data.reason : 'Select a point or use the arrow keys to preview. The source offer stays unchanged.'}
      </p>
    </section>
  );
}
