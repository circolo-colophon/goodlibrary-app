import { type ComponentType, useEffect, useLayoutEffect, useRef } from 'react';
import { FotocameraPronta } from './ApriAggiungi';
import { AvvisoAggiornamento } from './AvvisoAggiornamento';
import { AvvisoSafari } from './aiuto/AvvisoSafari';
import { AvvisoGestore } from './amici/ChiGestisce';
import { useAspetto, useLargo } from './aspetto';
import { Icona } from './Icona';
import { InArrivo } from './InArrivo';
import { IndicatoreSync } from './IndicatoreSync';
import { mettiCodice } from './inviti/codice';
import { usePrimaApertura } from './inviti/primaApertura';
import { Navigazione, postoNelMenu } from './Navigazione';
import { Aggiungi } from './pagine/Aggiungi';
import { AggiungiCitazione } from './pagine/AggiungiCitazione';
import { Aiuto } from './pagine/Aiuto';
import { Amici } from './pagine/Amici';
import { Anno } from './pagine/Anno';
import { Citazioni } from './pagine/Citazioni';
import { Completa } from './pagine/Completa';
import { Conflitti } from './pagine/Conflitti';
import { Diario } from './pagine/Diario';
import { Doppioni } from './pagine/Doppioni';
import { Importa } from './pagine/Importa';
import { Impostazioni } from './pagine/Impostazioni';
import { Inviti } from './pagine/Inviti';
import { Invito } from './pagine/Invito';
import { Libreria } from './pagine/Libreria';
import { AvvisoLibriSpariti } from './pagine/LibriSpariti';
import { NonTrovata } from './pagine/NonTrovata';
import { NumeriPagina } from './pagine/NumeriPagina';
import { PaginaAmico } from './pagine/PaginaAmico';
import { PaginaLibro } from './pagine/PaginaLibro';
import { ProvaEmblemi } from './pagine/ProvaEmblemi';
import { ProvaLibreria } from './pagine/ProvaLibreria';
import { ProvaOcr } from './pagine/ProvaOcr';
import { ProvaSync } from './pagine/ProvaSync';
import { Raddrizza } from './pagine/Raddrizza';
import { Statistiche } from './pagine/Statistiche';
import { ChiediScadenza } from './pagine/TuoToken';
import { scorri } from './passaggio';
import { type Rotta, type SoloInSviluppo, soloInSviluppo, usePosizione } from './rotte';
import { haEffetti, Stagione } from './stagioni/Stagione';
import { conservaJosefin } from './stile/josefin';
import { AggiungiUnLibro, Testata } from './Testata';

/** Queste mettono nel titolo il nome del libro o della persona. */
type ConNome = 'libro' | 'completa' | 'citazione' | 'amico';
const conNome = (rotta: Rotta | null): rotta is ConNome =>
  rotta === 'libro' || rotta === 'completa' || rotta === 'citazione' || rotta === 'amico';

interface Voce {
  titolo: string;
  Pagina: ComponentType;
}
const PAGINE: Record<Exclude<Rotta, ConNome | SoloInSviluppo>, Voce> = {
  libri: { titolo: 'Libreria', Pagina: Libreria },
  aggiungi: { titolo: 'Aggiungi', Pagina: Aggiungi },
  amici: { titolo: 'Amici', Pagina: Amici },
  diario: { titolo: 'Diario', Pagina: Diario },
  statistiche: { titolo: 'Statistiche', Pagina: Statistiche },
  anno: { titolo: 'Il tuo anno in libri', Pagina: Anno },
  citazioni: { titolo: 'Citazioni', Pagina: Citazioni },
  impostazioni: { titolo: 'Impostazioni', Pagina: Impostazioni },
  // Non compaiono nella navigazione: ci si arriva dall'indicatore e da Impostazioni.
  conflitti: { titolo: 'Da decidere', Pagina: Conflitti },
  doppioni: { titolo: 'Possibili doppioni', Pagina: Doppioni },
  // Senza navigazione: chi entra ha davanti una cosa sola da fare.
  invito: { titolo: 'Il tuo invito', Pagina: Invito },
  inviti: { titolo: 'Inviti', Pagina: Inviti },
  raddrizza: { titolo: 'Raddrizza le copertine', Pagina: Raddrizza },
  numeri: { titolo: 'Carica i numeri di pagina', Pagina: NumeriPagina },
  importa: { titolo: 'Importa da Goodreads', Pagina: Importa },
  aiuto: { titolo: 'Aiuto', Pagina: Aiuto },
  'prova-ocr': { titolo: 'Prova OCR', Pagina: ProvaOcr },
};
/** Compilando il sito resta `null`, e il codice di queste pagine non ci finisce. */
const DI_PROVA: Record<SoloInSviluppo, Voce> | null = __PAGINE_DI_PROVA__
  ? {
      'prova-sync': { titolo: 'Prova sincronizzazione', Pagina: ProvaSync },
      'prova-libreria': { titolo: 'Libreria', Pagina: ProvaLibreria },
      'prova-emblemi': { titolo: 'Prova emblemi', Pagina: ProvaEmblemi },
    }
  : null;
