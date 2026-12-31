import { useLargo } from '../aspetto';
import './diario.css';

const SCHEDE = { diario: 'Letture', statistiche: 'Statistiche', citazioni: 'Citazioni' } as const;
type Scheda = keyof typeof SCHEDE;

/**
 * In cima a Diario, Statistiche e Citazioni: tre pagine, ognuna con il suo indirizzo. Sul computer le
 * Statistiche stanno già nel menu.
 */
export function Schede({
  attuale,
  io,
  citazioni,
}: {
  attuale: Scheda;
  io: string | null;
  /** Se ne ho almeno una: senza, non se ne parla. */
  citazioni: boolean;
}) {
  const largo = useLargo();
  const voci = (Object.keys(SCHEDE) as Scheda[]).filter(
    (scheda) =>
      scheda === 'diario' ||
      (scheda === 'statistiche' ? !largo && io : citazioni || scheda === attuale),
  );
  if (voci.length < 2 || !voci.includes(attuale)) return null;
  return (
    <nav className="schede-diario" aria-label="Diario">
      {voci.map((scheda) => (
        <a key={scheda} href={`#/${scheda}`} aria-current={scheda === attuale ? 'page' : undefined}>
          {SCHEDE[scheda]}
        </a>
      ))}
    </nav>
  );
}
