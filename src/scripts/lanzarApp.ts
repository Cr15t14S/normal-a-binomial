import gsap from 'gsap';
import { flipCoin, flipMultipleCoins, type CoinFace } from '../utils/random';
import { submitRound } from '../services/roundsService';
import { createCoinAnimator } from './coinAnimator';
import { ROUND_SIZE, MAX_ROUNDS } from '../config/round';
import { createSignalEffects } from './signalEffects';
import { roundVerdict, formatZ } from '../utils/roundVerdict';
import type { ConditionLevel } from '../utils/stats';

const SPEED_KEY = 'binomial_lanzar_speed';
const SPEEDS = [1, 1.5, 2] as const;
/** Ritmo base a ×1: 0.4 s por tirada (la ronda de 20 dura ~8 s). */
const FLIP_STEP_S = 0.4;
/** El resultado aparece un poco antes de que la moneda termine de caer; el pop dura lo mismo. */
const REVEAL_POP_S = 0.12;
/** Mínimo entre halos para no pasar de 3 destellos por segundo. */
const HALO_MIN_GAP_MS = 340;
/** Pausa fija (no depende de la velocidad) para poder leer el veredicto antes del resumen. */
const VERDICT_HOLD_MS = 3200;
/** Vibración al terminar la ronda (solo sin movimiento reducido y si el navegador la ofrece). */
const VIBRATION: Record<ConditionLevel, number[]> = {
  ok: [30],
  warn: [40, 60, 40],
  fail: [80, 50, 80, 50, 120],
};

const VERDICT_ICONS: Record<ConditionLevel, string> = {
  ok: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="8.25" /><path d="m6 10.3 2.7 2.7L14 7.5" /></svg>',
  warn: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2.5 18.2 16.5H1.8Z" /><path d="M10 8v3.8M10 14.4v.1" /></svg>',
  fail: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="8.25" /><path d="m7 7 6 6M13 7l-6 6" /></svg>',
};

function readSpeed(): number {
  try {
    const v = Number(window.sessionStorage.getItem(SPEED_KEY));
    return (SPEEDS as readonly number[]).includes(v) ? v : 1;
  } catch {
    return 1;
  }
}

const ICON_CHECK =
  '<svg class="size-2.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5 6.5 12 13 4.5" /></svg>';
const ICON_CROSS =
  '<svg class="size-2.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8" /></svg>';

const USER_STATE_KEY = 'binomial_user_state';
const COOLDOWN_SECONDS = 10;
const COOLDOWN_MS = COOLDOWN_SECONDS * 1000;

interface RoundHistoryEntry {
  caras: number;
  sellos: number;
}

interface UserPersistenceState {
  roundsCompleted: number;
  cooldownUntil: number | null;
  history: RoundHistoryEntry[];
}

function getRequiredElement<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`Missing required element #${id}`);
  }
  return el as T;
}

function readUserState(): UserPersistenceState {
  try {
    const raw = window.localStorage.getItem(USER_STATE_KEY);
    if (!raw) {
      return { roundsCompleted: 0, cooldownUntil: null, history: [] };
    }

    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return { roundsCompleted: 0, cooldownUntil: null, history: [] };
    }

    const obj = parsed as Partial<UserPersistenceState>;
    const roundsCompleted =
      typeof obj.roundsCompleted === 'number' && Number.isInteger(obj.roundsCompleted)
        ? Math.min(MAX_ROUNDS, Math.max(0, obj.roundsCompleted))
        : 0;

    const cooldownUntil =
      typeof obj.cooldownUntil === 'number' && Number.isFinite(obj.cooldownUntil)
        ? obj.cooldownUntil
        : null;

    const history: RoundHistoryEntry[] = Array.isArray(obj.history)
      ? obj.history
          .filter(
            (item): item is RoundHistoryEntry =>
              typeof item === 'object' &&
              item !== null &&
              typeof (item as RoundHistoryEntry).caras === 'number' &&
              typeof (item as RoundHistoryEntry).sellos === 'number'
          )
          .slice(0, MAX_ROUNDS)
      : [];

    return { roundsCompleted, cooldownUntil, history };
  } catch {
    return { roundsCompleted: 0, cooldownUntil: null, history: [] };
  }
}

