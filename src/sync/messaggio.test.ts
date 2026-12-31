import { expect, it } from 'vitest';
import { type Modificato, messaggio } from './messaggio';

const libro = (id: string, titolo = 'Il faro di carta') =>
  ({ azione: 'aggiunge', tipo: 'libri', dati: { id, titolo } }) satisfies Modificato;
const copertina = (id: string) =>
  ({ azione: 'aggiunge', tipo: 'copertine', dati: { id }, titolo: 'Il faro' }) satisfies Modificato;
const lettura = {
  azione: 'aggiorna',
  tipo: 'letture',
  dati: { id: '1' },
  titolo: 'Il faro',
} as const;

it('dice che cosa cambia in parole semplici', () => {
  expect(messaggio([libro('a')])).toBe('aggiunge "Il faro di carta"');
  expect(messaggio([lettura, lettura, lettura])).toBe('aggiorna 3 letture');
  expect(messaggio([lettura])).toBe('aggiorna una lettura di "Il faro"');
  expect(messaggio([libro('a'), libro('b'), lettura])).toBe(
    'aggiunge 2 libri, aggiorna una lettura di "Il faro"',
  );
  const citazione = { ...lettura, azione: 'aggiunge', tipo: 'citazioni' } as const;
  expect(messaggio([citazione])).toBe('aggiunge una citazione da "Il faro"');
  expect(messaggio([citazione, citazione])).toBe('aggiunge 2 citazioni');
  expect(messaggio([{ azione: 'aggiorna', tipo: 'utenti', dati: { login: 'anna' } }])).toBe(
    'aggiorna il profilo di anna',
  );
});

it('nomina una copertina solo se viaggia senza il suo libro', () => {
  expect(messaggio([libro('a'), copertina('a')])).toBe('aggiunge "Il faro di carta"');
  expect(messaggio([copertina('a')])).toBe('aggiunge la copertina di "Il faro"');
});

it('un titolo strano resta su una riga corta', () => {
  const testo = messaggio([libro('a', `Uno\ndue ${'x'.repeat(100)}`)]);
  expect(testo).toMatch(/^aggiunge "Uno due x+…"$/);
  expect(testo.length).toBeLessThan(75);
});
