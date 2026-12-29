/** Va letta prima di scrivere: su GitHub nulla sparisce davvero. */
export function Visibilita() {
  return (
    <section aria-labelledby="visibilita">
      <h2 id="visibilita">Che cosa vedono gli amici</h2>
      <p>
        Chi è collegato alla libreria condivisa vede tutto ciò che ci scrivi: libri e copertine,
        letture con date e voti, recensioni, etichette, le copie che hai e il tuo nome. Una
        recensione con spoiler è solo coperta: basta un tocco per leggerla.
      </p>
      <p>
        Ciò che modifichi o cancelli sparisce dall’app, ma <strong>resta nella cronologia</strong>{' '}
        della repository su GitHub, dove gli amici possono ritrovarlo. Non scrivere nulla che debba
        restare privato.
      </p>
      <p>
        Restano solo su questo dispositivo il token, l’aspetto scelto, il libro che stai ancora
        aggiungendo e le foto di frontespizio e colophon.
      </p>
    </section>
  );
}
