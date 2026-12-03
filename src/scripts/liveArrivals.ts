/**
 * "Llegada de rondas" en /en-vivo: contadores, destello de indicadores, tira de chips
 * con veredicto, anuncio accesible y estado vacío.
 *
 * Reglas de movimiento:
 * - Solo transform y opacity en el DOM; nada de efectos de pantalla completa (se proyecta).
 * - Cada tween limpia sus estilos en línea al terminar (clearProps) y no queda ninguno vivo,
 *   salvo el pulso del estado vacío, que existe solo mientras no hay rondas.
 * - Movimiento reducido (gsap.matchMedia): sin pulsos ni conteos; cambio directo + fundido breve.
 */
import gsap from 'gsap';
import type { RoundRecord } from '../utils/stats';
import { roundVerdict } from '../utils/roundVerdict';
import { formatCount } from '../utils/format';

/* ======================= Preferencia de movimiento ======================= */

let reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const motionListeners = new Set<() => void>();

const mm = gsap.matchMedia();
mm.add(
  { reduce: '(prefers-reduced-motion: reduce)', full: '(prefers-reduced-motion: no-preference)' },
  (context) => {
    reduced = Boolean(context.conditions?.reduce);
    for (const listener of motionListeners) {
      listener();
    }
  }
);

export function isReducedMotion(): boolean {
  return reduced;
}

/** Fundido breve que sustituye a los movimientos con prefers-reduced-motion. */
function softFade(el: Element): void {
  gsap.fromTo(el, { opacity: 0.35 }, { opacity: 1, duration: 0.2, ease: 'none', overwrite: 'auto', clearProps: 'opacity' });
}

/* ============================== Contadores ============================== */

export interface Counter {
  /** null = sin dato ("—"). */
  set: (value: number | null, animate: boolean) => boolean;
}

/**
 * Número que cuenta hasta su nuevo valor (0.6 s). Devuelve true si el valor visible cambió.
 * El ancho no salta entre cifras porque la fuente es Fira Code con tabular-nums.
 */
export function createCounter(el: HTMLElement, format: (v: number) => string, countFromZero = false): Counter {
  let shown: number | null = null;
  let tween: gsap.core.Tween | null = null;

  return {
    set(value, animate) {
      const prevText = el.textContent;
      tween?.kill();
      tween = null;

      if (value === null) {
        shown = null;
        el.textContent = '—';
        return prevText !== '—';
      }

      const target = format(value);
      const from = shown ?? (countFromZero ? 0 : null);
      shown = value;

      if (!animate || from === null || reduced || format(from) === target) {
        el.textContent = target;
        if (animate && prevText !== target) {
          softFade(el);
        }
        return prevText !== target;
      }

      const proxy = { v: from };
      tween = gsap.to(proxy, {
        v: value,
        duration: 0.6,
        ease: 'power2.out',
        onUpdate: () => {
          el.textContent = format(proxy.v);
        },
        onComplete: () => {
          el.textContent = target;
          tween = null;
        },
      });
      return true;
    },
  };
}

/** Destello sutil (opacidad de una capa de tinta) en el indicador que cambió. */
export function flashIndicator(card: HTMLElement): void {
  const flash = card.querySelector<HTMLElement>('.kpi-flash');
  if (!flash) {
    return;
  }
  gsap.fromTo(
    flash,
    { opacity: reduced ? 0.08 : 0.16 },
    { opacity: 0, duration: reduced ? 0.25 : 0.7, ease: 'power2.out', overwrite: 'auto', clearProps: 'opacity' }
  );
}

/* ========================= Tira de últimas rondas ========================= */

export const STRIP_MAX = 500;
/** Margen (px) bajo el cual se considera que el usuario está al final de la lista (lo más reciente). */
const PIN_THRESHOLD_PX = 24;

const ICONS = {
  ok: '<path d="M3 8.5 6.5 12 13 4.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  warn: '<path d="M8 3 14 13H2L8 3Z" fill="currentColor"/>',
  fail: '<path d="m4 4 8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
} as const;