function writeUserState(state: UserPersistenceState): void {
  window.localStorage.setItem(USER_STATE_KEY, JSON.stringify(state));
}

export function initLanzarApp(): void {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const roundStatusPill = getRequiredElement<HTMLElement>('round-status-pill');
  const roundStepEls = Array.from(
    getRequiredElement<HTMLElement>('round-steps').querySelectorAll<HTMLElement>('[data-step]')
  );

  const playView = getRequiredElement<HTMLElement>('play-view');
  const round1SummaryView = getRequiredElement<HTMLElement>('round1-summary-view');
  const finalThanksView = getRequiredElement<HTMLElement>('final-thanks-view');

  const coinRig = getRequiredElement<HTMLElement>('coin-rig');
  const coinRotor = getRequiredElement<HTMLElement>('coin-rotor');
  const coinShadow = getRequiredElement<HTMLElement>('coin-shadow');

  const lastResultPill = getRequiredElement<HTMLElement>('last-result-pill');
  const counterCaras = getRequiredElement<HTMLElement>('counter-caras');
  const counterSellos = getRequiredElement<HTMLElement>('counter-sellos');

  const progressCount = getRequiredElement<HTMLElement>('progress-count');
  const slotsContainer = getRequiredElement<HTMLElement>('flip-slots-grid');

  const actionButtonsWrap = getRequiredElement<HTMLElement>('action-buttons-wrap');
  const savingBanner = getRequiredElement<HTMLElement>('saving-banner');
  const btnFlipSingle = getRequiredElement<HTMLButtonElement>('btn-flip-single');
  const btnFlipBurst = getRequiredElement<HTMLButtonElement>('btn-flip-burst');
  const burstBtnLabel = getRequiredElement<HTMLElement>('burst-btn-label');
  const burstBtnShort = getRequiredElement<HTMLElement>('burst-btn-short');
  const speedGroup = getRequiredElement<HTMLElement>('speed-group');
  const coinScene = getRequiredElement<HTMLElement>('coin-scene');
  const coinHalo = getRequiredElement<HTMLElement>('coin-halo');
  const shakeZone = getRequiredElement<HTMLElement>('shake-zone');
  const verdictEl = getRequiredElement<HTMLElement>('round-verdict');
  const verdictLive = getRequiredElement<HTMLElement>('verdict-live');
  const verdictAlert = getRequiredElement<HTMLElement>('verdict-alert');
  const roundEdge = getRequiredElement<HTMLElement>('round-edge');
  const r1Verdict = getRequiredElement<HTMLElement>('r1-verdict');

  const r1ContributionText = getRequiredElement<HTMLElement>('r1-contribution-text');
  const r1CarasVal = getRequiredElement<HTMLElement>('r1-caras-val');
  const r1SellosVal = getRequiredElement<HTMLElement>('r1-sellos-val');
  const cooldownBanner = getRequiredElement<HTMLElement>('cooldown-banner');
  const cooldownText = getRequiredElement<HTMLElement>('cooldown-text');
  const cooldownLive = getRequiredElement<HTMLElement>('cooldown-live');
  const btnStartRound2 = getRequiredElement<HTMLButtonElement>('btn-start-round2');

  const finalLastContribution = getRequiredElement<HTMLElement>('final-last-contribution');
  const finalRoundsList = getRequiredElement<HTMLElement>('final-rounds-list');

  const slotEls = Array.from(slotsContainer.querySelectorAll<HTMLElement>('[data-slot-index]'));
  const coinAnimator = createCoinAnimator(coinRig, coinRotor, coinShadow);

  let userState = readUserState();
  let currentSequence: CoinFace[] = [];
  let isBusy = false;
  let cooldownTimerId: number | null = null;
  let speed = readSpeed();
  let roundTimeline: gsap.core.Timeline | null = null;

  function clearCooldownInterval(): void {
    if (cooldownTimerId !== null) {
      window.clearInterval(cooldownTimerId);
      cooldownTimerId = null;
    }
  }

  function setControlsDisabled(disabled: boolean): void {
    btnFlipSingle.disabled = disabled;
    btnFlipBurst.disabled = disabled;
    if (coinScene.getAttribute('role') === 'button') {
      coinScene.setAttribute('aria-disabled', String(disabled));
    }
  }

  // ---- Velocidad: una sola línea de tiempo maestra; cambiar de velocidad solo cambia su timeScale.
  const speedButtons = Array.from(speedGroup.querySelectorAll<HTMLButtonElement>('[data-speed]'));

  function renderSpeed(): void {
    speedButtons.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.speed) === speed));
    });
  }

  speedButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      speed = Number(btn.dataset.speed);
      try {
        window.sessionStorage.setItem(SPEED_KEY, String(speed));
      } catch {
        /* sessionStorage no disponible: la velocidad vale solo en esta vista */
      }
      renderSpeed();
      roundTimeline?.timeScale(speed);
    });
  });
  renderSpeed();

  // ---- Toque en la moneda: solo con puntero táctil (no por ancho de pantalla).
  const coarsePointer = window.matchMedia('(pointer: coarse)');

  function applyCoinTouchMode(): void {
    if (coarsePointer.matches) {
      coinScene.setAttribute('role', 'button');
      coinScene.setAttribute('tabindex', '0');
      coinScene.setAttribute('aria-label', 'Lanzar una moneda');
      coinScene.setAttribute('aria-disabled', String(btnFlipSingle.disabled));
    } else {
      coinScene.removeAttribute('role');
      coinScene.removeAttribute('tabindex');
      coinScene.removeAttribute('aria-label');
      coinScene.removeAttribute('aria-disabled');
    }
  }

  // ---- Veredicto de fin de ronda: reutiliza los efectos del semáforo de "/" (signalEffects.ts).
  const reduceMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const verdictEffects = createSignalEffects(
    {
      plot: shakeZone,
      frameGlow: getRequiredElement<HTMLElement>('frame-glow'),
      chip: verdictEl,
      vignette: getRequiredElement<HTMLElement>('signal-vignette'),
    },
    { replay: true }
  );

  function fillVerdict(el: HTMLElement, verdict: ReturnType<typeof roundVerdict>): void {
    el.dataset.level = verdict.level;
    el.innerHTML = `${VERDICT_ICONS[verdict.level]}<span>${verdict.title}</span><span class="verdict-z">${formatZ(verdict.z)}</span>`;
  }

  function clearVerdict(): void {
    verdictEl.removeAttribute('data-level');
    verdictEl.innerHTML = '';
    roundEdge.removeAttribute('data-level');
    verdictLive.textContent = '';
    verdictAlert.textContent = '';
  }

  /** Un solo veredicto por ronda; devuelve cuándo conviene pasar a la siguiente pantalla. */
  function showVerdict(caras: number): Promise<void> {
    const verdict = roundVerdict(caras);
    const zText = formatZ(verdict.z);

    fillVerdict(verdictEl, verdict);
    if (verdict.level === 'fail') {
      roundEdge.dataset.level = 'fail';
    }

    // Educado para verde/ámbar, alerta para rojo (se vacía el otro para repetir el anuncio).
    const message = `${verdict.title}. ${zText}`;
    verdictLive.textContent = '';
    verdictAlert.textContent = '';
    if (verdict.level === 'fail') {
      verdictAlert.textContent = message;
    } else {
      verdictLive.textContent = message;
    }

    verdictEffects.play(verdict.level);

    if (!reduceMotionQuery.matches && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(VIBRATION[verdict.level]);
      } catch {
        /* sin vibración: se ignora */
      }
    }

    return new Promise((resolve) => window.setTimeout(resolve, VERDICT_HOLD_MS));
  }

  // ---- Feedback suave de cada tirada: solo transform y opacity, ~300 ms / velocidad.
  let feedbackTimeline: gsap.core.Timeline | null = null;
  let lastHaloAt = -Infinity;

  function flipFeedback(face: CoinFace, slotEl: HTMLElement | undefined): void {
    // Una tirada nueva termina la anterior (deja su estado final limpio).
    feedbackTimeline?.progress(1);

    const counterEl = face === 'C' ? counterCaras : counterSellos;
    const from = Number(counterEl.textContent) || 0;
    const to = from + 1;
    const reduce = reduceMotionQuery.matches;
    const targets = [counterEl, coinHalo, ...(slotEl ? [slotEl] : [])];

    const now = performance.now();
    const haloAllowed = now - lastHaloAt >= HALO_MIN_GAP_MS;
    if (haloAllowed) {
      lastHaloAt = now;
      coinHalo.dataset.face = face;
    }

    const proxy = { v: from };
    const tl = gsap.timeline({
      onComplete: () => {
        feedbackTimeline = null;
        counterEl.textContent = String(to);
        gsap.set(targets, { clearProps: 'transform,opacity,willChange' });
      },
    });
    gsap.set(targets, { willChange: reduce ? 'opacity' : 'transform, opacity' });

    // Conteo breve: el ancho no cambia (Fira Code, tabular-nums).
    tl.to(proxy, {
      v: to,
      duration: 0.2,
      ease: 'none',
      onUpdate: () => {
        counterEl.textContent = String(Math.round(proxy.v));
      },
    }, 0);

    if (slotEl) {
      tl.fromTo(
        slotEl,
        reduce ? { opacity: 0.4 } : { scale: 0.8, opacity: 0.4 },
        reduce
          ? { opacity: 1, duration: 0.2, ease: 'power1.out' }
          : { scale: 1, opacity: 1, duration: 0.22, ease: 'power2.out' },
        0
      );
    }

    if (!reduce) {
      tl.fromTo(counterEl, { scale: 1 }, { scale: 1.12, duration: 0.1, ease: 'power2.out' }, 0)
        .to(counterEl, { scale: 1, duration: 0.2, ease: 'expo.out' }, 0.1);
    }

    if (haloAllowed) {
      tl.fromTo(
        coinHalo,
        reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94 },
        reduce
          ? { opacity: 1, duration: 0.1, ease: 'power1.out' }
          : { opacity: 0.9, scale: 1.03, duration: 0.1, ease: 'power2.out' },
        0
      ).to(
        coinHalo,
        reduce
          ? { opacity: 0, duration: 0.2, ease: 'power1.in' }
          : { opacity: 0, scale: 1.08, duration: 0.2, ease: 'power2.in' },
        0.1
      );
    }

    tl.timeScale(speed);
    feedbackTimeline = tl;
  }

  function updateHeaderPill(mode: 'active' | 'cooldown' | 'completed'): void {
    const allDone = mode === 'completed' || userState.roundsCompleted >= MAX_ROUNDS;
    const roundNumber = mode === 'cooldown' ? 1 : userState.roundsCompleted + 1;

    // Texto completo (≥ 400 px) y corto (< 400 px); el lector de pantalla siempre oye el completo.
    const fullText = allDone
      ? `${MAX_ROUNDS} de ${MAX_ROUNDS} completadas`
      : `Ronda ${roundNumber} de ${MAX_ROUNDS}`;
    const shortText = allDone
      ? `${MAX_ROUNDS}/${MAX_ROUNDS} completas`
      : `Ronda ${roundNumber}/${MAX_ROUNDS}`;
    roundStatusPill.setAttribute('aria-label', fullText);
    const fullEl = roundStatusPill.querySelector('[data-pill-full]');
    const shortEl = roundStatusPill.querySelector('[data-pill-short]');
    if (fullEl) fullEl.textContent = fullText;
    if (shortEl) shortEl.textContent = shortText;

    roundStepEls.forEach((el, i) => {
      let state = 'pending';
      if (allDone || i < roundNumber - 1 || (mode === 'cooldown' && i === 0)) {
        state = 'complete';
      } else if (i === roundNumber - 1) {
        state = 'current';
      }
      el.dataset.state = state;
    });
  }

  // El resultado se anuncia por la región aria-live (sr-only); el aspecto visual llega en otra tarea.
  function updateLastResultPill(face: CoinFace | null, animate = true): void {
    void animate;
    lastResultPill.textContent =
      face === null ? 'Listo para lanzar' : face === 'C' ? '¡CARA!' : 'SELLO';
  }

  function styleSlot(slotEl: HTMLElement, face: CoinFace | null, index: number): void {
    const base = 'relative flex h-7 items-center justify-center rounded-xs';
    const label = `Tirada ${index + 1}: ${face === null ? 'pendiente' : face === 'C' ? 'cara' : 'sello'}`;
    const sr = `<span class="sr-only">${label}</span>`;

    if (face === null) {
      slotEl.className = `${base} border border-line bg-panel-raised`;
      slotEl.innerHTML = sr;
    } else if (face === 'C') {
      slotEl.className = `${base} bg-signal-ok text-surface`;
      slotEl.innerHTML = ICON_CHECK + sr;
    } else {
      slotEl.className = `${base} bg-signal-fail text-surface`;
      slotEl.innerHTML = ICON_CROSS + sr;
    }
  }

  function updateCountersAndProgress(skipCounters = false): void {
    let caras = 0;
    let sellos = 0;
    for (const f of currentSequence) {
      if (f === 'C') {
        caras++;
      } else {
        sellos++;
      }
    }

    // Durante una tirada el feedback cuenta hasta el nuevo valor; aquí solo se fija en reinicios.
    if (!skipCounters) {
      counterCaras.textContent = String(caras);
      counterSellos.textContent = String(sellos);
    }

    const total = currentSequence.length;
    progressCount.textContent = `${total} / ${ROUND_SIZE}`;

    // La casilla actual (la próxima por llenar) lleva el anillo.
    slotEls.forEach((el, idx) => {
      if (idx === total && total < ROUND_SIZE) {
        el.dataset.current = 'true';
        el.setAttribute('aria-current', 'step');
      } else {
        delete el.dataset.current;
        el.removeAttribute('aria-current');
      }
    });

    const remaining = Math.max(0, ROUND_SIZE - total);
    burstBtnLabel.textContent = `Completar ronda (+${remaining})`;
    burstBtnShort.textContent = `Completar +${remaining}`;
    btnFlipBurst.setAttribute('aria-label', `Completar ronda (+${remaining})`);
  }

  function resetPlayBoard(): void {
    currentSequence = [];
    coinAnimator.resetToFace('C');
    updateLastResultPill(null, false);

    slotEls.forEach((el, idx) => {
      styleSlot(el, null, idx);
    });

    updateCountersAndProgress();
    clearVerdict();
    savingBanner.classList.add('hidden');
    savingBanner.classList.remove('flex');
    actionButtonsWrap.classList.remove('hidden');
    actionButtonsWrap.classList.add('flex');
    setControlsDisabled(false);
    isBusy = false;
  }

  function showOnlySection(target: HTMLElement, animateEntrance = true): void {
    const sections = [playView, round1SummaryView, finalThanksView];
    for (const sec of sections) {
      const isTarget = sec === target;
      sec.classList.toggle('hidden', !isTarget);
      if (sec === playView) {
        sec.classList.toggle('flex', isTarget);
      }
    }

    if (animateEntrance && !prefersReducedMotion) {
      gsap.fromTo(
        target,
        { autoAlpha: 0, y: 14, scale: 0.985 },
        {
          autoAlpha: 1,
          y: 0,
          scale: 1,
          duration: 0.36,
          ease: 'power2.out',
          overwrite: 'auto',
          clearProps: 'transform,opacity,visibility',
        }
      );
    }
  }

  function renderRound1SummaryView(animateEntrance: boolean): void {
    let lastAnnouncedSecs: number | null = null;
    cooldownLive.textContent = '';
    clearCooldownInterval();
    updateHeaderPill('cooldown');

    const firstRound = userState.history[0] ?? { caras: 0, sellos: ROUND_SIZE };
    r1ContributionText.textContent = `Aportaste ${firstRound.caras} Caras de ${ROUND_SIZE} lanzamientos`;
    r1CarasVal.textContent = String(firstRound.caras);
    r1SellosVal.textContent = String(firstRound.sellos);
    fillVerdict(r1Verdict, roundVerdict(firstRound.caras));

    showOnlySection(round1SummaryView, animateEntrance);

    const tickCooldown = (): void => {
      const until = userState.cooldownUntil;
      const remainingMs = until !== null ? until - Date.now() : 0;

      if (remainingMs > 0) {
        const secs = Math.ceil(remainingMs / 1000);
        cooldownText.textContent = `Podrás iniciar tu Ronda 2 en ${secs}s...`;
        // El lector de pantalla oye la cuenta solo en 10 y 5 s (no cada segundo).
        if (secs === 10 || secs === 5) {
          if (lastAnnouncedSecs !== secs) {
            lastAnnouncedSecs = secs;
            cooldownLive.textContent = `Podrás iniciar tu Ronda 2 en ${secs} segundos.`;
          }
        }
        cooldownBanner.className =
          'mt-4 flex items-center justify-center gap-2 rounded-xl border border-line-strong bg-panel-raised px-4 py-3 text-xs font-semibold text-ink';
        btnStartRound2.disabled = true;
        btnStartRound2.className =
          'mt-4 min-h-14 w-full cursor-not-allowed rounded-md border-2 border-dashed border-line-strong bg-transparent px-5 text-sm font-semibold text-ink-faint';
      } else {
        clearCooldownInterval();
        if (userState.cooldownUntil !== null) {
          userState.cooldownUntil = null;
          writeUserState(userState);
        }

        cooldownText.textContent = '¡Tiempo cumplido! Tu segunda ronda está disponible.';
        cooldownBanner.className =
          'mt-4 flex items-center justify-center gap-2 rounded-xl border border-ink bg-panel-raised px-4 py-3 text-xs font-semibold text-ink';

        const wasDisabled = btnStartRound2.disabled;
        if (wasDisabled) {
          cooldownLive.textContent = 'Tu segunda ronda ya está disponible.';
        }
        btnStartRound2.disabled = false;
        btnStartRound2.className =
          'mt-4 min-h-14 w-full cursor-pointer rounded-md border-2 border-transparent bg-ink px-5 text-sm font-semibold text-surface transition-colors hover:bg-ink-muted active:scale-[0.99]';

        if (wasDisabled && !prefersReducedMotion) {
          gsap.fromTo(
            btnStartRound2,
            { scale: 0.96 },
            {
              scale: 1,
              duration: 0.32,
              ease: 'back.out(1.7)',
              clearProps: 'transform',
            }
          );
        }
      }
    };

    tickCooldown();
    if (userState.cooldownUntil !== null && userState.cooldownUntil > Date.now()) {
      cooldownTimerId = window.setInterval(tickCooldown, 250);
    }
  }

  function renderFinalThanksView(animateEntrance: boolean): void {
    clearCooldownInterval();
    updateHeaderPill('completed');

    const r1 = userState.history[0];
    const r2 = userState.history[1];
    const latest = r2 ?? r1;

    if (latest) {
      finalLastContribution.textContent = `Aportaste ${latest.caras} Caras de ${ROUND_SIZE} lanzamientos`;
    } else {
      finalLastContribution.textContent = `Completaste tus ${MAX_ROUNDS} rondas`;
    }

    finalRoundsList.innerHTML = '';
    const entries = userState.history.slice(0, MAX_ROUNDS);

    entries.forEach((entry, idx) => {
      const row = document.createElement('div');
      row.className =
        'flex items-center justify-between rounded-xl border border-line bg-surface px-4 py-3';

      const left = document.createElement('span');
      left.className = 'text-xs font-bold text-ink';
      left.textContent = `Ronda ${idx + 1}`;

      const right = document.createElement('div');
      right.className = 'flex items-center gap-2 font-mono text-xs font-bold';

      const carasBadge = document.createElement('span');
      carasBadge.className = 'rounded-md bg-ink px-2.5 py-1 text-surface';
      carasBadge.textContent = `${entry.caras} Caras`;

      const sellosBadge = document.createElement('span');
      sellosBadge.className = 'rounded-md bg-panel-raised px-2.5 py-1 text-ink';
      sellosBadge.textContent = `${entry.sellos} Sellos`;

      right.append(carasBadge, sellosBadge);
      row.append(left, right);
      finalRoundsList.appendChild(row);
    });

    showOnlySection(finalThanksView, animateEntrance);
  }

  async function finalizeCurrentRound(): Promise<void> {
    isBusy = true;
    setControlsDisabled(true);
    actionButtonsWrap.classList.add('hidden');
    actionButtonsWrap.classList.remove('flex');
    savingBanner.classList.remove('hidden');
    savingBanner.classList.add('flex');

    let caras = 0;
    for (const face of currentSequence) {
      if (face === 'C') {
        caras++;
      }
    }
    const sellos = ROUND_SIZE - caras;

    // El veredicto sale una sola vez, al terminar la ronda; el envío corre en paralelo.
    const verdictHold = showVerdict(caras);

    await submitRound({
      n: ROUND_SIZE,
      caras,
      sellos,
      secuencia: [...currentSequence],
      createdAt: Date.now(),
    });

    savingBanner.classList.add('hidden');
    savingBanner.classList.remove('flex');
    await verdictHold;

    const nextCompleted = Math.min(MAX_ROUNDS, userState.roundsCompleted + 1);
    const nextHistory = [...userState.history, { caras, sellos }].slice(0, MAX_ROUNDS);

    if (nextCompleted === 1) {
      userState = {
        roundsCompleted: 1,
        cooldownUntil: Date.now() + COOLDOWN_MS,
        history: nextHistory,
      };
      writeUserState(userState);
      renderRound1SummaryView(true);
    } else {
      userState = {
        roundsCompleted: MAX_ROUNDS,
        cooldownUntil: null,
        history: nextHistory,
      };
      writeUserState(userState);
      renderFinalThanksView(true);
    }
  }

  async function flipOne(): Promise<void> {
    if (isBusy || currentSequence.length >= ROUND_SIZE) {
      return;
    }

    isBusy = true;
    setControlsDisabled(true);

    const outcome = flipCoin();
    await coinAnimator.animateSingleFlip(outcome);

    const slotIndex = currentSequence.length;
    currentSequence.push(outcome);

    const slotEl = slotEls[slotIndex];
    if (slotEl) {
      styleSlot(slotEl, outcome, slotIndex);
    }

    updateLastResultPill(outcome, true);
    updateCountersAndProgress(true);
    flipFeedback(outcome, slotEl);

    if (currentSequence.length >= ROUND_SIZE) {
      await finalizeCurrentRound();
    } else {
      isBusy = false;
      setControlsDisabled(false);
    }
  }

  btnFlipSingle.addEventListener('click', () => {
    void flipOne();
  });

  coinScene.addEventListener('click', () => {
    if (coinScene.getAttribute('role') === 'button') {
      void flipOne();
    }
  });
  coinScene.addEventListener('keydown', (ev) => {
    if (coinScene.getAttribute('role') !== 'button') {
      return;
    }
    if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      void flipOne();
    }
  });
  coarsePointer.addEventListener('change', applyCoinTouchMode);
  applyCoinTouchMode();

  btnFlipBurst.addEventListener('click', async () => {
    if (isBusy || currentSequence.length >= ROUND_SIZE) {
      return;
    }

    isBusy = true;
    setControlsDisabled(true);

    // Los resultados se deciden ya, con la misma lógica (Web Crypto) de siempre;
    // la línea de tiempo solo decide CUÁNDO se muestra cada uno.
    const startIdx = currentSequence.length;
    const generated = flipMultipleCoins(ROUND_SIZE - startIdx);
    const finalOutcome = generated[generated.length - 1] ?? 'C';

    const master = gsap.timeline({ paused: true });
    generated.forEach((face, offset) => {
      const idx = startIdx + offset;
      const at = offset * FLIP_STEP_S;
      const revealAt = at + FLIP_STEP_S - REVEAL_POP_S;
      const slotEl = slotEls[idx];

      master.add(coinAnimator.buildFlipSegment(face, FLIP_STEP_S), at);
      master.call(
        () => {
          currentSequence.push(face);
          if (slotEl) {
            styleSlot(slotEl, face, idx);
          }
          updateCountersAndProgress(true);
          flipFeedback(face, slotEl);
        },
        undefined,
        revealAt
      );
    });

    roundTimeline = master;
    await new Promise<void>((resolve) => {
      master.eventCallback('onComplete', () => resolve());
      master.timeScale(speed).play();
    });
    roundTimeline = null;

    updateLastResultPill(finalOutcome, true);
    await finalizeCurrentRound();
  });

  btnStartRound2.addEventListener('click', () => {
    if (userState.roundsCompleted !== 1) {
      return;
    }

    if (userState.cooldownUntil !== null && userState.cooldownUntil > Date.now()) {
      return;
    }

    clearCooldownInterval();
    updateHeaderPill('active');
    resetPlayBoard();
    showOnlySection(playView, true);
  });

  if (userState.roundsCompleted >= MAX_ROUNDS) {
    renderFinalThanksView(false);
  } else if (userState.roundsCompleted === 1) {
    renderRound1SummaryView(false);
  } else {
    updateHeaderPill('active');
    resetPlayBoard();
    showOnlySection(playView, false);
  }
}
