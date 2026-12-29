import { expect, it } from 'vitest';
import { cifra, impronta, type Rinnovo, segui } from './chiave';

const chiave = (segno: string) => `github_pat_circolo_${segno.repeat(24)}`;
const nuova = (segno: string) => ({ chiave: chiave(segno), scadenza: '2027-12-29' });

it('l’impronta è stabile, diversa per ogni chiave e non la contiene', async () => {
  expect(await impronta(chiave('a'))).toMatch(/^[0-9a-f]{16}$/);
  expect(await impronta(chiave('a'))).toBe(await impronta(chiave('a')));
  expect(await impronta(chiave('a'))).not.toBe(await impronta(chiave('b')));
});

it('chi ha la vecchia trova la nuova, anche saltandone qualcuna; gli altri no', async () => {
  const rinnovi = [await cifra(chiave('a'), nuova('b')), await cifra(chiave('b'), nuova('c'))];
  expect(await segui(rinnovi, chiave('a'))).toEqual(nuova('c'));
  expect(await segui(rinnovi, chiave('b'))).toEqual(nuova('c'));
  expect(await segui(rinnovi, chiave('c'))).toBeNull();
  expect(await segui(rinnovi, chiave('z'))).toBeNull();
  expect(JSON.stringify(rinnovi)).not.toContain('github_pat_');
});

it('due rinnovi uguali non si somigliano: sale e iv sono sempre nuovi', async () => {
  const [x, y] = [await cifra(chiave('a'), nuova('b')), await cifra(chiave('a'), nuova('b'))];
  expect(x.cifrato).not.toBe(y.cifrato);
  expect(x.sale).not.toBe(y.sale);
  expect(x.iv).not.toBe(y.iv);
});

it('un rinnovo manomesso o in tondo non porta da nessuna parte', async () => {
  const buono = await cifra(chiave('a'), nuova('b'));
  const cambia = (testo: string) => (testo[5] === 'A' ? 'B' : 'A') + testo.slice(1);
  for (const campo of ['sale', 'iv', 'cifrato'] as const) {
    const guasto: Rinnovo = { ...buono, [campo]: cambia(buono[campo]) };
    if (guasto[campo] === buono[campo]) guasto[campo] = `C${buono[campo].slice(1)}`;
    expect(await segui([guasto], chiave('a'))).toBeNull();
  }
  const tondo = [buono, await cifra(chiave('b'), nuova('a'))];
  await expect(segui(tondo, chiave('a'))).resolves.toBeDefined();
});
