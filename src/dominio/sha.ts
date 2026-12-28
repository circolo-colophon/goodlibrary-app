/**
 * SHA-1 in JavaScript. `crypto.subtle` lo farebbe, ma in modo asincrono: IndexedDB chiude la
 * transazione se nel frattempo si aspetta altro. Qui serve solo a riconoscere i file, come fa git.
 */
export function sha1(byte: Uint8Array): string {
  const blocchi = Math.ceil((byte.length + 9) / 64);
  const dati = new Uint8Array(blocchi * 64);
  dati.set(byte);
  dati[byte.length] = 0x80;
  const vista = new DataView(dati.buffer);
  vista.setUint32(dati.length - 8, Math.floor(byte.length / 2 ** 29));
  vista.setUint32(dati.length - 4, byte.length << 3);

  const stato = new Uint32Array([0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0]);
  const w = new Uint32Array(80);
  const ruota = (n: number, bit: number) => (n << bit) | (n >>> (32 - bit));
  const parola = (i: number) => w[i] ?? 0;
  for (let blocco = 0; blocco < dati.length; blocco += 64) {
    for (let i = 0; i < 80; i++) {
      w[i] =
        i < 16
          ? vista.getUint32(blocco + i * 4)
          : ruota(parola(i - 3) ^ parola(i - 8) ^ parola(i - 14) ^ parola(i - 16), 1);
    }
    let [a = 0, b = 0, c = 0, d = 0, e = 0] = stato;
    for (let i = 0; i < 80; i++) {
      const [f, k] =
        i < 20
          ? [(b & c) | (~b & d), 0x5a827999]
          : i < 40
            ? [b ^ c ^ d, 0x6ed9eba1]
            : i < 60
              ? [(b & c) | (b & d) | (c & d), 0x8f1bbcdc]
              : [b ^ c ^ d, 0xca62c1d6];
      const nuovo = (ruota(a, 5) + f + e + k + parola(i)) | 0;
      [a, b, c, d, e] = [nuovo, a, ruota(b, 30), c, d];
    }
    for (const [i, n] of [a, b, c, d, e].entries()) stato[i] = (stato[i] ?? 0) + n;
  }
  return Array.from(stato, (n) => n.toString(16).padStart(8, '0')).join('');
}

/** Lo SHA che git, e quindi GitHub, assegna a un file con questo contenuto. */
export function shaDiGit(contenuto: Uint8Array | string): string {
  const byte = typeof contenuto === 'string' ? new TextEncoder().encode(contenuto) : contenuto;
  const testa = new TextEncoder().encode(`blob ${byte.length}\0`);
  const tutto = new Uint8Array(testa.length + byte.length);
  tutto.set(testa);
  tutto.set(byte, testa.length);
  return sha1(tutto);
}
