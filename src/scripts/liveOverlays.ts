/**
 * Capas interactivas de /en-vivo: QR ampliable, explicaciones de los indicadores,
 * menú del docente y reinicio protegido con contraseña.
 *
 * Movimiento (GSAP, solo transform y opacity):
 * - Momento principal: el QR "sale" de su esquina hasta el centro (FLIP) y vuelve al cerrar.
 * - Resto: entradas cortas (≤ 320 ms) y salidas más rápidas que las entradas.
 * - Con prefers-reduced-motion: solo fundidos.
 */
import gsap from 'gsap';
import QRCode from 'qrcode';
import { clearAllRounds } from '../services/roundsService';
import {
  MIN_PASSWORD_LENGTH,
  changeAdminPassword,
  getLockRemainingMs,
  hasAdminPassword,
  isAdminLockSupported,
  setAdminPassword,
  verifyAdminPassword,
} from '../utils/adminLock';
import { formatCount } from '../utils/format';
import { createDialog, prefersReducedMotion, type DialogController } from '../utils/dialog';

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`Missing required element #${id}`);
  }
  return el as T;
}

/* ============================== Aviso breve ============================== */

let toastTimer: number | undefined;

export function showToast(message: string): void {
  const toast = document.getElementById('live-toast');
  if (!toast) {
    return;
  }
  toast.textContent = message;
  window.clearTimeout(toastTimer);
  const reduced = prefersReducedMotion();
  gsap.fromTo(
    toast,
    { autoAlpha: 0, y: reduced ? 0 : -4 },
    { autoAlpha: 1, y: 0, duration: 0.18, ease: 'expo.out', overwrite: 'auto' }
  );
  toastTimer = window.setTimeout(() => {
    gsap.to(toast, { autoAlpha: 0, duration: 0.2, ease: 'power2.in', overwrite: 'auto' });
  }, 2400);
}

/* ================================== QR =================================== */

/** localhost, 127.x, ::1, 0.0.0.0, *.local y rangos privados IPv4 (10/8, 172.16/12, 192.168/16, 169.254/16). */
export function isLocalOrigin(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host === '::1' || host === '0.0.0.0') {
    return true;
  }
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) {
    return /^f[cd][0-9a-f]{2}:/.test(host) || host.startsWith('fe80:');
  }
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
}

const QR_OPTIONS = {
  margin: 4, // zona de silencio estándar: 4 módulos
  errorCorrectionLevel: 'M' as const,
  color: { dark: '#000000', light: '#FFFFFF' },
};

