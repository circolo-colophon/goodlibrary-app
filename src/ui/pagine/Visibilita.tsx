import { ChiGestisce } from '../amici/ChiGestisce';

/** Va letta prima di scrivere: dalla cronologia di GitHub nulla sparisce davvero. */
export function Visibilita() {
  return (
    <section aria-labelledby="visibilita">
      <h2 id="visibilita">Chi vede che cosa</h2>
      <p>
        <strong>Gli amici</strong> vedono tutta la tua libreria, e tu la loro: libri e copertine,
        letture con date e voti, recensioni ed etichette. Una recensione con spoiler è solo coperta:
        basta un tocco per leggerla. Vedono anche i libri che ti rappresentano e, se vuoi, il tuo ex
        libris. Nell’app i tuoi libri li modifichi solo tu.
      </p>
      <p>
        <strong>Gli altri iscritti</strong> non vedono la tua libreria: vedono solo il tuo nome e il
        tuo emblema, per poterti chiedere l’amicizia. Finché non accetti non cambia nulla, e puoi
        togliere un’amicizia quando vuoi.
      </p>
      <ChiGestisce />
      <p>
        I libri di tutti stanno però <strong>nello stesso archivio</strong>. È l’app a mostrare a
        ciascuno solo quelli degli amici: chi sa come fare potrebbe leggere anche gli altri. E ciò
        che modifichi o cancelli sparisce dall’app, ma resta nella cronologia. Non scrivere nulla
        che non diresti a tutti gli iscritti.
      </p>
      <p>
        Con «Anch’io» un amico si fa una copia di un tuo libro, con la copertina ma senza le tue
        letture. La copia è sua: resta com’è anche se tu lo modifichi, lo cancelli o togli
        l’amicizia.
      </p>
      <p>
        Restano solo su questo dispositivo il tuo accesso, l’aspetto e il colore scelti, il libro
        che stai ancora aggiungendo e le foto di frontespizio e colophon.
      </p>
    </section>
  );
}
