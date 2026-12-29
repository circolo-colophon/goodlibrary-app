import { type ComponentType, useEffect } from 'react';
import { AvvisoAggiornamento } from './AvvisoAggiornamento';
import { useAspetto, useLargo } from './aspetto';
import { Icona } from './Icona';
import { IndicatoreSync } from './IndicatoreSync';
import { Navigazione } from './Navigazione';
import { Aggiungi } from './pagine/Aggiungi';
import { Conflitti } from './pagine/Conflitti';
import { Diario } from './pagine/Diario';
import { Impostazioni } from './pagine/Impostazioni';
import { Libreria } from './pagine/Libreria';
import { PaginaLibro } from './pagine/PaginaLibro';
import { ProvaLibreria } from './pagine/ProvaLibreria';
import { ProvaOcr } from './pagine/ProvaOcr';
import { ProvaSync } from './pagine/ProvaSync';
import { Raddrizza } from './pagine/Raddrizza';
import { Statistiche } from './pagine/Statistiche';
import { Amici, NonTrovata } from './pagine/segnaposto';
import { type Rotta, usePosizione } from './rotte';
import { AggiungiUnLibro, Testata } from './Testata';

const PAGINE: Record<Exclude<Rotta, 'libro'>, { titolo: string; Pagina: ComponentType }> = {
  libri: { titolo: 'Libreria', Pagina: Libreria },
  aggiungi: { titolo: 'Aggiungi', Pagina: Aggiungi },
  amici: { titolo: 'Amici', Pagina: Amici },
  diario: { titolo: 'Diario', Pagina: Diario },
  statistiche: { titolo: 'Statistiche', Pagina: Statistiche },
  impostazioni: { titolo: 'Impostazioni', Pagina: Impostazioni },
  // Non compaiono nella navigazione: ci si arriva dall'indicatore e da Impostazioni.
  conflitti: { titolo: 'Da decidere', Pagina: Conflitti },
  raddrizza: { titolo: 'Raddrizza le copertine', Pagina: Raddrizza },
  'prova-sync': { titolo: 'Prova sincronizzazione', Pagina: ProvaSync },
  'prova-ocr': { titolo: 'Prova OCR', Pagina: ProvaOcr },
  'prova-libreria': { titolo: 'Libreria', Pagina: ProvaLibreria },
};
/** Queste mettono da sé la testata, con i propri comandi. */
const CON_TESTATA: Rotta[] = ['libri', 'prova-libreria'];

export function App() {
  const { rotta, libroId } = usePosizione();
  const aspetto = useAspetto();
  const largo = useLargo();
  const { titolo, Pagina } =
    rotta && rotta !== 'libro'
      ? PAGINE[rotta]
      : { titolo: 'Pagina non trovata', Pagina: NonTrovata };

  useEffect(() => {
    if (rotta !== 'libro') document.title = `${titolo} - GoodLibrary`;
  }, [titolo, rotta]);

  // La libreria torna da sé dove la si era lasciata; le altre pagine si aprono dall'inizio.
  // biome-ignore lint/correctness/useExhaustiveDependencies: conta il cambio di pagina.
  useEffect(() => {
    if (!rotta || !CON_TESTATA.includes(rotta)) window.scrollTo(0, 0);
  }, [rotta, libroId]);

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
        <Navigazione attuale={rotta} />
        <IndicatoreSync />
        {largo && aspetto === 'scaffale' && <AggiungiUnLibro />}
        {!largo && (
          <a className="tondo" href="#/impostazioni" aria-label="Impostazioni">
            <Icona nome="impostazioni" />
          </a>
        )}
      </div>
      <main>
        {rotta === 'libro' && libroId ? (
          <PaginaLibro key={libroId} id={libroId} />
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
