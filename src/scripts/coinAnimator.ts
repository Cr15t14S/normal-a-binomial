import gsap from 'gsap';
import type { CoinFace } from '../utils/random';

export interface CoinAnimator {
  animateSingleFlip: (result: CoinFace) => Promise<void>;
  animateBurstFlip: (finalResult: CoinFace) => Promise<void>;
  resetToFace: (face?: CoinFace) => void;
  /** Segmento de tirada de duración fija, para anidar en la línea de tiempo maestra de la ronda. */
  buildFlipSegment: (result: CoinFace, duration: number) => gsap.core.Timeline;
}

function computeNextRotationX(
  currentRotX: number,
  result: CoinFace,
  minFullTurns: number
): number {
  const minTarget = currentRotX + minFullTurns * 360;
  const desiredMod = result === 'C' ? 0 : 180;
  const currentMod = ((minTarget % 360) + 360) % 360;
  const adjustment = (desiredMod - currentMod + 360) % 360;
  return minTarget + adjustment;
}

export function createCoinAnimator(
  rigEl: HTMLElement,
  rotorEl: HTMLElement,
  shadowEl: HTMLElement
): CoinAnimator {
  let currentRotX = 0;
  let activeTimeline: gsap.core.Timeline | null = null;

  // Movimiento reducido en vivo: sin cabeceo, rebote ni barrido de brillo (la cara cambia con fundido).
  let reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  gsap.matchMedia().add(
    { reduce: '(prefers-reduced-motion: reduce)', motion: '(prefers-reduced-motion: no-preference)' },
    (context) => {
      reduceMotion = Boolean(context.conditions?.reduce);
    }
  );

  // Piezas que se animan aparte (se buscan dentro de los elementos recibidos: la API no cambia).
  const contactEl = shadowEl.querySelector<HTMLElement>('[data-coin-contact]');
  const sheenEls = Array.from(rotorEl.querySelectorAll<HTMLElement>('[data-coin-sheen]'));
  const shadowParts = contactEl ? [shadowEl, contactEl] : [shadowEl];

  /** La moneda se mide en cada tirada: --coin-size cambia con la ventana. */
  function measure(): { size: number } {
    const size = rigEl.offsetHeight || 144;
    return { size };
  }

  function killActive(): void {
    if (activeTimeline) {
      activeTimeline.kill();
      activeTimeline = null;
    }
  }

  // ---- will-change solo mientras dura una tirada (en la ronda, mientras dura la ronda).
  let releaseCall: gsap.core.Tween | null = null;

  function arm(): void {
    releaseCall?.kill();
    releaseCall = null;
    // rig y rotor son contenedores preserve-3d: will-change con opacity los aplanaría y se vería la cara equivocada.
    gsap.set([rigEl, rotorEl], { willChange: 'transform' });
    gsap.set([...shadowParts, ...sheenEls], { willChange: 'transform, opacity' });
  }

  /** Devuelve todo a su estado de reposo en CSS (el rotor conserva el ángulo: es la cara visible). */
  function release(): void {
    releaseCall?.kill();
    releaseCall = null;
    gsap.set([rigEl, ...shadowParts], { clearProps: 'transform,opacity,willChange' });
    gsap.set(rotorEl, { clearProps: 'willChange' });
    sheenEls.forEach((el) => {
      el.style.transform = '';
      el.style.opacity = '';
      el.style.willChange = '';
    });
  }

  /** Entre tiradas seguidas de una ronda no se suelta nada: solo si pasa un instante sin otra. */
  function releaseSoon(): void {
    releaseCall?.kill();
    releaseCall = gsap.delayedCall(0.12, release);
  }

  // ---- Brillo: el reflejo cruza cada cara según el ángulo rotationX del rotor (solo transform y opacity).
  function wrapDeg(a: number): number {
    return ((((a + 180) % 360) + 360) % 360) - 180;
  }

  function updateSheen(): void {
    if (reduceMotion || sheenEls.length === 0) {
      return;
    }
    const size = rigEl.offsetHeight || 144;
    const theta = Number(gsap.getProperty(rotorEl, 'rotationX')) || 0;
    sheenEls.forEach((el, i) => {
      // i = 0 cara frontal; i = 1 reverso (media vuelta de desfase).
      const phi = wrapDeg(theta - i * 180);
      const t = Math.max(-1, Math.min(1, phi / 90));
      el.style.transform = `translate(${(-t * 0.12 * size).toFixed(1)}px, ${((t - 0.5) * size).toFixed(1)}px) rotate(${(24 + t * 8).toFixed(1)}deg)`;
      el.style.opacity = (0.5 * Math.sqrt(1 - t * t)).toFixed(3);
    });
  }

  let wobbleSign = 1;

  return {
    animateSingleFlip(result: CoinFace): Promise<void> {
      killActive();

      if (reduceMotion) {
        currentRotX = result === 'C' ? 0 : 180;
        return new Promise((resolve) => {
          activeTimeline = gsap.timeline({
            onComplete: () => {
              activeTimeline = null;
              resolve();
            },
          });
          // Sin escala ni giro: la moneda se funde, cambia de cara y vuelve.
          activeTimeline
            .to(rigEl, { opacity: 0.55, duration: 0.1, ease: 'power1.out' })
            .set(rotorEl, { rotationX: currentRotX })
            .to(rigEl, { opacity: 1, duration: 0.1, ease: 'power1.in' });
        });
      }

      const { size } = measure();
      const nextRotX = computeNextRotationX(currentRotX, result, 4);
      currentRotX = nextRotX;

      return new Promise((resolve) => {
        const tl = gsap.timeline({
          onStart: arm,
          onComplete: () => {
            activeTimeline = null;
            release();
            resolve();
          },
        });
        activeTimeline = tl;

        // Vuelo (0 – 0.27): sube, gira, cabecea; la sombra crece y se aclara con la altura.
        tl.addLabel('launch', 0)
          .to(rigEl, { y: -size * 0.3, scale: 1.15, duration: 0.27, ease: 'power2.out' }, 'launch')
          .to(shadowEl, { scaleX: 1.18, scaleY: 1.18, opacity: 0.3, duration: 0.27, ease: 'power2.out' }, 'launch')
          .to(rotorEl, { rotationX: nextRotX, duration: 0.5, ease: 'power2.out', onUpdate: updateSheen }, 'launch')
          .to(rotorEl, { rotationZ: 5, duration: 0.27, ease: 'sine.out' }, 'launch')
          .to(rotorEl, { rotationY: 4, duration: 0.2, ease: 'sine.out' }, 'launch')
          .to(rotorEl, { rotationY: -3, duration: 0.22, ease: 'sine.inOut' }, 0.2);
        if (contactEl) {
          tl.to(contactEl, { scale: 0.55, opacity: 0.3, duration: 0.27, ease: 'power2.out' }, 'launch');
        }

        // Caída (0.27 – 0.53): la sombra se encoge y oscurece al acercarse al suelo.
        tl.addLabel('fall', 0.27)
          .to(rigEl, { y: 0, scale: 1, duration: 0.26, ease: 'power2.in' }, 'fall')
          .to(shadowEl, { scaleX: 0.94, scaleY: 0.94, opacity: 0.95, duration: 0.26, ease: 'power2.in' }, 'fall')
          .to(rotorEl, { rotationZ: 0, duration: 0.26, ease: 'sine.inOut' }, 'fall')
          .to(rotorEl, { rotationY: -2, duration: 0.11, ease: 'sine.inOut' }, 0.42);
        if (contactEl) {
          tl.to(contactEl, { scale: 1.12, opacity: 1, duration: 0.26, ease: 'power2.in' }, 'fall');
        }

        // Aterrizaje (0.53 – 0.65, el reposo de siempre): hop mínimo y oscilación amortiguada.
        tl.addLabel('land', 0.53)
          .to(rigEl, { y: -size * 0.03, scale: 1.02, duration: 0.06, ease: 'power1.out' }, 'land')
          .to(rigEl, { y: 0, scale: 1, duration: 0.06, ease: 'power1.in' }, '>')
          .to(shadowEl, { scaleX: 1.04, scaleY: 1.04, opacity: 0.8, duration: 0.06, ease: 'power1.out' }, 'land')
          .to(shadowEl, { scaleX: 1, scaleY: 1, opacity: 0.85, duration: 0.06, ease: 'power1.in' }, '>');
        if (contactEl) {
          tl.to(contactEl, { scale: 0.9, opacity: 0.7, duration: 0.06, ease: 'power1.out' }, 'land').to(
            contactEl,
            { scale: 1, opacity: 1, duration: 0.06, ease: 'power1.in' },
            '>'
          );
        }
        // Inclinación: 3 rebotes decrecientes de pocos grados, dentro de 0.5 – 0.65.
        const wobble: Array<[number, number, string]> = [
          [2.6, 0.045, 'sine.inOut'],
          [-1.5, 0.04, 'sine.inOut'],
          [0.7, 0.035, 'sine.inOut'],
          [0, 0.03, 'power2.out'],
        ];
        let at = 0.5;
        wobble.forEach(([deg, dur, ease]) => {
          tl.to(rotorEl, { rotationX: nextRotX + deg, duration: dur, ease, onUpdate: updateSheen }, at);
          at += dur;
        });
        const tilt: Array<[number, number]> = [
          [3, 0.035],
          [-1.8, 0.035],
          [0.8, 0.03],
          [0, 0.02],
        ];
        at = 0.53;
        tilt.forEach(([deg, dur]) => {
          tl.to(rotorEl, { rotationY: deg, duration: dur, ease: 'sine.inOut' }, at);
          at += dur;
        });
      });
    },

    animateBurstFlip(finalResult: CoinFace): Promise<void> {
      killActive();

      if (reduceMotion) {
        currentRotX = finalResult === 'C' ? 0 : 180;
        return new Promise((resolve) => {
          activeTimeline = gsap.timeline({
            onComplete: () => {
              activeTimeline = null;
              resolve();
            },
          });
          activeTimeline
            .to(rigEl, { scale: 1.08, duration: 0.15, ease: 'power1.out' })
            .set(rotorEl, { rotationX: currentRotX })
            .to(rigEl, { scale: 1, duration: 0.15, ease: 'power1.in' });
        });
      }

      const { size } = measure();
      const nextRotX = computeNextRotationX(currentRotX, finalResult, 8);
      currentRotX = nextRotX;

      return new Promise((resolve) => {
        const tl = gsap.timeline({
          onComplete: () => {
            activeTimeline = null;
            resolve();
          },
        });

        activeTimeline = tl;

        tl.addLabel('burstLaunch', 0)
          .to(
            rigEl,
            {
              y: -size * 0.38,
              scale: 1.22,
              duration: 0.38,
              ease: 'power2.out',
            },
            'burstLaunch'
          )
          .to(
            shadowEl,
            {
              scaleX: 0.42,
              scaleY: 0.42,
              opacity: 0.2,
              duration: 0.38,
              ease: 'power2.out',
            },
            'burstLaunch'
          )
          .to(
            rotorEl,
            {
              rotationX: nextRotX,
              duration: 0.82,
              ease: 'power3.out',
            },
            'burstLaunch'
          )
          .to(
            rotorEl,
            {
              rotationZ: -7,
              duration: 0.38,
              ease: 'sine.out',
            },
            'burstLaunch'
          )
          .addLabel('burstFall', 0.38)
          .to(
            rigEl,
            {
              y: 0,
              scale: 1,
              duration: 0.38,
              ease: 'power2.in',
            },
            'burstFall'
          )
          .to(
            shadowEl,
            {
              scaleX: 1.08,
              scaleY: 1.08,
              opacity: 0.95,
              duration: 0.38,
              ease: 'power2.in',
            },
            'burstFall'
          )
          .to(
            rotorEl,
            {
              rotationZ: 0,
              duration: 0.44,
              ease: 'sine.inOut',
            },
            'burstFall'
          )
          .addLabel('burstBounce', 0.76)
          .to(
            rigEl,
            {
              y: -size * 0.04,
              scale: 1.03,
              duration: 0.07,
              ease: 'power1.out',
            },
            'burstBounce'
          )
          .to(
            shadowEl,
            {
              scaleX: 0.9,
              scaleY: 0.9,
              opacity: 0.7,
              duration: 0.07,
              ease: 'power1.out',
            },
            'burstBounce'
          )
          .to(
            rigEl,
            {
              y: 0,
              scale: 1,
              duration: 0.07,
              ease: 'power1.in',
            },
            '>'
          )
          .to(
            shadowEl,
            {
              scaleX: 1,
              scaleY: 1,
              opacity: 0.85,
              duration: 0.07,
              ease: 'power1.in',
            },
            '<'
          );
      });
    },

    buildFlipSegment(result: CoinFace, duration: number): gsap.core.Timeline {
      killActive();
      const seg = gsap.timeline();

      if (reduceMotion) {
        // Sin movimiento: la moneda se funde y cambia de cara; el segmento ocupa su tiempo.
        currentRotX = result === 'C' ? 0 : 180;
        seg
          .to(rigEl, { opacity: 0.55, duration: duration * 0.35, ease: 'power1.out' }, 0)
          .set(rotorEl, { rotationX: currentRotX }, duration * 0.35)
          .to(rigEl, { opacity: 1, duration: duration * 0.35, ease: 'power1.in' }, duration * 0.35)
          .to({}, { duration }, 0);
        return seg;
      }

      const { size } = measure();
      const half = duration / 2;
      const nextRotX = computeNextRotationX(currentRotX, result, 2);
      currentRotX = nextRotX;
      wobbleSign = -wobbleSign;

      // Tirada corta (~0.4 s a ×1): un solo cabeceo suave y sin rebote, para que no se solapen.
      seg.eventCallback('onStart', arm);
      seg.eventCallback('onComplete', releaseSoon);
      seg
        .to(rigEl, { y: -size * 0.16, scale: 1.06, duration: half, ease: 'power2.out' }, 0)
        .to(rigEl, { y: 0, scale: 1, duration: half, ease: 'power2.in' }, half)
        .to(rotorEl, { rotationX: nextRotX, duration, ease: 'power1.inOut', onUpdate: updateSheen }, 0)
        .to(rotorEl, { rotationZ: 3 * wobbleSign, duration: half, ease: 'sine.inOut' }, 0)
        .to(rotorEl, { rotationZ: 0, duration: half, ease: 'sine.inOut' }, half)
        .to(shadowEl, { scaleX: 1.12, scaleY: 1.12, opacity: 0.35, duration: half, ease: 'power2.out' }, 0)
        .to(shadowEl, { scaleX: 1, scaleY: 1, opacity: 0.85, duration: half, ease: 'power2.in' }, half);
      if (contactEl) {
        seg
          .to(contactEl, { scale: 0.6, opacity: 0.4, duration: half, ease: 'power2.out' }, 0)
          .to(contactEl, { scale: 1, opacity: 1, duration: half, ease: 'power2.in' }, half);
      }
      return seg;
    },

    resetToFace(face: CoinFace = 'C'): void {
      killActive();
      currentRotX = face === 'C' ? 0 : 180;
      gsap.set(rotorEl, { rotationX: currentRotX, rotationY: 0, rotationZ: 0 });
      release();
    },
  };
}
