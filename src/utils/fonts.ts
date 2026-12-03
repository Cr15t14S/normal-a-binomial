/**
 * Utilidades de tipografía para contenido dibujado en <canvas> (Chart.js).
 *
 * El canvas no hereda variables CSS: hay que pasarle el `font-family` como texto.
 * La API de fuentes de Astro expone la pila completa en `--font-fira-sans` y
 * `--font-fira-code` (con un nombre de familia con hash, p. ej. "Fira Code-872f…"),
 * así que se lee en tiempo de ejecución en lugar de escribirla a mano.
 */

export type FontRole = 'sans' | 'mono';

const CSS_VARIABLE: Record<FontRole, string> = {
  sans: '--font-fira-sans',
  mono: '--font-fira-code',
};

/** Pilas de respaldo por si la variable aún no existe (no debería ocurrir). */
const FALLBACK_STACK: Record<FontRole, string> = {
  sans: 'ui-sans-serif, system-ui, "Segoe UI", Roboto, sans-serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
};

/** Pesos que realmente dibuja Chart.js en cada familia. */
const CHART_WEIGHTS: Record<FontRole, number[]> = {
  sans: [600],
  mono: [400, 600, 700],
};

const FONT_TIMEOUT_MS = 3000;

const stackCache = new Map<FontRole, string>();

/** Pila `font-family` completa (familia real + fallbacks), lista para Chart.js o `ctx.font`. */
export function getFontStack(role: FontRole): string {
  const cached = stackCache.get(role);
  if (cached) {
    return cached;
  }

  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(CSS_VARIABLE[role])
    .trim();

  if (!value) {
    return FALLBACK_STACK[role];
  }

  stackCache.set(role, value);
  return value;
}

/** Nombre de la primera familia de la pila, sin comillas (el que registra @font-face). */
export function getFontFamilyName(role: FontRole): string {
  const first = getFontStack(role).split(',')[0]?.trim() ?? '';
  return first.replace(/^["']|["']$/g, '');
}

/**
 * Resuelve cuando las fuentes que usa la gráfica están cargadas (o tras un tiempo
 * máximo, para no bloquear la gráfica si la red falla). Nunca rechaza.
 */
export async function waitForChartFonts(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) {
    return;
  }

  const loads: Promise<unknown>[] = [];
  for (const role of Object.keys(CHART_WEIGHTS) as FontRole[]) {
    const family = getFontFamilyName(role);
    for (const weight of CHART_WEIGHTS[role]) {
      // Texto de muestra con dígitos y letras griegas para forzar los subsets latin y greek.
      loads.push(document.fonts.load(`${weight} 12px "${family}"`, '0123456789 μσ'));
    }
  }

  const ready = Promise.allSettled(loads).then(() => document.fonts.ready);
  const timeout = new Promise<void>((resolve) => {
    window.setTimeout(resolve, FONT_TIMEOUT_MS);
  });

  try {
    await Promise.race([ready, timeout]);
  } catch {
    // Si algo falla, la gráfica se dibuja con la fuente de respaldo.
  }
}
