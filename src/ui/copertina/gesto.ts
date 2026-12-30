/** Conti di un trascinamento, senza DOM. Le velocità sono in pixel CSS al millisecondo. */

const PIANO = 0.04;
const SVELTO = 0.3;
const FINEZZA = 0.35;
/** Oltre questa distanza dal dito l'angolo non resta più indietro: lo si perderebbe di vista. */
const SCARTO_MASSIMO = 36;
/** Quanto conta la velocità di prima: un solo movimento è troppo irregolare. */
const MEMORIA = 0.6;

/** Quanta parte del movimento del dito si applica: tutta se va svelto, un terzo se va piano. */
export function finezza(velocita: number): number {
  const quota = Math.min(1, Math.max(0, (velocita - PIANO) / (SVELTO - PIANO)));
  return FINEZZA + (1 - FINEZZA) * quota;
}

export interface Dito {
  x: number;
  y: number;
  /** Istante in millisecondi. */
  t: number;
}

/** Segue un dito e dice di quanto spostare l'angolo a ogni movimento. */
export class Passo {
  #ultimo: Dito;
  #velocita = SVELTO;
  /** Di quanto l'angolo è rimasto indietro rispetto al dito. */
  #scarto = { x: 0, y: 0 };
  readonly #fine: boolean;

  /** `fine`: più lento se il dito va piano. Con il mouse no: il puntatore si staccherebbe. */
  constructor(inizio: Dito, fine: boolean) {
    this.#ultimo = inizio;
    this.#fine = fine;
  }

  muovi(dito: Dito): { x: number; y: number } {
    const [dx, dy] = [dito.x - this.#ultimo.x, dito.y - this.#ultimo.y];
    const tempo = Math.max(1, dito.t - this.#ultimo.t);
    this.#ultimo = dito;
    if (!this.#fine) return { x: dx, y: dy };
    this.#velocita =
      MEMORIA * this.#velocita + (1 - MEMORIA) * Math.min(SVELTO, Math.hypot(dx, dy) / tempo);
    const quanto = finezza(this.#velocita);
    const scarto = {
      x: this.#scarto.x + dx * (1 - quanto),
      y: this.#scarto.y + dy * (1 - quanto),
    };
    const lontano = Math.hypot(scarto.x, scarto.y);
    if (lontano > SCARTO_MASSIMO) {
      scarto.x *= SCARTO_MASSIMO / lontano;
      scarto.y *= SCARTO_MASSIMO / lontano;
    }
    const mosso = { x: dx - scarto.x + this.#scarto.x, y: dy - scarto.y + this.#scarto.y };
    this.#scarto = scarto;
    return mosso;
  }
}
