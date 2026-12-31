import { useState } from 'react';
import { eMio } from '../../dominio/stesso';
import { z } from '../../dominio/zod';
import { useAvviso } from '../avvisi';
import { archivio, useDati, useSync } from '../dati';
import { ambiente } from '../inviti/dispositivo';
import { useVisibili } from '../visibili';
import '../amici/amici.css';

const LETTO = 'avviso-safari';
const TABELLE = ['meta'] as const;
const leggi = async () => ({ letto: await archivio.leggiMeta(LETTO, z.boolean()) });

/**
 * Su iPhone Safari cancella ciò che un sito conserva se non lo si usa per 7 giorni. Le app sulla
 * schermata Home ne sono escluse: https://webkit.org/tracking-prevention/ (riletto il 30/12/2026).
 * In Impostazioni, `fisso`, resta anche dopo «Ho capito».
 */
export function AvvisoSafari({ fisso = false }: { fisso?: boolean }) {
  const [dove] = useState(ambiente);
  const { login } = useSync();
  const dati = useVisibili();
  const riga = useDati(leggi, TABELLE);
  const suIphone = dove === 'iphone' || dove === 'interno-iphone';
  const pronto = dati && riga;
  // Senza libri né accesso non c'è ancora nulla da perdere.
  const mostra =
    suIphone &&
    pronto &&
    (fisso || !riga.letto) &&
    (Boolean(login) || dati.libri.some((libro) => eMio(libro, dati.io)));
  useAvviso('safari', mostra);
  if (!mostra) return null;
  return (
    <section className="scheda da-sapere non-installata" aria-label="App non installata">
      <p>
        <strong>GoodLibrary non è sulla schermata Home.</strong> Se non la apri per una settimana,
        l’iPhone può cancellare i libri non ancora partiti da qui, e dovresti rientrare con il tuo
        invito.{' '}
        {fisso ? 'Come installarla è scritto qui sotto.' : <a href="#/aiuto">Come evitarlo</a>}
      </p>
      {!fisso && (
        <button type="button" onClick={() => void archivio.scriviMeta(LETTO, true)}>
          Ho capito
        </button>
      )}
    </section>
  );
}