export function initQr(launchUrl: string, inertTargets: HTMLElement[]): DialogController {
  const corner = byId<HTMLButtonElement>('qr-corner');
  const cornerCanvas = byId<HTMLCanvasElement>('qr-canvas-corner');
  const cornerPaper = cornerCanvas.parentElement as HTMLElement;
  const modalCanvas = byId<HTMLCanvasElement>('qr-canvas-modal');
  const warning = byId<HTMLElement>('qr-local-warning');
  const root = byId<HTMLElement>('qr-modal');
  const backdrop = byId<HTMLElement>('qr-modal-backdrop');
  const panel = byId<HTMLElement>('qr-modal-dialog');
  const paper = byId<HTMLElement>('qr-modal-paper');
  const head = panel.querySelector<HTMLElement>('.qr-dlg-head')!;
  const closeBtn = byId<HTMLButtonElement>('btn-close-qr-modal');

  corner.dataset.qrUrl = launchUrl;
  void QRCode.toCanvas(cornerCanvas, launchUrl, { ...QR_OPTIONS, width: 256 });
  void QRCode.toCanvas(modalCanvas, launchUrl, { ...QR_OPTIONS, width: 1024 });

  if (isLocalOrigin(window.location.hostname)) {
    warning.hidden = false;
    corner.setAttribute('aria-describedby', 'qr-local-warning');
  }

  /** Transformación que lleva el QR grande a la posición y tamaño del de la esquina. */
  function cornerDelta(): { x: number; y: number; scale: number } {
    const from = cornerPaper.getBoundingClientRect();
    const to = paper.getBoundingClientRect();
    return {
      x: from.left + from.width / 2 - (to.left + to.width / 2),
      y: from.top + from.height / 2 - (to.top + to.height / 2),
      scale: from.width / to.width,
    };
  }

  const dialog = createDialog({
    root,
    backdrop,
    panel,
    inertTargets,
    fallbackFocus: corner,
    initialFocus: () => closeBtn,
    animation: {
      in(reduced) {
        // opacity (no autoAlpha) en el panel y la cabecera: el botón de cerrar debe poder recibir el foco ya.
        if (reduced) {
          return gsap.fromTo([backdrop, panel], { opacity: 0 }, { opacity: 1, duration: 0.2, ease: 'none' });
        }
        const d = cornerDelta();
        const tl = gsap.timeline();
        tl.fromTo(backdrop, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: 'power2.out' }, 0)
          .fromTo(paper, { x: d.x, y: d.y, scale: d.scale }, { x: 0, y: 0, scale: 1, duration: 0.55, ease: 'expo.out' }, 0)
          .fromTo(head, { opacity: 0, y: -8 }, { opacity: 1, y: 0, duration: 0.3, ease: 'expo.out' }, 0.18)
          .set(cornerPaper, { autoAlpha: 0 }, 0);
        return tl;
      },
      out(reduced, done) {
        if (reduced) {
          gsap.to([backdrop, panel], { autoAlpha: 0, duration: 0.15, ease: 'none', onComplete: done });
          return;
        }
        const d = cornerDelta();
        gsap
          .timeline({
            onComplete: () => {
              gsap.set([paper, head, cornerPaper], { clearProps: 'all' });
              done();
            },
          })
          .to(head, { autoAlpha: 0, duration: 0.12, ease: 'power2.in' }, 0)
          .to(backdrop, { autoAlpha: 0, duration: 0.3, ease: 'power2.in' }, 0)
          .to(paper, { x: d.x, y: d.y, scale: d.scale, duration: 0.34, ease: 'power3.inOut' }, 0)
          .set(cornerPaper, { autoAlpha: 1 });
      },
    },
  });

  corner.addEventListener('click', () => dialog.open(corner));
  closeBtn.addEventListener('click', () => dialog.close());
  return dialog;
}

/* ===================== Explicaciones de los indicadores ===================== */

export function initKpiPopovers(): void {
  const strip = document.querySelector<HTMLElement>('.live-kpis');
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('.kpi[popovertarget]'));
  if (!strip) {
    return;
  }

  /**
   * Coloca la explicación sobre la franja de indicadores (y la cabecera), junto al
   * indicador que la abrió: nunca baja hasta la gráfica ni sale de la pantalla.
   */
  function place(pop: HTMLElement, button: HTMLElement): void {
    const margin = 8;
    const vw = document.documentElement.clientWidth;
    const s = strip!.getBoundingClientRect();
    const b = button.getBoundingClientRect();
    const w = pop.offsetWidth;
    const h = pop.offsetHeight;
    const oneRow = b.top - s.top < 4 && s.height < 200; // franja en una fila (no 2×2)

    let left: number;
    if (oneRow) {
      // Se abre hacia el lado con más sitio, tapando los indicadores vecinos, no el propio.
      left = b.left + b.width / 2 < vw / 2 ? b.right + margin : b.left - margin - w;
    } else {
      left = (vw - w) / 2;
    }
    left = w + 2 * margin > vw ? Math.max(0, (vw - w) / 2) : Math.min(Math.max(margin, left), vw - w - margin);
    const top = Math.max(margin, s.bottom - h);
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
  }

  for (const button of buttons) {
    const popId = button.getAttribute('popovertarget');
    const pop = popId ? document.getElementById(popId) : null;
    if (!pop) {
      continue;
    }

    pop.addEventListener('beforetoggle', (event) => {
      if ((event as ToggleEvent).newState === 'open') {
        gsap.set(pop, { autoAlpha: 0 });
      }
    });

    pop.addEventListener('toggle', (event) => {
      const isOpen = (event as ToggleEvent).newState === 'open';
      button.setAttribute('aria-expanded', String(isOpen));
      if (!isOpen) {
        gsap.killTweensOf(pop);
        gsap.set(pop, { clearProps: 'opacity,visibility,transform' });
        return;
      }
      place(pop, button);
      const reduced = prefersReducedMotion();
      gsap.fromTo(
        pop,
        { autoAlpha: 0, y: reduced ? 0 : 6, scale: reduced ? 1 : 0.98 },
        { autoAlpha: 1, y: 0, scale: 1, duration: reduced ? 0.15 : 0.24, ease: 'expo.out', clearProps: 'transform' }
      );
    });
  }

  window.addEventListener('resize', () => {
    for (const button of buttons) {
      const pop = document.getElementById(button.getAttribute('popovertarget') ?? '');
      if (pop?.matches(':popover-open')) {
        place(pop, button);
      }
    }
  });
}

