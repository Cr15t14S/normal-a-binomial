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
  type SimulationParams,
} from '../utils/stats';
import { getFontStack } from '../utils/fonts';
import { tokenColor } from '../utils/tokens';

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

interface PointXY {
  x: number;
  y: number;
}

interface CutoffPluginState {
  interval: ActiveInterval;
  useCC: boolean;
}

/** Colores de la gráfica, leídos de los tokens CSS (src/styles/global.css). */
interface ChartPalette {
  binomial: string;
  binomialFill: string;
  excluded: string;
  excludedFill: string;
  normal: string;
  normalArea: string;
  cutoff: string;
  grid: string;
  axis: string;
  tick: string;
  title: string;
  ink: string;
  inkMuted: string;
  surface: string;
  panel: string;
  panelRaised: string;
}

function readChartPalette(): ChartPalette {
  return {
    binomial: tokenColor('--color-chart-binomial'),
    binomialFill: tokenColor('--color-chart-binomial', 0.88),
    excluded: tokenColor('--color-chart-excluded'),
    excludedFill: tokenColor('--color-chart-excluded', 0.55),
    normal: tokenColor('--color-chart-normal'),
    normalArea: tokenColor('--color-chart-normal-area'),
    cutoff: tokenColor('--color-chart-cutoff'),
    grid: tokenColor('--color-chart-grid'),
    axis: tokenColor('--color-line-strong'),
    tick: tokenColor('--color-ink-faint'),
    title: tokenColor('--color-ink-muted'),
    ink: tokenColor('--color-ink'),
    inkMuted: tokenColor('--color-ink-muted'),
    surface: tokenColor('--color-surface'),
    panel: tokenColor('--color-panel'),
    panelRaised: tokenColor('--color-panel-raised'),
  };
}

/** Ancho mínimo por barra antes de que la gráfica pida scroll horizontal. */
const MIN_BAR_PX = 12;
/** Reserva aproximada para el eje Y (marcas + título girado). */
const Y_AXIS_RESERVE_PX = 56;

/**
 * El canvas vive en `.plot-sizer` dentro de `.plot-scroller` (overflow-x auto).
 * Con pocas barras ocupa el 100 %; con muchas crece y aparece scroll solo en la gráfica.
 */
function applyPlotWidth(canvas: HTMLCanvasElement, barCount: number): void {
  const sizer = canvas.parentElement;
  if (!sizer) {
    return;
  }
  const required = Math.ceil(Y_AXIS_RESERVE_PX + barCount * MIN_BAR_PX);
  sizer.style.width = `max(100%, ${required}px)`;
}

/**
 * Eje Y fijo: al desplazar la gráfica, una copia de la franja del eje se queda
 * pegada a la izquierda para que las probabilidades sigan legibles.
 */
function createStickyAxisPlugin(canvas: HTMLCanvasElement, palette: ChartPalette): Plugin {
  const scroller = canvas.parentElement?.parentElement ?? null;
  const host = scroller?.parentElement ?? null;
  let overlay: HTMLCanvasElement | null = null;

  if (scroller && host) {
    overlay = document.createElement('canvas');
    overlay.className = 'plot-axis-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    host.appendChild(overlay);

    const syncScrolled = () => {
      host.dataset.scrolled = String(scroller.scrollLeft > 1);
    };
    scroller.addEventListener('scroll', syncScrolled, { passive: true });
    syncScrolled();
  }

  return {
    id: 'stickyYAxis',
    afterRender(chart) {
      if (!overlay || !scroller || !host || !chart.chartArea) {
        return;
      }
      const ratio = chart.currentDevicePixelRatio || window.devicePixelRatio || 1;
      const stripWidth = Math.ceil(chart.chartArea.left);
      const height = chart.height;

      overlay.style.width = `${stripWidth}px`;
      overlay.style.height = `${height}px`;
      overlay.width = Math.round(stripWidth * ratio);
      overlay.height = Math.round(height * ratio);

      const octx = overlay.getContext('2d');
      if (!octx) {
        return;
      }
      octx.fillStyle = palette.panel;
      octx.fillRect(0, 0, overlay.width, overlay.height);
      octx.drawImage(
        chart.canvas,
        0,
        0,
        overlay.width,
        overlay.height,
        0,
        0,
        overlay.width,
        overlay.height
      );
      host.dataset.scrolled = String(scroller.scrollLeft > 1);
    },
  };
}

