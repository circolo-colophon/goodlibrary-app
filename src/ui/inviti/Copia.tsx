import { type ReactNode, useState } from 'react';

/** Copia un testo. Se il browser non lo permette lo mostra, così si può selezionare a mano. */
export function Copia({
  testo,
  children,
  fatto = 'Copiato.',
  principale = false,
}: {
  testo: string;
  children: ReactNode;
  fatto?: string;
  principale?: boolean;
}) {
  const [esito, setEsito] = useState<'copiato' | 'a-mano' | null>(null);
  const copia = async () => {
    try {
      await navigator.clipboard.writeText(testo);
      setEsito('copiato');
    } catch {
      setEsito('a-mano');
    }
  };
  return (
    <>
      <button type="button" className={principale ? '' : 'secondario'} onClick={() => void copia()}>
        {children}
      </button>
      <span role="status">{esito === 'copiato' && fatto}</span>
      {esito === 'a-mano' && (
        <label className="a-mano">
          Non riesco a copiarlo: selezionalo e copialo a mano.
          <textarea readOnly rows={4} value={testo} onFocus={(e) => e.target.select()} />
        </label>
      )}
    </>
  );
}
