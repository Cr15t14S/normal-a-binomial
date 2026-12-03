import gsap from 'gsap';
import { withBase } from '../utils/paths';
import { formatCount, formatSigned } from '../utils/format';
import { initAdminReset, initKpiPopovers, initQr, initTeacherMenu, initTeacherSession, showToast } from './liveOverlays';
import {
  computeEmpiricalStats,
  evaluateComparison,
  type ComparisonResult,
  type ProbabilityType,
  type RoundRecord,
} from '../utils/stats';
import {
  addSimulatedRounds,
  RoundsPermissionError,
  exportRoundsToCSV,
  subscribeToRounds,
} from '../services/roundsService';
import { SignInError, getTeacherEmail, signInTeacher, signOutTeacher } from '../services/authService';
import { createLiveChart, type LiveChartController } from './liveChart';
import { waitForChartFonts } from '../utils/fonts';
import { P_SUCCESS, ROUND_SIZE } from '../config/round';
import {
  createCounter,
  createEmptyState,
  createRoundsAnnouncer,
  createRoundsStrip,
  flashIndicator,
  isReducedMotion,
} from './liveArrivals';

const FIXED_N = ROUND_SIZE;
const FIXED_P = P_SUCCESS;

// Estilo en en-vivo.astro (.kpi-diff); el Δ se lee por su texto, sin color de semáforo.
const KPI_DIFF_IDLE_CLASS = 'kpi-diff kpi-diff-idle';
const KPI_DIFF_ACTIVE_CLASS = 'kpi-diff font-mono';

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

/** Datos de una llegada de rondas ya agrupada por el throttle. */
interface Arrival {
  added: RoundRecord[];
  /** ≥ BATCH_MIN rondas a la vez ("Simular 50"): una sola transición, sin pulsos ni cascada. */
  batch: boolean;
  removed: boolean;
}

/** Máximo 4 actualizaciones de la gráfica por segundo (throttle con disparo final). */
const FLUSH_INTERVAL_MS = 250;
const BATCH_MIN = 5;

const formatInt = formatCount;
const formatFixed2 = (v: number) => v.toFixed(2);

