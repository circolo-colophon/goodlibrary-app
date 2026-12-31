import { z } from '../../dominio/zod';

/**
 * Quanto ci ha messo il dispositivo a leggere una pagina. Resta qui, e non dice mai che cosa c'era
 * scritto né di quale libro.
 */
const tempo = z.object({
  quando: z.string(),
  modello: z.string(),
  /** Millisecondi. */
  spiana: z.number(),
  lettura: z.number(),
  avvio: z.number().nullable(),
});
export type Tempo = z.infer<typeof tempo>;
export const SCHEMA_TEMPI = z.array(tempo);
