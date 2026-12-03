export type CoinFace = 'C' | 'S';

export function flipCoin(): CoinFace {
  const buffer = new Uint8Array(1);
  window.crypto.getRandomValues(buffer);
  return (buffer[0] & 1) === 0 ? 'C' : 'S';
}

export function flipMultipleCoins(count: number): CoinFace[] {
  if (!Number.isInteger(count) || count < 0) {
    throw new RangeError('count must be a non-negative integer');
  }

  if (count === 0) {
    return [];
  }

  const results: CoinFace[] = new Array(count);
  const maxChunk = 65536;
  let offset = 0;

  while (offset < count) {
    const chunkSize = Math.min(maxChunk, count - offset);
    const buffer = new Uint8Array(chunkSize);
    window.crypto.getRandomValues(buffer);

    for (let i = 0; i < chunkSize; i++) {
      results[offset + i] = (buffer[i] & 1) === 0 ? 'C' : 'S';
    }

    offset += chunkSize;
  }

  return results;
}
