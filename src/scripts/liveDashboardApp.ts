import gsap from 'gsap';
import QRCode from 'qrcode';
import { withBase } from '../utils/paths';
import {
  computeEmpiricalStats,
  evaluateComparison,
  type ComparisonResult,
  type ProbabilityType,
  type RoundRecord,
} from '../utils/stats';
import {
  addSimulatedRounds,
  clearLocalRounds,
  exportRoundsToCSV,
  subscribeToRounds,
} from '../services/roundsService';
import { createLiveChart, type LiveChartController } from './liveChart';
import { waitForChartFonts } from '../utils/fonts';

const FIXED_N = 20;
const FIXED_P = 0.5;

function getRequiredElement<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`Missing required element #${id}`);
  }
  return el as T;
}

function formatDiscreteShort(k: number, type: ProbabilityType): string {
  switch (type) {
    case 'eq':
      return `P(X = ${k})`;
    case 'lte':
      return `P(X ≤ ${k})`;
    case 'lt':
      return `P(X < ${k})`;
    case 'gte':
      return `P(X ≥ ${k})`;
    case 'gt':
      return `P(X > ${k})`;
  }
}

function formatClockTime(timestamp: number): string {
  const d = new Date(timestamp);
  return d.toLocaleTimeString('es-CO', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

async function renderQrToCanvas(
  canvas: HTMLCanvasElement,
  url: string,
  width: number
): Promise<void> {
  await QRCode.toCanvas(canvas, url, {
    width,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
  });
}

export function initLiveDashboardApp(): void {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let currentRounds: RoundRecord[] = [];
  let previousTotalRounds: number | null = null;
  let lastTopRoundId: string | null = null;

  let activeK = 12;
  let activeType: ProbabilityType = 'lte';
  let useCC = true;
  let showExactPoints = false;
  let isModalOpen = false;

  const btnOpenQrModal = getRequiredElement<HTMLButtonElement>('btn-open-qr-modal');
  const btnSimulate50 = getRequiredElement<HTMLButtonElement>('btn-simulate-50');
  const btnSimulateLabel = getRequiredElement<HTMLElement>('btn-simulate-label');
  const btnExportCsv = getRequiredElement<HTMLButtonElement>('btn-export-csv');
  const btnResetRounds = getRequiredElement<HTMLButtonElement>('btn-reset-rounds');

  const kpiRoundsCard = getRequiredElement<HTMLElement>('kpi-rounds-card');
  const kpiTotalRounds = getRequiredElement<HTMLElement>('kpi-total-rounds');
  const kpiTotalFlips = getRequiredElement<HTMLElement>('kpi-total-flips');
  const kpiEmpMean = getRequiredElement<HTMLElement>('kpi-emp-mean');
  const kpiMeanDiff = getRequiredElement<HTMLElement>('kpi-mean-diff');
  const kpiEmpStd = getRequiredElement<HTMLElement>('kpi-emp-std');
  const kpiStdDiff = getRequiredElement<HTMLElement>('kpi-std-diff');

  const liveDiscreteExpr = getRequiredElement<HTMLElement>('live-discrete-expr');
  const liveNormalExpr = getRequiredElement<HTMLElement>('live-normal-expr');
  const toggleExactPoints = getRequiredElement<HTMLButtonElement>('toggle-exact-points');
  const toggleExactThumb = getRequiredElement<HTMLElement>('toggle-exact-thumb');
  const chartCanvas = getRequiredElement<HTMLCanvasElement>('live-collective-canvas');
  const emptyChartOverlay = getRequiredElement<HTMLElement>('empty-chart-overlay');

  const qrSideCard = getRequiredElement<HTMLElement>('qr-side-card');
  const qrShortUrl = getRequiredElement<HTMLElement>('qr-short-url');
  const qrCanvasEmpty = getRequiredElement<HTMLCanvasElement>('qr-canvas-empty');
  const qrCanvasSide = getRequiredElement<HTMLCanvasElement>('qr-canvas-side');
  const qrCanvasModal = getRequiredElement<HTMLCanvasElement>('qr-canvas-modal');

  const liveSliderK = getRequiredElement<HTMLInputElement>('live-slider-k');
  const liveBadgeK = getRequiredElement<HTMLElement>('live-badge-k');
  const typeButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[data-live-prob-type]')
  );
  const liveToggleCC = getRequiredElement<HTMLButtonElement>('live-toggle-cc');
  const liveToggleCCThumb = getRequiredElement<HTMLElement>('live-toggle-cc-thumb');
  const liveBadgeCC = getRequiredElement<HTMLElement>('live-badge-cc');

  const valEmpPct = getRequiredElement<HTMLElement>('live-emp-pct');
  const valEmpFrac = getRequiredElement<HTMLElement>('live-emp-frac');
  const valBinomPct = getRequiredElement<HTMLElement>('live-binom-pct');
  const rowLiveCC = getRequiredElement<HTMLElement>('row-live-cc');
  const rowLiveNoCC = getRequiredElement<HTMLElement>('row-live-nocc');
  const valLiveCCPct = getRequiredElement<HTMLElement>('live-cc-pct');
  const valLiveCCMeta = getRequiredElement<HTMLElement>('live-cc-meta');
  const errLiveCC = getRequiredElement<HTMLElement>('live-cc-err');
  const valLiveNoCCPct = getRequiredElement<HTMLElement>('live-nocc-pct');
  const errLiveNoCC = getRequiredElement<HTMLElement>('live-nocc-err');

  const recentFeedList = getRequiredElement<HTMLElement>('recent-rounds-feed');

  const qrModal = getRequiredElement<HTMLElement>('qr-modal');
  const qrModalBackdrop = getRequiredElement<HTMLElement>('qr-modal-backdrop');
  const qrModalDialog = getRequiredElement<HTMLElement>('qr-modal-dialog');
  const qrFullUrl = getRequiredElement<HTMLElement>('qr-full-url');
  const btnCloseQrModal = getRequiredElement<HTMLButtonElement>('btn-close-qr-modal');

  let chartController: LiveChartController | null = null;
  // El canvas no se redibuja al llegar la fuente: se crea la gráfica cuando ya está cargada.
  let chartFontsReady = false;
  let pendingChartInput: Parameters<typeof createLiveChart>[1] | null = null;

  void waitForChartFonts().then(() => {
    chartFontsReady = true;
    if (!chartController && pendingChartInput) {
      chartController = createLiveChart(chartCanvas, pendingChartInput);
      pendingChartInput = null;
    }
  });

  const launchUrl = new URL(withBase('/lanzar'), window.location.origin).href;
  const readableShortUrl = `${window.location.host}${withBase('/lanzar')}`;
  qrShortUrl.textContent = readableShortUrl;
  qrFullUrl.textContent = launchUrl;

  void Promise.all([
    renderQrToCanvas(qrCanvasEmpty, launchUrl, 148),
    renderQrToCanvas(qrCanvasSide, launchUrl, 96),
    renderQrToCanvas(qrCanvasModal, launchUrl, 320),
  ]);

  function openQrModal(): void {
    if (isModalOpen) {
      return;
    }
    isModalOpen = true;
    qrModal.classList.remove('hidden');
    qrModal.classList.add('flex');

    if (!prefersReducedMotion) {
      gsap.fromTo(
        qrModalBackdrop,
        { autoAlpha: 0 },
        { autoAlpha: 1, duration: 0.22, ease: 'power2.out', overwrite: 'auto' }
      );
      gsap.fromTo(
        qrModalDialog,
        { autoAlpha: 0, scale: 0.92, y: 12 },
        {
          autoAlpha: 1,
          scale: 1,
          y: 0,
          duration: 0.28,
          ease: 'back.out(1.5)',
          overwrite: 'auto',
          clearProps: 'transform',
        }
      );
    } else {
      gsap.set([qrModalBackdrop, qrModalDialog], { autoAlpha: 1 });
    }
  }

  function closeQrModal(): void {
    if (!isModalOpen) {
      return;
    }
    isModalOpen = false;

    if (!prefersReducedMotion) {
      gsap.to(qrModalBackdrop, {
        autoAlpha: 0,
        duration: 0.18,
        ease: 'power2.in',
        overwrite: 'auto',
      });
      gsap.to(qrModalDialog, {
        autoAlpha: 0,
        scale: 0.95,
        y: 8,
        duration: 0.18,
        ease: 'power2.in',
        overwrite: 'auto',
        onComplete: () => {
          if (!isModalOpen) {
            qrModal.classList.add('hidden');
            qrModal.classList.remove('flex');
          }
        },
      });
    } else {
      qrModal.classList.add('hidden');
      qrModal.classList.remove('flex');
    }
  }

  function buildCCMetaLabel(withCCResult: ComparisonResult): string {
    const { activeInterval, zScores } = withCCResult;
    if (
      activeType === 'eq' &&
      zScores.z1 !== null &&
      zScores.z2 !== null
    ) {
      return `${activeInterval.label} · Z₁=${zScores.z1.toFixed(2)}, Z₂=${zScores.z2.toFixed(2)}`;
    }

    const singleZ = zScores.z1 ?? zScores.z2 ?? 0;
    return `${activeInterval.label} · Z = ${singleZ.toFixed(2)}`;
  }

  function syncControlsState(): void {
    liveSliderK.value = String(activeK);
    liveBadgeK.textContent = String(activeK);

    for (const btn of typeButtons) {
      const t = btn.dataset.liveProbType as ProbabilityType | undefined;
      const selected = t === activeType;
      btn.setAttribute('aria-pressed', String(selected));
      btn.classList.toggle('bg-primary', selected);
      btn.classList.toggle('text-white', selected);
      btn.classList.toggle('shadow-xs', selected);
      btn.classList.toggle('text-slate-700', !selected);
      btn.classList.toggle('hover:bg-slate-200/70', !selected);
    }

    liveToggleCC.setAttribute('aria-checked', String(useCC));
    liveToggleCC.classList.toggle('bg-primary', useCC);
    liveToggleCC.classList.toggle('bg-slate-300', !useCC);
    liveToggleCCThumb.classList.toggle('translate-x-4.5', useCC);
    liveToggleCCThumb.classList.toggle('translate-x-0.5', !useCC);
    liveBadgeCC.textContent = useCC ? 'ACTIVA' : 'INACTIVA';
    liveBadgeCC.className = useCC
      ? 'rounded-md bg-primary/12 px-1.5 py-0.5 font-mono text-[10px] font-bold text-primary'
      : 'rounded-md bg-alert/12 px-1.5 py-0.5 font-mono text-[10px] font-bold text-alert';

    toggleExactPoints.setAttribute('aria-checked', String(showExactPoints));
    toggleExactPoints.classList.toggle('bg-valid', showExactPoints);
    toggleExactPoints.classList.toggle('bg-slate-300', !showExactPoints);
    toggleExactThumb.classList.toggle('translate-x-4.5', showExactPoints);
    toggleExactThumb.classList.toggle('translate-x-0.5', !showExactPoints);
  }

  function renderRecentFeed(rounds: RoundRecord[], shouldAnimateTop: boolean): void {
    recentFeedList.innerHTML = '';

    if (rounds.length === 0) {
      const emptyLi = document.createElement('li');
      emptyLi.className =
        'rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3 py-3 text-center text-xs font-medium text-slate-500';
      emptyLi.textContent = 'Aún no se han recibido rondas.';
      recentFeedList.appendChild(emptyLi);
      lastTopRoundId = null;
      return;
    }

    const sortedDesc = [...rounds]
      .map((r, index) => ({ round: r, orderNumber: index + 1 }))
      .sort((a, b) => b.round.createdAt - a.round.createdAt)
      .slice(0, 4);

    const newestId = sortedDesc[0]?.round.id ?? null;
    const isNewTopItem = shouldAnimateTop && newestId !== null && newestId !== lastTopRoundId;
    lastTopRoundId = newestId;

    sortedDesc.forEach(({ round, orderNumber }, idx) => {
      const li = document.createElement('li');
      li.className =
        'flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/90 px-3 py-2';

      const left = document.createElement('div');
      left.className = 'flex items-center gap-2';

      const numBadge = document.createElement('span');
      numBadge.className =
        'rounded-md bg-slate-200 px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-700';
      numBadge.textContent = `#${orderNumber}`;

      const countsText = document.createElement('span');
      countsText.className = 'font-mono text-xs font-bold text-ink';
      countsText.textContent = `${round.caras} Caras · ${round.sellos} Sellos`;

      left.append(numBadge, countsText);

      const timeSpan = document.createElement('span');
      timeSpan.className = 'font-mono text-[11px] text-slate-500';
      timeSpan.textContent = formatClockTime(round.createdAt);

      li.append(left, timeSpan);
      recentFeedList.appendChild(li);

      if (idx === 0 && isNewTopItem && !prefersReducedMotion) {
        gsap.fromTo(
          li,
          { y: -12, autoAlpha: 0, backgroundColor: 'rgba(79, 70, 229, 0.14)' },
          {
            y: 0,
            autoAlpha: 1,
            backgroundColor: 'rgba(248, 250, 252, 0.9)',
            duration: 0.38,
            ease: 'power2.out',
            clearProps: 'transform,opacity,visibility,backgroundColor',
          }
        );
      }
    });
  }

  function renderAll(animateDataArrival = false): void {
    syncControlsState();

    const empirical = computeEmpiricalStats(currentRounds, activeK, activeType);
    const activeTheoretical = evaluateComparison({
      n: FIXED_N,
      p: FIXED_P,
      k: activeK,
      type: activeType,
      useCC,
    });
    const ccTheoretical = useCC
      ? activeTheoretical
      : evaluateComparison({
          n: FIXED_N,
          p: FIXED_P,
          k: activeK,
          type: activeType,
          useCC: true,
        });

    const hasRounds = empirical.totalRounds > 0;
    btnExportCsv.disabled = !hasRounds;

    emptyChartOverlay.classList.toggle('hidden', hasRounds);
    emptyChartOverlay.classList.toggle('flex', !hasRounds);

    kpiTotalRounds.textContent = empirical.totalRounds.toLocaleString('es-CO');
    kpiTotalFlips.textContent = empirical.totalFlips.toLocaleString('es-CO');

    if (empirical.totalRounds === 0) {
      kpiEmpMean.textContent = '—';
      kpiMeanDiff.textContent = 'Esperando datos';
      kpiMeanDiff.className = 'font-mono text-xs font-semibold text-slate-400';
    } else {
      kpiEmpMean.textContent = empirical.empiricalMean.toFixed(2);
      const diffMean = empirical.empiricalMean - activeTheoretical.mu;
      const sign = diffMean >= 0 ? '+' : '';
      kpiMeanDiff.textContent = `Δ = ${sign}${diffMean.toFixed(2)}`;
      kpiMeanDiff.className =
        Math.abs(diffMean) <= 0.6
          ? 'font-mono text-xs font-bold text-emerald-700'
          : 'font-mono text-xs font-bold text-amber-700';
    }

    if (empirical.totalRounds <= 1) {
      kpiEmpStd.textContent = '—';
      kpiStdDiff.textContent =
        empirical.totalRounds === 1 ? 'Requiere N ≥ 2' : 'Esperando datos';
      kpiStdDiff.className = 'font-mono text-xs font-semibold text-slate-400';
    } else {
      kpiEmpStd.textContent = empirical.empiricalStdDev.toFixed(2);
      const diffStd = empirical.empiricalStdDev - activeTheoretical.sigma;
      const sign = diffStd >= 0 ? '+' : '';
      kpiStdDiff.textContent = `Δ = ${sign}${diffStd.toFixed(2)}`;
      kpiStdDiff.className =
        Math.abs(diffStd) <= 0.45
          ? 'font-mono text-xs font-bold text-emerald-700'
          : 'font-mono text-xs font-bold text-amber-700';
    }

    if (
      animateDataArrival &&
      previousTotalRounds !== null &&
      empirical.totalRounds > previousTotalRounds &&
      !prefersReducedMotion
    ) {
      gsap.fromTo(
        kpiRoundsCard,
        { scale: 0.975, borderColor: '#4F46E5' },
        {
          scale: 1,
          borderColor: '#E2E8F0',
          duration: 0.36,
          ease: 'back.out(1.6)',
          overwrite: 'auto',
          clearProps: 'transform,borderColor',
        }
      );
    }

    const roundsIncreased =
      previousTotalRounds !== null && empirical.totalRounds > previousTotalRounds;
    previousTotalRounds = empirical.totalRounds;

    liveDiscreteExpr.textContent = formatDiscreteShort(activeK, activeType);
    liveNormalExpr.textContent = activeTheoretical.activeInterval.label;

    if (!hasRounds) {
      valEmpPct.textContent = '—';
      valEmpFrac.textContent = '0 / 0 rondas';
    } else {
      valEmpPct.textContent = `${(empirical.empiricalProbability * 100).toFixed(2)}%`;
      valEmpFrac.textContent = `${empirical.matchingRounds} / ${empirical.totalRounds} rondas`;
    }

    valBinomPct.textContent = `${(activeTheoretical.exact * 100).toFixed(2)}%`;

    valLiveCCPct.textContent = `${(activeTheoretical.normalWithCC * 100).toFixed(2)}%`;
    valLiveCCMeta.textContent = buildCCMetaLabel(ccTheoretical);

    valLiveNoCCPct.textContent = `${(activeTheoretical.normalWithoutCC * 100).toFixed(2)}%`;

    if (hasRounds) {
      const empErrCC = Math.abs(activeTheoretical.normalWithCC - empirical.empiricalProbability);
      const empErrNoCC = Math.abs(
        activeTheoretical.normalWithoutCC - empirical.empiricalProbability
      );
      errLiveCC.textContent = `|Δ emp.|: ${(empErrCC * 100).toFixed(2)}%`;
      errLiveNoCC.textContent = `|Δ emp.|: ${(empErrNoCC * 100).toFixed(2)}%`;
    } else {
      errLiveCC.textContent = `|Δ exacta|: ${(activeTheoretical.errorWithCC * 100).toFixed(2)}%`;
      errLiveNoCC.textContent = `|Δ exacta|: ${(activeTheoretical.errorWithoutCC * 100).toFixed(2)}%`;
    }

    rowLiveCC.className = useCC
      ? 'rounded-xl border-2 border-primary bg-primary/6 px-3 py-2 transition-colors'
      : 'rounded-xl border border-slate-200 bg-slate-50/75 px-3 py-2 opacity-85 transition-colors';

    rowLiveNoCC.className = !useCC
      ? 'rounded-xl border-2 border-alert bg-alert/6 px-3 py-2 transition-colors'
      : 'rounded-xl border border-slate-200 bg-slate-50/75 px-3 py-2 opacity-85 transition-colors';

    renderRecentFeed(currentRounds, roundsIncreased);

    const chartInput = {
      k: activeK,
      type: activeType,
      useCC,
      showExactPoints,
      empirical,
      theoretical: activeTheoretical,
    };

    if (!chartController) {
      if (chartFontsReady) {
        chartController = createLiveChart(chartCanvas, chartInput);
      } else {
        pendingChartInput = chartInput;
      }
    } else {
      chartController.update(chartInput, animateDataArrival && !prefersReducedMotion);
    }
  }

  btnOpenQrModal.addEventListener('click', openQrModal);
  qrSideCard.addEventListener('click', openQrModal);
  emptyChartOverlay.addEventListener('click', openQrModal);
  btnCloseQrModal.addEventListener('click', closeQrModal);
  qrModalBackdrop.addEventListener('click', closeQrModal);

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isModalOpen) {
      closeQrModal();
    }
  });

  btnSimulate50.addEventListener('click', async () => {
    btnSimulate50.disabled = true;
    btnSimulateLabel.textContent = 'Generando...';
    await addSimulatedRounds(50);
    btnSimulateLabel.textContent = '+50 añadidas ✓';
    window.setTimeout(() => {
      btnSimulateLabel.textContent = '+50 rondas (Respaldo)';
      btnSimulate50.disabled = false;
    }, 1200);
  });

  btnExportCsv.addEventListener('click', () => {
    exportRoundsToCSV(currentRounds);
  });

  btnResetRounds.addEventListener('click', () => {
    const confirmed = window.confirm(
      '¿Deseas borrar todas las rondas locales y reiniciar el experimento en vivo?'
    );
    if (confirmed) {
      clearLocalRounds();
    }
  });

  liveSliderK.addEventListener('input', () => {
    activeK = Math.min(FIXED_N, Math.max(0, Number.parseInt(liveSliderK.value, 10)));
    renderAll(false);
  });

  for (const btn of typeButtons) {
    btn.addEventListener('click', () => {
      const nextType = btn.dataset.liveProbType as ProbabilityType | undefined;
      if (!nextType || nextType === activeType) {
        return;
      }
      activeType = nextType;
      renderAll(false);
    });
  }

  liveToggleCC.addEventListener('click', () => {
    useCC = !useCC;
    renderAll(false);
  });

  toggleExactPoints.addEventListener('click', () => {
    showExactPoints = !showExactPoints;
    renderAll(false);
  });

  subscribeToRounds((rounds) => {
    const isInitial = previousTotalRounds === null;
    currentRounds = rounds;
    renderAll(!isInitial);
  });

  if (!prefersReducedMotion) {
    const entranceEls = document.querySelectorAll<HTMLElement>('[data-live-entrance]');
    gsap.from(entranceEls, {
      y: 16,
      autoAlpha: 0,
      duration: 0.48,
      stagger: 0.06,
      ease: 'power2.out',
      clearProps: 'transform,opacity,visibility',
    });
  }
}
