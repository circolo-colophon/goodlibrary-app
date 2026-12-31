import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from './sito';

/** Raccoglie errori e violazioni della CSP avvenuti nella pagina. */
function errori(pagina: Page): string[] {
  const raccolti: string[] = [];
  pagina.on('console', (m) => m.type() === 'error' && raccolti.push(m.text()));
  pagina.on('pageerror', (e) => raccolti.push(e.message));
  return raccolti;
}

test('i dati restano dopo la chiusura e riapertura del browser', async ({
  playwright,
  browserName,
  banco,
}) => {
  const profilo = await mkdtemp(join(tmpdir(), 'goodlibrary-'));
  try {
    const prima = await playwright[browserName].launchPersistentContext(profilo);
    const pagina = await prima.newPage();
    await pagina.goto(banco.url);
    const scritto = await pagina.evaluate(async () => {
      const { apri, creaLibro } = window.banco;
      const libro = creaLibro({ titolo: 'Il faro di carta', generi: ['Romanzo'] }, null);
      const tela = document.createElement('canvas');
      const foto = await new Promise<Blob | null>((fatto) => tela.toBlob(fatto, 'image/jpeg'));
      if (!foto) throw new Error('canvas');
      await apri().salva('libri', libro);
      await apri().salvaCopertina(libro.id, foto);
      return libro;
    });
    await prima.close();

    const dopo = await playwright[browserName].launchPersistentContext(profilo);
    const riaperta = await dopo.newPage();
    await riaperta.goto(banco.url);
    const letto = await riaperta.evaluate(async (id) => {
      const archivio = window.banco.apri();
      const copertina = await archivio.leggiCopertina(id);
      const immagine = copertina && (await createImageBitmap(copertina));
      return { libro: await archivio.leggi('libri', id), larghezza: immagine?.width };
    }, scritto.id);
    await dopo.close();
    expect(letto).toEqual({ libro: scritto, larghezza: 300 });
  } finally {
    await rm(profilo, { recursive: true, force: true });
  }
});

test('le regole dell’archivio valgono anche su IndexedDB', async ({ page, banco }) => {
  const raccolti = errori(page);
  await page.goto(banco.url);
  const esito = await page.evaluate(async () => {
    const { apri, creaCitazione, creaLettura, creaLibro, creaUtente, esporta, importa } =
      window.banco;
    const archivio = apri('uno');
    // Il telefono passa da Bruno ad Anna: nell'archivio ci sono i dati di tutti e due.
    const foto = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2, 5, 0xff, 0xd9])]);
    await archivio.scriviMeta('accesso', { login: 'bruno' });
    const suo = creaLibro({ titolo: 'Mare', copertina: true }, 'bruno');
    const sua = creaLettura({ libroId: suo.id, utente: 'bruno', stato: 'letto' });
    await archivio.salva('libri', suo);
    await archivio.salva('letture', sua);
    await archivio.salvaCopertina(suo.id, foto);

    await archivio.scriviMeta('accesso', { login: 'anna' });
    const libro = creaLibro({ titolo: 'Il faro' }, 'anna');
    const mia = creaLettura({ libroId: libro.id, utente: 'anna', stato: 'letto' });
    await archivio.salva('libri', libro);
    await archivio.salva('letture', mia);
    const frase = { libroId: libro.id, utente: 'anna', testo: 'Il vento.', pagina: 7 };
    await archivio.salva('citazioni', creaCitazione(frase));
    // Bruno è un amico, ma il suo profilo qui non si può scrivere: basta che sia lui a gestire.
    const gestisce = { circolo: { dati: { gestisce: 'bruno' } } };
    await archivio.scriviMeta('sync', gestisce);
    await archivio.salva('utenti', creaUtente('anna', 'Anna', [libro.id]));
    const rifiuto = await archivio.cancellaLibro(suo.id).catch((e: Error) => e.name);
    const copia = await archivio.copiaLibro(suo.id, { stato: 'da-leggere' });

    const { zip } = await esporta(archivio);
    const altro = apri('due');
    await altro.scriviMeta('accesso', { login: 'anna' });
    const importati = await importa(altro, zip);

    await archivio.cancellaLibro(libro.id);
    return {
      rifiuto,
      importati,
      copiata: (await altro.leggiCopertina(copia.libro.id))?.size,
      rimasti: (await archivio.elenca('libri')).dati.map((l) => `${l.titolo} ${l.creatoDa}`).sort(),
      letture: (await archivio.elenca('letture')).dati.length,
      citazioni: (await archivio.elenca('citazioni')).dati.length,
      copie: (await archivio.leggi('utenti', 'anna'))?.copie,
    };
  });
  expect(esito).toEqual({
    rifiuto: 'ErroreNonTuo',
    // Due libri, due letture, una citazione, una copertina e il profilo: nulla di Bruno.
    importati: {
      aggiunti: 7,
      libri: 2,
      letture: 2,
      citazioni: 1,
      uguali: 0,
      diversi: [],
      scartati: [],
    },
    copiata: 9,
    rimasti: ['Mare anna', 'Mare bruno'],
    letture: 2,
    citazioni: 0,
    copie: [],
  });
  expect(raccolti).toEqual([]);
});

