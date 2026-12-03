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
import { getFontStack } from '../utils/fonts';
import { tokenColor } from '../utils/tokens';
import { P_SUCCESS, ROUND_SIZE } from '../config/round';
import gsap from 'gsap';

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

const FIXED_N = ROUND_SIZE;
const FIXED_P = P_SUCCESS;
const VIEW_MIN = -0.8;
const VIEW_MAX = FIXED_N + 0.8;
const CURVE_STEP = 0.2;
const MU = FIXED_N * FIXED_P;
const MU_TEXT = Number.isInteger(MU) ? String(MU) : MU.toFixed(2);
const SIGMA_TEXT = Math.sqrt(FIXED_N * FIXED_P * (1 - FIXED_P)).toFixed(2);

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
  /** Barras que laten porque acaba de llegar una ronda con ese número de caras. */
  pulses: { x: number; start: number }[];
}

/** Duración del pulso: sube rápido (30 %) y se asienta (70 %). */
const PULSE_MS = 560;
const PULSE_LIFT_PX = 12;
const riseEase = gsap.parseEase('power2.out');
const settleEase = gsap.parseEase('power3.inOut');

/** Transición de barras al llegar datos (Chart.js anima y, base y color de cada barra). */
const BAR_TRANSITION_MS = 450;

/** Paso de proyector (≥1600×900, DESIGN.md): el texto de la gráfica sube dos puntos. */
function chartTextSize(base: number): number {
  return window.innerWidth >= 1600 && window.innerHeight >= 900 ? base + 2 : base;
}

/** Colores de la gráfica, leídos de los tokens CSS de global.css (tema activo). */
interface LiveChartPalette {
  binomial: string;
  binomialFill: string;
  excluded: string;
  excludedFill: string;
  normal: string;
  normalFaint: string;
  normalArea: string;
  normalAreaFaint: string;
  cutoff: string;
  grid: string;
  axis: string;
  tick: string;
  title: string;
  ink: string;
  surface: string;
  panel: string;
  panelRaised: string;
}

function readLiveChartPalette(): LiveChartPalette {
  return {
    binomial: tokenColor('--color-chart-binomial'),
    binomialFill: tokenColor('--color-chart-binomial', 0.88),
    excluded: tokenColor('--color-chart-excluded'),
    excludedFill: tokenColor('--color-chart-excluded', 0.55),
    normal: tokenColor('--color-chart-normal'),
    normalFaint: tokenColor('--color-chart-normal', 0.38),
    normalArea: tokenColor('--color-chart-normal-area'),
    normalAreaFaint: tokenColor('--color-chart-normal-area', 0.45),
    cutoff: tokenColor('--color-chart-cutoff'),
    grid: tokenColor('--color-chart-grid'),
    axis: tokenColor('--color-line-strong'),
    // Números de los ejes: lectura principal desde el fondo del salón → AAA (ink-muted ≈ 8.9:1).
    tick: tokenColor('--color-ink-muted'),
    title: tokenColor('--color-ink-muted'),
    ink: tokenColor('--color-ink'),
    surface: tokenColor('--color-surface'),
    panel: tokenColor('--color-panel'),
    panelRaised: tokenColor('--color-panel-raised'),
  };
}

/**
 * Pulso de la barra de una ronda recién llegada: un remate que sube sobre la barra
 * y se asienta. Se dibuja dentro del bucle de animación de Chart.js (no añade
 * repintados propios): la actualización que lo activa dura al menos PULSE_MS.
 */
function createPulsePlugin(state: LivePluginState, palette: LiveChartPalette): Plugin {
  return {
    id: 'liveRoundPulse',
    afterDatasetsDraw(chart) {
      if (state.pulses.length === 0) {
        return;
      }
      const now = performance.now();
      state.pulses = state.pulses.filter((p) => now - p.start < PULSE_MS);
      const meta = chart.getDatasetMeta(0);
      const { ctx } = chart;

      for (const pulse of state.pulses) {
        const bar = meta.data[pulse.x] as unknown as
          | { x: number; y: number; base: number; width: number }
          | undefined;
        if (!bar) {
          continue;
        }
        const t = Math.max(0, (now - pulse.start) / PULSE_MS);
        const lift = t < 0.3 ? riseEase(t / 0.3) : 1 - settleEase((t - 0.3) / 0.7);
        const h = PULSE_LIFT_PX * lift;
        const left = bar.x - bar.width / 2;

        ctx.save();
        ctx.globalAlpha = lift;
        ctx.fillStyle = palette.binomial;
        ctx.fillRect(left, bar.y - h, bar.width, h);
        ctx.lineWidth = 2;
        ctx.strokeStyle = palette.ink;
        ctx.strokeRect(left + 1, bar.y - h + 1, bar.width - 2, bar.base - bar.y + h - 1);
        ctx.restore();
      }
    },
  };
}

