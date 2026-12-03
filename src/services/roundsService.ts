import { flipMultipleCoins } from '../utils/random';
import type { RoundRecord } from '../utils/stats';
import { ROUND_SIZE } from '../config/round';
import type { Firestore } from 'firebase/firestore';

/**
 * ÚNICA frontera con el almacenamiento de rondas: Firestore (colección `rounds`).
 * Firebase se importa de forma diferida para que la página `/` no lo cargue.
 * El id del documento ES el id de la ronda; no se guarda como campo.
 */

/** @deprecated Ya no se usa localStorage para las rondas. */
export const ROUNDS_STORAGE_KEY = 'binomial_demo_rounds';
/** @deprecated Ya no se usa BroadcastChannel: la sincronía la da Firestore. */
export const LIVE_CHANNEL_NAME = 'binomial-live-channel';

const SUBMIT_CONFIRM_TIMEOUT_MS = 8000;
const BATCH_LIMIT = 500;

/** El docente no tiene permiso (o no hay sesión) para reiniciar las rondas. */
export class RoundsPermissionError extends Error {
  /** 'no-session': no hay sesión iniciada. 'denied': la cuenta no tiene permiso. */
  readonly reason: 'no-session' | 'denied';
  constructor(reason: 'no-session' | 'denied' = 'denied') {
    super(
      reason === 'no-session'
        ? 'Inicia sesión con Google para reiniciar las rondas.'
        : 'Esta cuenta no tiene permiso para reiniciar.'
    );
    this.name = 'RoundsPermissionError';
    this.reason = reason;
  }
}

let latestRounds: RoundRecord[] = [];

let firestoreDb: Firestore | null = null;

async function loadFirestore() {
  const [cfg, fs] = await Promise.all([import('../config/firebase'), import('firebase/firestore')]);
  if (!firestoreDb) {
    // Caché persistente multipestaña: recargar /en-vivo no vuelve a leer todas las rondas.
    firestoreDb = fs.initializeFirestore(cfg.getFirebaseApp(), {
      localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }),
    });
  }
  return { db: firestoreDb, col: cfg.ROUNDS_COLLECTION, fs, cfg };
}

function errorCode(error: unknown): string {
  return typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code: unknown }).code)
    : '';
}

function isValidRoundRecord(item: unknown): item is RoundRecord {
  if (typeof item !== 'object' || item === null) {
    return false;
  }

  const candidate = item as Partial<RoundRecord>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.n === 'number' &&
    typeof candidate.caras === 'number' &&
    typeof candidate.sellos === 'number' &&
    Array.isArray(candidate.secuencia) &&
    typeof candidate.createdAt === 'number'
  );
}

function generateRoundIdFallback(): string {
  const bytes = new Uint8Array(12);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * @deprecated Devuelve la última lista recibida de Firestore (en memoria); vacía hasta el primer snapshot.
 */
export function getLocalRounds(): RoundRecord[] {
  return latestRounds;
}

export async function submitRound(
  record: Omit<RoundRecord, 'id'>
): Promise<RoundRecord> {
  const { db, col, fs } = await loadFirestore();
  const ref = fs.doc(fs.collection(db, col));
  const savedRecord: RoundRecord = { id: ref.id, ...record };

  const write = fs.setDoc(ref, {
    n: record.n,
    caras: record.caras,
    sellos: record.sellos,
    secuencia: record.secuencia,
    createdAt: record.createdAt,
  });

  // Con mala red la confirmación puede tardar: la escritura queda en la cola del SDK y se
  // envía al reconectar. Solo los errores reales (permisos, datos inválidos) rechazan.
  let timer: number | undefined;
  const timeout = new Promise<'timeout'>((resolve) => {
    timer = window.setTimeout(() => resolve('timeout'), SUBMIT_CONFIRM_TIMEOUT_MS);
  });
  write.catch(() => {});
  try {
    await Promise.race([write, timeout]);
  } finally {
    window.clearTimeout(timer);
  }

  return savedRecord;
}

export function subscribeToRounds(
  onUpdate: (rounds: RoundRecord[]) => void,
  onError?: (error: unknown) => void
): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  let cancelled = false;
  let unsubscribe: (() => void) | null = null;

  void loadFirestore()
    .then(({ db, col, fs }) => {
      if (cancelled) return;
      const q = fs.query(fs.collection(db, col), fs.orderBy('createdAt'));
      unsubscribe = fs.onSnapshot(
        q,
        (snapshot) => {
          const rounds: RoundRecord[] = [];
          snapshot.forEach((d) => {
            const candidate = { ...d.data(), id: d.id };
            if (isValidRoundRecord(candidate)) {
              rounds.push(candidate);
            }
          });
          latestRounds = rounds;
          onUpdate(rounds);
        },
        (error) => onError?.(error)
      );
    })
    .catch((error: unknown) => {
      if (!cancelled) onError?.(error);
    });

  return () => {
    cancelled = true;
    unsubscribe?.();
    unsubscribe = null;
  };
}

