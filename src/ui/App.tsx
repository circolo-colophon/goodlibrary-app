import { type ComponentType, useEffect } from 'react';
import { AvvisoAggiornamento } from './AvvisoAggiornamento';
import { AvvisoGestore } from './amici/ChiGestisce';
import { useAspetto, useLargo } from './aspetto';
import { Icona } from './Icona';
import { IndicatoreSync } from './IndicatoreSync';
import { mettiCodice } from './inviti/codice';
import { usePrimaApertura } from './inviti/primaApertura';
import { Navigazione } from './Navigazione';
import { Aggiungi } from './pagine/Aggiungi';
import { Amici } from './pagine/Amici';
import { Completa } from './pagine/Completa';
import { Conflitti } from './pagine/Conflitti';
import { Diario } from './pagine/Diario';
import { Doppioni } from './pagine/Doppioni';
import { Impostazioni } from './pagine/Impostazioni';
import { Inviti } from './pagine/Inviti';
import { Invito } from './pagine/Invito';
import { Libreria } from './pagine/Libreria';
import { AvvisoLibriSpariti } from './pagine/LibriSpariti';
import { NonTrovata } from './pagine/NonTrovata';
import { PaginaAmico } from './pagine/PaginaAmico';
import { PaginaLibro } from './pagine/PaginaLibro';
import { ProvaLibreria } from './pagine/ProvaLibreria';
import { ProvaOcr } from './pagine/ProvaOcr';
import { ProvaSync } from './pagine/ProvaSync';
import { Raddrizza } from './pagine/Raddrizza';
import { Statistiche } from './pagine/Statistiche';
import { ChiediScadenza } from './pagine/TuoToken';
import { type Rotta, usePosizione } from './rotte';
import { AggiungiUnLibro, Testata } from './Testata';

/** Queste mettono nel titolo il nome del libro o della persona. */
type ConNome = 'libro' | 'completa' | 'amico';
const conNome = (rotta: Rotta | null): rotta is ConNome =>
  rotta === 'libro' || rotta === 'completa' || rotta === 'amico';

const PAGINE: Record<Exclude<Rotta, ConNome>, { titolo: string; Pagina: ComponentType }> = {
  libri: { titolo: 'Libreria', Pagina: Libreria },
  aggiungi: { titolo: 'Aggiungi', Pagina: Aggiungi },
  amici: { titolo: 'Amici', Pagina: Amici },
  diario: { titolo: 'Diario', Pagina: Diario },
  statistiche: { titolo: 'Statistiche', Pagina: Statistiche },
  impostazioni: { titolo: 'Impostazioni', Pagina: Impostazioni },
  // Non compaiono nella navigazione: ci si arriva dall'indicatore e da Impostazioni.
  conflitti: { titolo: 'Da decidere', Pagina: Conflitti },
  doppioni: { titolo: 'Possibili doppioni', Pagina: Doppioni },
  // Senza navigazione: chi entra ha davanti una cosa sola da fare.
  invito: { titolo: 'Il tuo invito', Pagina: Invito },
  inviti: { titolo: 'Inviti', Pagina: Inviti },
  raddrizza: { titolo: 'Raddrizza le copertine', Pagina: Raddrizza },
  'prova-sync': { titolo: 'Prova sincronizzazione', Pagina: ProvaSync },
  'prova-ocr': { titolo: 'Prova OCR', Pagina: ProvaOcr },
  'prova-libreria': { titolo: 'Libreria', Pagina: ProvaLibreria },
};
/** Queste mettono da sé la testata, con i propri comandi. */
const CON_TESTATA: Rotta[] = ['libri', 'amico', 'prova-libreria'];

export function App() {
  const { rotta, libroId, utente } = usePosizione();
  const aspetto = useAspetto();
  const largo = useLargo();
  usePrimaApertura();
  const { titolo, Pagina } =
    rotta && !conNome(rotta) ? PAGINE[rotta] : { titolo: 'Pagina non trovata', Pagina: NonTrovata };

  useEffect(() => {
    if (!conNome(rotta)) document.title = `${titolo} - GoodLibrary`;
  }, [titolo, rotta]);

  // Un invito usato o lasciato perdere non resta nemmeno in memoria.
  useEffect(() => {
    if (rotta !== 'invito') mettiCodice(null);
  }, [rotta]);

  // La libreria, mia o di un amico, torna da sé dove la si era lasciata; le altre pagine si aprono dall'inizio.
  // biome-ignore lint/correctness/useExhaustiveDependencies: conta il cambio di pagina.
  useEffect(() => {
    if (!rotta || !CON_TESTATA.includes(rotta)) window.scrollTo(0, 0);
  }, [rotta, libroId]);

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
      <main>
        {rotta !== 'conflitti' && <AvvisoLibriSpariti />}
        <AvvisoGestore />
        <ChiediScadenza />
        {rotta === 'libro' && libroId ? (
          <PaginaLibro key={libroId} id={libroId} />
        ) : rotta === 'completa' && libroId ? (
          <Completa key={libroId} id={libroId} />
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
