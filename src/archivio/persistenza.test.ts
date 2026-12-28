import { describe, expect, it } from 'vitest';
import { chiediPersistenza } from './persistenza';

describe('chiediPersistenza', () => {
  it('riporta la risposta del browser', async () => {
    expect(await chiediPersistenza({ persist: async () => true })).toBe('concessa');
    expect(await chiediPersistenza({ persist: async () => false })).toBe('negata');
  });

  it('tratta un errore come un rifiuto', async () => {
    const persist = () => Promise.reject(new Error('contesto non sicuro'));
    expect(await chiediPersistenza({ persist })).toBe('negata');
  });

  it('riconosce i browser che non la supportano', async () => {
    expect(await chiediPersistenza({} as StorageManager)).toBe('non-supportata');
  });
});
