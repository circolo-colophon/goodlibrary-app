/** Pagine provvisorie: ognuna passerà in un file proprio quando avrà un contenuto. */

export function Libreria() {
  return <p>Qui compariranno i tuoi libri.</p>;
}

export function Aggiungi() {
  return <p>Qui potrai aggiungere un libro partendo dalle foto.</p>;
}

export function Amici() {
  return <p>Qui vedrai le letture degli amici.</p>;
}

export function NonTrovata() {
  return (
    <p>
      Questo indirizzo non esiste. <a href="#/libri">Torna alla libreria</a>
    </p>
  );
}
