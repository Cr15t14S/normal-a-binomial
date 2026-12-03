import gsap from 'gsap';
import { conditionSeverity, type ConditionLevel } from '../utils/stats';

/**
 * Efectos "de golpe" del semáforo de condiciones.
 *
 * Reglas:
 *  - Solo se disparan cuando cambia el nivel (nunca en la carga inicial: lo decide quien llama).
 *  - Un único efecto activo: antes de lanzar otro se mata el anterior y se limpian
 *    transform, opacity y will-change de todos los objetivos.
 *  - Se ignoran cambios a menos de 400 ms del último efecto, salvo escalada a un nivel peor,
 *    y nunca se repite el mismo nivel que disparó el último efecto.
 *  - Solo se anima transform y opacity. will-change solo mientras dura el efecto.
 *  - Con prefers-reduced-motion: sin sacudidas ni escalas; solo un cambio de color de borde
 *    (~300 ms, por opacidad de una capa de borde) y el mensaje.
 *  - Nunca más de un destello por efecto (muy por debajo de 3 por segundo).
 */

export interface SignalEffectTargets {
  /** Contenedor de la gráfica (lo que se sacude). */
  plot: HTMLElement;
  /** Capa de borde del marco de la gráfica (se anima su opacidad). */
  frameGlow: HTMLElement;
  /** Chip de estado del semáforo. */
  chip: HTMLElement;
  /** Viñeta fija de pantalla completa. */
  vignette: HTMLElement;
}

export interface SignalEffectOptions {
  /**
   * Cada play() reproduce el efecto aunque repita el nivel anterior o llegue antes de 400 ms.
   * Lo usa /lanzar (un veredicto por ronda). Por defecto es false: "/" no cambia.
   */
  replay?: boolean;
}

export interface SignalEffects {
  /** Registra el nivel inicial sin efecto (carga de la página). */
  prime: (level: ConditionLevel) => void;
  play: (level: ConditionLevel) => void;
  destroy: () => void;
}

const THROTTLE_MS = 400;

