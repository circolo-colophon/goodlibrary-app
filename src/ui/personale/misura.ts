import { useEffect, useMemo, useState } from 'react';
import { conservaJosefin } from '../stile/josefin';
import type { Misura } from './scritte';

const CARATTERE = '600 100px "Josefin Sans"';

/**
 * I caratteri si scaricano solo quando servono: chi disegna su un canvas li deve aspettare. In Vetrina
 * questo non lo usa nient'altro, quindi si mette da parte qui per quando manca la rete.
 */
export const preparaCarattere = async (testo: string): Promise<void> => {
  conservaJosefin().catch(() => {});
  await document.fonts?.load(CARATTERE, testo).catch(() => []);
};

let tela: CanvasRenderingContext2D | null | undefined;

/** Quanto sono larghe le lettere degli ex libris; si ricalcola quando il carattere è arrivato. */
export function useMisuraLettere(testo: string): Misura {
  const [pronto, setPronto] = useState<string | null>(null);
  useEffect(() => {
    let presente = true;
    void preparaCarattere(testo).then(() => presente && setPronto(testo));
    return () => {
      presente = false;
    };
  }, [testo]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `pronto` dice quando rimisurare.
  return useMemo(() => {
    tela ??= document.createElement('canvas').getContext('2d');
    const righello = tela;
    if (!righello) return (scritta: string) => scritta.length * 0.55;
    return (scritta: string) => {
      righello.font = CARATTERE;
      return righello.measureText(scritta).width / 100;
    };
  }, [pronto]);
}
