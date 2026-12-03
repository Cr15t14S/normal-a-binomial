import {
  BarController,
  BarElement,
  Chart,
  Filler,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
  type ChartDataset,
  type Plugin,
} from 'chart.js';
import {
  binomialPMF,
  isOutcomeIncluded,
  normalPDF,
  type ActiveInterval,
  type ComparisonResult,
  type EmpiricalStats,
  type ProbabilityType,
} from '../utils/stats';

Chart.register(
  BarController,
  BarElement,
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  Filler,
  Tooltip
);

const FIXED_N = 20;
const FIXED_P = 0.5;
const VIEW_MIN = -0.8;
const VIEW_MAX = 20.8;
const CURVE_STEP = 0.2;

interface PointXY {
  x: number;
  y: number;
}

export interface LiveChartUpdateInput {
  k: number;
  type: ProbabilityType;
  useCC: boolean;
  showExactPoints: boolean;
  empirical: EmpiricalStats;
  theoretical: ComparisonResult;
}

interface LivePluginState {
  interval: ActiveInterval;
  useCC: boolean;
  frequencies: number[];
}

function formatCutoffTag(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function createLiveCutoffPlugin(state: LivePluginState): Plugin {
  return {
    id: 'liveActiveCutoffLines',
    afterDatasetsDraw(chart) {
      const { ctx, chartArea, scales } = chart;
      const xScale = scales.x;
      if (!xScale || !chartArea) {
        return;
      }

      const { lower, upper } = state.interval;
      const bounds: { value: number; side: 'single' | 'left' | 'right' }[] = [];

      if (lower !== null && upper !== null) {
        if (Math.abs(lower - upper) < 1e-9) {
          bounds.push({ value: lower, side: 'single' });
        } else {
          bounds.push({ value: lower, side: 'left' });
          bounds.push({ value: upper, side: 'right' });
        }
      } else if (lower !== null) {
        bounds.push({ value: lower, side: 'single' });
      } else if (upper !== null) {
        bounds.push({ value: upper, side: 'single' });
      }

      if (bounds.length === 0) {
        return;
      }

      ctx.save();

      for (const bound of bounds) {
        if (bound.value < xScale.min || bound.value > xScale.max) {
          continue;
        }

        const xPixel = xScale.getPixelForValue(bound.value);

        ctx.beginPath();
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 2;
        ctx.strokeStyle = state.useCC ? '#0F172A' : '#E11D48';
        ctx.moveTo(xPixel, chartArea.top + 4);
        ctx.lineTo(xPixel, chartArea.bottom);
        ctx.stroke();
        ctx.setLineDash([]);

        const text = formatCutoffTag(bound.value);
        ctx.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
        const textWidth = ctx.measureText(text).width;
        const padX = 7;
        const badgeW = textWidth + padX * 2;
        const badgeH = 22;
        const badgeY = chartArea.top + 6;

        let badgeX = xPixel - badgeW / 2;
        if (bound.side === 'left') {
          badgeX = xPixel - badgeW - 5;
        } else if (bound.side === 'right') {
          badgeX = xPixel + 5;
        }

        badgeX = Math.max(
          chartArea.left + 2,
          Math.min(chartArea.right - badgeW - 2, badgeX)
        );

        ctx.beginPath();
        ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 6);
        ctx.fillStyle = state.useCC ? '#0F172A' : '#E11D48';
        ctx.fill();

        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, badgeX + badgeW / 2, badgeY + badgeH / 2 + 0.5);
      }

      ctx.restore();
    },
  };
}

const EXACT_BINOMIAL_POINTS: PointXY[] = Array.from({ length: FIXED_N + 1 }, (_, x) => ({
  x,
  y: binomialPMF(FIXED_N, FIXED_P, x),
}));

const MAX_EXACT_BINOMIAL = binomialPMF(FIXED_N, FIXED_P, 10);

function buildStaticNormalCurve(mu: number, sigma: number): PointXY[] {
  const points: PointXY[] = [];
  const startGrid = Math.ceil(VIEW_MIN / CURVE_STEP) * CURVE_STEP;
  const endGrid = Math.floor(VIEW_MAX / CURVE_STEP) * CURVE_STEP;

  points.push({ x: VIEW_MIN, y: normalPDF(VIEW_MIN, mu, sigma) });
  for (let raw = startGrid; raw <= endGrid + 1e-9; raw += CURVE_STEP) {
    const x = Number(raw.toFixed(4));
    if (x > VIEW_MIN + 1e-6 && x < VIEW_MAX - 1e-6) {
      points.push({ x, y: normalPDF(x, mu, sigma) });
    }
  }
  points.push({ x: VIEW_MAX, y: normalPDF(VIEW_MAX, mu, sigma) });
  return points;
}