/* ============================ Menú del docente ============================ */

export interface TeacherMenuActions {
  launchUrl: string;
  isDialogOpen: () => boolean;
}

async function copyText(text: string): Promise<boolean> {
  try {
    // La API puede quedarse pendiente (pestaña sin foco o permiso sin responder): máx. 1 s.
    const done = await Promise.race([
      navigator.clipboard.writeText(text).then(() => true),
      new Promise<false>((resolve) => window.setTimeout(() => resolve(false), 1000)),
    ]);
    if (done) {
      return true;
    }
    throw new Error('clipboard timeout');
  } catch {
    // Sin contexto seguro (http en la red local) o sin respuesta: método clásico.
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      // API heredada, a propósito: es la única forma de copiar sin contexto seguro
      // (panel abierto por http en una IP de la red local). La firma propia evita el aviso de obsoleta.
      const legacy = document as unknown as { execCommand: (command: string) => boolean };
      ok = legacy.execCommand('copy');
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
}

export function initTeacherMenu(actions: TeacherMenuActions): { close: (restoreFocus?: boolean) => void } {
  const trigger = byId<HTMLButtonElement>('btn-teacher-menu');
  const menu = byId<HTMLElement>('teacher-menu');
  const fullscreenBtn = byId<HTMLButtonElement>('btn-fullscreen');
  const fullscreenLabel = byId<HTMLElement>('btn-fullscreen-label');
  const copyBtn = byId<HTMLButtonElement>('btn-copy-launch');

  const items = (): HTMLButtonElement[] =>
    Array.from(menu.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')).filter((b) => !b.disabled);

  function focusItem(index: number): void {
    const list = items();
    if (list.length === 0) {
      return;
    }
    const i = (index + list.length) % list.length;
    list.forEach((b, j) => (b.tabIndex = j === i ? 0 : -1));
    list[i]!.focus();
  }

  function open(focusLast = false): void {
    if (!menu.hidden) {
      return;
    }
    menu.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    const reduced = prefersReducedMotion();
    // opacity (no autoAlpha): la primera opción tiene que poder recibir el foco ya.
    gsap.killTweensOf(menu);
    gsap.fromTo(
      menu,
      { opacity: 0, visibility: 'visible', y: reduced ? 0 : -6, scale: reduced ? 1 : 0.98 },
      { opacity: 1, y: 0, scale: 1, duration: reduced ? 0.12 : 0.2, ease: 'expo.out', clearProps: 'transform,opacity,visibility' }
    );
    focusItem(focusLast ? -1 : 0);
  }

  function close(restoreFocus = true): void {
    if (menu.hidden) {
      return;
    }
    trigger.setAttribute('aria-expanded', 'false');
    gsap.to(menu, {
      autoAlpha: 0,
      duration: 0.12,
      ease: 'power2.in',
      overwrite: 'auto',
      onComplete: () => {
        menu.hidden = true;
        gsap.set(menu, { clearProps: 'opacity,visibility' });
      },
    });
    if (restoreFocus) {
      trigger.focus();
    }
  }

  trigger.addEventListener('click', () => (menu.hidden ? open() : close()));
  trigger.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      open(e.key === 'ArrowUp');
    }
  });

  menu.addEventListener('keydown', (e) => {
    const list = items();
    const current = list.indexOf(document.activeElement as HTMLButtonElement);
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        focusItem(current + 1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        focusItem(current - 1);
        break;
      case 'Home':
        e.preventDefault();
        focusItem(0);
        break;
      case 'End':
        e.preventDefault();
        focusItem(list.length - 1);
        break;
      case 'Escape':
        e.preventDefault();
        e.stopPropagation();
        close();
        break;
      case 'Tab':
        close(false);
        break;
    }
  });

  // Cualquier opción cierra el menú (las acciones las conectan sus propios listeners).
  menu.addEventListener('click', (e) => {
    const item = (e.target as HTMLElement).closest<HTMLButtonElement>('[role="menuitem"]');
    if (item && !item.disabled) {
      close(item.getAttribute('aria-haspopup') !== 'dialog');
    }
  });

  document.addEventListener('pointerdown', (e) => {
    if (!menu.hidden && !menu.contains(e.target as Node) && !trigger.contains(e.target as Node)) {
      close(false);
    }
  });

  /* ---- Copiar enlace ---- */
  copyBtn.addEventListener('click', async () => {
    const ok = await copyText(actions.launchUrl);
    showToast(ok ? 'Enlace de lanzamiento copiado' : 'No se pudo copiar el enlace');
  });

  /* ---- Pantalla completa (también con la tecla F) ---- */
  const canFullscreen = !!document.documentElement.requestFullscreen;
  if (!canFullscreen) {
    fullscreenBtn.disabled = true;
  }

  function toggleFullscreen(): void {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else if (canFullscreen) {
      void document.documentElement.requestFullscreen().catch(() => {
        showToast('El navegador no permitió la pantalla completa');
      });
    }
  }

  fullscreenBtn.addEventListener('click', toggleFullscreen);

  /* ---- Cursor: en pantalla completa se oculta tras 3 s sin moverlo y vuelve al moverlo ---- */
  const CURSOR_IDLE_MS = 3000;
  let cursorTimer: number | undefined;
  const root = document.documentElement;

  function wakeCursor(): void {
    root.classList.remove('cursor-idle');
    window.clearTimeout(cursorTimer);
    if (document.fullscreenElement) {
      cursorTimer = window.setTimeout(() => root.classList.add('cursor-idle'), CURSOR_IDLE_MS);
    }
  }

  document.addEventListener('pointermove', wakeCursor, { passive: true });
  document.addEventListener('pointerdown', wakeCursor, { passive: true });

  document.addEventListener('fullscreenchange', () => {
    fullscreenLabel.textContent = document.fullscreenElement ? 'Salir de pantalla completa' : 'Pantalla completa';
    wakeCursor(); // al salir, cancela el temporizador y deja el cursor visible
  });

  document.addEventListener('keydown', (e) => {
    if (
      (e.key === 'f' || e.key === 'F') &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      !e.repeat &&
      !isTypingTarget(e.target) &&
      !actions.isDialogOpen()
    ) {
      e.preventDefault();
      toggleFullscreen();
    }
  });

  return { close };
}

