import type { ReactNode } from 'react';
import { ApriAggiungi } from './ApriAggiungi';
import { useAspetto, useLargo } from './aspetto';

/** Il titolo della pagina con i suoi comandi. */
export function Testata({
  titolo,
  aggiungi = true,
  diLibro = false,
  children,
}: {
  titolo: string;
  aggiungi?: boolean;
  /** Il titolo è quello di un libro: in Scaffale ha un altro carattere. */
  diLibro?: boolean;
  children?: ReactNode;
}) {
  // In Scaffale «Aggiungi un libro» sta già nella barra in alto, su telefono in quella in basso.
  const aspetto = useAspetto();
  const conPulsante = useLargo() && aspetto === 'vetrina' && aggiungi;
  return (
    <header className="testata">
      <h1 className={diLibro ? 'titolo-libro' : undefined}>{titolo}</h1>
      {(children || conPulsante) && (
        <div className="strumenti">
          {children}
          {conPulsante && <AggiungiUnLibro />}
        </div>
      )}
    </header>
  );
}

export function AggiungiUnLibro() {
  return <ApriAggiungi className="bottone">Aggiungi un libro</ApriAggiungi>;
}