function buildLiveChartPayload(input: LiveChartUpdateInput, staticCurve: PointXY[]) {
  const { k, type, empirical, theoretical } = input;
  const { mu, sigma, activeInterval } = theoretical;

  const barPoints: PointXY[] = [];
  const barColors: string[] = [];
  const barBorders: string[] = [];
  let maxRelFreq = 0;

  for (let x = 0; x <= FIXED_N; x++) {
    const rel = empirical.relativeFrequencies[x] ?? 0;
    if (rel > maxRelFreq) {
      maxRelFreq = rel;
    }

    const included = isOutcomeIncluded(x, k, type);
    barPoints.push({ x, y: rel });
    barColors.push(included ? 'rgba(79, 70, 229, 0.78)' : 'rgba(148, 163, 184, 0.34)');
    barBorders.push(included ? '#4338CA' : '#CBD5E1');
  }

  const shadePoints: PointXY[] = [];
  const shadeStart =
    activeInterval.lower !== null ? Math.max(VIEW_MIN, activeInterval.lower) : VIEW_MIN;
  const shadeEnd =
    activeInterval.upper !== null ? Math.min(VIEW_MAX, activeInterval.upper) : VIEW_MAX;

  if (shadeEnd > shadeStart + 1e-9) {
    shadePoints.push({ x: shadeStart, y: normalPDF(shadeStart, mu, sigma) });
    const innerFirst = Math.ceil(shadeStart / CURVE_STEP) * CURVE_STEP;
    for (let raw = innerFirst; raw < shadeEnd - 1e-6; raw += CURVE_STEP) {
      const x = Number(raw.toFixed(4));
      if (x > shadeStart + 1e-6) {
        shadePoints.push({ x, y: normalPDF(x, mu, sigma) });
      }
    }
    shadePoints.push({ x: shadeEnd, y: normalPDF(shadeEnd, mu, sigma) });
  }

  const peakNormal = normalPDF(mu, mu, sigma);
  const yMax = Math.max(maxRelFreq, peakNormal, MAX_EXACT_BINOMIAL, 0.2) * 1.18;

  return {
    barPoints,
    barColors,
    barBorders,
    shadePoints,
    curvePoints: staticCurve,
    yMax,
  };
}

export interface LiveChartController {
  update: (input: LiveChartUpdateInput, animateBars?: boolean) => void;
  destroy: () => void;
}