test('2.000 libri si caricano in meno di 500 ms', async ({ page, banco }) => {
  await page.goto(banco.url);
  await page.evaluate(async () => {
    const { apri, creaLibro } = window.banco;
    const oggetti = Array.from({ length: 2000 }, (_, i) => ({
      tipo: 'libri' as const,
      dati: creaLibro(
        {
          titolo: `Libro inventato numero ${i}`,
          autori: ['Anna Verdi', 'Bruno Bianchi'],
          editore: 'Edizioni Inventate',
          annoEdizione: 1950 + (i % 70),
          generi: ['Romanzo'],
          altro: 'Copertina rigida con sovraccoperta. '.repeat(5),
        },
        null,
      ),
    }));
    await apri('tanti').aggiungiMancanti(oggetti);
  });
  // Pagina nuova: si misura anche l'apertura dell'archivio, come al primo avvio.
  await page.reload();
  const { quanti, tempo } = await page.evaluate(async () => {
    const inizio = performance.now();
    const { dati } = await window.banco.apri('tanti').elenca('libri');
    return { quanti: dati.length, tempo: performance.now() - inizio };
  });
  console.log(`2.000 libri in ${Math.round(tempo)} ms`);
  expect(quanti).toBe(2000);
  expect(tempo).toBeLessThan(500);
});