export async function addSimulatedRounds(count: number): Promise<RoundRecord[]> {
  if (!Number.isInteger(count) || count <= 0) {
    return [];
  }

  const { db, col, fs, cfg } = await loadFirestore();
  const { getAuth } = await import('firebase/auth');
  if (!getAuth(cfg.getFirebaseApp()).currentUser) {
    throw new RoundsPermissionError('no-session');
  }
  const now = Date.now();
  const added: RoundRecord[] = [];

  for (let i = 0; i < count; i++) {
    const secuencia = flipMultipleCoins(ROUND_SIZE);
    let caras = 0;
    for (const face of secuencia) {
      if (face === 'C') {
        caras += 1;
      }
    }

    added.push({
      id: fs.doc(fs.collection(db, col)).id || generateRoundIdFallback(),
      n: ROUND_SIZE,
      caras,
      sellos: ROUND_SIZE - caras,
      secuencia,
      createdAt: now + i,
    });
  }

  for (let from = 0; from < added.length; from += BATCH_LIMIT) {
    const batch = fs.writeBatch(db);
    for (const r of added.slice(from, from + BATCH_LIMIT)) {
      batch.set(fs.doc(db, col, r.id), {
        n: r.n,
        caras: r.caras,
        sellos: r.sellos,
        secuencia: r.secuencia,
        createdAt: r.createdAt,
        // Marca de demo: las reglas solo dejan crear documentos con este campo al docente.
        simulada: true,
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      if (errorCode(error) === 'permission-denied') {
        throw new RoundsPermissionError('denied');
      }
      throw error;
    }
  }

  return added;
}

/** Borra todas las rondas. Exige sesión iniciada; sin permiso lanza RoundsPermissionError. */
export async function clearAllRounds(): Promise<void> {
  const { db, col, fs, cfg } = await loadFirestore();
  const { getAuth } = await import('firebase/auth');
  if (!getAuth(cfg.getFirebaseApp()).currentUser) {
    throw new RoundsPermissionError('no-session');
  }

  try {
    const snapshot = await fs.getDocs(fs.collection(db, col));
    const refs = snapshot.docs.map((d) => d.ref);
    for (let from = 0; from < refs.length; from += BATCH_LIMIT) {
      const batch = fs.writeBatch(db);
      for (const ref of refs.slice(from, from + BATCH_LIMIT)) {
        batch.delete(ref);
      }
      await batch.commit();
    }
  } catch (error) {
    if (errorCode(error) === 'permission-denied') {
      throw new RoundsPermissionError();
    }
    throw error;
  }
}

/** @deprecated Usa clearAllRounds(). Se conserva por compatibilidad y delega en ella. */
export function clearLocalRounds(): void {
  void clearAllRounds().catch(() => {});
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportRoundsToCSV(rounds: RoundRecord[]): void {
  if (typeof window === 'undefined' || rounds.length === 0) {
    return;
  }

  const header = 'id,fecha_iso,n,caras,sellos,secuencia';
  const rows = rounds.map((r) => {
    const isoDate = new Date(r.createdAt).toISOString();
    const seqStr = r.secuencia.join('-');
    return [
      escapeCsvCell(r.id),
      escapeCsvCell(isoDate),
      escapeCsvCell(r.n),
      escapeCsvCell(r.caras),
      escapeCsvCell(r.sellos),
      escapeCsvCell(seqStr),
    ].join(',');
  });

  const csvWithBom = `\uFEFF${[header, ...rows].join('\r\n')}`;
  const blob = new Blob([csvWithBom], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = 'banco-datos-binomial-n20.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
