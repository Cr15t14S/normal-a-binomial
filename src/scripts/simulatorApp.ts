import gsap from 'gsap';
import {
  evaluateComparison,
  type ComparisonResult,
  type ConditionLevel,
  type ProbabilityType,
  type SimulationParams,
} from '../utils/stats';
import { createSimulatorChart, type SimulatorChartController } from './simulatorChart';
import { waitForChartFonts } from '../utils/fonts';
import { createSignalEffects } from './signalEffects';

type PresetId = 'fail' | 'fair' | 'bartos';

const PRESETS: Record<PresetId, SimulationParams> = {
  fail: { n: 15, p: 0.1, k: 2, type: 'lte', useCC: true },
  fair: { n: 20, p: 0.5, k: 12, type: 'lte', useCC: true },
  bartos: { n: 100, p: 0.508, k: 55, type: 'gte', useCC: true },
};

function formatProbParam(p: number): string {
  const milli = Math.round(p * 1000);
  return milli % 10 === 0 ? p.toFixed(2) : p.toFixed(3);
}

function formatMu(mu: number): string {
  const rounded = Math.round(mu);
  return Math.abs(mu - rounded) < 1e-7 ? String(rounded) : mu.toFixed(2);
}

function formatDiscreteEvent(k: number, type: ProbabilityType): string {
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

function getRequiredElement<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`Missing required element #${id}`);
  }
  return el as T;
}

