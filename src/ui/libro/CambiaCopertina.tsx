import { useEffect, useState } from 'react';
import { conCopertina, modificaLibro } from '../../dominio/crea';
import { FOTO_INTERA } from '../../dominio/prospettiva';
import type { Libro } from '../../dominio/schemi';
import { normalizza } from '../../ocr/foto';
import { BottoneConferma } from '../BottoneConferma';
import { EditorCopertina } from '../copertina/EditorCopertina';
import { preparaCopertina } from '../copertina/elabora';
import { proponi } from '../copertina/proponi';
import { RITOCCO_INIZIALE, type Ritocco } from '../copertina/ritocco';
import { archivio, lettore, servizio, visibili } from '../dati';
import { Finestra } from '../Finestra';
import { conFotocamera, immagineIn, PrendiFoto } from '../PrendiFoto';

/** Una modifica appena fatta alla copertina; senza `annulla` non si può tornare indietro. */
export interface CopertinaCambiata {
  testo: string;
  annulla: (() => Promise<void>) | null;
}

const attuale = async (id: string): Promise<Libro> => {
  const libro = await visibili.libro(id);
  if (!libro) throw new Error('Nel frattempo questo libro è stato cancellato.');
  return libro;
};

const messaggio = (problema: unknown) =>
  problema instanceof Error ? problema.message : 'Non riuscito.';

/** Mette, sostituisce, ritocca o toglie l'immagine di un libro già in libreria. */
export function CambiaCopertina({
  libro,
  io,
  cambiata,
}: {
  libro: Libro;
  io: string | null;
  cambiata: (esito: CopertinaCambiata) => void;
}) {
  const [aperta, setAperta] = useState(false);
  const [lavoro, setLavoro] = useState<{
    foto: Blob;
    iniziale: Ritocco;
    avviso?: string;
  } | null>(null);
  const [occupato, setOccupato] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const { id } = libro;

  const prova = async (compito: () => Promise<void>) => {
    setOccupato(true);
    setErrore(null);
    try {
      await compito();
    } catch (problema) {
      setErrore(messaggio(problema));
    } finally {
      setOccupato(false);
    }
  };
  const prendi = (file: Blob) =>
    void prova(async () => {
      const { jpeg } = await normalizza(file);
      const { ritocco, versoIncerto } = await proponi(jpeg, lettore);
      lettore.riposa();
      const avviso = versoIncerto ? 'Se la copertina è capovolta, tocca «Ruota».' : '';
      setLavoro({ foto: jpeg, iniziale: ritocco, avviso });
    });
  const ritocca = () =>
    void prova(async () => {
      const foto = await servizio.copertina(id).catch(() => null);
      if (!foto) {
        throw new Error('L’immagine non è ancora su questo dispositivo. Riprova quando c’è rete.');
      }
      // Di solito è già ritagliata: cercando i bordi si troverebbero quelli di un disegno.
      setLavoro({ foto, iniziale: { ...RITOCCO_INIZIALE, angoli: FOTO_INTERA } });
    });
  const incolla = () =>
    void prova(async () => {
      const voci = await navigator.clipboard.read().catch(() => {
        throw new Error('Il browser non permette di leggere gli appunti.');
      });
      for (const voce of voci) {
        const tipo = voce.types.find((t) => t.startsWith('image/'));
        if (tipo) return prendi(await voce.getType(tipo));
      }
      throw new Error('Negli appunti non c’è un’immagine.');
    });

  const chiudi = () => {
    setAperta(false);
    setLavoro(null);
    setErrore(null);
  };
  const salva = async (ritocco: Ritocco) => {
    if (!lavoro) return;
    const jpeg = await preparaCopertina(lavoro.foto, ritocco);
    // Quella di prima serve per annullare. Può mancare, se sta solo su GitHub e non c'è rete.
    const vecchia = await servizio.copertina(id).catch(() => null);
    const prima = await attuale(id);
    await archivio.cambiaCopertina(conCopertina(prima, true, io), jpeg);
    chiudi();
    cambiata({
      testo: prima.copertina ? 'Copertina cambiata.' : 'Copertina aggiunta.',
      annulla: prima.copertina && !vecchia ? null : () => rimetti(prima, vecchia, io),
    });
  };
  const togli = () =>
    void prova(async () => {
      const prima = await attuale(id);
      await archivio.cambiaCopertina(conCopertina(prima, false, io), null);
      chiudi();
      cambiata({
        testo: 'Copertina tolta.',
        annulla: () => rimetti(prima, 'precedente', io),
      });
    });

  const scelta = aperta && !lavoro;
  useEffect(() => {
    if (!scelta) return;
    const daAppunti = (evento: ClipboardEvent) => {
      const file = immagineIn(evento.clipboardData);
      if (!file) return;
      evento.preventDefault();
      prendi(file);
    };
    document.addEventListener('paste', daAppunti);
    return () => document.removeEventListener('paste', daAppunti);
  });

  const nome = 'Copertina';
  const telefono = conFotocamera();
  return (
    <div className="cambia-copertina">
      <button type="button" className="secondario" onClick={() => setAperta(true)}>
        {libro.copertina ? 'Cambia immagine' : 'Aggiungi la copertina'}
      </button>
      {scelta && (
        <Finestra titolo="Copertina del libro" chiudi={chiudi}>
          <div className="azioni">
            {telefono && (
              <PrendiFoto nome={nome} fotocamera prendi={prendi} secondario={false}>
                Scatta una foto
              </PrendiFoto>
            )}
            <PrendiFoto nome={nome} fotocamera={false} prendi={prendi} secondario={telefono}>
              {telefono ? 'Galleria' : 'Scegli un’immagine'}
            </PrendiFoto>
            {'clipboard' in navigator && 'read' in navigator.clipboard && (
              <button type="button" className="secondario" onClick={incolla}>
                Incolla
              </button>
            )}
            {libro.copertina && (
              <button type="button" className="secondario" onClick={ritocca}>
                Ritocca questa
              </button>
            )}
          </div>
          <p role="status">{occupato && 'Preparo l’immagine…'}</p>
          {errore && (
            <p role="alert" className="errore">
              {errore}
            </p>
          )}
          <div className="azioni">
            {libro.copertina && (
              <BottoneConferma
                domanda="Togliere la copertina? Al suo posto torna il cartoncino con titolo e autore."
                conferma="Sì, togli"
                esegui={togli}
              >
                Togli la copertina
              </BottoneConferma>
            )}
            <button type="button" className="secondario" onClick={chiudi}>
              Chiudi
            </button>
          </div>
        </Finestra>
      )}
      {lavoro && (
        <EditorCopertina
          {...lavoro}
          conferma="Salva la copertina"
          girabile
          usa={salva}
          chiudi={chiudi}
        />
      )}
    </div>
  );
}

/** Rimette la copertina di prima, con il nome di chi l'aveva messa. */
async function rimetti(prima: Libro, immagine: Blob | null | 'precedente', io: string | null) {
  const { copertina, copertinaDa, copertinaDritta } = prima;
  const campi = { copertina, copertinaDa, copertinaDritta };
  const libro = modificaLibro(await attuale(prima.id), campi, io);
  await archivio.cambiaCopertina(libro, copertina ? immagine : null);
}
