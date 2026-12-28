import { type ComponentType, useEffect } from 'react';
import { AvvisoAggiornamento } from './AvvisoAggiornamento';
import { Navigazione } from './Navigazione';
import { Impostazioni } from './pagine/Impostazioni';
import { ProvaOcr } from './pagine/ProvaOcr';
import { Aggiungi, Amici, Libreria, NonTrovata } from './pagine/segnaposto';
import { type Rotta, useRotta } from './rotte';

const PAGINE: Record<Rotta, { titolo: string; Pagina: ComponentType }> = {
  libri: { titolo: 'Libreria', Pagina: Libreria },
  aggiungi: { titolo: 'Aggiungi', Pagina: Aggiungi },
  amici: { titolo: 'Amici', Pagina: Amici },
  impostazioni: { titolo: 'Impostazioni', Pagina: Impostazioni },
  // Nascosta: non compare nella navigazione.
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
        <h1>{titolo}</h1>
        <Pagina />
      </main>
      <AvvisoAggiornamento />
    </div>
  );
}