export function initSimulatorApp(): void {
  // Movimiento solo si el usuario no pidió reducirlo; se actualiza en vivo con gsap.matchMedia.
  let motionOK = false;
  const mm = gsap.matchMedia();

  let activePreset: PresetId | null = 'fair';
  const state: SimulationParams = { ...PRESETS.fair };
  let previousLevel: ConditionLevel | null = null;
  let isBartosVisible = false;

  const presetButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[data-preset]')
  );
  const typeButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[data-prob-type]')
  );

  const sliderN = getRequiredElement<HTMLInputElement>('slider-n');
  const sliderP = getRequiredElement<HTMLInputElement>('slider-p');
  const sliderK = getRequiredElement<HTMLInputElement>('slider-k');

  const badgeN = getRequiredElement<HTMLElement>('badge-n');
  const badgeP = getRequiredElement<HTMLElement>('badge-p');
  const badgeK = getRequiredElement<HTMLElement>('badge-k');
  const labelKMax = getRequiredElement<HTMLElement>('label-k-max');

  const toggleCC = getRequiredElement<HTMLButtonElement>('toggle-cc');
  const toggleCCThumb = getRequiredElement<HTMLElement>('toggle-cc-thumb');
  const badgeCCState = getRequiredElement<HTMLElement>('badge-cc-state');

  const chartDiscreteExpr = getRequiredElement<HTMLElement>('chart-discrete-expr');
  const chartNormalExpr = getRequiredElement<HTMLElement>('chart-normal-expr');
  const canvas = getRequiredElement<HTMLCanvasElement>('simulator-canvas');

  const bartosCard = getRequiredElement<HTMLElement>('bartos-study-card');

  const conditionsCard = getRequiredElement<HTMLElement>('conditions-card');
  const conditionsBadge = getRequiredElement<HTMLElement>('conditions-badge');
  const conditionsDot = getRequiredElement<HTMLElement>('conditions-dot');
  const conditionsLabel = getRequiredElement<HTMLElement>('conditions-label');
  const valNp = getRequiredElement<HTMLElement>('val-np');
  const pillNp = getRequiredElement<HTMLElement>('pill-np');
  const valNq = getRequiredElement<HTMLElement>('val-nq');
  const pillNq = getRequiredElement<HTMLElement>('pill-nq');

  const valMu = getRequiredElement<HTMLElement>('val-mu');
  const valSigma = getRequiredElement<HTMLElement>('val-sigma');
  const valNormalEquiv = getRequiredElement<HTMLElement>('val-normal-equiv');
  const zSingleWrap = getRequiredElement<HTMLElement>('z-single-wrap');
  const valZSingle = getRequiredElement<HTMLElement>('val-z-single');
  const zPairWrap = getRequiredElement<HTMLElement>('z-pair-wrap');
  const valZ1 = getRequiredElement<HTMLElement>('val-z1');
  const valZ2 = getRequiredElement<HTMLElement>('val-z2');

  const precisionCard = getRequiredElement<HTMLElement>('precision-card');

  // Anuncios del semáforo: educado para ok/warn, alerta para fail (solo al cambiar de nivel).
  const signalLive = getRequiredElement<HTMLElement>('signal-live');
  const signalAlert = getRequiredElement<HTMLElement>('signal-alert');

  const signalEffects = createSignalEffects({
    plot: document.querySelector<HTMLElement>('.cockpit-plot') ?? canvas,
    frameGlow: getRequiredElement<HTMLElement>('frame-glow'),
    chip: conditionsBadge,
    vignette: getRequiredElement<HTMLElement>('signal-vignette'),
  });
  const rowWithCC = getRequiredElement<HTMLElement>('row-with-cc');
  const rowWithoutCC = getRequiredElement<HTMLElement>('row-without-cc');
  const tagActiveCC = getRequiredElement<HTMLElement>('tag-active-cc');
  const tagActiveNoCC = getRequiredElement<HTMLElement>('tag-active-nocc');

  const valExactPct = getRequiredElement<HTMLElement>('val-exact-pct');
  const valExactDec = getRequiredElement<HTMLElement>('val-exact-dec');
  const valCCPct = getRequiredElement<HTMLElement>('val-cc-pct');
  const valCCDec = getRequiredElement<HTMLElement>('val-cc-dec');
  const errWithCC = getRequiredElement<HTMLElement>('err-with-cc');
  const valNoCCPct = getRequiredElement<HTMLElement>('val-nocc-pct');
  const valNoCCDec = getRequiredElement<HTMLElement>('val-nocc-dec');
  const errWithoutCC = getRequiredElement<HTMLElement>('err-without-cc');

  let chartController: SimulatorChartController | null = null;
  // El canvas no se redibuja al llegar la fuente: se crea la gráfica cuando ya está cargada.
  let chartFontsReady = false;

  function pulsePrecisionCard(): void {
    if (!motionOK) {
      return;
    }

    gsap.fromTo(
      precisionCard,
      { scale: 0.985, opacity: 0.7 },
      {
        scale: 1,
        opacity: 1,
        duration: 0.36,
        ease: 'expo.out',
        overwrite: 'auto',
        clearProps: 'transform,opacity',
      }
    );
  }

  function syncBartosVisibility(shouldShow: boolean): void {
    if (shouldShow === isBartosVisible) {
      return;
    }

    isBartosVisible = shouldShow;

    if (shouldShow) {
      bartosCard.classList.remove('hidden');
      if (motionOK) {
        gsap.fromTo(
          bartosCard,
          { autoAlpha: 0, y: -10, scale: 0.99 },
          {
            autoAlpha: 1,
            y: 0,
            scale: 1,
            duration: 0.36,
            ease: 'expo.out',
            overwrite: 'auto',
            clearProps: 'transform',
          }
        );
      } else {
        gsap.set(bartosCard, { autoAlpha: 1 });
      }
    } else if (motionOK) {
      gsap.to(bartosCard, {
        autoAlpha: 0,
        y: -8,
        scale: 0.99,
        duration: 0.22,
        ease: 'power2.in',
        overwrite: 'auto',
        onComplete: () => {
          if (!isBartosVisible) {
            bartosCard.classList.add('hidden');
          }
        },
      });
    } else {
      bartosCard.classList.add('hidden');
    }
  }

  function announceCondition(level: ConditionLevel, message: string): void {
    // Vaciar ambas regiones primero para que el lector repita aunque el texto coincida.
    signalLive.textContent = '';
    signalAlert.textContent = '';
    if (level === 'fail') {
      signalAlert.textContent = message;
    } else {
      signalLive.textContent = message;
    }
  }

  function syncControlsUI(): void {
    sliderN.value = String(state.n);
    sliderP.value = String(state.p);
    sliderK.max = String(state.n);
    sliderK.value = String(state.k);

    badgeN.textContent = String(state.n);
    badgeP.textContent = formatProbParam(state.p);
    badgeK.textContent = String(state.k);
    labelKMax.textContent = String(state.n);

    // El aspecto de cada estado vive en el CSS de index.astro (aria-* y data-*).
    for (const btn of presetButtons) {
      const id = btn.dataset.preset as PresetId | undefined;
      btn.setAttribute('aria-pressed', String(id === activePreset));
    }

    for (const btn of typeButtons) {
      const btnType = btn.dataset.probType as ProbabilityType | undefined;
      btn.setAttribute('aria-pressed', String(btnType === state.type));
    }

    toggleCC.setAttribute('aria-checked', String(state.useCC));
    toggleCCThumb.dataset.state = state.useCC ? 'on' : 'off';

    badgeCCState.textContent = state.useCC ? 'ACTIVA' : 'INACTIVA';
    badgeCCState.dataset.state = state.useCC ? 'on' : 'off';
  }

  const PILL_TEXT: Record<ConditionLevel, string> = { ok: '≥ 10', warn: '5–10', fail: '< 5' };

  function applyConditionPill(pill: HTMLElement, level: ConditionLevel): void {
    pill.textContent = PILL_TEXT[level];
    pill.dataset.state = level;
  }

  function updateMetricsUI(result: ComparisonResult): void {
    const { condition, mu, sigma, activeInterval, zScores } = result;

    chartDiscreteExpr.textContent = formatDiscreteEvent(state.k, state.type);
    chartNormalExpr.textContent = activeInterval.label;

    valNp.textContent = condition.np.toFixed(2);
    valNq.textContent = condition.nq.toFixed(2);
    applyConditionPill(pillNp, condition.npLevel);
    applyConditionPill(pillNq, condition.nqLevel);

    conditionsLabel.textContent = condition.label;
    const level = condition.level;
    conditionsCard.dataset.state = level;
    conditionsBadge.dataset.state = level;
    conditionsDot.dataset.state = level;

    if (previousLevel === null) {
      // Carga inicial: se registra el nivel, sin efecto ni anuncio.
      signalEffects.prime(level);
    } else if (previousLevel !== level) {
      announceCondition(level, condition.label);
      signalEffects.play(level);
    }
    previousLevel = level;

    valMu.textContent = formatMu(mu);
    valSigma.textContent = sigma.toFixed(2);
    valNormalEquiv.textContent = activeInterval.label;

    const showTwoZ =
      state.type === 'eq' &&
      state.useCC &&
      zScores.z1 !== null &&
      zScores.z2 !== null;

    zSingleWrap.classList.toggle('hidden', showTwoZ);
    zSingleWrap.classList.toggle('flex', !showTwoZ);
    zPairWrap.classList.toggle('hidden', !showTwoZ);
    zPairWrap.classList.toggle('grid', showTwoZ);

    if (showTwoZ && zScores.z1 !== null && zScores.z2 !== null) {
      valZ1.textContent = zScores.z1.toFixed(2);
      valZ2.textContent = zScores.z2.toFixed(2);
    } else {
      const singleZ = zScores.z1 ?? zScores.z2 ?? 0;
      valZSingle.textContent = singleZ.toFixed(2);
    }

    valExactPct.textContent = `${(result.exact * 100).toFixed(2)}%`;
    valExactDec.textContent = result.exact.toFixed(4);

    valCCPct.textContent = `${(result.normalWithCC * 100).toFixed(2)}%`;
    valCCDec.textContent = result.normalWithCC.toFixed(4);
    errWithCC.textContent = `Error: ${(result.errorWithCC * 100).toFixed(2)}%`;
    errWithCC.dataset.level = result.errorWithCC <= 0.015 ? 'low' : 'high';

    valNoCCPct.textContent = `${(result.normalWithoutCC * 100).toFixed(2)}%`;
    valNoCCDec.textContent = result.normalWithoutCC.toFixed(4);
    errWithoutCC.textContent = `Error: ${(result.errorWithoutCC * 100).toFixed(2)}%`;
    errWithoutCC.dataset.level = result.errorWithoutCC <= 0.015 ? 'low' : 'high';

    rowWithCC.dataset.active = String(state.useCC);
    rowWithoutCC.dataset.active = String(!state.useCC);
    tagActiveCC.classList.toggle('hidden', !state.useCC);
    tagActiveNoCC.classList.toggle('hidden', state.useCC);
  }

  function render(): void {
    syncControlsUI();
    syncBartosVisibility(activePreset === 'bartos');

    const result = evaluateComparison(state);
    updateMetricsUI(result);

    if (!chartController) {
      if (chartFontsReady) {
        chartController = createSimulatorChart(canvas, state, result);
      }
    } else {
      chartController.update(state, result);
    }
  }

  for (const btn of presetButtons) {
    btn.addEventListener('click', () => {
      const id = btn.dataset.preset as PresetId | undefined;
      if (!id || !PRESETS[id]) {
        return;
      }

      activePreset = id;
      Object.assign(state, PRESETS[id]);
      render();
      pulsePrecisionCard();
    });
  }

  sliderN.addEventListener('input', () => {
    const nextN = Number.parseInt(sliderN.value, 10);
    state.n = nextN;
    if (state.k > nextN) {
      state.k = nextN;
    }
    activePreset = null;
    render();
  });

  sliderP.addEventListener('input', () => {
    state.p = Number.parseFloat(sliderP.value);
    activePreset = null;
    render();
  });

  sliderK.addEventListener('input', () => {
    state.k = Math.min(state.n, Math.max(0, Number.parseInt(sliderK.value, 10)));
    activePreset = null;
    render();
  });

  for (const btn of typeButtons) {
    btn.addEventListener('click', () => {
      const nextType = btn.dataset.probType as ProbabilityType | undefined;
      if (!nextType || nextType === state.type) {
        return;
      }
      state.type = nextType;
      render();
    });
  }

  toggleCC.addEventListener('click', () => {
    state.useCC = !state.useCC;
    render();
    pulsePrecisionCard();
  });

  render();

  // En móvil los escenarios son una fila deslizable: deja visible el seleccionado
  // (solo desplaza la fila, nunca la página).
  const selectedPreset = presetButtons.find((btn) => btn.getAttribute('aria-pressed') === 'true');
  const presetTrack = selectedPreset?.parentElement;
  if (selectedPreset && presetTrack && presetTrack.scrollWidth > presetTrack.clientWidth) {
    // Centrado: asoman los escenarios vecinos a ambos lados y se ve que la fila desliza.
    // (La fila es position: relative, así que offsetLeft ya es relativo a ella.)
    presetTrack.scrollLeft = Math.max(
      0,
      selectedPreset.offsetLeft - (presetTrack.clientWidth - selectedPreset.offsetWidth) / 2
    );
  }

  void waitForChartFonts().then(() => {
    chartFontsReady = true;
    if (!chartController) {
      chartController = createSimulatorChart(canvas, state, evaluateComparison(state));
    }
  });

  mm.add('(prefers-reduced-motion: no-preference)', () => {
    motionOK = true;

    // Entrada: título, escenarios, barra de sliders y paneles laterales.
    // La gráfica no se anima: es el instrumento y debe estar quieta.
    const entranceTargets = document.querySelectorAll<HTMLElement>('[data-sim-entrance]');
    gsap.from(entranceTargets, {
      y: 8,
      autoAlpha: 0,
      duration: 0.4,
      stagger: 0.05,
      ease: 'expo.out',
      clearProps: 'transform,opacity,visibility',
    });

    return () => {
      motionOK = false;
    };
  });
}