export function createSignalEffects(
  targets: SignalEffectTargets,
  options: SignalEffectOptions = {}
): SignalEffects {
  const replay = options.replay === true;
  const { plot, frameGlow, chip, vignette } = targets;
  const all = [plot, frameGlow, chip, vignette];

  let reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mm = gsap.matchMedia();
  mm.add(
    { reduce: '(prefers-reduced-motion: reduce)', motion: '(prefers-reduced-motion: no-preference)' },
    (context) => {
      reduceMotion = Boolean(context.conditions?.reduce);
    }
  );

  // Contexto propio: todo lo que se crea aquí se puede revertir de una vez.
  const ctx = gsap.context(() => {});
  let active: gsap.core.Timeline | null = null;
  /** Nivel que se ve ahora (se actualiza siempre). */
  let currentLevel: ConditionLevel | null = null;
  /** Nivel del último efecto reproducido (para "no repetir" y para detectar escaladas). */
  let lastPlayedLevel: ConditionLevel | null = null;
  let lastAt = -Infinity;
  /** Comprobación diferida cuando el freno de 400 ms descarta un cambio. */
  let pending: gsap.core.Tween | null = null;

  function resetTargets(): void {
    gsap.set(all, { clearProps: 'transform,opacity,willChange' });
    frameGlow.removeAttribute('data-level');
    vignette.removeAttribute('data-level');
  }

  function stopActive(): void {
    if (active) {
      active.kill();
      active = null;
    }
    resetTargets();
  }

  function shake(tl: gsap.core.Timeline, amplitude: number, duration: number): void {
    // Oscilación amortiguada sobre x: [-a, a, -0.7a, 0.7a, -0.4a, 0.25a, 0].
    const steps = [-1, 1, -0.7, 0.7, -0.4, 0.25, 0];
    const stepDuration = duration / steps.length;
    steps.forEach((factor, index) => {
      tl.to(
        plot,
        { x: factor * amplitude, duration: stepDuration, ease: index === steps.length - 1 ? 'power2.out' : 'sine.inOut' },
        index === 0 ? 0 : '>'
      );
    });
  }

  function buildTimeline(level: ConditionLevel): gsap.core.Timeline {
    const tl = gsap.timeline({
      onComplete: () => {
        active = null;
        resetTargets();
      },
    });

    frameGlow.dataset.level = level;
    vignette.dataset.level = level;

    if (reduceMotion) {
      // Sin movimiento: el borde del marco cambia de color (~300 ms) y vuelve.
      gsap.set(frameGlow, { willChange: 'opacity' });
      tl.fromTo(frameGlow, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: 'power1.out' })
        .to(frameGlow, { opacity: 0, duration: 0.3, ease: 'power1.in' }, '+=1.2');
      return tl;
    }

    if (level === 'ok') {
      gsap.set([frameGlow, chip], { willChange: 'transform, opacity' });
      tl.fromTo(frameGlow, { opacity: 0 }, { opacity: 1, duration: 0.24, ease: 'power2.out' }, 0)
        .to(frameGlow, { opacity: 0, duration: 0.36, ease: 'power2.in' }, 0.24)
        .fromTo(chip, { scale: 1 }, { scale: 1.07, duration: 0.2, ease: 'power2.out' }, 0)
        .to(chip, { scale: 1, duration: 0.4, ease: 'expo.out' }, 0.2);
      return tl;
    }

    const strong = level === 'fail';
    const amplitude = strong ? 10 : 4;
    const shakeDuration = strong ? 0.7 : 0.45;
    const vignettePeak = strong ? 0.55 : 0.35;

    gsap.set(plot, { willChange: 'transform' });
    gsap.set(vignette, { willChange: 'opacity' });
    shake(tl, amplitude, shakeDuration);
    // Un solo destello de viñeta: sube rápido y se desvanece despacio.
    tl.fromTo(vignette, { opacity: 0 }, { opacity: vignettePeak, duration: 0.14, ease: 'power2.out' }, 0)
      .to(vignette, { opacity: 0, duration: strong ? 0.75 : 0.55, ease: 'power2.inOut' }, 0.14);
    return tl;
  }

  function attempt(): void {
    if (pending) {
      pending.kill();
      pending = null;
    }

    if (replay && currentLevel !== null) {
      stopActive();
      const replayLevel = currentLevel;
      lastPlayedLevel = replayLevel;
      lastAt = performance.now();
      ctx.add(() => {
        active = buildTimeline(replayLevel);
      });
      return;
    }

    const level = currentLevel;
    if (level === null || level === lastPlayedLevel) {
      // Sin cambio neto respecto al último efecto: nada que mostrar.
      return;
    }

    const now = performance.now();
    const elapsed = now - lastAt;
    const escalation =
      lastPlayedLevel !== null && conditionSeverity(level) > conditionSeverity(lastPlayedLevel);

    if (elapsed < THROTTLE_MS && !escalation) {
      // Demasiado pronto: se revisa al terminar la ventana con el nivel que haya entonces.
      ctx.add(() => {
        pending = gsap.delayedCall((THROTTLE_MS - elapsed) / 1000, () => {
          pending = null;
          attempt();
        });
      });
      return;
    }

    stopActive();
    lastPlayedLevel = level;
    lastAt = now;

    ctx.add(() => {
      active = buildTimeline(level);
    });
  }

  function play(level: ConditionLevel): void {
    currentLevel = level;
    attempt();
  }

  function prime(level: ConditionLevel): void {
    currentLevel = level;
    lastPlayedLevel = level;
  }

  function destroy(): void {
    if (pending) {
      pending.kill();
      pending = null;
    }
    stopActive();
    ctx.revert();
    mm.revert();
  }

  return { prime, play, destroy };
}
