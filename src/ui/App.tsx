import { type ComponentType, useEffect } from 'react';
import { AvvisoAggiornamento } from './AvvisoAggiornamento';
import { IndicatoreSync } from './IndicatoreSync';
import { Navigazione } from './Navigazione';
import { Aggiungi } from './pagine/Aggiungi';
import { Conflitti } from './pagine/Conflitti';
import { Impostazioni } from './pagine/Impostazioni';
import { Libreria } from './pagine/Libreria';
import { ProvaOcr } from './pagine/ProvaOcr';
import { ProvaSync } from './pagine/ProvaSync';
import { Amici, NonTrovata } from './pagine/segnaposto';
import { type Rotta, useRotta } from './rotte';

const PAGINE: Record<Rotta, { titolo: string; Pagina: ComponentType }> = {
  libri: { titolo: 'Libreria', Pagina: Libreria },
  aggiungi: { titolo: 'Aggiungi', Pagina: Aggiungi },
  amici: { titolo: 'Amici', Pagina: Amici },
  impostazioni: { titolo: 'Impostazioni', Pagina: Impostazioni },
  // Non compaiono nella navigazione: ci si arriva dall'indicatore e da Impostazioni.
  conflitti: { titolo: 'Da decidere', Pagina: Conflitti },
  'prova-sync': { titolo: 'Prova sincronizzazione', Pagina: ProvaSync },
  'prova-ocr': { titolo: 'Prova OCR', Pagina: ProvaOcr },
};

export function App() {
  const rotta = useRotta();
  const { titolo, Pagina } = rotta
    ? PAGINE[rotta]
    : { titolo: 'Pagina non trovata', Pagina: NonTrovata };

  useEffect(() => {
    document.title = `${titolo} - GoodLibrary`;
  }, [titolo]);

  return (
    <div className="app">
      <Navigazione attuale={rotta} />
      <main>
        <header className="testata">
          <h1>{titolo}</h1>
          <IndicatoreSync />
        </header>
        <Pagina />
      </main>
      <AvvisoAggiornamento />
    </div>
  );
}
