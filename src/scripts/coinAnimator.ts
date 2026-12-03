import gsap from 'gsap';
import type { CoinFace } from '../utils/random';

export interface CoinAnimator {
  animateSingleFlip: (result: CoinFace) => Promise<void>;
  animateBurstFlip: (finalResult: CoinFace) => Promise<void>;
  resetToFace: (face?: CoinFace) => void;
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
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function killActive(): void {
    if (activeTimeline) {
      activeTimeline.kill();
      activeTimeline = null;
    }
  }

  return {
    animateSingleFlip(result: CoinFace): Promise<void> {
      killActive();

      if (prefersReducedMotion) {
        currentRotX = result === 'C' ? 0 : 180;
        return new Promise((resolve) => {
          activeTimeline = gsap.timeline({
            onComplete: () => {
              activeTimeline = null;
              resolve();
            },
          });
          activeTimeline
            .to(rigEl, { scale: 1.05, duration: 0.1, ease: 'power1.out' })
            .set(rotorEl, { rotationX: currentRotX })
            .to(rigEl, { scale: 1, duration: 0.1, ease: 'power1.in' });
        });
      }

      const nextRotX = computeNextRotationX(currentRotX, result, 4);
      currentRotX = nextRotX;

      return new Promise((resolve) => {
        const tl = gsap.timeline({
          onComplete: () => {
            activeTimeline = null;
            resolve();
          },
        });

        activeTimeline = tl;

        tl.addLabel('launch', 0)
          .to(
            rigEl,
            {
              y: -82,
              scale: 1.15,
              duration: 0.27,
              ease: 'power2.out',
            },
            'launch'
          )
          .to(
            shadowEl,
            {
              scaleX: 0.48,
              scaleY: 0.48,
              opacity: 0.24,
              filter: 'blur(8px)',
              duration: 0.27,
              ease: 'power2.out',
            },
            'launch'
          )
          .to(
            rotorEl,
            {
              rotationX: nextRotX,
              duration: 0.58,
              ease: 'power2.out',
            },
            'launch'
          )
          .to(
            rotorEl,
            {
              rotationZ: 5,
              duration: 0.27,
              ease: 'sine.out',
            },
            'launch'
          )
          .addLabel('fall', 0.27)
          .to(
            rigEl,
            {
              y: 0,
              scale: 1,
              duration: 0.26,
              ease: 'power2.in',
            },
            'fall'
          )
          .to(
            shadowEl,
            {
              scaleX: 1.05,
              scaleY: 1.05,
              opacity: 0.92,
              filter: 'blur(3px)',
              duration: 0.26,
              ease: 'power2.in',
            },
            'fall'
          )
          .to(
            rotorEl,
            {
              rotationZ: 0,
              duration: 0.31,
              ease: 'sine.inOut',
            },
            'fall'
          )
          .addLabel('bounce', 0.53)
          .to(
            rigEl,
            {
              y: -9,
              scale: 1.02,
              duration: 0.06,
              ease: 'power1.out',
            },
            'bounce'
          )
          .to(
            shadowEl,
            {
              scaleX: 0.92,
              scaleY: 0.92,
              opacity: 0.72,
              duration: 0.06,
              ease: 'power1.out',
            },
            'bounce'
          )
          .to(
            rigEl,
            {
              y: 0,
              scale: 1,
              duration: 0.06,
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
              filter: 'blur(4px)',
              duration: 0.06,
              ease: 'power1.in',
            },
            '<'
          );
      });
    },

    animateBurstFlip(finalResult: CoinFace): Promise<void> {
      killActive();

      if (prefersReducedMotion) {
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
              y: -102,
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
              filter: 'blur(9px)',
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
              filter: 'blur(3px)',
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
              y: -12,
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
              filter: 'blur(4px)',
              duration: 0.07,
              ease: 'power1.in',
            },
            '<'
          );
      });
    },

    resetToFace(face: CoinFace = 'C'): void {
      killActive();
      currentRotX = face === 'C' ? 0 : 180;
      gsap.set(rigEl, { y: 0, scale: 1 });
      gsap.set(rotorEl, { rotationX: currentRotX, rotationZ: 0 });
      gsap.set(shadowEl, {
        scaleX: 1,
        scaleY: 1,
        opacity: 0.85,
        filter: 'blur(4px)',
      });
    },
  };
}
