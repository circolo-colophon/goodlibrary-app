import { describe, expect, it } from 'vitest';
import { sha1 } from '../dominio/sha';
import { daBase64url, inBase64url, leggiInvito, scriviInvito } from './invito';

const token = `github_pat_${'aB3_'.repeat(20)}`;
const invito = { token, id: 'marco', nome: 'Marco', gestore: 'Anna' };
const codice = scriviInvito(invito);
const con = (parti: unknown) =>
  leggiInvito(inBase64url(new TextEncoder().encode(JSON.stringify(parti))));
const parti = () => JSON.parse(new TextDecoder().decode(daBase64url(codice))) as unknown[];

describe('il codice di un invito', () => {
  it('si rilegge uguale, anche con accenti ed emoji nel nome', () => {
    for (const nome of ['Marco', 'Łucja Dvořák', '李雷', 'Zoë 📚']) {
      for (const suo of [
        { ...invito, nome },
        { ...invito, gestore: nome },
        { ...invito, gestore: null },
      ]) {
        expect(scriviInvito(suo)).toMatch(/^[A-Za-z0-9_-]+$/);
        expect(leggiInvito(scriviInvito(suo))).toEqual(suo);
      }
    }
  });

  it('si trova da solo, nel link o in mezzo al messaggio, anche spezzato su più righe', () => {
    const link = `https://esempio.invalid/goodlibrary-app/#/invito/${codice}`;
    for (const testo of [
      codice,
      `  ${codice}\n`,
      link,
      `Ciao Marco!\n\n${link}\n\nÈ solo per te.`,
      `${codice.slice(0, 40)}\n${codice.slice(40)}`,
    ]) {
      expect(leggiInvito(testo)).toEqual(invito);
    }
  });

  it('i link mandati prima delle amicizie valgono ancora, senza dire chi gestisce', () => {
    // Scritto dalla versione precedente dell'app: [1, token, id, nome, controllo].
    const vecchi = [1, token, 'marco', 'Marco'];
    const somma = sha1(new TextEncoder().encode(JSON.stringify(vecchi))).slice(0, 8);
    expect(con([...vecchi, somma])).toEqual({ ...invito, gestore: null });
    expect(con([...vecchi, '00000000'])).toBeNull();
  });

  it('troncato in qualsiasi punto è rifiutato', () => {
    for (let i = 0; i < codice.length; i++) expect(leggiInvito(codice.slice(0, i))).toBeNull();
  });

  it('con un carattere cambiato è rifiutato', () => {
    for (let i = 0; i < codice.length; i++) {
      const altro = codice[i] === 'A' ? 'B' : 'A';
      const letto = leggiInvito(codice.slice(0, i) + altro + codice.slice(i + 1));
      // Gli ultimi bit di un codice base64 possono non contare: allora l'invito è lo stesso.
      if (letto) expect(letto).toEqual(invito);
      else expect(letto).toBeNull();
    }
  });

  it('un id che uscirebbe dalla cartella, o un nome vuoto o enorme, sono rifiutati', () => {
    for (const id of ['../anna', 'a/b', '', 'Marco', 'a.json', '.', '-a', 'x'.repeat(40), 'a\nb']) {
      expect(leggiInvito(scriviInvito({ ...invito, id }))).toBeNull();
    }
    for (const nome of ['', '   ', 'x'.repeat(41)]) {
      expect(leggiInvito(scriviInvito({ ...invito, gestore: nome }))).toBeNull();
      expect(leggiInvito(scriviInvito({ ...invito, nome }))).toBeNull();
    }
    for (const falso of ['', 'ghp_abc', `${token}\nX: y`, `${token} `]) {
      expect(leggiInvito(scriviInvito({ ...invito, token: falso }))).toBeNull();
    }
  });

  it('forme inattese, versioni future e testi qualsiasi sono rifiutati senza errori', () => {
    expect(con(parti())).toEqual(invito);
    expect(con([1, ...parti().slice(1)])).toBeNull();
    expect(con([3, ...parti().slice(1)])).toBeNull();
    expect(con([...parti(), 'altro'])).toBeNull();
    expect(con({ ...parti() })).toBeNull();
    for (const testo of ['', '#/invito/', 'ciao', '%%%', 'e30', 'bnVsbA', 'A'.repeat(5_000)]) {
      expect(leggiInvito(testo)).toBeNull();
    }
  });
});