function formatCutoffTag(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
}

function createCutoffPlugin(state: CutoffPluginState, palette: ChartPalette): Plugin {
  return {
    id: 'activeCutoffLines',
    afterDatasetsDraw(chart) {
      const { ctx, chartArea, scales } = chart;
      const xScale = scales.x;
      if (!xScale || !chartArea) {
        return;
      }

      const { lower, upper } = state.interval;
      const rawBounds: { value: number; side: 'single' | 'left' | 'right' }[] = [];

      if (lower !== null && upper !== null) {
        if (Math.abs(lower - upper) < 1e-9) {
          rawBounds.push({ value: lower, side: 'single' });
        } else {
          rawBounds.push({ value: lower, side: 'left' });
          rawBounds.push({ value: upper, side: 'right' });
        }
      } else if (lower !== null) {
        rawBounds.push({ value: lower, side: 'single' });
      } else if (upper !== null) {
        rawBounds.push({ value: upper, side: 'single' });
      }

      if (rawBounds.length === 0) {
        return;
      }

      ctx.save();

      for (const bound of rawBounds) {
        if (bound.value < xScale.min || bound.value > xScale.max) {
          continue;
        }

        const xPixel = xScale.getPixelForValue(bound.value);

        ctx.beginPath();
        // Con corrección: trazo largo; sin corrección: punteado fino (no solo color).
        ctx.setLineDash(state.useCC ? [6, 4] : [2, 4]);
        ctx.lineWidth = 2;
        ctx.strokeStyle = palette.cutoff;
        ctx.moveTo(xPixel, chartArea.top + 4);
        ctx.lineTo(xPixel, chartArea.bottom);
        ctx.stroke();
        ctx.setLineDash([]);

        const text = formatCutoffTag(bound.value);
        ctx.font = `600 12px ${getFontStack('mono')}`;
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

        drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 4);
        ctx.fillStyle = state.useCC ? palette.cutoff : palette.panelRaised;
        ctx.fill();
        if (!state.useCC) {
          ctx.lineWidth = 1;
          ctx.strokeStyle = palette.cutoff;
          ctx.stroke();
        }

        ctx.fillStyle = state.useCC ? palette.surface : palette.ink;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, badgeX + badgeW / 2, badgeY + badgeH / 2 + 0.5);
      }

      ctx.restore();
    },
  };
}

function computeVisibleDomain(
  n: number,
  k: number,
  mu: number,
  sigma: number
): { viewMin: number; viewMax: number; intMin: number; intMax: number } {
  if (n <= 35) {
    return {
      viewMin: -0.8,
      viewMax: n + 0.8,
      intMin: 0,
      intMax: n,
    };
  }

  const halfSpan = Math.max(Math.ceil(4.2 * sigma), 10);
  const intMin = Math.max(0, Math.min(Math.floor(mu - halfSpan), k - 3));
  const intMax = Math.min(n, Math.max(Math.ceil(mu + halfSpan), k + 3));

  return {
    viewMin: intMin - 0.8,
    viewMax: intMax + 0.8,
    intMin,
    intMax,
  };
}

function niceAxis(rawMax: number): { yMax: number; yStep: number } {
  const rough = rawMax / 5;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const yStep = [1, 2, 5, 10].map((f) => f * magnitude).find((s) => s >= rough) ?? 10 * magnitude;
  return { yMax: Math.ceil(rawMax / yStep - 1e-9) * yStep, yStep };
}

function decimalsFor(step: number): number {
  return Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
}

/** Ejes a 12px; en lienzos anchos (proyector) suben a 14px. */
function axisFontSize(width: number): number {
  return width >= 1000 ? 14 : 12;
}