function sortByArrival(rounds: RoundRecord[]): RoundRecord[] {
  return [...rounds].sort((a, b) => a.createdAt - b.createdAt);
}

function createChip(round: RoundRecord, ordinal: number): HTMLLIElement {
  const verdict = roundVerdict(round.caras);
  const li = document.createElement('li');
  li.className = 'chip';
  li.dataset.level = verdict.level;
  li.dataset.roundId = round.id;
  li.setAttribute('aria-label', `Ronda ${ordinal}: ${round.caras} caras. ${verdict.title}.`);
  li.title = `Ronda ${ordinal} · ${verdict.title}`;
  li.innerHTML = `<svg class="chip-icon" viewBox="0 0 16 16" aria-hidden="true">${ICONS[verdict.level]}</svg><span class="chip-num font-mono" aria-hidden="true">${round.caras}</span>`;
  return li;
}

export interface RoundsStrip {
  rebuild: (rounds: RoundRecord[]) => void;
  add: (added: RoundRecord[], total: number, batch: boolean) => void;
}

/**
 * Chips de las últimas STRIP_MAX rondas, la más reciente a la derecha (el tiempo
 * corre en el sentido de lectura, como el eje de la gráfica).
 */
export function createRoundsStrip(list: HTMLElement): RoundsStrip {
  const capNote = document.getElementById('feed-cap-note');

  function renderEmpty(): void {
    const li = document.createElement('li');
    li.className = 'chip-empty';
    li.textContent = 'Aún no hay rondas';
    list.replaceChildren(li);
  }

  function updateNote(total: number): void {
    if (!capNote) {
      return;
    }
    const capped = total > STRIP_MAX;
    capNote.hidden = !capped;
    if (capped) {
      capNote.textContent = `Mostrando las últimas ${formatCount(STRIP_MAX)} de ${formatCount(total)} rondas`;
    }
  }

  /** ¿Está el usuario viendo lo más reciente (el final de la lista)? */
  function isPinned(): boolean {
    return list.scrollHeight - list.scrollTop - list.clientHeight <= PIN_THRESHOLD_PX;
  }

  function trim(): void {
    while (list.children.length > STRIP_MAX) {
      list.firstElementChild?.remove();
    }
  }

  return {
    rebuild(rounds) {
      updateNote(rounds.length);
      if (rounds.length === 0) {
        renderEmpty();
        return;
      }
      const pinned = list.querySelector('.chip') === null || isPinned();
      const previousTop = list.scrollTop;
      const sorted = sortByArrival(rounds);
      const start = Math.max(0, sorted.length - STRIP_MAX);
      const fragment = document.createDocumentFragment();
      for (let i = start; i < sorted.length; i++) {
        fragment.append(createChip(sorted[i]!, i + 1));
      }
      list.replaceChildren(fragment);
      // Al final si ya estaba al final (o es la primera carga); si no, conserva su posición.
      list.scrollTop = pinned ? list.scrollHeight : previousTop;
    },
    add(added, total, batch) {
      if (added.length === 0) {
        return;
      }
      updateNote(total);
      const pinned = isPinned() || list.querySelector('.chip') === null;
      list.querySelector('.chip-empty')?.remove();
      const sorted = sortByArrival(added).slice(-STRIP_MAX);
      const firstOrdinal = total - sorted.length + 1;
      const fragment = document.createDocumentFragment();
      const chips = sorted.map((r, i) => createChip(r, firstOrdinal + i));
      fragment.append(...chips);
      // Si hay recorte y el usuario leía rondas anteriores, se ancla al primer chip visible:
      // al recortarse el principio la cuadrícula se reacomoda y ese chip debe quedarse donde estaba.
      const willTrim = list.children.length + chips.length > STRIP_MAX;
      let anchor: HTMLElement | null = null;
      let anchorOffset = 0;
      if (!pinned && willTrim) {
        const top = list.scrollTop;
        anchor =
          (Array.from(list.children) as HTMLElement[]).find((c) => c.offsetTop - list.offsetTop >= top) ?? null;
        anchorOffset = anchor ? anchor.offsetTop - list.offsetTop - top : 0;
      }
      list.append(fragment);
      trim();
      if (pinned) {
        list.scrollTop = list.scrollHeight;
      } else if (anchor?.isConnected) {
        list.scrollTop = anchor.offsetTop - list.offsetTop - anchorOffset;
      }
      const visible = chips.filter((c) => c.isConnected);

      if (reduced) {
        gsap.fromTo(visible, { opacity: 0 }, { opacity: 1, duration: 0.2, ease: 'none', clearProps: 'opacity' });
        return;
      }
      // Pop pequeño. En lote entran todas juntas (sin cascada). La opacidad va aparte:
      // con back.out superaría 1 durante el rebote.
      const duration = batch ? 0.3 : 0.38;
      gsap
        .timeline({ onComplete: () => gsap.set(visible, { clearProps: 'opacity,transform' }) })
        .fromTo(visible, { opacity: 0 }, { opacity: 1, duration: duration * 0.5, ease: 'power1.out' }, 0)
        .fromTo(visible, { scale: 0.6, y: 6 }, { scale: 1, y: 0, duration, ease: 'back.out(2.2)' }, 0);
    },
  };
}

