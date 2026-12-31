import { useMemo, useState } from 'react';
import { cercaCitate, citateDa, preparaCitate } from '../../dominio/citazioni';
import type { Citazione } from '../../dominio/schemi';
import { eMio } from '../../dominio/stesso';
import { MiaCitazione, useTolte } from '../citazioni/Citazioni';
import { useSync } from '../dati';
import { Schede } from '../diario/Schede';
import { CampoCerca } from '../libreria/CampoCerca';
import { autoriDi } from '../libreria/testi';
import { indirizzoLibro } from '../rotte';
import { useVisibili } from '../visibili';
import '../libreria/libreria.css';

const PER_VOLTA = 60;
const NESSUNA: Citazione[] = [];

/** Tutte le mie citazioni, dall'ultima aggiunta. */
export function Citazioni() {
  const { io, fase } = useSync();
  const dati = useVisibili();
  // Quelle appena eliminate tengono il loro posto finché si può annullare.
  const tolte = useTolte(dati?.citazioni ?? NESSUNA);
  const { tutte } = tolte;
  const [cercato, setCercato] = useState('');
  const [quante, setQuante] = useState(PER_VOLTA);
  const citate = useMemo(() => {
    if (!dati) return [];
    return citateDa(
      dati.libri.filter((libro) => eMio(libro, io)),
      tutte,
      io,
    );
  }, [dati, io, tutte]);
  const { voci, simili } = useMemo(() => cercaCitate(citate, cercato), [citate, cercato]);
  if (!dati || fase === 'avvio') return null;
  const schede = <Schede attuale="citazioni" io={io} citazioni={citate.length > 0} />;
  if (!citate.length) {
    return (
      <>
        {schede}
        <p>
          Non c’è ancora nessuna citazione. Si aggiungono dalla scheda di un libro.{' '}
          <a href="#/libri">Vai alla libreria</a>
        </p>
      </>
    );
  }
  const cerco = cercato.trim();
  const trovate = voci.length === 1 ? 'una citazione' : `${voci.length} citazioni`;
  return (
    <div className="tutte-citazioni">
      {schede}
      <CampoCerca
        nome="Cerca nelle citazioni"
        esempio="Una parola, un libro, un autore…"
        cercato={cercato}
        cambia={(testo) => {
          setCercato(testo);
          setQuante(PER_VOLTA);
        }}
        prepara={() => preparaCitate(citate)}
      />
      <p role="status" className="nota">
        {cerco &&
          (!voci.length
            ? `Nessuna citazione corrisponde a «${cerco}».`
            : simili
              ? `Non c’è «${cerco}». Con un errore di battitura: ${trovate}.`
              : trovate.charAt(0).toUpperCase() + trovate.slice(1))}
      </p>
      <ul className="citazioni">
        {voci.slice(0, quante).map(({ citazione, libro }) => (
          <MiaCitazione key={citazione.id} citazione={citazione} tolte={tolte}>
            <h2 className="titolo-libro">
              <a href={indirizzoLibro(libro.id)}>{libro.titolo}</a>
            </h2>
            <p className="citazione-autore">{autoriDi(libro)}</p>
          </MiaCitazione>
        ))}
      </ul>
      {voci.length > quante && (
        <button type="button" className="secondario" onClick={() => setQuante(quante + PER_VOLTA)}>
          Mostra altre citazioni
        </button>
      )}
    </div>
  );
}