function buildChartPayload(
  params: SimulationParams,
  result: ComparisonResult,
  palette: ChartPalette
) {
  const { n, p, k, type } = params;
  const { mu, sigma, activeInterval } = result;
  const { viewMin, viewMax, intMin, intMax } = computeVisibleDomain(n, k, mu, sigma);

  const barPoints: PointXY[] = [];
  const barColors: string[] = [];
  const barBorders: string[] = [];
  let maxBarHeight = 0;

  for (let x = intMin; x <= intMax; x++) {
    const prob = binomialPMF(n, p, x);
    if (prob > maxBarHeight) {
      maxBarHeight = prob;
    }

    const included = isOutcomeIncluded(x, k, type);
    barPoints.push({ x, y: prob });
    barColors.push(included ? palette.binomialFill : palette.excludedFill);
    barBorders.push(included ? palette.binomial : palette.excluded);
  }

  const curvePoints: PointXY[] = [];
  const step = 0.2;
  const startGrid = Math.ceil(viewMin / step) * step;
  const endGrid = Math.floor(viewMax / step) * step;

  curvePoints.push({ x: viewMin, y: normalPDF(viewMin, mu, sigma) });
  for (let raw = startGrid; raw <= endGrid + 1e-9; raw += step) {
    const x = Number(raw.toFixed(4));
    if (x > viewMin + 1e-6 && x < viewMax - 1e-6) {
      curvePoints.push({ x, y: normalPDF(x, mu, sigma) });
    }
  }
  curvePoints.push({ x: viewMax, y: normalPDF(viewMax, mu, sigma) });

  const shadePoints: PointXY[] = [];
  const shadeStart =
    activeInterval.lower !== null ? Math.max(viewMin, activeInterval.lower) : viewMin;
  const shadeEnd =
    activeInterval.upper !== null ? Math.min(viewMax, activeInterval.upper) : viewMax;

  if (shadeEnd > shadeStart + 1e-9) {
    shadePoints.push({ x: shadeStart, y: normalPDF(shadeStart, mu, sigma) });
    const innerFirst = Math.ceil(shadeStart / step) * step;
    for (let raw = innerFirst; raw < shadeEnd - 1e-6; raw += step) {
      const x = Number(raw.toFixed(4));
      if (x > shadeStart + 1e-6) {
        shadePoints.push({ x, y: normalPDF(x, mu, sigma) });
      }
    }
    shadePoints.push({ x: shadeEnd, y: normalPDF(shadeEnd, mu, sigma) });
  }

  const peakNormal = normalPDF(mu, mu, sigma);
  // Máximo redondeado a un paso "limpio" (1, 2 o 5 × 10^k): el último tick coincide con
  // el tope del eje y no aparece un tick suelto pegado al anterior (0.20 / 0.21).
  const { yMax, yStep } = niceAxis(Math.max(maxBarHeight, peakNormal, 0.02) * 1.12);

  return {
    viewMin,
    viewMax,
    yMax,
    yStep,
    barPoints,
    barColors,
    barBorders,
    curvePoints,
    shadePoints,
    barCount: barPoints.length,
  };
}

export interface SimulatorChartController {
  update: (params: SimulationParams, result: ComparisonResult) => void;
  destroy: () => void;
}

