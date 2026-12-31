import { BottoneConferma } from '../BottoneConferma';

/** Cancella solo dalla mia libreria: le copie degli amici restano. */
export function CancellaLibro({
  titolo,
  conLettura,
  citazioni,
  cancella,
}: {
  titolo: string;
  conLettura: boolean;
  /** Quante ne ho salvate da questo libro. */
  citazioni: number;
  cancella: () => void;
}) {
  const cosi = [
    conLettura && 'la tua lettura, con la recensione',
    citazioni > 0 && (citazioni === 1 ? 'la tua citazione' : `le tue ${citazioni} citazioni`),
  ].filter(Boolean);
  const verbo =
    conLettura && !citazioni
      ? 'Sparisce'
      : citazioni === 1 && !conLettura
        ? 'Sparisce'
        : 'Spariscono';
  const compreso = cosi.length ? ` ${verbo} anche ${cosi.join(', e ')}.` : '';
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