test('la miniatura è piccola, dritta e senza la posizione GPS', async ({ page, banco }) => {
  const raccolti = errori(page);
  await page.goto(banco.url);
  const esito = await page.evaluate(async () => {
    // Una "foto" orizzontale: metà sinistra rossa, metà destra blu, con un po' di grana.
    const tela = document.createElement('canvas');
    tela.width = 2400;
    tela.height = 1600;
    const disegno = tela.getContext('2d');
    if (!disegno) throw new Error('canvas');
    disegno.fillStyle = '#f00';
    disegno.fillRect(0, 0, 1200, 1600);
    disegno.fillStyle = '#00f';
    disegno.fillRect(1200, 0, 1200, 1600);
    for (let i = 0; i < 60_000; i++) {
      disegno.fillStyle = `rgb(${(i * 37) % 256} ${(i * 91) % 256} ${(i * 53) % 256} / 0.3)`;
      disegno.fillRect((i * 7919) % 2400, (i * 104_729) % 1600, 6, 6);
    }
    const jpeg = await new Promise<Blob | null>((fatto) => tela.toBlob(fatto, 'image/jpeg', 0.95));
    if (!jpeg) throw new Error('canvas');

    // EXIF scritto a mano: ruotata di 90 gradi (orientamento 6) e latitudine 45° 24' 0" nord.
    const tiff = new DataView(new ArrayBuffer(92));
    const voce = (dove: number, campo: number, tipo: number, quanti: number, valore: number) => {
      tiff.setUint16(dove, campo);
      tiff.setUint16(dove + 2, tipo);
      tiff.setUint32(dove + 4, quanti);
      if (tipo === 3) tiff.setUint16(dove + 8, valore);
      else tiff.setUint32(dove + 8, valore);
    };
    tiff.setUint32(0, 0x4d4d002a);
    tiff.setUint32(4, 8);
    tiff.setUint16(8, 2);
    voce(10, 0x0112, 3, 1, 6);
    voce(22, 0x8825, 4, 1, 38);
    tiff.setUint16(38, 2);
    voce(40, 1, 2, 2, 0x4e000000);
    voce(52, 2, 5, 3, 68);
    for (const [i, n] of [45, 1, 24, 1, 0, 1].entries()) tiff.setUint32(68 + i * 4, n);
    const testa = new Uint8Array([0xff, 0xe1, 0, 100, 0x45, 0x78, 0x69, 0x66, 0, 0]);
    const foto = new Blob([jpeg.slice(0, 2), testa, tiff.buffer, jpeg.slice(2)]);

    const miniatura = await window.banco.creaMiniatura(foto);
    const immagine = await createImageBitmap(miniatura);
    disegno.drawImage(immagine, 0, 0);
    const colore = (x: number, y: number) => {
      const [rosso = 0, , blu = 0] = disegno.getImageData(x, y, 1, 1).data;
      return rosso > blu ? 'rosso' : 'blu';
    };
    const contiene = async (blob: Blob, cercato: string) =>
      new TextDecoder('latin1').decode(await blob.arrayBuffer()).includes(cercato);
    const png = await new Promise<Blob | null>((fatto) => tela.toBlob(fatto));
    const errata = window.banco.creaMiniatura(new Blob(['testo'])).catch((e: Error) => e.message);
    return {
      exifPrima: await contiene(foto, 'Exif'),
      exifDopo: await contiene(miniatura, 'Exif'),
      misure: [immagine.width, immagine.height],
      alto: colore(200, 30),
      basso: colore(200, 570),
      peso: miniatura.size,
      tipo: miniatura.type,
      daPng: png && (await window.banco.creaMiniatura(png)).type,
      errata: await errata,
    };
  });
  console.log(`miniatura di ${Math.round(esito.peso / 1000)} kB`);
  expect(esito).toMatchObject({
    exifPrima: true,
    exifDopo: false,
    misure: [400, 600],
    alto: 'rosso',
    basso: 'blu',
    tipo: 'image/jpeg',
    daPng: 'image/jpeg',
    errata: 'Questa immagine non si può aprire.',
  });
  expect(esito.peso).toBeLessThan(100_000);
  expect(raccolti).toEqual([]);
});

test('l’archivio di prima delle citazioni si aggiorna, e una versione vecchia non le perde', async ({
  page,
  banco,
}) => {
  const raccolti = errori(page);
  await page.goto(banco.url);
  const esito = await page.evaluate(async () => {
    const { apri, apriDiPrima, creaCitazione, creaLibro } = window.banco;
    const libro = creaLibro({ titolo: 'Il faro di carta' }, 'anna');
    const riga = { id: libro.id, dati: libro, base: null, modificato: true, cancellato: false };
    const prima = apriDiPrima('vecchio');
    await prima.table('meta').put({ id: 'accesso', valore: { login: 'anna' } });
    await prima.table('libri').put(riga);

    // La scheda di prima è ancora aperta mentre un'altra ha già la versione nuova.
    const nuovo = apri('vecchio');
    const trovato = await nuovo.leggi('libri', libro.id);
    const testo = 'Il vento sa la strada.';
    const citazione = creaCitazione({ libroId: libro.id, utente: 'anna', testo, pagina: 7 });
    await nuovo.salva('citazioni', citazione);
    await prima.table('libri').put({ ...riga, dati: { ...libro, titolo: 'Il faro' } });

    // E poi riapre l'app una versione vecchia, da capo.
    const ancora = apriDiPrima('vecchio');
    const visto = (await ancora.table('libri').get(libro.id)) as { dati: { titolo: string } };
    await ancora.table('meta').put({ id: 'altro', valore: 1 });
    ancora.close();
    const { dati } = await apri('vecchio').elenca('citazioni');
    return {
      trovato: trovato?.titolo,
      visto: visto.dati.titolo,
      citazioni: dati.map((c) => c.testo),
    };
  });
  expect(esito).toEqual({
    trovato: 'Il faro di carta',
    visto: 'Il faro',
    citazioni: ['Il vento sa la strada.'],
  });
  expect(raccolti).toEqual([]);
});
