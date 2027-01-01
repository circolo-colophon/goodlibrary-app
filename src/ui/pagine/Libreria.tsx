import { useCallback, useMemo } from 'react';
import { modificaLettura } from '../../dominio/crea';
import { oggi } from '../../dominio/date';
import { componiLibreria } from '../../dominio/libreria';
import { eMio } from '../../dominio/stesso';
import { useImpronte } from '../aggiungi/ritrovati';
import { InvitoAnno } from '../anno/InvitoAnno';
import { archivio, fonte, useSync, visibili } from '../dati';
import { Promemoria } from '../installa/Promemoria';
import { type AzioniLibreria, nuovaMemoria, VistaLibreria } from '../libreria/VistaLibreria';
import { useSenzaEffetti } from '../stagioni/scelta';
import { Testata } from '../Testata';
import { useVisibili } from '../visibili';

const memoria = nuovaMemoria();

const azioni: AzioniLibreria = {
  async finisci({ lettura }) {
    if (!lettura) throw new Error('Questo libro non ha una lettura in corso.');
    await archivio.salva('letture', modificaLettura(lettura, { stato: 'letto', fine: oggi() }));
    return async () => {
      // Si parte da com'è adesso: nel frattempo può essere arrivato altro da un altro dispositivo.
      const attuale = await visibili.miaLettura(lettura.id);
      if (!attuale) return;
      const { stato, fine } = lettura;
      await archivio.salva('letture', modificaLettura(attuale, { stato, fine }));
    };
  },
};

/** Solo i miei libri: quelli degli amici stanno nelle loro pagine. */
export function Libreria() {
  const { io, fase } = useSync();
  const dati = useVisibili();
  const voci = useMemo(
    () =>
      dati &&
      componiLibreria(
        dati.libri.filter((libro) => eMio(libro, io)),
        dati.letture,
        io,
      ),
    [dati, io],
  );
  useImpronte();
  // Dietro a una libreria vuota non passa nulla: ci sono solo i primi passi da leggere.
  useSenzaEffetti(voci?.length === 0);
  const riprova = useCallback(() => window.location.reload(), []);
  // Prima di sapere chi usa l'app, la libreria sembrerebbe vuota.
  if (!voci || !dati || fase === 'avvio') return null;
  if (!voci.length && dati.daRitrovare) {
    return (
      <div className="pagina">
        <Testata titolo="Libreria" aggiungi={false} />
        <p>
          Per ritrovare i tuoi libri, <a href="#/invito">usa il tuo invito</a> oppure{' '}
          <a href="#/impostazioni">ricollegati da Impostazioni</a>.
        </p>
      </div>
    );
  }
  const { illeggibili } = dati;
  return (
    <>
      {illeggibili === 0 && <Promemoria />}
      {illeggibili === 0 && <InvitoAnno />}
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