const NESSUNA: Voce = { titolo: 'Pagina non trovata', Pagina: NonTrovata };

function voceDi(rotta: Rotta | null): Voce {
  if (!rotta || conNome(rotta)) return NESSUNA;
  return soloInSviluppo(rotta) ? (DI_PROVA?.[rotta] ?? NESSUNA) : PAGINE[rotta];
}

/** Queste mettono da sé la testata, con i propri comandi. */
const CON_TESTATA: Rotta[] = ['libri', 'amico', 'prova-libreria'];

export function App() {
  const { rotta, libroId, utente } = usePosizione();
  const aspetto = useAspetto();
  const largo = useLargo();
  usePrimaApertura();
  const { titolo, Pagina } = voceDi(rotta);

  useEffect(() => {
    if (!conNome(rotta)) document.title = `${titolo} - GoodLibrary`;
  }, [titolo, rotta]);

  useEffect(() => {
    // Senza spazio, o senza rete, i titoli usano il carattere di riserva.
    if (aspetto === 'scaffale') conservaJosefin().catch(() => {});
  }, [aspetto]);

  // Un invito usato o lasciato perdere non resta nemmeno in memoria.
  useEffect(() => {
    if (rotta !== 'invito') mettiCodice(null);
  }, [rotta]);

  // La libreria, mia o di un amico, torna da sé dove la si era lasciata; le altre pagine si aprono dall'inizio.
  // biome-ignore lint/correctness/useExhaustiveDependencies: conta il cambio di pagina.
  useEffect(() => {
    if (!rotta || !CON_TESTATA.includes(rotta)) window.scrollTo(0, 0);
  }, [rotta, libroId]);

  const contenuto = useRef<HTMLElement>(null);
  const prima = useRef(rotta);
  useLayoutEffect(() => {
    const [da, a] = [prima.current, rotta].map((r) => postoNelMenu(r, largo)) as [number, number];
    prima.current = rotta;
    if (da >= 0 && a >= 0 && da !== a && contenuto.current) {
      scorri(contenuto.current, a > da ? 1 : -1);
    }
  }, [rotta, largo]);

  if (rotta === 'invito') {
    return (
      <main className="ingresso">
        <Invito />
        <AvvisoAggiornamento />
      </main>
    );
  }
  return (
    <div className="app" data-aspetto={aspetto}>
      <FotocameraPronta />
      {haEffetti(rotta) && <Stagione pagina={`${rotta}/${utente}`} />}
      <div className="telaio">
        {largo && (
          <a className="marchio" href="#/libri">
            {aspetto === 'vetrina' ? (
              <>
                Good
                <br />
                Library
              </>
            ) : (
              'GoodLibrary'
            )}
          </a>
        )}
        <Navigazione attuale={rotta} libroId={libroId} />
        <IndicatoreSync />
        {largo && aspetto === 'scaffale' && <AggiungiUnLibro />}
        {!largo && (
          <a className="tondo" href="#/impostazioni" aria-label="Impostazioni">
            <Icona nome="impostazioni" />
          </a>
        )}
      </div>
      <main ref={contenuto}>
        {rotta !== 'conflitti' && <AvvisoLibriSpariti />}
        <AvvisoGestore />
        <InArrivo />
        <ChiediScadenza />
        {rotta === 'libri' && <AvvisoSafari />}
        {rotta === 'libro' && libroId ? (
          <PaginaLibro key={libroId} id={libroId} />
        ) : rotta === 'completa' && libroId ? (
          <Completa key={libroId} id={libroId} />
        ) : rotta === 'citazione' && libroId ? (
          <AggiungiCitazione key={libroId} id={libroId} />
        ) : rotta === 'amico' && utente ? (
          <PaginaAmico key={utente} utente={utente} />
        ) : rotta && CON_TESTATA.includes(rotta) ? (
          <Pagina />
        ) : (
          <div className="pagina">
            <Testata titolo={titolo} aggiungi={rotta !== 'aggiungi'} />
            <Pagina />
          </div>
        )}
      </main>
      <AvvisoAggiornamento />
    </div>
  );
}
