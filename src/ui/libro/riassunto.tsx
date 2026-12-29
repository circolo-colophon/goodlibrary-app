import { dataInParole } from '../../dominio/date';
import type { Lettura } from '../../dominio/schemi';
import { NOMI_STATI } from '../libreria/testi';

export const votoInTesto = (voto: number) => `${String(voto).replace('.', ',')} su 5`;

/** `Letto, iniziato: 3 marzo 2026, finito: 12 aprile 2026, voto 4,5 su 5`. */
export function riassunto({ stato, inizio, fine, voto }: Lettura): string {
  return [
    NOMI_STATI[stato],
    inizio && `iniziato: ${dataInParole(inizio)}`,
    fine && `${stato === 'abbandonato' ? 'lasciato' : 'finito'}: ${dataInParole(fine)}`,
    voto && `voto ${votoInTesto(voto)}`,
  ]
    .filter(Boolean)
    .join(', ');
}

export function Etichette({ etichette }: { etichette: string[] }) {
  if (!etichette.length) return null;
  return (
    <ul className="etichette" aria-label="Etichette">
      {etichette.map((etichetta) => (
        <li key={etichetta}>{etichetta}</li>
      ))}
    </ul>
  );
}
