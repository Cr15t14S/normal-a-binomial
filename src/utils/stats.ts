export type ProbabilityType = 'eq' | 'lte' | 'lt' | 'gte' | 'gt';

export interface SimulationParams {
  n: number;
  p: number;
  k: number;
  type: ProbabilityType;
  useCC: boolean;
}

export interface ConditionStatus {
  np: number;
  nq: number;
  npValid: boolean;
  nqValid: boolean;
  isValid: boolean;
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

export function checkConditions(n: number, p: number): ConditionStatus {
  const np = n * p;
  const nq = n * (1 - p);
  const npValid = np >= 5 - CONDITION_EPSILON;
  const nqValid = nq >= 5 - CONDITION_EPSILON;
  const isValid = npValid && nqValid;

  return {
    np,
    nq,
    npValid,
    nqValid,
    isValid,
    label: isValid
      ? 'Aproximación válida'
      : 'Condición incumplida: usar exacta o Poisson',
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
  const totalFlips = totalRounds * 20;
  const frequencies = new Array<number>(21).fill(0);

  if (totalRounds === 0) {
    return {
      totalRounds: 0,
      totalFlips: 0,
      frequencies,
      relativeFrequencies: new Array<number>(21).fill(0),
      empiricalMean: 0,
      empiricalStdDev: 0,
      matchingRounds: 0,
      empiricalProbability: 0,
    };
  }

  let sumCaras = 0;
  let matchingRounds = 0;

  for (const round of rounds) {
    const c = Math.min(20, Math.max(0, Math.round(round.caras)));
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
