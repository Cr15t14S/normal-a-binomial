import { ROUND_SIZE } from '../config/round';

export type ProbabilityType = 'eq' | 'lte' | 'lt' | 'gte' | 'gt';

export interface SimulationParams {
  n: number;
  p: number;
  k: number;
  type: ProbabilityType;
  useCC: boolean;
}

/** Nivel del semáforo: ok ≥ 10, warn entre 5 y 10, fail < 5 (sobre min(n·p, n·(1−p))). */
export type ConditionLevel = 'ok' | 'warn' | 'fail';

export interface ConditionStatus {
  np: number;
  nq: number;
  /** n·p ≥ 5 (semántica histórica: condición mínima cumplida). */
  npValid: boolean;
  /** n·(1−p) ≥ 5. */
  nqValid: boolean;
  /** Ambas ≥ 5: la aproximación es aplicable (no cambia con el semáforo de tres niveles). */
  isValid: boolean;
  /** Nivel de cada condición por separado. */
  npLevel: ConditionLevel;
  nqLevel: ConditionLevel;
  /** Nivel global: el peor de los dos. */
  level: ConditionLevel;
  label: string;
}

export interface ActiveInterval {
  lower: number | null;
  upper: number | null;
  label: string;
}

export interface ZScores {
  z1: number | null;
  z2: number | null;
}

export interface ComparisonResult {
  mu: number;
  sigma: number;
  exact: number;
  normalWithCC: number;
  normalWithoutCC: number;
  errorWithCC: number;
  errorWithoutCC: number;
  condition: ConditionStatus;
  activeInterval: ActiveInterval;
  zScores: ZScores;
}

export interface RoundRecord {
  id: string;
  n: number;
  caras: number;
  sellos: number;
  secuencia: ('C' | 'S')[];
  createdAt: number;
}

export interface EmpiricalStats {
  totalRounds: number;
  totalFlips: number;
  frequencies: number[];
  relativeFrequencies: number[];
  empiricalMean: number;
  empiricalStdDev: number;
  matchingRounds: number;
  empiricalProbability: number;
}

const logFactorialCache: number[] = [0, 0];
const CONDITION_EPSILON = 1e-9;

export function logFactorial(n: number): number {
  if (!Number.isInteger(n) || n < 0) {
    throw new RangeError('n must be a non-negative integer');
  }

  for (let i = logFactorialCache.length; i <= n; i++) {
    logFactorialCache[i] = logFactorialCache[i - 1] + Math.log(i);
  }

  return logFactorialCache[n];
}

export function binomialPMF(n: number, p: number, k: number): number {
  if (!Number.isInteger(n) || n < 0 || !Number.isInteger(k) || k < 0 || k > n) {
    return 0;
  }

  if (p <= 0) {
    return k === 0 ? 1 : 0;
  }

  if (p >= 1) {
    return k === n ? 1 : 0;
  }

  const logComb = logFactorial(n) - logFactorial(k) - logFactorial(n - k);
  const logProb = logComb + k * Math.log(p) + (n - k) * Math.log1p(-p);
  return Math.min(1, Math.max(0, Math.exp(logProb)));
}

export function isOutcomeIncluded(x: number, k: number, type: ProbabilityType): boolean {
  switch (type) {
    case 'eq':
      return x === k;
    case 'lte':
      return x <= k;
    case 'lt':
      return x < k;
    case 'gte':
      return x >= k;
    case 'gt':
      return x > k;
  }
}

export function binomialProbability(
  n: number,
  p: number,
  k: number,
  type: ProbabilityType
): number {
  if (type === 'eq') {
    return binomialPMF(n, p, k);
  }

  let sum = 0;
  for (let i = 0; i <= n; i++) {
    if (isOutcomeIncluded(i, k, type)) {
      sum += binomialPMF(n, p, i);
    }
  }

  return Math.min(1, Math.max(0, sum));
}

export function normalPDF(x: number, mu: number, sigma: number): number {
  if (sigma <= 0) {
    return 0;
  }

  const z = (x - mu) / sigma;
  return Math.exp(-0.5 * z * z) / (sigma * Math.sqrt(2 * Math.PI));
}

function erfApprox(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const absX = Math.abs(x);

  const p = 0.3275911;
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;

  const t = 1 / (1 + p * absX);
  const poly = ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t;
  const y = 1 - poly * Math.exp(-absX * absX);

  return sign * y;
}

