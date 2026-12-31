import type { ReactNode } from 'react';
import { useCrescita } from '../libreria/crescita';

/** La copertina nella scheda: in Vetrina ci arriva crescendo dall'elenco, e ci torna. */
export function RiquadroCopertina({ id, children }: { id: string; children: ReactNode }) {
  return (
    <div ref={useCrescita(id)} className="pagina-libro-copertina">
      {children}
    </div>
  );
}
