/** Che cosa dire quando non c'è ancora nulla da raccontare. */
export function SenzaLetture({ login }: { login: string | null }) {
  return login ? (
    <p>
      Non hai ancora finito nessun libro. Quando ne segni uno come letto, lo trovi qui.{' '}
      <a href="#/libri">Vai alla libreria</a>
    </p>
  ) : (
    <p>
      Per tenere il diario delle tue letture, <a href="#/impostazioni">collega prima GitHub</a>.
    </p>
  );
}