/* ======================= Reinicio con contraseña ======================= */

type AdminStep = 'set' | 'verify' | 'confirm' | 'change' | 'unsupported';

export function initAdminReset(options: {
  opener: HTMLButtonElement;
  fallbackFocus: HTMLElement;
  inertTargets: HTMLElement[];
  getRoundCount: () => number;
}): DialogController {
  const root = byId<HTMLElement>('admin-dialog');
  const backdrop = byId<HTMLElement>('admin-backdrop');
  const panel = byId<HTMLElement>('admin-panel');
  const closeBtn = byId<HTMLButtonElement>('btn-close-admin');
  const confirmText = byId<HTMLElement>('admin-confirm-text');
  const confirmBtn = byId<HTMLButtonElement>('admin-confirm-btn');
  const steps = new Map<AdminStep, HTMLElement>(
    Array.from(panel.querySelectorAll<HTMLElement>('[data-admin-step]')).map((el) => [
      el.dataset.adminStep as AdminStep,
      el,
    ])
  );

  let busy = false;
  let lockTimer: number | undefined;
  let pendingCount = 0;

  const fieldsOf = (s: AdminStep): HTMLInputElement[] =>
    Array.from(steps.get(s)?.querySelectorAll<HTMLInputElement>('input') ?? []);
  const errorOf = (s: AdminStep): HTMLElement | null =>
    steps.get(s)?.querySelector<HTMLElement>('[data-admin-error]') ?? null;
  const submitOf = (s: AdminStep): HTMLButtonElement | null =>
    steps.get(s)?.querySelector<HTMLButtonElement>('button[type="submit"]') ?? null;

  function setError(s: AdminStep, message: string, invalid: HTMLInputElement[] = []): void {
    const el = errorOf(s);
    if (el) {
      el.textContent = message;
    }
    for (const input of fieldsOf(s)) {
      if (invalid.includes(input)) {
        input.setAttribute('aria-invalid', 'true');
      } else {
        input.removeAttribute('aria-invalid');
      }
    }
  }

  function clearForms(): void {
    for (const s of steps.keys()) {
      for (const input of fieldsOf(s)) {
        input.value = '';
        input.removeAttribute('aria-invalid');
      }
      setError(s, '');
    }
  }

  function setBusy(s: AdminStep, value: boolean, label?: string): void {
    busy = value;
    const submit = submitOf(s);
    if (submit) {
      submit.disabled = value;
      if (label) {
        submit.dataset.label ??= submit.textContent ?? '';
        submit.textContent = label;
      } else if (submit.dataset.label) {
        submit.textContent = submit.dataset.label;
        delete submit.dataset.label;
      }
    }
    for (const input of fieldsOf(s)) {
      input.disabled = value;
    }
    for (const cancel of steps.get(s)?.querySelectorAll<HTMLButtonElement>('[data-admin-cancel]') ?? []) {
      cancel.disabled = value;
    }
  }

  function show(next: AdminStep): void {
    const reduced = prefersReducedMotion();
    for (const [key, el] of steps) {
      el.hidden = key !== next;
    }
    panel.setAttribute('role', next === 'confirm' ? 'alertdialog' : 'dialog');
    panel.setAttribute('aria-labelledby', `admin-title-${next}`);
    if (next === 'confirm') {
      panel.setAttribute('aria-describedby', 'admin-confirm-text');
    } else {
      panel.removeAttribute('aria-describedby');
    }

    const current = steps.get(next)!;
    if (dialog.isOpen()) {
      gsap.fromTo(
        current,
        { opacity: 0, x: reduced ? 0 : 12 },
        { opacity: 1, x: 0, duration: reduced ? 0.12 : 0.22, ease: 'expo.out', clearProps: 'transform,opacity' }
      );
    }
    const first =
      next === 'confirm'
        ? current.querySelector<HTMLButtonElement>('[data-admin-cancel]')
        : fieldsOf(next).find((i) => !i.disabled) ?? submitOf(next);
    first?.focus();
    if (next === 'verify') {
      syncLock();
    }
  }

  /** Bloqueo tras demasiados intentos: desactiva el campo y cuenta hacia atrás. */
  function syncLock(): void {
    window.clearInterval(lockTimer);
    const remaining = getLockRemainingMs();
    const input = fieldsOf('verify')[0];
    const submit = submitOf('verify');
    if (remaining <= 0) {
      if (input) input.disabled = false;
      if (submit) submit.disabled = false;
      return;
    }
    if (input) input.disabled = true;
    if (submit) submit.disabled = true;
    const tick = (): void => {
      const ms = getLockRemainingMs();
      if (ms <= 0) {
        window.clearInterval(lockTimer);
        setError('verify', 'Ya puedes intentarlo de nuevo.');
        if (input) {
          input.disabled = false;
          input.focus();
        }
        if (submit) submit.disabled = false;
        return;
      }
      setError('verify', `Demasiados intentos fallidos. Espera ${Math.ceil(ms / 1000)} s para volver a intentarlo.`);
    };
    tick();
    lockTimer = window.setInterval(tick, 1000);
  }

  function goToConfirm(): void {
    pendingCount = options.getRoundCount();
    const noun = pendingCount === 1 ? 'ronda' : 'rondas';
    if (pendingCount === 0) {
      confirmText.textContent = 'No hay rondas para borrar.';
      confirmBtn.hidden = true;
    } else {
      confirmText.textContent = `Se borrarán ${formatCount(pendingCount)} ${noun}. Esta acción no se puede deshacer.`;
      confirmBtn.hidden = false;
      confirmBtn.textContent = `Borrar ${formatCount(pendingCount)} ${noun}`;
    }
    show('confirm');
  }

  const dialog = createDialog({
    root,
    backdrop,
    panel,
    inertTargets: options.inertTargets,
    fallbackFocus: options.fallbackFocus,
    canDismiss: () => !busy,
    onClose: () => {
      window.clearInterval(lockTimer);
      clearForms();
    },
  });

  /* ---- Envíos de cada paso ---- */
  steps.get('set')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    const [pass, confirm] = fieldsOf('set') as [HTMLInputElement, HTMLInputElement];
    if (pass.value.length < MIN_PASSWORD_LENGTH) {
      setError('set', `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`, [pass]);
      pass.focus();
      return;
    }
    if (pass.value !== confirm.value) {
      setError('set', 'Las contraseñas no coinciden.', [confirm]);
      confirm.focus();
      return;
    }
    setError('set', '');
    setBusy('set', true, 'Guardando…');
    const error = await setAdminPassword(pass.value);
    setBusy('set', false);
    pass.value = '';
    confirm.value = '';
    if (error) {
      setError('set', error, [pass]);
      return;
    }
    goToConfirm();
  });

  steps.get('verify')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy || getLockRemainingMs() > 0) return;
    const [pass] = fieldsOf('verify') as [HTMLInputElement];
    if (!pass.value) {
      setError('verify', 'Escribe la contraseña.', [pass]);
      pass.focus();
      return;
    }
    setBusy('verify', true, 'Comprobando…');
    const result = await verifyAdminPassword(pass.value);
    setBusy('verify', false);
    pass.value = '';
    if (result.ok) {
      setError('verify', '');
      goToConfirm();
      return;
    }
    if (result.reason === 'locked') {
      syncLock();
      pass.removeAttribute('aria-invalid');
      return;
    }
    if (result.reason === 'no-password') {
      show('set');
      return;
    }
    const left = result.remainingAttempts;
    setError(
      'verify',
      `Contraseña incorrecta. ${left === 1 ? 'Queda 1 intento' : `Quedan ${left} intentos`} antes de un bloqueo temporal.`,
      [pass]
    );
    pass.focus();
  });

  steps.get('confirm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    setError('confirm', '');
    setBusy('confirm', true, 'Borrando…');
    try {
      if (pendingCount > 0) {
        await clearAllRounds();
        showToast(`${formatCount(pendingCount)} ${pendingCount === 1 ? 'ronda borrada' : 'rondas borradas'}`);
      }
      setBusy('confirm', false);
      dialog.close();
    } catch {
      setError('confirm', 'No se pudieron borrar las rondas. Inténtalo de nuevo.');
    } finally {
      if (busy) setBusy('confirm', false);
    }
  });

  steps.get('change')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    const [current, next, confirm] = fieldsOf('change') as [HTMLInputElement, HTMLInputElement, HTMLInputElement];
    if (getLockRemainingMs() > 0) {
      show('verify');
      return;
    }
    if (next.value.length < MIN_PASSWORD_LENGTH) {
      setError('change', `La nueva contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`, [next]);
      next.focus();
      return;
    }
    if (next.value !== confirm.value) {
      setError('change', 'Las contraseñas nuevas no coinciden.', [confirm]);
      confirm.focus();
      return;
    }
    setBusy('change', true, 'Guardando…');
    const result = await changeAdminPassword(current.value, next.value);
    setBusy('change', false);
    current.value = '';
    next.value = '';
    confirm.value = '';
    if (result.ok) {
      showToast('Contraseña actualizada');
      show('verify');
      setError('verify', 'Contraseña actualizada. Escríbela para continuar.');
      return;
    }
    if (result.reason === 'locked') {
      show('verify');
      return;
    }
    if (result.reason === 'wrong') {
      setError(
        'change',
        `La contraseña actual no es correcta. ${result.remainingAttempts === 1 ? 'Queda 1 intento' : `Quedan ${result.remainingAttempts} intentos`}.`,
        [current]
      );
      current.focus();
      return;
    }
    if (result.reason === 'invalid') {
      setError('change', result.message, [next]);
    }
  });

  panel.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    if (target.closest('[data-admin-cancel]')) {
      if (!busy) dialog.close();
      return;
    }
    const goto = target.closest<HTMLElement>('[data-admin-goto]')?.dataset.adminGoto as AdminStep | undefined;
    if (goto && !busy) {
      for (const s of steps.keys()) setError(s, '');
      show(goto);
    }
  });
  closeBtn.addEventListener('click', () => {
    if (!busy) dialog.close();
  });

  options.opener.addEventListener('click', () => {
    clearForms();
    dialog.open(options.fallbackFocus);
    if (!isAdminLockSupported()) {
      show('unsupported');
    } else if (!hasAdminPassword()) {
      show('set');
    } else {
      show('verify');
    }
  });

  return dialog;
}