export function normalCDF(x: number, mu: number, sigma: number): number {
  if (sigma <= 0) {
    return x < mu ? 0 : 1;
  }

  const z = (x - mu) / sigma;
  const cdf = 0.5 * (1 + erfApprox(z / Math.SQRT2));
  return Math.min(1, Math.max(0, cdf));
}

/** Umbral mínimo (aproximación aplicable). */
export const CONDITION_MIN = 5;
/** Umbral recomendado (aproximación sólida). */
export const CONDITION_STRONG = 10;

function levelFor(value: number): ConditionLevel {
  if (value >= CONDITION_STRONG - CONDITION_EPSILON) {
    return 'ok';
  }
  if (value >= CONDITION_MIN - CONDITION_EPSILON) {
    return 'warn';
  }
  return 'fail';
}

const LEVEL_RANK: Record<ConditionLevel, number> = { ok: 0, warn: 1, fail: 2 };

/** Gravedad comparable: ok 0 < warn 1 < fail 2. */
export function conditionSeverity(level: ConditionLevel): number {
  return LEVEL_RANK[level];
}

/**
 * Formatea con un decimal, pero añade precisión si el redondeo cruzaría el umbral
 * (p. ej. 4.96 no se muestra como "5.0 < 5").
 */
function formatConditionValue(value: number, threshold: number): string {
  for (const digits of [1, 2, 3]) {
    const text = value.toFixed(digits);
    const rounded = Number(text);
    if ((value < threshold) === (rounded < threshold)) {
      return text;
    }
  }
  return value.toFixed(3);
}

function describeCondition(
  np: number,
  nq: number,
  npLevel: ConditionLevel,
  nqLevel: ConditionLevel,
  level: ConditionLevel
): string {
  if (level === 'ok') {
    return 'Aproximación sólida';
  }

  // Espacios de no separación ( ) para que "n·p = 6.0" o "≥ 10" nunca se partan.
  const nb = ' ';
  const target = level === 'fail' ? 'fail' : 'warn';
  const threshold = level === 'fail' ? CONDITION_MIN : CONDITION_STRONG;
  const parts: string[] = [];
  if (npLevel === target) {
    parts.push(`n·p${nb}=${nb}${formatConditionValue(np, threshold)}`);
  }
  if (nqLevel === target) {
    parts.push(`n·(1−p)${nb}=${nb}${formatConditionValue(nq, threshold)}`);
  }
  const which = parts.join(' y ');

  return level === 'fail'
    ? `Condición incumplida: ${which}${nb}<${nb}${CONDITION_MIN}`
    : `Válida, pero justa: ${which} (recomendado${nb}≥${nb}${CONDITION_STRONG})`;
}

export function checkConditions(n: number, p: number): ConditionStatus {
  const np = n * p;
  const nq = n * (1 - p);
  const npValid = np >= CONDITION_MIN - CONDITION_EPSILON;
  const nqValid = nq >= CONDITION_MIN - CONDITION_EPSILON;
  const isValid = npValid && nqValid;

  const npLevel = levelFor(np);
  const nqLevel = levelFor(nq);
  const level = conditionSeverity(npLevel) >= conditionSeverity(nqLevel) ? npLevel : nqLevel;

  return {
    np,
    nq,
    npValid,
    nqValid,
    isValid,
    npLevel,
    nqLevel,
    level,
    label: describeCondition(np, nq, npLevel, nqLevel, level),
  };
}

