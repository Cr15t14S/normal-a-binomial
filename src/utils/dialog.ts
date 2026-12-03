import gsap from 'gsap';

/**
 * Diálogo modal accesible sin dependencias:
 * - foco atrapado (Tab / Shift+Tab) y devuelto al elemento que lo abrió;
 * - Esc y clic en el fondo cierran;
 * - el resto de la página queda `inert` mientras está abierto;
 * - animación GSAP solo de transform y opacity; con movimiento reducido, solo fundido.
 *
 * Marcado esperado: `root` (oculto con la clase `hidden`) contiene `backdrop` y `panel`.
 */

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function focusableIn(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => el.getClientRects().length > 0 && !el.closest('[hidden]')
  );
}

export interface DialogAnimation {
  /** Entrada: debe terminar con todo visible. */
  in: (reduced: boolean) => gsap.core.Animation | void;
  /** Salida: llama a `done` al terminar. */
  out: (reduced: boolean, done: () => void) => void;
}

export interface DialogOptions {
  root: HTMLElement;
  backdrop: HTMLElement;
  panel: HTMLElement;
  /** Elementos que quedan `inert` mientras el diálogo está abierto. */
  inertTargets: HTMLElement[];
  initialFocus?: () => HTMLElement | null;
  /** Elemento al que volver si el que abrió el diálogo ya no existe o no es enfocable. */
  fallbackFocus?: HTMLElement;
  animation?: DialogAnimation;
  /** Devuelve false para impedir cerrar con Esc o con el fondo (p. ej. mientras se guarda). */
  canDismiss?: () => boolean;
  onClose?: () => void;
}

export interface DialogController {
  open: (opener?: HTMLElement | null) => void;
  close: () => void;
  isOpen: () => boolean;
}

function defaultAnimation(backdrop: HTMLElement, panel: HTMLElement): DialogAnimation {
  return {
    // Entrada con `opacity` (no autoAlpha): un elemento con visibility:hidden no puede recibir el foco.
    in(reduced) {
      gsap.fromTo(backdrop, { opacity: 0 }, { opacity: 1, duration: reduced ? 0.15 : 0.2, ease: 'power2.out' });
      return reduced
        ? gsap.fromTo(panel, { opacity: 0 }, { opacity: 1, duration: 0.15, ease: 'none', clearProps: 'opacity' })
        : gsap.fromTo(
            panel,
            { opacity: 0, y: 10, scale: 0.97 },
            { opacity: 1, y: 0, scale: 1, duration: 0.32, ease: 'expo.out', clearProps: 'transform,opacity' }
          );
    },
    out(reduced, done) {
      gsap.to(backdrop, { autoAlpha: 0, duration: 0.15, ease: 'power2.in' });
      gsap.to(panel, {
        autoAlpha: 0,
        ...(reduced ? {} : { y: 6, scale: 0.98 }),
        duration: 0.15,
        ease: 'power2.in',
        onComplete: done,
      });
    },
  };
}

export function createDialog(options: DialogOptions): DialogController {
  const { root, backdrop, panel, inertTargets } = options;
  const animation = options.animation ?? defaultAnimation(backdrop, panel);
  let opener: HTMLElement | null = null;
  let open = false;
  let closing = false;

  const onKeydown = (event: KeyboardEvent): void => {
    if (!open) {
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (options.canDismiss?.() !== false) {
        controller.close();
      }
      return;
    }
    if (event.key !== 'Tab') {
      return;
    }
    const items = focusableIn(panel);
    if (items.length === 0) {
      event.preventDefault();
      panel.focus();
      return;
    }
    const first = items[0]!;
    const last = items[items.length - 1]!;
    const active = document.activeElement as HTMLElement | null;
    if (event.shiftKey && (active === first || !panel.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !panel.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  };

  backdrop.addEventListener('click', () => {
    if (options.canDismiss?.() !== false) {
      controller.close();
    }
  });

  const controller: DialogController = {
    open(from) {
      if (open) {
        return;
      }
      open = true;
      closing = false;
      opener = from ?? (document.activeElement as HTMLElement | null);
      gsap.killTweensOf([backdrop, panel]);
      root.classList.remove('hidden');
      root.classList.add('flex');
      for (const el of inertTargets) {
        el.inert = true;
      }
      document.addEventListener('keydown', onKeydown, true);
      animation.in(prefersReducedMotion());
      const target = options.initialFocus?.() ?? focusableIn(panel)[0] ?? panel;
      target.focus({ preventScroll: true });
    },
    close() {
      if (!open || closing) {
        return;
      }
      closing = true;
      document.removeEventListener('keydown', onKeydown, true);
      for (const el of inertTargets) {
        el.inert = false;
      }
      const back =
        opener && opener.isConnected && opener.getClientRects().length > 0 ? opener : options.fallbackFocus;
      back?.focus({ preventScroll: true });
      animation.out(prefersReducedMotion(), () => {
        if (!closing) {
          return;
        }
        open = false;
        closing = false;
        root.classList.add('hidden');
        root.classList.remove('flex');
        gsap.set([backdrop, panel], { clearProps: 'all' });
        options.onClose?.();
      });
    },
    isOpen: () => open,
  };

  return controller;
}
