import { ROUND_SIZE, P_SUCCESS } from '../config/round';
import type { ConditionLevel } from './stats';

export interface RoundVerdict {
  level: ConditionLevel;
  z: number;
  title: string;
}

/** z = (caras − n·p) / √(n·p·(1−p)), con n y p de la configuración de la ronda. */
export function roundZ(caras: number, n: number = ROUND_SIZE, p: number = P_SUCCESS): number {
  return (caras - n * p) / Math.sqrt(n * p * (1 - p));
}

/** Verde |z| ≤ 1, ámbar 1 < |z| ≤ 2, rojo |z| > 2. */
export function roundVerdict(caras: number): RoundVerdict {
  const z = roundZ(caras);
  const abs = Math.abs(z);
  if (abs <= 1) {
    return { level: 'ok', z, title: 'Resultado típico' };
  }
  if (abs <= 2) {
    return { level: 'warn', z, title: 'Resultado algo inusual' };
  }
  return { level: 'fail', z, title: 'Resultado muy inusual (más de 2σ)' };
}

export function formatZ(z: number): string {
  const abs = Math.abs(z).toFixed(2);
  return `Z = ${z < 0 && abs !== '0.00' ? '−' : ''}${abs}`;
}