/* ======================= Anuncio accesible (throttled) ======================= */

const ANNOUNCE_EVERY_MS = 5000;

/** Como máximo un anuncio cada 5 s: "12 rondas nuevas, total 143". */
export function createRoundsAnnouncer(region: HTMLElement): { push: (count: number, total: number) => void } {
  let pending = 0;
  let total = 0;
  let last = -Infinity;
  let timer: number | undefined;

  function speak(): void {
    timer = undefined;
    if (pending === 0) {
      return;
    }
    const noun = pending === 1 ? 'ronda nueva' : 'rondas nuevas';
    region.textContent = `${formatCount(pending)} ${noun}, total ${formatCount(total)}`;
    pending = 0;
    last = performance.now();
  }

  return {
    push(count, newTotal) {
      pending += count;
      total = newTotal;
      if (timer !== undefined) {
        return;
      }
      timer = window.setTimeout(speak, Math.max(0, last + ANNOUNCE_EVERY_MS - performance.now()));
    },
  };
}

/* ============================== Estado vacío ============================== */

/**
 * Sin rondas: texto "Esperando la primera ronda…" con un pulso suave sobre la curva
 * tenue. Con la primera ronda se desvanece. El pulso solo vive mientras está visible.
 */
export function createEmptyState(overlay: HTMLElement): { set: (empty: boolean, animate: boolean) => void } {
  const text = overlay.querySelector<HTMLElement>('.plot-empty-title') ?? overlay;
  let pulse: gsap.core.Tween | null = null;
  let empty = !overlay.classList.contains('hidden');

  function stopPulse(): void {
    pulse?.kill();
    pulse = null;
    gsap.set(text, { clearProps: 'opacity' });
  }

  function startPulse(): void {
    stopPulse();
    if (!reduced && empty) {
      pulse = gsap.to(text, { opacity: 0.5, duration: 1.4, ease: 'sine.inOut', repeat: -1, yoyo: true });
    }
  }

  motionListeners.add(() => {
    if (empty) {
      startPulse();
    }
  });

  return {
    set(next, animate) {
      if (next === empty && (next ? pulse !== null || reduced : true)) {
        return;
      }
      empty = next;
      gsap.killTweensOf(overlay);

      if (next) {
        overlay.classList.remove('hidden');
        if (animate) {
          gsap.fromTo(overlay, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: 'power2.out', clearProps: 'opacity' });
        }
        startPulse();
        return;
      }

      stopPulse();
      if (!animate) {
        overlay.classList.add('hidden');
        return;
      }
      gsap.to(overlay, {
        opacity: 0,
        duration: reduced ? 0.2 : 0.4,
        ease: 'power2.out',
        onComplete: () => {
          overlay.classList.add('hidden');
          gsap.set(overlay, { clearProps: 'opacity' });
        },
      });
    },
  };
}
