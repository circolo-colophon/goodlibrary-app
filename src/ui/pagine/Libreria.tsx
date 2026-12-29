import { useCallback, useMemo } from 'react';
import type { NomeTabella } from '../../archivio/deposito';
import { modificaLettura } from '../../dominio/crea';
import { oggi } from '../../dominio/date';
import { componiLibreria } from '../../dominio/libreria';
import { archivio, colori, servizio, useDati, useSync } from '../dati';
import type { Fonte } from '../libreria/colori';
import { type AzioniLibreria, nuovaMemoria, VistaLibreria } from '../libreria/VistaLibreria';

const TABELLE: NomeTabella[] = ['libri', 'letture'];
const memoria = nuovaMemoria();
const fonte: Fonte = { copertina: (id) => servizio.copertina(id), colori };

const carica = async () => {
  const [libri, letture] = await Promise.all([
    archivio.elenca('libri'),
    archivio.elenca('letture'),
    colori.carica(),
  ]);
  return { libri, letture: letture.dati };
};

const azioni: AzioniLibreria = {
  async finisci({ lettura }) {
    if (!lettura) throw new Error('Questo libro non ha una lettura in corso.');
    await archivio.salva('letture', modificaLettura(lettura, { stato: 'letto', fine: oggi() }));
    return async () => {
      // Si parte da com'è adesso: nel frattempo può essere arrivato altro da un altro dispositivo.
      const attuale = await archivio.leggi('letture', lettura.id);
      if (!attuale) return;
      const { stato, fine } = lettura;
      await archivio.salva('letture', modificaLettura(attuale, { stato, fine }));
    };
  },
};

export function Libreria() {
  const { login, fase } = useSync();
  const dati = useDati(carica, TABELLE);
  const voci = useMemo(
    () => dati && componiLibreria(dati.libri.dati, dati.letture, login),
    [dati, login],
  );
  const riprova = useCallback(() => window.location.reload(), []);
  // Prima di sapere di chi sono le letture, tutti i libri sembrerebbero senza stato.
  if (!voci || !dati || fase === 'avvio') return null;
  const illeggibili = dati.libri.illeggibili.length;
  return (
    <>
      <VistaLibreria voci={voci} fonte={fonte} memoria={memoria} azioni={azioni} />
      {illeggibili > 0 && (
        <p className="nota">
          {illeggibili === 1 ? '1 libro non si può' : `${illeggibili} libri non si possono`}{' '}
          mostrare con questa versione dell’app.{' '}
          <button type="button" className="secondario" onClick={riprova}>
            Ricarica
          </button>
        </p>
      )}
    </>
  );
}
