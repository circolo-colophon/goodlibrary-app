import type { DaSpianare } from './pagina';
import { spiana } from './spiana';

// Mezzo secondo sul computer, qualcuno sul telefono: nella pagina bloccherebbe tutto.
addEventListener('message', ({ data: { scelta, ...foto } }: MessageEvent<DaSpianare>) => {
  const esito = spiana(foto, scelta);
  postMessage(esito, {
    transfer: [esito.dati.buffer, esito.pagina.dati.buffer, esito.griglia.punti.buffer],
  });
});
