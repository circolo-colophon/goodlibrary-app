/** Pagine provvisorie: ognuna passerà in un file proprio quando avrà un contenuto. */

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
