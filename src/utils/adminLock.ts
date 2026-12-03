/**
 * Candado del docente para acciones destructivas de /en-vivo (reiniciar rondas).
 *
 * Excepción documentada a la regla 12 de CLAUDE.md: esta clave de localStorage
 * NO guarda rondas, sino el hash de la contraseña del docente, y por eso vive aquí
 * y no en roundsService.ts.
 *
 * - La contraseña la define el docente en pantalla; nunca se escribe en el código.
 * - Se guarda solo un hash PBKDF2-SHA-256 con sal aleatoria (Web Crypto).
 * - La comparación es en tiempo constante.
 * - Tras MAX_FAILURES fallos se bloquea con espera creciente (30 s, 60 s, 120 s…).
 *
 * Limitación: el sitio es estático y público; esto evita borrados por descuido,
 * no a alguien con acceso al navegador del docente (puede borrar la clave).
 *
 * TODO(firebase): reemplazar por Firebase Auth y reglas de seguridad del servidor
 * cuando se conecte Firebase (el borrado debe autorizarse en el servidor).
 */

export const ADMIN_LOCK_KEY = 'binomial_admin_lock';
export const MIN_PASSWORD_LENGTH = 6;
export const MAX_FAILURES = 5;
const BASE_LOCK_MS = 30_000;
const PBKDF2_ITERATIONS = 600_000;
const SALT_BYTES = 16;
const HASH_BITS = 256;

interface LockRecord {
  v: 1;
  salt: string;
  hash: string;
  iterations: number;
  /** Fallos seguidos desde el último acierto o el último bloqueo. */
  failures: number;
  /** Cuántos bloqueos lleva: fija la espera del siguiente (30 s · 2^n). */
  lockLevel: number;
  /** Marca de tiempo (ms) hasta la que no se aceptan intentos. */
  lockedUntil: number;
}

export type VerifyResult =
  | { ok: true }
  | { ok: false; reason: 'wrong'; remainingAttempts: number }
  | { ok: false; reason: 'locked'; retryInMs: number }
  | { ok: false; reason: 'no-password' };

/** Web Crypto solo existe en contexto seguro (https o localhost). */
export function isAdminLockSupported(): boolean {
  return typeof window !== 'undefined' && !!window.crypto?.subtle;
}

function readRecord(): LockRecord | null {
  try {
    const raw = window.localStorage.getItem(ADMIN_LOCK_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<LockRecord>;
    if (
      parsed?.v !== 1 ||
      typeof parsed.salt !== 'string' ||
      typeof parsed.hash !== 'string' ||
      typeof parsed.iterations !== 'number'
    ) {
      return null;
    }
    return {
      v: 1,
      salt: parsed.salt,
      hash: parsed.hash,
      iterations: parsed.iterations,
      failures: Number(parsed.failures) || 0,
      lockLevel: Number(parsed.lockLevel) || 0,
      lockedUntil: Number(parsed.lockedUntil) || 0,
    };
  } catch {
    return null;
  }
}

function writeRecord(record: LockRecord): void {
  window.localStorage.setItem(ADMIN_LOCK_KEY, JSON.stringify(record));
}

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) {
    bin += String.fromCharCode(b);
  }
  return btoa(bin);
}

function fromBase64(text: string): Uint8Array {
  const bin = atob(text);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await window.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await window.crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    key,
    HASH_BITS
  );
  return new Uint8Array(bits);
}

/** Igualdad en tiempo constante (no corta en el primer byte distinto). */
function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  let diff = a.length ^ b.length;
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

export function hasAdminPassword(): boolean {
  return readRecord() !== null;
}

/** Milisegundos que faltan para poder intentar de nuevo (0 si no hay bloqueo). */
export function getLockRemainingMs(now = Date.now()): number {
  const record = readRecord();
  return record ? Math.max(0, record.lockedUntil - now) : 0;
}

/** Intentos que quedan antes del próximo bloqueo. */
export function getRemainingAttempts(): number {
  const record = readRecord();
  return record ? Math.max(0, MAX_FAILURES - record.failures) : MAX_FAILURES;
}

/** Define (o redefine) la contraseña. Devuelve un mensaje de error o null. */
export async function setAdminPassword(password: string): Promise<string | null> {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  }
  const salt = window.crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const hash = await derive(password, salt, PBKDF2_ITERATIONS);
  writeRecord({
    v: 1,
    salt: toBase64(salt),
    hash: toBase64(hash),
    iterations: PBKDF2_ITERATIONS,
    failures: 0,
    lockLevel: 0,
    lockedUntil: 0,
  });
  return null;
}

export async function verifyAdminPassword(password: string): Promise<VerifyResult> {
  const record = readRecord();
  if (!record) {
    return { ok: false, reason: 'no-password' };
  }

  const now = Date.now();
  if (record.lockedUntil > now) {
    return { ok: false, reason: 'locked', retryInMs: record.lockedUntil - now };
  }

  const candidate = await derive(password, fromBase64(record.salt), record.iterations);
  // Se relee por si otra pestaña cambió el estado mientras se derivaba la clave.
  const fresh = readRecord() ?? record;

  if (constantTimeEqual(candidate, fromBase64(fresh.hash))) {
    writeRecord({ ...fresh, failures: 0, lockLevel: 0, lockedUntil: 0 });
    return { ok: true };
  }

  const failures = fresh.failures + 1;
  if (failures >= MAX_FAILURES) {
    const waitMs = BASE_LOCK_MS * 2 ** fresh.lockLevel;
    writeRecord({
      ...fresh,
      failures: 0,
      lockLevel: fresh.lockLevel + 1,
      lockedUntil: Date.now() + waitMs,
    });
    return { ok: false, reason: 'locked', retryInMs: waitMs };
  }

  writeRecord({ ...fresh, failures });
  return { ok: false, reason: 'wrong', remainingAttempts: MAX_FAILURES - failures };
}

/** Cambia la contraseña tras comprobar la actual (cuenta como intento). */
export async function changeAdminPassword(
  current: string,
  next: string
): Promise<VerifyResult | { ok: false; reason: 'invalid'; message: string }> {
  if (next.length < MIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      reason: 'invalid',
      message: `La nueva contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`,
    };
  }
  const result = await verifyAdminPassword(current);
  if (!result.ok) {
    return result;
  }
  await setAdminPassword(next);
  return { ok: true };
}