export function createSimulatorChart(
  canvas: HTMLCanvasElement,
  initialParams: SimulationParams,
  initialResult: ComparisonResult
): SimulatorChartController {
  const pluginState: CutoffPluginState = {
    interval: initialResult.activeInterval,
    useCC: initialParams.useCC,
  };

  const palette = readChartPalette();
  const payload = buildChartPayload(initialParams, initialResult, palette);
  applyPlotWidth(canvas, payload.barCount);

  const barDataset: ChartDataset<'bar', PointXY[]> = {
    type: 'bar',
    label: 'Binomial exacta',
    data: payload.barPoints,
    backgroundColor: payload.barColors,
    borderColor: payload.barBorders,
    borderWidth: 1,
    borderRadius: { topLeft: 2, topRight: 2, bottomLeft: 0, bottomRight: 0 },
    grouped: false,
    categoryPercentage: 1.0,
    barPercentage: 1.0,
    order: 3,
  };

  const shadeDataset: ChartDataset<'line', PointXY[]> = {
    type: 'line',
    label: 'Área Normal activa',
    data: payload.shadePoints,
    borderColor: 'rgba(0, 0, 0, 0)',
    borderWidth: 0,
    backgroundColor: palette.normalArea,
    fill: 'origin',
    pointRadius: 0,
    pointHoverRadius: 0,
    tension: 0.2,
    // Detrás de las barras: el marfil de la binomial no se tiñe de cian.
    order: 4,
  };

  const curveDataset: ChartDataset<'line', PointXY[]> = {
    type: 'line',
    label: 'Curva Normal N(μ, σ²)',
    data: payload.curvePoints,
    borderColor: palette.normal,
    borderWidth: 2.6,
    pointRadius: 0,
    pointHoverRadius: 0,
    fill: false,
    tension: 0.2,
    order: 1,
  };

  const monoFont = getFontStack('mono');
  let yDecimals = decimalsFor(payload.yStep);
  // Tamaño de los ejes según el ancho real del lienzo (se recalcula al redimensionar).
  let axisSize = axisFontSize(canvas.parentElement?.clientWidth ?? canvas.clientWidth);
  const sansFont = getFontStack('sans');

  const chart = new Chart(canvas, {
    type: 'bar',
    data: {
      datasets: [barDataset, shadeDataset, curveDataset],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      onResize: (_chart, size) => {
        axisSize = axisFontSize(size.width);
      },
      animation: false,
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
          filter: (item) => item.datasetIndex === 0,
          backgroundColor: palette.panelRaised,
          borderColor: palette.axis,
          borderWidth: 1,
          titleColor: palette.ink,
          bodyColor: palette.inkMuted,
          titleFont: {
            family: monoFont,
            size: 12,
            weight: 'bold',
          },
          bodyFont: {
            family: monoFont,
            size: 12,
          },
          padding: 10,
          cornerRadius: 4,
          callbacks: {
            title: (items) => {
              const first = items[0];
              return first ? `k = ${first.parsed.x}` : '';
            },
            label: (item) => {
              const val = item.parsed.y ?? 0;
              return `P(X = ${item.parsed.x}) = ${(val * 100).toFixed(2)}% (${val.toFixed(4)})`;
            },
          },
        },
      },
      scales: {
        x: {
          type: 'linear',
          offset: false,
          min: payload.viewMin,
          max: payload.viewMax,
          grid: {
            color: palette.grid,
          },
          border: {
            color: palette.axis,
          },
          ticks: {
            color: palette.tick,
            maxRotation: 0,
            autoSkip: true,
            autoSkipPadding: 14,
            font: () => ({ family: monoFont, size: axisSize }),
            callback(value) {
              const num = typeof value === 'number' ? value : Number(value);
              return Number.isInteger(num) ? String(num) : null;
            },
          },
          title: {
            display: true,
            text: 'Número de éxitos (x)',
            color: palette.title,
            font: () => ({ family: sansFont, size: axisSize, weight: 600 }),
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
            stepSize: payload.yStep,
            font: () => ({ family: monoFont, size: axisSize }),
            callback(value) {
              const num = typeof value === 'number' ? value : Number(value);
              return num.toFixed(yDecimals);
            },
          },
          title: {
            display: true,
            text: 'Probabilidad / Densidad',
            color: palette.title,
            font: () => ({ family: sansFont, size: axisSize, weight: 600 }),
          },
        },
      },
    },
    plugins: [createCutoffPlugin(pluginState, palette), createStickyAxisPlugin(canvas, palette)],
  });

  return {
    update(params: SimulationParams, result: ComparisonResult) {
      pluginState.interval = result.activeInterval;
      pluginState.useCC = params.useCC;

      const next = buildChartPayload(params, result, palette);
      applyPlotWidth(canvas, next.barCount);

      const dsBar = chart.data.datasets[0] as ChartDataset<'bar', PointXY[]>;
      dsBar.data = next.barPoints;
      dsBar.backgroundColor = next.barColors;
      dsBar.borderColor = next.barBorders;

      const dsShade = chart.data.datasets[1] as ChartDataset<'line', PointXY[]>;
      dsShade.data = next.shadePoints;

      const dsCurve = chart.data.datasets[2] as ChartDataset<'line', PointXY[]>;
      dsCurve.data = next.curvePoints;

      if (chart.options.scales?.x) {
        chart.options.scales.x.min = next.viewMin;
        chart.options.scales.x.max = next.viewMax;
      }

      if (chart.options.scales?.y) {
        chart.options.scales.y.max = next.yMax;
        if (chart.options.scales.y.ticks) {
          (chart.options.scales.y.ticks as { stepSize?: number }).stepSize = next.yStep;
        }
        yDecimals = decimalsFor(next.yStep);
      }

      chart.update('none');
    },
    destroy() {
      chart.destroy();
    },
  };
}