function formatBound(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function buildActiveInterval(k: number, type: ProbabilityType, useCC: boolean): ActiveInterval {
  if (useCC) {
    const low = k - 0.5;
    const high = k + 0.5;

    switch (type) {
      case 'eq':
        return {
          lower: low,
          upper: high,
          label: `P(${formatBound(low)} ≤ Y ≤ ${formatBound(high)})`,
        };
      case 'lte':
        return {
          lower: null,
          upper: high,
          label: `P(Y ≤ ${formatBound(high)})`,
        };
      case 'lt':
        return {
          lower: null,
          upper: low,
          label: `P(Y ≤ ${formatBound(low)})`,
        };
      case 'gte':
        return {
          lower: low,
          upper: null,
          label: `P(Y ≥ ${formatBound(low)})`,
        };
      case 'gt':
        return {
          lower: high,
          upper: null,
          label: `P(Y ≥ ${formatBound(high)})`,
        };
    }
  }

  switch (type) {
    case 'eq':
      return {
        lower: k,
        upper: k,
        label: `P(Y = ${k})`,
      };
    case 'lte':
      return {
        lower: null,
        upper: k,
        label: `P(Y ≤ ${k})`,
      };
    case 'lt':
      return {
        lower: null,
        upper: k,
        label: `P(Y < ${k})`,
      };
    case 'gte':
      return {
        lower: k,
        upper: null,
        label: `P(Y ≥ ${k})`,
      };
    case 'gt':
      return {
        lower: k,
        upper: null,
        label: `P(Y > ${k})`,
      };
  }
}

function computeNormalProbability(
  mu: number,
  sigma: number,
  k: number,
  type: ProbabilityType,
  withCC: boolean
): number {
  if (!withCC) {
    switch (type) {
      case 'eq':
        return 0;
      case 'lte':
      case 'lt':
        return normalCDF(k, mu, sigma);
      case 'gte':
      case 'gt':
        return Math.max(0, 1 - normalCDF(k, mu, sigma));
    }
  }

  switch (type) {
    case 'eq':
      return Math.max(0, normalCDF(k + 0.5, mu, sigma) - normalCDF(k - 0.5, mu, sigma));
    case 'lte':
      return normalCDF(k + 0.5, mu, sigma);
    case 'lt':
      return normalCDF(k - 0.5, mu, sigma);
    case 'gte':
      return Math.max(0, 1 - normalCDF(k - 0.5, mu, sigma));
    case 'gt':
      return Math.max(0, 1 - normalCDF(k + 0.5, mu, sigma));
  }
}

export function evaluateComparison(params: SimulationParams): ComparisonResult {
  const { n, p, k, type, useCC } = params;
  const mu = n * p;
  const sigma = Math.sqrt(n * p * (1 - p));

  const exact = binomialProbability(n, p, k, type);
  const normalWithCC = computeNormalProbability(mu, sigma, k, type, true);
  const normalWithoutCC = computeNormalProbability(mu, sigma, k, type, false);

  const errorWithCC = Math.abs(normalWithCC - exact);
  const errorWithoutCC = Math.abs(normalWithoutCC - exact);

  const condition = checkConditions(n, p);
  const activeInterval = buildActiveInterval(k, type, useCC);

  const zScores: ZScores = {
    z1:
      activeInterval.lower !== null && sigma > 0
        ? (activeInterval.lower - mu) / sigma
        : null,
    z2:
      activeInterval.upper !== null && sigma > 0
        ? (activeInterval.upper - mu) / sigma
        : null,
  };

  return {
    mu,
    sigma,
    exact,
    normalWithCC,
    normalWithoutCC,
    errorWithCC,
    errorWithoutCC,
    condition,
    activeInterval,
    zScores,
  };
}

export function computeEmpiricalStats(
  rounds: RoundRecord[],
  k: number,
  type: ProbabilityType
): EmpiricalStats {
  const totalRounds = rounds.length;
  const totalFlips = totalRounds * ROUND_SIZE;
  const frequencies = new Array<number>(ROUND_SIZE + 1).fill(0);

  if (totalRounds === 0) {
    return {
      totalRounds: 0,
      totalFlips: 0,
      frequencies,
      relativeFrequencies: new Array<number>(ROUND_SIZE + 1).fill(0),
      empiricalMean: 0,
      empiricalStdDev: 0,
      matchingRounds: 0,
      empiricalProbability: 0,
    };
  }

  let sumCaras = 0;
  let matchingRounds = 0;

  for (const round of rounds) {
    const c = Math.min(ROUND_SIZE,Math.max(0, Math.round(round.caras)));
    frequencies[c] += 1;
    sumCaras += c;
    if (isOutcomeIncluded(c, k, type)) {
      matchingRounds += 1;
    }
  }

  const relativeFrequencies = frequencies.map((count) => count / totalRounds);
  const empiricalMean = sumCaras / totalRounds;

  let empiricalStdDev = 0;
  if (totalRounds >= 2) {
    let sumSquaredDiff = 0;
    for (const round of rounds) {
      const diff = round.caras - empiricalMean;
      sumSquaredDiff += diff * diff;
    }
    empiricalStdDev = Math.sqrt(Math.max(0, sumSquaredDiff / (totalRounds - 1)));
  }

  return {
    totalRounds,
    totalFlips,
    frequencies,
    relativeFrequencies,
    empiricalMean,
    empiricalStdDev,
    matchingRounds,
    empiricalProbability: matchingRounds / totalRounds,
  };
}
