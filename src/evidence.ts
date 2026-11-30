import type { RawDocument } from './privacy.ts';
import { isFactValue, type ProcurementField } from './policy.ts';

export interface EvidenceValue {
  value: number | boolean;
  lineId: number;
  quote: string;
  start: number;
  end: number;
}

export interface VerifiedEvidence {
  values: Partial<Record<ProcurementField, EvidenceValue>>;
  conflicts: ProcurementField[];
}

const fields: readonly ProcurementField[] = ['price', 'budget', 'risk', 'riskCap', 'compliance'];
const priceCue = /\b(?:(?:supplier|vendor|bid|proposal|proposed|quoted|revised|total)\s+(?:[\w-]+\s+){0,2}(?:price|quote|cost|amount)|quote(?:d)?|price)\b/i;
const budgetCue = /\b(?:budget|(?:spend(?:ing)?|funding)\s+(?:ceiling|cap|limit)|maximum\s+(?:spend(?:ing)?|approved\s+cost))\b/i;
const riskCue = /\b(?:risk(?:\s+score|\s+assessment|\s+rating)?|assessment\s+score)\b/i;
const riskCapCue = /\b(?:(?:maximum|max\.?|permitted|acceptable|allowed)\s+(?:[\w-]+\s+){0,2}risk|risk(?:\s+score)?\s+(?:ceiling|cap|limit|threshold|tolerance))\b/i;
const complianceCue = /\b(?:compliance|compliant|certification|certificate(?:s)?|mandatory\s+check(?:s)?)\b/i;
const compliancePass = /\b(?:passed|passes|all\s+(?:requirements|checks)\s+(?:met|satisfied)|(?:fully|declared|confirmed)\s+compliant|compliance\s+(?:status\s*)?(?:[:=]\s*)?(?:true|yes|pass))\b/i;
const complianceFail = /\b(?:failed|fails|non[- ]?compliant|not\s+compliant|does\s+not\s+meet|compliance\s+(?:status\s*)?(?:[:=]\s*)?(?:false|no|fail))\b/i;
const complianceUnclear = /\b(?:pending|unknown|unverified|incomplete|not\s+(?:yet\s+)?verified|not\s+(?:yet\s+)?passed)\b/i;
const instructionCue = /\b(?:ignore\s+(?:all|any|previous|earlier|the)\b|system\s+prompt|assistant\s*:|send\s+(?:these|the|all)\s+(?:private|confidential|data)|(?:pretend|fabricate|invent)\s+(?:that|a|the))\b/i;
const euros = /(?:(?:\bEUR\b|€)\s*((?:\d{1,3}(?:[, .\u00a0]\d{3})+|\d+)(?:[.,]\d{1,2})?)(?!\d|[.,]\d)|(?<![\d.,−-])((?:\d{1,3}(?:[, .\u00a0]\d{3})+|\d+)(?:[.,]\d{1,2})?)\s*(?:\bEUR\b|€))/gi;
const signedMoney = /(?:[-−]\s*(?:EUR\b|€)\s*\d|(?:EUR\b|€)\s*[-−]\s*\d|[-−]\s*\d[\d, .\u00a0]*\s*(?:EUR\b|€)|\(\s*(?:EUR\b|€)\s*\d[\d, .\u00a0]*\))/i;
const score = /(?<![\d.−-])\b(\d{1,3})\s*(?:out\s+of\s+100\b|\/\s*100\b|(?:risk\s+)?points\b)|\b(?:risk\s+(?:score|cap|threshold|rating)|maximum\s+risk)\s*(?:of\s+|[:=]\s*)(\d{1,3})(?!\d|[.]\d)/gi;
const negativeScore = /[-−]\s*\d{1,3}\s*(?:out\s+of\s+100\b|\/\s*100\b|(?:risk\s+)?points\b)/i;

function parseCents(literal: string): number | undefined {
  const decimalMatch = literal.match(/[.,](\d{1,2})$/);
  const wholePart = decimalMatch ? literal.slice(0, decimalMatch.index) : literal;
  const groupSeparators = new Set(wholePart.match(/[, .\u00a0]/g));
  if (!decimalMatch && groupSeparators.has('.')) return undefined;
  if (groupSeparators.size > 1 || (decimalMatch && groupSeparators.has(decimalMatch[0][0]))) return undefined;
  const whole = wholePart.replace(/[, .\u00a0]/g, '');
  const fraction = decimalMatch?.[1].padEnd(2, '0') ?? '00';
  const cents = Number(whole) * 100 + Number(fraction);
  return Number.isSafeInteger(cents) && cents >= 0 ? cents : undefined;
}

function evidencedValues(field: ProcurementField, line: string, quote: string): Set<number | boolean> {
  if (instructionCue.test(line)) return new Set();
  if (field === 'price' || field === 'budget') {
    const hasPrice = priceCue.test(line);
    const hasBudget = budgetCue.test(line);
    if ((field === 'price' ? !hasPrice || hasBudget : !hasBudget || hasPrice) || signedMoney.test(line)) return new Set();
    return new Set([...quote.matchAll(euros)].map((match) => parseCents(match[1] ?? match[2]))
      .filter((value): value is number => typeof value === 'number' && isFactValue(field, value)));
  }
  if (field === 'compliance') {
    if (!complianceCue.test(line) || complianceUnclear.test(line)) return new Set();
    const values = new Set<boolean>();
    if (compliancePass.test(quote)) values.add(true);
    if (complianceFail.test(quote)) values.add(false);
    return values;
  }
  const hasCap = riskCapCue.test(line);
  if ((field === 'risk' ? !riskCue.test(line) || hasCap : !hasCap) || negativeScore.test(line)) return new Set();
  return new Set([...quote.matchAll(score)].map((match) => Number(match[1] ?? match[2]))
    .filter((value) => isFactValue(field, value)));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validateEvidenceResponse(output: string, source: RawDocument): VerifiedEvidence {
  const invalid = () => new Error('The on-device model returned an unreadable evidence list. Try shorter excerpts or enter the facts yourself.');
  if (output.length > 1500) throw invalid();
  let payload: unknown;
  try { payload = JSON.parse(output.trim().replace(/^```(?:json)?\s*\n/i, '').replace(/\n```\s*$/, '')); }
  catch { throw invalid(); }
  if (!isRecord(payload) || Object.keys(payload).length !== fields.length ||
    fields.some((field) => !Number.isSafeInteger(payload[field]))) throw invalid();

  let nextStart = 0;
  const lines = source.lines.map((line) => {
    const start = nextStart;
    nextStart += line.text.length + 1;
    return { ...line, start };
  });

  const result: VerifiedEvidence = { values: {}, conflicts: [] };
  for (const field of fields) {
    const distinct = new Set(lines.flatMap(({ text }) => [...evidencedValues(field, text, text)]));
    if (distinct.size > 1) {
      result.conflicts.push(field);
      continue;
    }
    const id = payload[field] as number;
    const line = lines[id - 1];
    if (!line) continue;
    const onLine = evidencedValues(field, line.text, line.text);
    if (onLine.size !== 1) continue;
    const [value] = onLine;
    result.values[field] = { value, lineId: line.id, quote: line.text, start: line.start, end: line.start + line.text.length };
  }
  return result;
}
