import { BottoneConferma } from '../BottoneConferma';

/** Cancella solo dalla mia libreria: le copie degli amici restano. */
export function CancellaLibro({
  titolo,
  conLettura,
  cancella,
}: {
  titolo: string;
  conLettura: boolean;
  cancella: () => void;
}) {
  const compreso = conLettura ? ' Sparisce anche la tua lettura, con la recensione.' : '';
  return (
    <BottoneConferma
      domanda={`Cancellare «${titolo}» dalla tua libreria?${compreso}`}
      conferma="Sì, cancella"
      esegui={cancella}
    >
      Cancella il libro
    </BottoneConferma>
  );
}
