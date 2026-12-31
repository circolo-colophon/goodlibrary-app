import type { Utente } from '../../dominio/schemi';
import { Medaglione } from '../emblemi/Medaglione';
import { quantiLibri } from '../libreria/testi';
import { indirizzoAmico } from '../rotte';
import './personale.css';

/** In cima agli Amici: chi usa l'app, e la strada per la sua pagina. */
export function LaMiaScheda({ io, quanti }: { io: Utente; quanti: number }) {
  return (
    <a className="con-emblema mia-scheda" href={indirizzoAmico(io.login)}>
      <Medaglione persona={io} misura={64} />
      <span>
        <strong>{io.nome}</strong>
        <span>La tua pagina</span>
        <small>{quanti ? quantiLibri(quanti) : 'Ancora nessun libro'}</small>
      </span>
    </a>
  );
}
