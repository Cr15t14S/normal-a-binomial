/**
 * Formato de números para /en-vivo.
 *
 * Los decimales usan punto (como en las fórmulas: 9.89, 84.67 %, Z = 1.12), así que
 * los miles NO pueden usar punto ("3.000" se leería como 3 con tres decimales):
 * se agrupan con espacio fino de no separación, como recomienda el SI ("3 000").
 */
const THIN_NBSP = ' ';

export function formatCount(value: number): string {
  return Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, THIN_NBSP);
}

/** Diferencia con signo y signo menos tipográfico (−), no guion. */
export function formatSigned(value: number, digits = 2): string {
  const text = Math.abs(value).toFixed(digits);
  if (Number(text) === 0) {
    return `±${text}`;
  }
  return `${value < 0 ? '−' : '+'}${text}`;
}
