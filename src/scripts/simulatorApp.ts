import gsap from 'gsap';
import {
  evaluateComparison,
  type ComparisonResult,
  type ProbabilityType,
  type SimulationParams,
} from '../utils/stats';
import { createSimulatorChart, type SimulatorChartController } from './simulatorChart';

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
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let activePreset: PresetId | null = 'fair';
  const state: SimulationParams = { ...PRESETS.fair };
  let previousIsValid: boolean | null = null;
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

  function pulsePrecisionCard(): void {
    if (prefersReducedMotion) {
      return;
    }

    gsap.fromTo(
      precisionCard,
      { scale: 0.985, borderColor: '#4F46E5' },
      {
        scale: 1,
        borderColor: '#E2E8F0',
        duration: 0.36,
        ease: 'power2.out',
        overwrite: 'auto',
        clearProps: 'transform,borderColor',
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
      if (!prefersReducedMotion) {
        gsap.fromTo(
          bartosCard,
          { autoAlpha: 0, y: -10, scale: 0.99 },
          {
            autoAlpha: 1,
            y: 0,
            scale: 1,
            duration: 0.36,
            ease: 'power2.out',
            overwrite: 'auto',
            clearProps: 'transform',
          }
        );
      } else {
        gsap.set(bartosCard, { autoAlpha: 1 });
      }
    } else if (!prefersReducedMotion) {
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

  function animateConditionStateChange(isValid: boolean): void {
    if (prefersReducedMotion) {
      return;
    }

    gsap.fromTo(
      conditionsBadge,
      { scale: 0.95 },
      {
        scale: 1,
        duration: 0.32,
        ease: 'back.out(1.7)',
        overwrite: 'auto',
        clearProps: 'transform',
      }
    );

    gsap.fromTo(
      conditionsCard,
      { scale: 0.988, y: isValid ? -2 : 2 },
      {
        scale: 1,
        y: 0,
        duration: 0.32,
        ease: 'power2.out',
        overwrite: 'auto',
        clearProps: 'transform',
      }
    );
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

    for (const btn of presetButtons) {
      const id = btn.dataset.preset as PresetId | undefined;
      const isSelected = id === activePreset;
      btn.setAttribute('aria-pressed', String(isSelected));
      btn.classList.toggle('border-primary', isSelected);
      btn.classList.toggle('bg-primary/8', isSelected);
      btn.classList.toggle('ring-2', isSelected);
      btn.classList.toggle('ring-primary/20', isSelected);
      btn.classList.toggle('border-slate-200', !isSelected);
      btn.classList.toggle('bg-white', !isSelected);
    }

    for (const btn of typeButtons) {
      const btnType = btn.dataset.probType as ProbabilityType | undefined;
      const isSelected = btnType === state.type;
      btn.setAttribute('aria-pressed', String(isSelected));
      btn.classList.toggle('bg-primary', isSelected);
      btn.classList.toggle('text-white', isSelected);
      btn.classList.toggle('shadow-xs', isSelected);
      btn.classList.toggle('text-slate-700', !isSelected);
      btn.classList.toggle('hover:bg-slate-200/70', !isSelected);
    }

    toggleCC.setAttribute('aria-checked', String(state.useCC));
    toggleCC.classList.toggle('bg-primary', state.useCC);
    toggleCC.classList.toggle('bg-slate-300', !state.useCC);
    toggleCCThumb.classList.toggle('translate-x-5', state.useCC);
    toggleCCThumb.classList.toggle('translate-x-0.5', !state.useCC);

    badgeCCState.textContent = state.useCC ? 'ACTIVA' : 'INACTIVA';
    badgeCCState.className = state.useCC
      ? 'rounded-md bg-primary/12 px-2 py-0.5 font-mono text-xs font-bold text-primary'
      : 'rounded-md bg-alert/12 px-2 py-0.5 font-mono text-xs font-bold text-alert';
  }

  function applyConditionPill(pill: HTMLElement, valid: boolean): void {
    pill.textContent = valid ? '≥ 5' : '< 5';
    pill.className = valid
      ? 'inline-flex items-center rounded-full bg-valid/15 px-2.5 py-0.5 font-mono text-xs font-bold text-emerald-800 ring-1 ring-inset ring-valid/35'
      : 'inline-flex items-center rounded-full bg-alert/15 px-2.5 py-0.5 font-mono text-xs font-bold text-rose-800 ring-1 ring-inset ring-alert/35';
  }

  function updateMetricsUI(result: ComparisonResult): void {
    const { condition, mu, sigma, activeInterval, zScores } = result;

    chartDiscreteExpr.textContent = formatDiscreteEvent(state.k, state.type);
    chartNormalExpr.textContent = activeInterval.label;

    valNp.textContent = condition.np.toFixed(2);
    valNq.textContent = condition.nq.toFixed(2);
    applyConditionPill(pillNp, condition.npValid);
    applyConditionPill(pillNq, condition.nqValid);

    conditionsLabel.textContent = condition.label;
    if (condition.isValid) {
      conditionsCard.className =
        'rounded-2xl border-2 border-valid/40 bg-white p-4 shadow-xs transition-colors sm:p-5';
      conditionsBadge.className =
        'mt-2.5 inline-flex w-full items-center gap-2 rounded-xl bg-valid/12 px-3 py-2 text-xs font-semibold text-emerald-900 ring-1 ring-inset ring-valid/30';
      conditionsDot.className = 'h-2.5 w-2.5 shrink-0 rounded-full bg-valid';
    } else {
      conditionsCard.className =
        'rounded-2xl border-2 border-alert/45 bg-white p-4 shadow-xs transition-colors sm:p-5';
      conditionsBadge.className =
        'mt-2.5 inline-flex w-full items-center gap-2 rounded-xl bg-alert/12 px-3 py-2 text-xs font-semibold text-rose-900 ring-1 ring-inset ring-alert/30';
      conditionsDot.className = 'h-2.5 w-2.5 shrink-0 rounded-full bg-alert';
    }

    if (previousIsValid !== null && previousIsValid !== condition.isValid) {
      animateConditionStateChange(condition.isValid);
    }
    previousIsValid = condition.isValid;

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
    errWithCC.className =
      result.errorWithCC <= 0.015
        ? 'rounded-md bg-valid/15 px-2 py-0.5 font-mono text-xs font-bold text-emerald-800'
        : 'rounded-md bg-alert/15 px-2 py-0.5 font-mono text-xs font-bold text-rose-800';

    valNoCCPct.textContent = `${(result.normalWithoutCC * 100).toFixed(2)}%`;
    valNoCCDec.textContent = result.normalWithoutCC.toFixed(4);
    errWithoutCC.textContent = `Error: ${(result.errorWithoutCC * 100).toFixed(2)}%`;
    errWithoutCC.className =
      result.errorWithoutCC <= 0.015
        ? 'rounded-md bg-valid/15 px-2 py-0.5 font-mono text-xs font-bold text-emerald-800'
        : 'rounded-md bg-alert/15 px-2 py-0.5 font-mono text-xs font-bold text-rose-800';

    if (state.useCC) {
      rowWithCC.className =
        'rounded-xl border-2 border-primary bg-primary/6 px-3.5 py-2.5 transition-colors';
      rowWithoutCC.className =
        'rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 opacity-80 transition-colors';
      tagActiveCC.classList.remove('hidden');
      tagActiveNoCC.classList.add('hidden');
    } else {
      rowWithCC.className =
        'rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 opacity-80 transition-colors';
      rowWithoutCC.className =
        'rounded-xl border-2 border-alert bg-alert/6 px-3.5 py-2.5 transition-colors';
      tagActiveCC.classList.add('hidden');
      tagActiveNoCC.classList.remove('hidden');
    }
  }

  function render(): void {
    syncControlsUI();
    syncBartosVisibility(activePreset === 'bartos');

    const result = evaluateComparison(state);
    updateMetricsUI(result);

    if (!chartController) {
      chartController = createSimulatorChart(canvas, state, result);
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

  if (!prefersReducedMotion) {
    const entranceTargets = document.querySelectorAll<HTMLElement>('[data-sim-entrance]');
    gsap.from(entranceTargets, {
      y: 16,
      autoAlpha: 0,
      duration: 0.48,
      stagger: 0.07,
      ease: 'power2.out',
      clearProps: 'transform,opacity,visibility',
    });
  }
}