export function createLiveChart(
  canvas: HTMLCanvasElement,
  initialInput: LiveChartUpdateInput
): LiveChartController {
  const staticCurve = buildStaticNormalCurve(
    initialInput.theoretical.mu,
    initialInput.theoretical.sigma
  );

  const pluginState: LivePluginState = {
    interval: initialInput.theoretical.activeInterval,
    useCC: initialInput.useCC,
    frequencies: initialInput.empirical.frequencies,
  };

  const payload = buildLiveChartPayload(initialInput, staticCurve);

  const barDataset: ChartDataset<'bar', PointXY[]> = {
    type: 'bar',
    label: 'Frecuencia relativa del salón',
    data: payload.barPoints,
    backgroundColor: payload.barColors,
    borderColor: payload.barBorders,
    borderWidth: 1,
    borderRadius: { topLeft: 3, topRight: 3, bottomLeft: 0, bottomRight: 0 },
    grouped: false,
    categoryPercentage: 1.0,
    barPercentage: 1.0,
    order: 4,
  };

  const shadeDataset: ChartDataset<'line', PointXY[]> = {
    type: 'line',
    label: 'Área Normal activa',
    data: payload.shadePoints,
    borderColor: 'rgba(217, 119, 6, 0)',
    borderWidth: 0,
    backgroundColor: 'rgba(245, 158, 11, 0.34)',
    fill: 'origin',
    pointRadius: 0,
    pointHoverRadius: 0,
    tension: 0.2,
    order: 3,
  };

  const curveDataset: ChartDataset<'line', PointXY[]> = {
    type: 'line',
    label: 'Normal teórica N(10, 2.24)',
    data: payload.curvePoints,
    borderColor: '#D97706',
    borderWidth: 2.6,
    pointRadius: 0,
    pointHoverRadius: 0,
    fill: false,
    tension: 0.2,
    order: 2,
  };

  const exactPointsDataset: ChartDataset<'line', PointXY[]> = {
    type: 'line',
    label: 'Binomial exacta B(20, 0.5)',
    data: EXACT_BINOMIAL_POINTS,
    hidden: !initialInput.showExactPoints,
    showLine: false,
    pointRadius: 4.5,
    pointHoverRadius: 6.5,
    pointBackgroundColor: '#10B981',
    pointBorderColor: '#064E3B',
    pointBorderWidth: 1.5,
    order: 1,
  };

  const chart = new Chart(canvas, {
    type: 'bar',
    data: {
      datasets: [barDataset, shadeDataset, curveDataset, exactPointsDataset],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: {
        duration: 240,
      },
      normalized: true,
      interaction: {
        mode: 'nearest',
        axis: 'x',
        intersect: false,
      },
      plugins: {
        legend: {
          display: false,
        },
        tooltip: {
          filter: (item) => item.datasetIndex === 0 || item.datasetIndex === 3,
          backgroundColor: '#0F172A',
          titleFont: {
            family: '"JetBrains Mono", ui-monospace, monospace',
            size: 12,
            weight: 'bold',
          },
          bodyFont: {
            family: '"JetBrains Mono", ui-monospace, monospace',
            size: 12,
          },
          padding: 10,
          cornerRadius: 8,
          callbacks: {
            title: (items) => {
              const first = items[0];
              return first ? `${first.parsed.x} Caras de 20` : '';
            },
            label: (item) => {
              const x = item.parsed.x ?? 0;
              const y = item.parsed.y ?? 0;

              if (item.datasetIndex === 0) {
                const count = pluginState.frequencies[x] ?? 0;
                const noun = count === 1 ? 'ronda' : 'rondas';
                return `Salón: ${count} ${noun} (${(y * 100).toFixed(1)}%)`;
              }

              return `Binomial exacta: ${(y * 100).toFixed(2)}%`;
            },
          },
        },
      },
      scales: {
        x: {
          type: 'linear',
          offset: false,
          min: VIEW_MIN,
          max: VIEW_MAX,
          grid: {
            color: 'rgba(148, 163, 184, 0.18)',
          },
          border: {
            color: '#CBD5E1',
          },
          ticks: {
            color: '#334155',
            stepSize: 1,
            maxRotation: 0,
            autoSkip: true,
            autoSkipPadding: 6,
            font: {
              family: '"JetBrains Mono", ui-monospace, monospace',
              size: 11,
            },
            callback(value) {
              const num = typeof value === 'number' ? value : Number(value);
              return Number.isInteger(num) && num >= 0 && num <= FIXED_N
                ? String(num)
                : null;
            },
          },
          title: {
            display: true,
            text: 'Número de Caras por ronda (x = 0 … 20)',
            color: '#475569',
            font: {
              family: '"Inter", system-ui, sans-serif',
              size: 12,
              weight: 600,
            },
          },
        },
        y: {
          type: 'linear',
          min: 0,
          max: payload.yMax,
          grid: {
            color: 'rgba(148, 163, 184, 0.18)',
          },
          border: {
            color: '#CBD5E1',
          },
          ticks: {
            color: '#334155',
            maxTicksLimit: 6,
            font: {
              family: '"JetBrains Mono", ui-monospace, monospace',
              size: 11,
            },
            callback(value) {
              const num = typeof value === 'number' ? value : Number(value);
              return num.toFixed(2);
            },
          },
          title: {
            display: true,
            text: 'Frecuencia relativa / Densidad',
            color: '#475569',
            font: {
              family: '"Inter", system-ui, sans-serif',
              size: 12,
              weight: 600,
            },
          },
        },
      },
    },
    plugins: [createLiveCutoffPlugin(pluginState)],
  });

  return {
    update(input: LiveChartUpdateInput, animateBars = false): void {
      pluginState.interval = input.theoretical.activeInterval;
      pluginState.useCC = input.useCC;
      pluginState.frequencies = input.empirical.frequencies;

      const next = buildLiveChartPayload(input, staticCurve);

      const dsBar = chart.data.datasets[0] as ChartDataset<'bar', PointXY[]>;
      dsBar.data = next.barPoints;
      dsBar.backgroundColor = next.barColors;
      dsBar.borderColor = next.barBorders;

      const dsShade = chart.data.datasets[1] as ChartDataset<'line', PointXY[]>;
      dsShade.data = next.shadePoints;

      const dsExact = chart.data.datasets[3] as ChartDataset<'line', PointXY[]>;
      dsExact.hidden = !input.showExactPoints;

      if (chart.options.scales?.y) {
        chart.options.scales.y.max = next.yMax;
      }

      if (animateBars) {
        chart.update();
      } else {
        chart.update('none');
      }
    },
    destroy(): void {
      chart.destroy();
    },
  };
}
