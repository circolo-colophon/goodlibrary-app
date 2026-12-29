/** Pagine provvisorie: ognuna passerà in un file proprio quando avrà un contenuto. */

export function Amici() {
  return <p>Qui vedrai le letture degli amici.</p>;
}

export function Diario() {
  return (
    <>
      <p>Qui vedrai le tue letture finite, mese per mese.</p>
      <p>
        <a href="#/statistiche">Statistiche</a>
      </p>
    </>
  );
}

export function Statistiche() {
  return <p>Qui vedrai quanti libri hai letto ogni anno, con pagine e voti.</p>;
}

export function NonTrovata() {
  return (
    <p>
      Questo indirizzo non esiste. <a href="#/libri">Torna alla libreria</a>
    </p>
  );
}
