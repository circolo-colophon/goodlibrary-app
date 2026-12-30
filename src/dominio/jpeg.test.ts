import { describe, expect, it } from 'vitest';
import { copertinaRicevuta, PESO_MASSIMO_COPERTINA, senzaMetadati } from './jpeg';

const testo = (t: string) => [...t].map((c) => c.charCodeAt(0));
const segmento = (marcatore: number, dati: number[]) => [
  0xff,
  marcatore,
  (dati.length + 2) >> 8,
  (dati.length + 2) & 0xff,
  ...dati,
];

const INIZIO = [0xff, 0xd8];
const FINE = [0xff, 0xd9];
const JFIF = segmento(0xe0, testo('JFIF\0resto'));
const EXIF = segmento(0xe1, testo('Exif\0\0GPS 45.4,11.9'));
const ICC = segmento(0xe2, testo('ICC_PROFILE\0colori'));
const MPF = segmento(0xe2, testo('MPF\0anteprima'));
const IPTC = segmento(0xed, testo('Photoshop 3.0'));
const COMMENTO = segmento(0xfe, testo('scattata a casa'));
const TABELLA = segmento(0xdb, [1, 2, 3]);
// Dati compressi con uno zero di riempimento e un punto di ripresa, che non sono marcatori veri.
const SCANSIONE = [...segmento(0xda, [1, 2]), 7, 0xff, 0x00, 8, 0xff, 0xd3, 9];

describe('senzaMetadati', () => {
  it('toglie tutto tranne immagine e profilo colore', () => {
    const jpeg = [INIZIO, JFIF, EXIF, ICC, MPF, IPTC, COMMENTO, TABELLA, SCANSIONE].flat();
    // Tabelle e metadati possono comparire anche tra due scansioni.
    const finale = [TABELLA, EXIF, SCANSIONE, FINE, INIZIO, EXIF, FINE].flat();
    const pulito = senzaMetadati(new Uint8Array([...jpeg, ...finale]));
    const atteso = [INIZIO, JFIF, ICC, TABELLA, SCANSIONE, TABELLA, SCANSIONE, FINE].flat();
    expect([...pulito]).toEqual(atteso);
    expect([...senzaMetadati(pulito)]).toEqual(atteso);
  });

  it('rifiuta ciò che non è un JPEG completo', () => {
    expect(() => senzaMetadati(new Uint8Array(testo('\x89PNG')))).toThrow('non è un JPEG');
    expect(() => senzaMetadati(new Uint8Array())).toThrow('non è un JPEG');
    expect(() => senzaMetadati(new Uint8Array([...INIZIO, ...EXIF]))).toThrow('incompleto');
    const tagliato = new Uint8Array([...INIZIO, ...EXIF.slice(0, 9)]);
    expect(() => senzaMetadati(tagliato)).toThrow('incompleto');
    expect(() => senzaMetadati(new Uint8Array([...INIZIO, 1, 2]))).toThrow('danneggiato');
  });
});

describe('copertine che arrivano da fuori', () => {
  /** Un JPEG che dichiara queste misure. */
  const con = (alto: number, largo: number, marcatore = 0xc0) =>
    new Uint8Array([
      ...[0xff, 0xd8, 0xff, marcatore, 0, 8, 8, alto >> 8, alto & 255, largo >> 8, largo & 255, 0],
      ...[0xff, 0xda, 0, 2, 1, 0xff, 0xd9],
    ]);

  it('accetta quelle dell’app e rifiuta le immagini enormi', () => {
    expect(copertinaRicevuta(con(1200, 800))).toEqual(con(1200, 800));
    for (const marcatore of [0xc0, 0xc2]) {
      expect(() => copertinaRicevuta(con(65_500, 65_500, marcatore))).toThrow('troppo grande');
      expect(() => copertinaRicevuta(con(10, 65_500, marcatore))).toThrow('troppo grande');
    }
    // Le foto fatte qui non hanno questo limite.
    expect(senzaMetadati(con(5000, 3000))).toEqual(con(5000, 3000));
    expect(() => copertinaRicevuta(new Uint8Array(PESO_MASSIMO_COPERTINA + 1))).toThrow('pesante');
  });
});
