import { type ReactNode, useCallback, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Libro } from '../../dominio/schemi';
import type { Estrazione } from '../../estrazione/tipi';
import { useVisibili } from '../visibili';
import { type Bozza, estraiDa } from './bozza';
import { Campo, idCampo } from './Campo';
import { useSessioneAttuale } from './contesto';
import { Ritaglio } from './Ritaglio';
import {
  type CampoScheda,
  componi,
  compresa,
  etichettaDi,
  type Gruppo,
  type Scelta,
  type Vista,
} from './scheda';

const NESSUNO: Libro[] = [];

/** Nomi già noti, anche dai libri degli amici, per il completamento e per correggere la grafia di quelli letti. */
function notiDa(libri: Libro[]): Partial<Record<CampoScheda, string[]>> & {
  autori: string[];
  editori: string[];
  collane: string[];
} {
  const unici = (voci: (string | null)[]) =>
    [...new Set(voci.filter((v) => v !== null))].sort((a, b) => a.localeCompare(b, 'it'));
  const [editori, collane] = [libri.map((l) => l.editore), libri.map((l) => l.collana)].map(unici);
  return {
    autori: unici(libri.flatMap((l) => l.autori)),
    traduttori: unici(libri.flatMap((l) => l.traduttori)),
    curatori: unici(libri.flatMap((l) => l.curatori)),
    editore: editori ?? [],
    collana: collane ?? [],
    editori: editori ?? [],
    collane: collane ?? [],
  };
}

type Noti = ReturnType<typeof notiDa>;

/** Ciò che si è ricavato finora dalle foto, e com'è la scheda con le scelte dell'utente. */
export interface Lettura {
  noti: Noti;
  estrazione: Estrazione;
  viste: Vista[];
}

/** L'estrazione si rifà solo quando cambia ciò che si è letto, non a ogni lettera scritta. */
export function useLettura({ foto, testo, scelte }: Bozza): Lettura {
  const libri = useVisibili()?.libri ?? NESSUNO;
  const noti = useMemo(() => notiDa(libri), [libri]);
  const copertina = foto.copertina?.righe;
  const frontespizio = foto.frontespizio?.righe;
  const colophon = foto.colophon?.righe;
  const finito = foto.finito?.righe;
  const estrazione = useMemo(() => {
    const lette = {
      copertina: copertina && { righe: copertina },
      frontespizio: frontespizio && { righe: frontespizio },
      colophon: colophon && { righe: colophon },
      finito: finito && { righe: finito },
    };
    return estraiDa({ foto: lette, testo }, noti);
  }, [copertina, frontespizio, colophon, finito, testo, noti]);
  const viste = useMemo(() => componi(estrazione, scelte), [estrazione, scelte]);
  return useMemo(() => ({ noti, estrazione, viste }), [noti, estrazione, viste]);
}

/** Come si modificano i campi: se ne apre uno per volta, e si tiene il conto di quelli guardati. */
export function useCampi(bozza: Bozza, { noti, estrazione, viste }: Lettura) {
  const sessione = useSessioneAttuale();
  const dati = useVisibili();
  const [aperto, setAperto] = useState<CampoScheda | null>(null);
  const [guardati, setGuardati] = useState<ReadonlySet<CampoScheda>>(new Set());

  // Chiudendosi, i suggerimenti del campo sopra farebbero scorrere la pagina sotto il dito: si
  // riporta il campo toccato dov'era.
  const apri = useCallback((campo: CampoScheda | null) => {
    const nodo = campo && document.getElementById(idCampo(campo));
    const prima = nodo?.getBoundingClientRect().top;
    flushSync(() => {
      setAperto(campo);
      if (campo) setGuardati((gia) => (gia.has(campo) ? gia : new Set([...gia, campo])));
    });
    if (nodo && prima !== undefined) {
      window.scrollBy(0, nodo.getBoundingClientRect().top - prima);
    }
  }, []);

  const scegli = useCallback(
    (campo: CampoScheda, scelta: Scelta) => {
      // Tornare al valore proposto non è una correzione.
      const proposta = componi(estrazione, {}).find((v) => v.campo === campo);
      sessione.scegli(campo, scelta.testo === proposta?.testo ? null : scelta);
    },
    [estrazione, sessione],
  );

  /** Porta davanti agli occhi un campo, con i suoi suggerimenti ma senza aprire la tastiera. */
  const vaiA = (campo: CampoScheda) => {
    apri(campo);
    const zona = document.getElementById(`${idCampo(campo)}-zona`);
    zona?.focus({ preventScroll: true });
    zona?.scrollIntoView({ block: 'center' });
  };

  const rendi = (nome: CampoScheda, gruppo: Gruppo, errore?: string) => {
    const vista = viste.find((v) => v.campo === nome);
    return (
      vista && (
        <Campo
          key={nome}
          vista={vista}
          prova={vista.fonte && !compresa(vista.fonte, gruppo.fonte) ? vista.fonte : null}
          pagine={bozza}
          noti={noti[nome] ?? []}
          dati={dati}
          autori={viste.find((v) => v.campo === 'autori')?.testo ?? ''}
          errore={errore}
          aperto={aperto === nome}
          apri={apri}
          scegli={scegli}
        />
      )
    );
  };

  /** I campi da controllare che non si sono ancora guardati. */
  const restano = viste
    .filter((v) => v.stato === 'da-controllare' && !guardati.has(v.campo))
    .map((v) => v.campo);
  return { rendi, vaiA, restano };
}

/** Un ritaglio solo, con accanto tutti i valori che vengono da quelle righe. */
export function Riga({
  gruppo,
  viste,
  bozza,
  children,
}: {
  gruppo: Gruppo;
  viste: Vista[];
  bozza: Bozza;
  children: ReactNode;
}) {
  const { fonte, campi } = gruppo;
  const qui = viste.filter((v) => campi.includes(v.campo) && v.fonte && compresa(v.fonte, fonte));
  const nomi = (qui.length ? qui.map((v) => v.campo) : campi).map(etichettaDi).join(', ');
  return (
    <div className="riga" data-campi={campi.join(' ')}>
      {fonte && <Ritaglio fonte={fonte} pagine={bozza} di={nomi} />}
      <div>{children}</div>
    </div>
  );
}

/** Sempre in vista in fondo allo schermo: quanti campi restano da guardare, e il salvataggio. */
export function BarraSalva({
  restano,
  vaiAlPrimo,
  occupate,
  salvo,
  salva,
  avviso,
  children,
}: {
  restano: number;
  vaiAlPrimo: () => void;
  /** Ci sono foto ancora da leggere: i valori possono cambiare. */
  occupate: boolean;
  salvo: boolean;
  salva: () => void;
  avviso?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="comandi">
      <div role="status">
        {occupate && <p>Aspetto di leggere tutte le foto: i valori possono ancora cambiare.</p>}
      </div>
      {avviso}
      <div className="azioni">
        {restano > 0 && (
          <button type="button" className="secondario" onClick={vaiAlPrimo}>
            {restano} da controllare
          </button>
        )}
        <button type="button" disabled={occupate || salvo} onClick={salva}>
          {salvo ? 'Salvo…' : 'Salva in libreria'}
        </button>
        {children}
      </div>
    </div>
  );
}
