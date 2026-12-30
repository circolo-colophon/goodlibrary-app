import { ErroreSync, type GitHub } from './github';
import type { Locale } from './locale';

/**
 * I dati veri sono passati da `prova` a `main` con tutta la cronologia. Resta almeno fino alla 1.0:
 * qualcuno può riaprire l'app dopo settimane.
 */
const TRASLOCO = { da: 'prova', a: 'main' };

/**
 * Da chiamare prima di toccare l'archivio e prima di ogni commit. I dati di questo dispositivo
 * vengono dal ramo che si sta usando; se vengono da quello di prima del trasloco si continua da
 * dov'erano, ma solo se il ramo nuovo contiene l'ultimo commit visto qui: cambia il nome del ramo e
 * nient'altro. In ogni altro caso lancia `altro-ramo` e non tocca nulla.
 */
export async function verificaRamo(github: GitHub, locale: Locale, testa: string): Promise<void> {
  const stato = await locale.stato();
  if (!stato || stato.ramo === github.ramo) return;
  const trasloco = stato.ramo === TRASLOCO.da && github.ramo === TRASLOCO.a;
  if (!trasloco || !(await github.contiene(testa, stato.commit))) {
    throw new ErroreSync('altro-ramo');
  }
  await locale.cambiaRamo(stato, github.ramo);
}
