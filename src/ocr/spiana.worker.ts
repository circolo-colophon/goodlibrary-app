import { type Immagine, spiana } from './spiana';

// Mezzo secondo sul computer, qualcuno sul telefono: nella pagina bloccherebbe tutto.
addEventListener('message', ({ data }: MessageEvent<Immagine>) => {
  const esito = spiana(data);
  postMessage(esito, { transfer: [esito.dati.buffer, esito.griglia.punti.buffer] });
});