function formatCutoffTag(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function createLiveCutoffPlugin(state: LivePluginState, palette: LiveChartPalette): Plugin {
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

        // Sin corrección el corte se dibuja con trazo más corto (la diferencia no depende del color).
        ctx.beginPath();
        ctx.setLineDash(state.useCC ? [5, 4] : [2, 3]);
        ctx.lineWidth = 2;
        ctx.strokeStyle = palette.cutoff;
        ctx.moveTo(xPixel, chartArea.top + 4);
        ctx.lineTo(xPixel, chartArea.bottom);
        ctx.stroke();
        ctx.setLineDash([]);

        const text = formatCutoffTag(bound.value);
        ctx.font = `600 ${chartTextSize(14)}px ${getFontStack('mono')}`;
        const textWidth = ctx.measureText(text).width;
        const padX = 8;
        const badgeW = textWidth + padX * 2;
        const badgeH = chartTextSize(14) + 12;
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
        ctx.fillStyle = palette.cutoff;
        ctx.fill();

        ctx.fillStyle = palette.surface;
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

const MAX_EXACT_BINOMIAL = Math.max(...EXACT_BINOMIAL_POINTS.map((pt) => pt.y));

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

function buildLiveChartPayload(
  input: LiveChartUpdateInput,
  staticCurve: PointXY[],
  palette: LiveChartPalette
) {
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
    barColors.push(included ? palette.binomialFill : palette.excludedFill);
    barBorders.push(included ? palette.binomial : palette.excluded);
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

  // Sin rondas, la curva Normal queda tenue: es el telón de fondo de "Esperando…".
  const isEmpty = empirical.totalRounds === 0;

  return {
    barPoints,
    barColors,
    barBorders,
    shadePoints,
    curvePoints: staticCurve,
    curveColor: isEmpty ? palette.normalFaint : palette.normal,
    areaColor: isEmpty ? palette.normalAreaFaint : palette.normalArea,
    yMax,
  };
}

export interface LiveChartMotion {
  /** Transición suave de las barras (llegada de datos). false = cambio directo. */
  animate: boolean;
  /** Valores de caras cuyas barras laten (rondas recién llegadas, fuera de un lote). */
  pulseX?: number[];
}

export interface LiveChartController {
  update: (input: LiveChartUpdateInput, motion?: LiveChartMotion) => void;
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
    pulses: [],
  };

  const palette = readLiveChartPalette();
  const payload = buildLiveChartPayload(initialInput, staticCurve, palette);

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
    borderColor: 'rgba(0, 0, 0, 0)',
    borderWidth: 0,
    backgroundColor: payload.areaColor,
    fill: 'origin',
    pointRadius: 0,
    pointHoverRadius: 0,
    tension: 0.2,
    order: 5, // detrás de las barras, como en "/": las barras del salón quedan opacas
  };

  const curveDataset: ChartDataset<'line', PointXY[]> = {
    type: 'line',
    label: `Normal teórica N(${MU_TEXT}, ${SIGMA_TEXT})`,
    data: payload.curvePoints,
    borderColor: payload.curveColor,
    borderWidth: 2.6,
    pointRadius: 0,
    pointHoverRadius: 0,
    fill: false,
    tension: 0.2,
    order: 2,
  };

  const exactPointsDataset: ChartDataset<'line', PointXY[]> = {
    type: 'line',
    label: `Binomial exacta B(${FIXED_N}, ${FIXED_P})`,
    data: EXACT_BINOMIAL_POINTS,
    hidden: !initialInput.showExactPoints,
    showLine: false,
    pointRadius: 4.5,
    pointHoverRadius: 6.5,
    // Anillos huecos: se distinguen de las barras por forma, no por color.
    pointBackgroundColor: palette.panel,
    pointBorderColor: palette.ink,
    pointBorderWidth: 2,
    order: 1,
  };

  const monoFont = getFontStack('mono');
  const sansFont = getFontStack('sans');

  const chart = new Chart(canvas, {
    type: 'bar',
    data: {
      datasets: [barDataset, shadeDataset, curveDataset, exactPointsDataset],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      // La carga inicial no anima; cada llegada de datos fija su duración en update().
      animation: {
        duration: 0,
        easing: 'easeOutQuart',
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
          backgroundColor: palette.panelRaised,
          borderColor: palette.axis,
          borderWidth: 1,
          titleColor: palette.ink,
          bodyColor: palette.ink,
          titleFont: {
            family: monoFont,
            size: 16,
            weight: 'bold',
          },
          bodyFont: {
            family: monoFont,
            size: 16,
          },
          padding: 10,
          cornerRadius: 8,
          callbacks: {
            title: (items) => {
              const first = items[0];
              return first ? `${first.parsed.x} Caras de ${FIXED_N}` : '';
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
          // Marcas en todos los enteros 0…n (con min/max fraccionarios Chart.js omitía 0 y n).
          afterBuildTicks(axis) {
            axis.ticks = Array.from({ length: FIXED_N + 1 }, (_, value) => ({ value }));
          },
          max: VIEW_MAX,
          grid: {
            color: palette.grid,
          },
          border: {
            color: palette.axis,
          },
          ticks: {
            color: palette.tick,
            stepSize: 1,
            maxRotation: 0,
            autoSkip: false,
            autoSkipPadding: 6,
            font: {
              family: monoFont,
              size: chartTextSize(14),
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
            text: `Número de Caras por ronda (x = 0 … ${FIXED_N})`,
            color: palette.title,
            font: {
              family: sansFont,
              size: chartTextSize(16),
              weight: 600,
            },
          },
        },
        y: {
          type: 'linear',
          min: 0,
          max: payload.yMax,
          grid: {
            color: palette.grid,
          },
          border: {
            color: palette.axis,
          },
          ticks: {
            color: palette.tick,
            maxTicksLimit: 6,
            font: {
              family: monoFont,
              size: chartTextSize(14),
            },
            callback(value) {
              const num = typeof value === 'number' ? value : Number(value);
              return num.toFixed(2);
            },
          },
          title: {
            display: true,
            text: 'Frecuencia relativa / Densidad',
            color: palette.title,
            font: {
              family: sansFont,
              size: chartTextSize(16),
              weight: 600,
            },
          },
        },
      },
    },
    plugins: [createPulsePlugin(pluginState, palette), createLiveCutoffPlugin(pluginState, palette)],
  });

  return {
    update(input: LiveChartUpdateInput, motion: LiveChartMotion = { animate: false }): void {
      pluginState.interval = input.theoretical.activeInterval;
      pluginState.useCC = input.useCC;
      pluginState.frequencies = input.empirical.frequencies;

      const next = buildLiveChartPayload(input, staticCurve, palette);

      const dsBar = chart.data.datasets[0] as ChartDataset<'bar', PointXY[]>;
      dsBar.data = next.barPoints;
      dsBar.backgroundColor = next.barColors;
      dsBar.borderColor = next.barBorders;

      const dsShade = chart.data.datasets[1] as ChartDataset<'line', PointXY[]>;
      dsShade.data = next.shadePoints;
      dsShade.backgroundColor = next.areaColor;

      const dsCurve = chart.data.datasets[2] as ChartDataset<'line', PointXY[]>;
      dsCurve.borderColor = next.curveColor;

      const dsExact = chart.data.datasets[3] as ChartDataset<'line', PointXY[]>;
      dsExact.hidden = !input.showExactPoints;

      if (chart.options.scales?.y) {
        chart.options.scales.y.max = next.yMax;
      }

      if (!motion.animate) {
        // Cambio directo (controles, movimiento reducido): un pulso a medias no debe quedarse congelado.
        pluginState.pulses = [];
        chart.update('none');
        return;
      }

      const now = performance.now();
      const pulses = motion.pulseX ?? [];
      pluginState.pulses = pulses.map((x) => ({ x, start: now }));
      // Una sola animación de Chart.js cubre la transición y el pulso (un único bucle de dibujo).
      if (chart.options.animation) {
        chart.options.animation.duration = pulses.length > 0 ? Math.max(BAR_TRANSITION_MS, PULSE_MS) : BAR_TRANSITION_MS;
      }
      chart.update();
    },
    destroy(): void {
      chart.destroy();
    },
  };
}
