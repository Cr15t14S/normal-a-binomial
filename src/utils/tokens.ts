/**
 * Lectura de tokens de color CSS para contenido dibujado en <canvas>.
 *
 * Los tokens están en oklch(); Chart.js manipula colores con su propio parser,
 * que no entiende oklch. Se resuelve cada token a rgba() pintando un píxel.
 */

let probe: CanvasRenderingContext2D | null = null;

function getProbe(): CanvasRenderingContext2D | null {
  if (probe) {
    return probe;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  probe = canvas.getContext('2d', { willReadFrequently: true });
  return probe;
}

/** Valor crudo de una variable CSS en :root (p. ej. "oklch(80% 0.125 208)"). */
export function readCssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/**
 * Token de color como `rgba(r, g, b, a)`. `alpha` multiplica la opacidad propia del token.
 * Si el token no existe, devuelve `fallback`.
 */
export function tokenColor(name: string, alpha = 1, fallback = 'rgba(128, 128, 128, 1)'): string {
  const raw = readCssVar(name);
  const ctx = getProbe();
  if (!raw || !ctx) {
    return fallback;
  }

  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = 'rgba(0, 0, 0, 0)';
  ctx.fillStyle = raw;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
  const finalAlpha = Math.round(((a ?? 255) / 255) * alpha * 1000) / 1000;
  return `rgba(${r}, ${g}, ${b}, ${finalAlpha})`;
}
