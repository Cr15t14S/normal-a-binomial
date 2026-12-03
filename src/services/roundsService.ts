import { flipMultipleCoins } from '../utils/random';
import type { RoundRecord } from '../utils/stats';
import { ROUND_SIZE } from '../config/round';

export const ROUNDS_STORAGE_KEY = 'binomial_demo_rounds';
export const LIVE_CHANNEL_NAME = 'binomial-live-channel';
const SIMULATED_LATENCY_MS = 250;

type RoundsListener = (rounds: RoundRecord[]) => void;
const inTabListeners = new Set<RoundsListener>();

function generateRoundId(): string {
  if (typeof window !== 'undefined' && typeof window.crypto?.randomUUID === 'function') {
    return window.crypto.randomUUID();
  }

  const bytes = new Uint8Array(12);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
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

function broadcastChange(payload: unknown): void {
  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel(LIVE_CHANNEL_NAME);
    channel.postMessage(payload);
    channel.close();
  }

  const latest = getLocalRounds();
  for (const listener of inTabListeners) {
    listener(latest);
  }
}

export function getLocalRounds(): RoundRecord[] {
  if (typeof window === 'undefined') {
    return [];
  }

  try {
    const raw = window.localStorage.getItem(ROUNDS_STORAGE_KEY);
    if (!raw) {
      return [];
    }

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter(isValidRoundRecord);
  } catch {
    return [];
  }
}

export async function submitRound(
  record: Omit<RoundRecord, 'id'>
): Promise<RoundRecord> {
  await new Promise<void>((resolve) => {
    window.setTimeout(resolve, SIMULATED_LATENCY_MS);
  });

  const savedRecord: RoundRecord = {
    id: generateRoundId(),
    ...record,
  };

  const existing = getLocalRounds();
  existing.push(savedRecord);

  window.localStorage.setItem(ROUNDS_STORAGE_KEY, JSON.stringify(existing));
  broadcastChange({ type: 'round-added', round: savedRecord });

  return savedRecord;
}

export function subscribeToRounds(
  onUpdate: (rounds: RoundRecord[]) => void,
  // Parámetro opcional compatible hacia atrás. En la versión local nunca se invoca;
  // lo usará la versión con Firestore para avisar de errores de conexión.
  onError?: (error: unknown) => void
): () => void {
  void onError;
  if (typeof window === 'undefined') {
    return () => {};
  }

  onUpdate(getLocalRounds());
  inTabListeners.add(onUpdate);

  const channel =
    typeof BroadcastChannel !== 'undefined'
      ? new BroadcastChannel(LIVE_CHANNEL_NAME)
      : null;

  const handleChannelMessage = (): void => {
    onUpdate(getLocalRounds());
  };

  const handleStorage = (event: StorageEvent): void => {
    if (event.key === ROUNDS_STORAGE_KEY || event.key === null) {
      onUpdate(getLocalRounds());
    }
  };

  channel?.addEventListener('message', handleChannelMessage);
  window.addEventListener('storage', handleStorage);

  return () => {
    inTabListeners.delete(onUpdate);
    channel?.removeEventListener('message', handleChannelMessage);
    channel?.close();
    window.removeEventListener('storage', handleStorage);
  };
}

export async function addSimulatedRounds(count: number): Promise<RoundRecord[]> {
  if (!Number.isInteger(count) || count <= 0) {
    return [];
  }

  await new Promise<void>((resolve) => {
    window.setTimeout(resolve, 120);
  });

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
      id: generateRoundId(),
      n: ROUND_SIZE,
      caras,
      sellos: ROUND_SIZE - caras,
      secuencia,
      createdAt: now + i,
    });
  }

  const updated = [...getLocalRounds(), ...added];
  window.localStorage.setItem(ROUNDS_STORAGE_KEY, JSON.stringify(updated));
  broadcastChange({ type: 'rounds-batch-added', count: added.length });

  return added;
}

export function clearLocalRounds(): void {
  if (typeof window === 'undefined') {
    return;
  }

  window.localStorage.removeItem(ROUNDS_STORAGE_KEY);
  broadcastChange({ type: 'rounds-cleared' });
}

/** Borra todas las rondas. Asíncrona para que la versión remota pueda fallar y el llamador lo maneje. */
export async function clearAllRounds(): Promise<void> {
  clearLocalRounds();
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
