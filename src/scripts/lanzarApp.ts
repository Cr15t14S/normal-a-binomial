import gsap from 'gsap';
import { flipCoin, flipMultipleCoins, type CoinFace } from '../utils/random';
import { submitRound } from '../services/roundsService';
import { createCoinAnimator } from './coinAnimator';

const USER_STATE_KEY = 'binomial_user_state';
const ROUND_SIZE = 20;
const MAX_ROUNDS = 2;
const COOLDOWN_SECONDS = 30;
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
  const progressBarFill = getRequiredElement<HTMLElement>('progress-bar-fill');
  const slotsContainer = getRequiredElement<HTMLElement>('flip-slots-grid');

  const actionButtonsWrap = getRequiredElement<HTMLElement>('action-buttons-wrap');
  const savingBanner = getRequiredElement<HTMLElement>('saving-banner');
  const btnFlipSingle = getRequiredElement<HTMLButtonElement>('btn-flip-single');
  const btnFlipBurst = getRequiredElement<HTMLButtonElement>('btn-flip-burst');
  const burstBtnLabel = getRequiredElement<HTMLElement>('burst-btn-label');

  const r1ContributionText = getRequiredElement<HTMLElement>('r1-contribution-text');
  const r1CarasVal = getRequiredElement<HTMLElement>('r1-caras-val');
  const r1SellosVal = getRequiredElement<HTMLElement>('r1-sellos-val');
  const cooldownBanner = getRequiredElement<HTMLElement>('cooldown-banner');
  const cooldownText = getRequiredElement<HTMLElement>('cooldown-text');
  const btnStartRound2 = getRequiredElement<HTMLButtonElement>('btn-start-round2');

  const finalLastContribution = getRequiredElement<HTMLElement>('final-last-contribution');
  const finalRoundsList = getRequiredElement<HTMLElement>('final-rounds-list');

  const slotEls = Array.from(slotsContainer.querySelectorAll<HTMLElement>('[data-slot-index]'));
  const coinAnimator = createCoinAnimator(coinRig, coinRotor, coinShadow);

  let userState = readUserState();
  let currentSequence: CoinFace[] = [];
  let isBusy = false;
  let cooldownTimerId: number | null = null;

  function clearCooldownInterval(): void {
    if (cooldownTimerId !== null) {
      window.clearInterval(cooldownTimerId);
      cooldownTimerId = null;
    }
  }

  function setControlsDisabled(disabled: boolean): void {
    btnFlipSingle.disabled = disabled;
    btnFlipBurst.disabled = disabled;
  }

  function updateHeaderPill(mode: 'active' | 'cooldown' | 'completed'): void {
    if (mode === 'completed' || userState.roundsCompleted >= MAX_ROUNDS) {
      roundStatusPill.textContent = '2 de 2 completadas';
      roundStatusPill.className =
        'inline-flex items-center rounded-full bg-valid/15 px-3 py-1 font-mono text-xs font-bold text-emerald-800 ring-1 ring-inset ring-valid/35';
      return;
    }

    const roundNumber = mode === 'cooldown' ? 1 : userState.roundsCompleted + 1;
    roundStatusPill.textContent = `Ronda ${roundNumber} de ${MAX_ROUNDS}`;
    roundStatusPill.className =
      'inline-flex items-center rounded-full bg-primary/12 px-3 py-1 font-mono text-xs font-bold text-primary ring-1 ring-inset ring-primary/25';
  }

  function updateLastResultPill(face: CoinFace | null, animate = true): void {
    if (face === null) {
      lastResultPill.textContent = 'Listo para lanzar';
      lastResultPill.className =
        'inline-flex items-center rounded-full bg-slate-200/80 px-3.5 py-1 font-mono text-xs font-bold tracking-wider text-slate-600';
      return;
    }

    if (face === 'C') {
      lastResultPill.textContent = '¡CARA!';
      lastResultPill.className =
        'inline-flex items-center rounded-full bg-primary px-4 py-1 font-mono text-xs font-extrabold tracking-wider text-white shadow-xs';
    } else {
      lastResultPill.textContent = 'SELLO';
      lastResultPill.className =
        'inline-flex items-center rounded-full bg-slate-700 px-4 py-1 font-mono text-xs font-extrabold tracking-wider text-white shadow-xs';
    }

    if (animate && !prefersReducedMotion) {
      gsap.fromTo(
        lastResultPill,
        { scale: 0.78, y: 4 },
        {
          scale: 1,
          y: 0,
          duration: 0.28,
          ease: 'back.out(1.7)',
          overwrite: 'auto',
          clearProps: 'transform',
        }
      );
    }
  }

  function styleSlot(slotEl: HTMLElement, face: CoinFace | null, index: number): void {
    if (face === null) {
      slotEl.textContent = String(index + 1);
      slotEl.className =
        'flex h-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 font-mono text-[11px] font-medium text-slate-400';
      return;
    }

    slotEl.textContent = face;
    if (face === 'C') {
      slotEl.className =
        'flex h-8 items-center justify-center rounded-lg bg-primary font-mono text-xs font-extrabold text-white shadow-2xs';
    } else {
      slotEl.className =
        'flex h-8 items-center justify-center rounded-lg border border-slate-300 bg-slate-200/85 font-mono text-xs font-extrabold text-slate-700';
    }
  }

  function updateCountersAndProgress(animateBar = true): void {
    let caras = 0;
    let sellos = 0;
    for (const f of currentSequence) {
      if (f === 'C') {
        caras++;
      } else {
        sellos++;
      }
    }

    counterCaras.textContent = String(caras);
    counterSellos.textContent = String(sellos);

    const total = currentSequence.length;
    progressCount.textContent = `${total} / ${ROUND_SIZE} lanzamientos`;

    const ratio = total / ROUND_SIZE;
    if (animateBar && !prefersReducedMotion) {
      gsap.to(progressBarFill, {
        scaleX: ratio,
        duration: 0.28,
        ease: 'power2.out',
        overwrite: 'auto',
      });
    } else {
      gsap.set(progressBarFill, { scaleX: ratio });
    }

    const remaining = Math.max(0, ROUND_SIZE - total);
    burstBtnLabel.textContent = `Completar ronda (+${remaining})`;
  }

  function resetPlayBoard(): void {
    currentSequence = [];
    coinAnimator.resetToFace('C');
    updateLastResultPill(null, false);

    slotEls.forEach((el, idx) => {
      styleSlot(el, null, idx);
    });

    updateCountersAndProgress(false);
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
    clearCooldownInterval();
    updateHeaderPill('cooldown');

    const firstRound = userState.history[0] ?? { caras: 0, sellos: ROUND_SIZE };
    r1ContributionText.textContent = `Aportaste ${firstRound.caras} Caras de ${ROUND_SIZE} lanzamientos`;
    r1CarasVal.textContent = String(firstRound.caras);
    r1SellosVal.textContent = String(firstRound.sellos);

    showOnlySection(round1SummaryView, animateEntrance);

    const tickCooldown = (): void => {
      const until = userState.cooldownUntil;
      const remainingMs = until !== null ? until - Date.now() : 0;

      if (remainingMs > 0) {
        const secs = Math.ceil(remainingMs / 1000);
        cooldownText.textContent = `Podrás iniciar tu Ronda 2 en ${secs}s...`;
        cooldownBanner.className =
          'mt-4 flex items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900';
        btnStartRound2.disabled = true;
        btnStartRound2.className =
          'mt-4 w-full cursor-not-allowed rounded-xl bg-slate-200 px-5 py-3.5 text-sm font-bold text-slate-400 transition-colors';
      } else {
        clearCooldownInterval();
        if (userState.cooldownUntil !== null) {
          userState.cooldownUntil = null;
          writeUserState(userState);
        }

        cooldownText.textContent = '¡Tiempo cumplido! Tu segunda ronda está disponible.';
        cooldownBanner.className =
          'mt-4 flex items-center justify-center gap-2 rounded-xl border border-valid/40 bg-valid/12 px-4 py-3 text-xs font-semibold text-emerald-900';

        const wasDisabled = btnStartRound2.disabled;
        btnStartRound2.disabled = false;
        btnStartRound2.className =
          'mt-4 w-full cursor-pointer rounded-xl bg-primary px-5 py-3.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-indigo-700 active:scale-[0.99]';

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
        'flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3';

      const left = document.createElement('span');
      left.className = 'text-xs font-bold text-slate-700';
      left.textContent = `Ronda ${idx + 1}`;

      const right = document.createElement('div');
      right.className = 'flex items-center gap-2 font-mono text-xs font-bold';

      const carasBadge = document.createElement('span');
      carasBadge.className = 'rounded-md bg-primary/12 px-2.5 py-1 text-primary';
      carasBadge.textContent = `${entry.caras} Caras`;

      const sellosBadge = document.createElement('span');
      sellosBadge.className = 'rounded-md bg-slate-200 px-2.5 py-1 text-slate-700';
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

    await submitRound({
      n: ROUND_SIZE,
      caras,
      sellos,
      secuencia: [...currentSequence],
      createdAt: Date.now(),
    });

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

  btnFlipSingle.addEventListener('click', async () => {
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
      if (!prefersReducedMotion) {
        gsap.fromTo(
          slotEl,
          { scale: 0.55 },
          {
            scale: 1,
            duration: 0.24,
            ease: 'back.out(1.7)',
            clearProps: 'transform',
          }
        );
      }
    }

    updateLastResultPill(outcome, true);
    updateCountersAndProgress(true);

    if (currentSequence.length >= ROUND_SIZE) {
      await finalizeCurrentRound();
    } else {
      isBusy = false;
      setControlsDisabled(false);
    }
  });

  btnFlipBurst.addEventListener('click', async () => {
    if (isBusy || currentSequence.length >= ROUND_SIZE) {
      return;
    }

    isBusy = true;
    setControlsDisabled(true);

    const startIdx = currentSequence.length;
    const remaining = ROUND_SIZE - startIdx;
    const generated = flipMultipleCoins(remaining);
    const finalOutcome = generated[generated.length - 1] ?? 'C';

    const targetSlotEls: HTMLElement[] = [];
    generated.forEach((face, offset) => {
      const idx = startIdx + offset;
      currentSequence.push(face);
      const slotEl = slotEls[idx];
      if (slotEl) {
        styleSlot(slotEl, face, idx);
        targetSlotEls.push(slotEl);
      }
    });

    const slotsPromise =
      !prefersReducedMotion && targetSlotEls.length > 0
        ? new Promise<void>((resolve) => {
            gsap.fromTo(
              targetSlotEls,
              { scale: 0.4, autoAlpha: 0.25 },
              {
                scale: 1,
                autoAlpha: 1,
                duration: 0.22,
                stagger: 0.032,
                ease: 'back.out(1.6)',
                clearProps: 'transform,opacity,visibility',
                onComplete: () => resolve(),
              }
            );
          })
        : Promise.resolve();

    updateCountersAndProgress(true);
    await Promise.all([coinAnimator.animateBurstFlip(finalOutcome), slotsPromise]);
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