export function initLiveDashboardApp(): void {
  /** Rondas que se están mostrando (pueden ir hasta 250 ms por detrás de latestRounds). */
  let currentRounds: RoundRecord[] = [];
  let latestRounds: RoundRecord[] = [];
  let knownIds: Set<string> | null = null;
  let pendingAdded: RoundRecord[] = [];
  let pendingRemoved = false;
  let flushTimer: number | undefined;
  let lastFlush = -Infinity;

  let activeK = 12;
  let activeType: ProbabilityType = 'lte';
  let useCC = true;
  let showExactPoints = false;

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
  // El thumb se mueve por CSS ([aria-checked]); solo se comprueba que exista.
  getRequiredElement<HTMLElement>('toggle-exact-thumb');
  const chartCanvas = getRequiredElement<HTMLCanvasElement>('live-collective-canvas');
  const emptyChartOverlay = getRequiredElement<HTMLElement>('empty-chart-overlay');

  const liveMain = document.querySelector<HTMLElement>('main.live');
  const teacherMenuBtn = getRequiredElement<HTMLButtonElement>('btn-teacher-menu');

  const liveSliderK = getRequiredElement<HTMLInputElement>('live-slider-k');
  const liveBadgeK = getRequiredElement<HTMLElement>('live-badge-k');
  const typeButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[data-live-prob-type]')
  );
  const liveToggleCC = getRequiredElement<HTMLButtonElement>('live-toggle-cc');
  getRequiredElement<HTMLElement>('live-toggle-cc-thumb');
  const liveBadgeCC = getRequiredElement<HTMLElement>('live-badge-cc');

  const valEmpPct = getRequiredElement<HTMLElement>('live-emp-pct');
  const valEmpFrac = getRequiredElement<HTMLElement>('live-emp-frac');
  const valEmpDelta = getRequiredElement<HTMLElement>('live-emp-delta');
  const valBinomPct = getRequiredElement<HTMLElement>('live-binom-pct');
  const rowLiveCC = getRequiredElement<HTMLElement>('row-live-cc');
  const rowLiveNoCC = getRequiredElement<HTMLElement>('row-live-nocc');
  const valLiveCCPct = getRequiredElement<HTMLElement>('live-cc-pct');
  const valLiveCCMeta = getRequiredElement<HTMLElement>('live-cc-meta');
  const errLiveCC = getRequiredElement<HTMLElement>('live-cc-err');
  const valLiveNoCCPct = getRequiredElement<HTMLElement>('live-nocc-pct');
  const errLiveNoCC = getRequiredElement<HTMLElement>('live-nocc-err');

  const recentFeedList = getRequiredElement<HTMLElement>('recent-rounds-feed');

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

  // El QR codifica la URL de lanzamiento sobre el origen actual (respeta el base de Astro).
  const launchUrl = new URL(withBase('/lanzar'), window.location.origin).href;
  const inertTargets = liveMain ? [liveMain] : [];

  const qrDialog = initQr(launchUrl, inertTargets);
  initKpiPopovers();
  initTeacherMenu({
    launchUrl,
    isDialogOpen: () => qrDialog.isOpen() || adminDialog.isOpen(),
  });
  initTeacherSession();
  // Limpieza única: la contraseña local del docente ya no existe (no es una ronda).
  try {
    window.localStorage.removeItem('binomial_admin_lock');
  } catch {
    /* sin acceso a localStorage: nada que limpiar */
  }
  const adminDialog = initAdminReset({
    opener: btnResetRounds,
    fallbackFocus: teacherMenuBtn,
    inertTargets,
    getRoundCount: () => currentRounds.length,
  });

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

    // El aspecto de botones e interruptores sale de aria-pressed / aria-checked (CSS de en-vivo.astro).
    for (const btn of typeButtons) {
      const t = btn.dataset.liveProbType as ProbabilityType | undefined;
      btn.setAttribute('aria-pressed', String(t === activeType));
    }

    liveToggleCC.setAttribute('aria-checked', String(useCC));
    liveBadgeCC.textContent = useCC ? 'ACTIVA' : 'INACTIVA';
    liveBadgeCC.dataset.state = useCC ? 'on' : 'off';

    toggleExactPoints.setAttribute('aria-checked', String(showExactPoints));
  }

  /* ---- Llegada de rondas ---- */
  const strip = createRoundsStrip(recentFeedList);
  const announcer = createRoundsAnnouncer(getRequiredElement<HTMLElement>('rounds-live'));
  const emptyState = createEmptyState(emptyChartOverlay);
  const kpiCards = {
    rounds: kpiRoundsCard,
    flips: getRequiredElement<HTMLElement>('kpi-flips-card'),
    mean: getRequiredElement<HTMLElement>('kpi-mean-card'),
    std: getRequiredElement<HTMLElement>('kpi-std-card'),
  };
  const counters = {
    rounds: createCounter(kpiTotalRounds, formatInt, true),
    flips: createCounter(kpiTotalFlips, formatInt, true),
    mean: createCounter(kpiEmpMean, formatFixed2),
    std: createCounter(kpiEmpStd, formatFixed2),
  };

  function renderAll(arrival: Arrival | null = null): void {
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
    const animate = arrival !== null;
    btnExportCsv.disabled = !hasRounds;

    // Estado vacío: curva tenue + "Esperando la primera ronda…"; se desvanece con la primera.
    emptyState.set(!hasRounds, animate);

    // Indicadores: cuentan hasta el valor nuevo y destellan si cambiaron. Sin datos, "—".
    const changed = {
      rounds: counters.rounds.set(hasRounds ? empirical.totalRounds : null, animate),
      flips: counters.flips.set(hasRounds ? empirical.totalFlips : null, animate),
      mean: counters.mean.set(hasRounds ? empirical.empiricalMean : null, animate),
      std: counters.std.set(empirical.totalRounds > 1 ? empirical.empiricalStdDev : null, animate),
    };
    if (animate) {
      for (const key of Object.keys(changed) as (keyof typeof changed)[]) {
        if (changed[key]) {
          flashIndicator(kpiCards[key]);
        }
      }
    }

    if (!hasRounds) {
      kpiMeanDiff.textContent = 'Esperando datos';
      kpiMeanDiff.className = KPI_DIFF_IDLE_CLASS;
    } else {
      kpiMeanDiff.textContent = `Δ ${formatSigned(empirical.empiricalMean - activeTheoretical.mu)}`;
      kpiMeanDiff.className = KPI_DIFF_ACTIVE_CLASS;
    }

    if (empirical.totalRounds <= 1) {
      kpiStdDiff.textContent = empirical.totalRounds === 1 ? 'Requiere N ≥ 2' : 'Esperando datos';
      kpiStdDiff.className = KPI_DIFF_IDLE_CLASS;
    } else {
      kpiStdDiff.textContent = `Δ ${formatSigned(empirical.empiricalStdDev - activeTheoretical.sigma)}`;
      kpiStdDiff.className = KPI_DIFF_ACTIVE_CLASS;
    }

    liveDiscreteExpr.textContent = formatDiscreteShort(activeK, activeType);
    liveNormalExpr.textContent = activeTheoretical.activeInterval.label;

    // La comparación principal de la página: empírica del salón frente a la Binomial exacta.
    if (!hasRounds) {
      valEmpPct.textContent = '—';
      valEmpFrac.textContent = '0 / 0 rondas';
      valEmpDelta.textContent = 'vs. Binomial exacta';
    } else {
      valEmpPct.textContent = `${(empirical.empiricalProbability * 100).toFixed(2)}%`;
      valEmpFrac.textContent = `${formatCount(empirical.matchingRounds)} / ${formatCount(empirical.totalRounds)} rondas`;
      const gap = (empirical.empiricalProbability - activeTheoretical.exact) * 100;
      valEmpDelta.textContent = `${formatSigned(gap)} pts vs. exacta`;
    }

    valBinomPct.textContent = `${(activeTheoretical.exact * 100).toFixed(2)}%`;

    valLiveCCPct.textContent = `${(activeTheoretical.normalWithCC * 100).toFixed(2)}%`;
    valLiveCCMeta.textContent = buildCCMetaLabel(ccTheoretical);

    valLiveNoCCPct.textContent = `${(activeTheoretical.normalWithoutCC * 100).toFixed(2)}%`;

    // Cada error mantiene un solo significado: aproximación Normal frente a la Binomial exacta.
    // (La diferencia con el salón va bajo la empírica, en #live-emp-delta.)
    errLiveCC.textContent = `|Δ exacta| ${(activeTheoretical.errorWithCC * 100).toFixed(2)}%`;
    errLiveNoCC.textContent = `|Δ exacta| ${(activeTheoretical.errorWithoutCC * 100).toFixed(2)}%`;

    rowLiveCC.dataset.active = String(useCC);
    rowLiveNoCC.dataset.active = String(!useCC);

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
      // Llegada de datos: transición suave de barras; fuera de un lote, late la barra de cada ronda nueva.
      const reduce = isReducedMotion();
      const pulseX =
        arrival && !arrival.batch && !reduce ? [...new Set(arrival.added.map((r) => r.caras))] : [];
      chartController.update(chartInput, { animate: animate && !reduce, pulseX });
    }
  }

  const SIMULATE_LABEL = 'Simular 50 rondas (demo)';
  btnSimulate50.addEventListener('click', async () => {
    btnSimulate50.disabled = true;
    btnSimulateLabel.textContent = 'Generando…';
    try {
      if (!getTeacherEmail()) {
        btnSimulateLabel.textContent = 'Abriendo Google…';
        try {
          await signInTeacher();
        } catch (error) {
          showToast(
            error instanceof SignInError && error.code === 'popup-blocked'
              ? 'El navegador bloqueó la ventana de Google'
              : 'No se inició sesión: no se simularon rondas'
          );
          return;
        }
        btnSimulateLabel.textContent = 'Generando…';
      }
      await addSimulatedRounds(50);
      showToast('50 rondas simuladas añadidas');
    } catch (error) {
      if (error instanceof RoundsPermissionError && error.reason === 'denied') {
        showToast('Solo la cuenta del docente puede simular rondas');
        void signOutTeacher().catch(() => {});
      } else if (error instanceof RoundsPermissionError) {
        showToast('Inicia sesión con Google para simular rondas');
      } else {
        showToast('No se pudieron añadir las rondas');
      }
    } finally {
      btnSimulateLabel.textContent = SIMULATE_LABEL;
      btnSimulate50.disabled = false;
    }
  });

  btnExportCsv.addEventListener('click', () => {
    exportRoundsToCSV(currentRounds);
  });

  // btnResetRounds abre el diálogo de reinicio con Google (initAdminReset en liveOverlays.ts).

  liveSliderK.addEventListener('input', () => {
    activeK = Math.min(FIXED_N, Math.max(0, Number.parseInt(liveSliderK.value, 10)));
    renderAll(null);
  });

  for (const btn of typeButtons) {
    btn.addEventListener('click', () => {
      const nextType = btn.dataset.liveProbType as ProbabilityType | undefined;
      if (!nextType || nextType === activeType) {
        return;
      }
      activeType = nextType;
      renderAll(null);
    });
  }

  liveToggleCC.addEventListener('click', () => {
    useCC = !useCC;
    renderAll(null);
  });

  toggleExactPoints.addEventListener('click', () => {
    showExactPoints = !showExactPoints;
    renderAll(null);
  });

  /**
   * Rondas nuevas = ids que no estaban en la lista anterior (no por longitud: el mismo
   * cambio puede llegar más de una vez). La carga
   * inicial no anima. Las llegadas se agrupan: como mucho una actualización cada 250 ms.
   */
  function flushArrivals(): void {
    flushTimer = undefined;
    lastFlush = performance.now();
    const ids = knownIds ?? new Set<string>();
    const added = pendingAdded.filter((r) => ids.has(r.id));
    const removed = pendingRemoved;
    pendingAdded = [];
    pendingRemoved = false;
    if (added.length === 0 && !removed) {
      return;
    }

    currentRounds = latestRounds;
    const arrival: Arrival = { added, batch: added.length >= BATCH_MIN, removed };
    if (removed) {
      strip.rebuild(currentRounds);
    } else {
      strip.add(added, currentRounds.length, arrival.batch);
    }
    if (added.length > 0) {
      announcer.push(added.length, currentRounds.length);
    }
    renderAll(arrival);
  }

  const emptyTitle = emptyChartOverlay.querySelector<HTMLElement>('.plot-empty-title');
  const connStatus = getRequiredElement<HTMLElement>('live-conn-status');
  let errorShown = false;

  // Pintado inicial sin datos: curva teórica y controles ya; knownIds sigue en null hasta el primer snapshot.
  renderAll(null);
  strip.rebuild([]);

  subscribeToRounds(
    (rounds) => {
    if (errorShown) {
      errorShown = false;
      connStatus.hidden = true;
    }
    latestRounds = rounds;
    const ids = new Set(rounds.map((r) => r.id));

    if (knownIds === null) {
      knownIds = ids;
      if (emptyTitle) {
        emptyTitle.textContent = 'Esperando la primera ronda…';
      }
      currentRounds = rounds;
      strip.rebuild(rounds);
      renderAll(null);
      return;
    }

    for (const r of rounds) {
      if (!knownIds.has(r.id)) {
        pendingAdded.push(r);
      }
    }
    for (const id of knownIds) {
      if (!ids.has(id)) {
        pendingRemoved = true;
        break;
      }
    }
    knownIds = ids;

    if ((pendingAdded.length > 0 || pendingRemoved) && flushTimer === undefined) {
      flushTimer = window.setTimeout(flushArrivals, Math.max(0, lastFlush + FLUSH_INTERVAL_MS - performance.now()));
    }
    },
    () => {
      if (!errorShown) {
        errorShown = true;
        showToast('Sin conexión en tiempo real');
      }
      if (knownIds === null && emptyTitle) {
        emptyTitle.textContent = 'Sin conexión en tiempo real';
      } else {
        connStatus.hidden = false;
      }
    }
  );

  // Entrada: una sola pasada en orden de lectura (cabecera → indicadores → gráfica → resto).
  // Con movimiento reducido no se anima nada: todo aparece en su sitio.
  const entranceEls = document.querySelectorAll<HTMLElement>('[data-live-entrance]');
  const mm = gsap.matchMedia();
  mm.add('(prefers-reduced-motion: no-preference)', () => {
    gsap.from(entranceEls, {
      y: 12,
      opacity: 0,
      duration: 0.5,
      stagger: 0.05,
      ease: 'expo.out',
      clearProps: 'transform,opacity',
    });
  });
}
