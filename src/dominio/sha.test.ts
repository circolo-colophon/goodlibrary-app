import { describe, expect, it } from 'vitest';
import { sha1, shaDiGit } from './sha';

const esadecimale = (b: ArrayBuffer) =>
  Array.from(new Uint8Array(b), (n) => n.toString(16).padStart(2, '0')).join('');

describe('sha', () => {
  it('coincide con quello del browser per ogni lunghezza vicina ai confini dei blocchi', async () => {
    for (const lunghezza of [0, 1, 3, 54, 55, 56, 57, 63, 64, 65, 119, 120, 1000, 100_003]) {
      const byte = Uint8Array.from({ length: lunghezza }, (_, i) => (i * 131 + lunghezza) % 256);
      expect(sha1(byte)).toBe(esadecimale(await crypto.subtle.digest('SHA-1', byte)));
    }
  });

  it('è lo stesso di git', () => {
    // Valori noti: `git hash-object` su un file vuoto e su "hello world".
    expect(shaDiGit('')).toBe('e69de29bb2d1d6434b8b29ae775ad8c2e48c5391');
    expect(shaDiGit('hello world\n')).toBe('3b18e512dba79e4c8300dd08aeb37f8e728b8dad');
    expect(shaDiGit('è')).toBe(shaDiGit(new Uint8Array([0xc3, 0xa8])));
  });
});
