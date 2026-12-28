import type { StatoServizio } from '../sync/servizio';
import { useSync } from './dati';

/** Sempre visibile accanto al titolo. Porta dove si può fare qualcosa. */
export function IndicatoreSync() {
  const { testo, tono, meta } = descrivi(useSync());
  return (
    <a className="indicatore" data-tono={tono} href={meta}>
      {testo}
    </a>
  );
}

type Tono = 'neutro' | 'attesa' | 'attenzione';

export function descrivi({ fase, conteggi, errore, avanzamento }: StatoServizio): {
  testo: string;
  tono: Tono;
  meta: string;
} {
  const meta = '#/impostazioni';
  const { daInviare, conflitti } = conteggi;
  const attesa = daInviare === 1 ? '1 modifica da inviare' : `${daInviare} modifiche da inviare`;
  if (fase === 'avvio') return { testo: '…', tono: 'neutro', meta };
  if (fase === 'scollegato') {
    return errore
      ? { testo: 'Errore', tono: 'attenzione', meta }
      : { testo: 'Non collegato', tono: 'neutro', meta };
  }
  if (fase === 'in-corso') {
    const quanto = avanzamento ? ` ${avanzamento.fatti} di ${avanzamento.totali}` : '';
    return { testo: `Sincronizzo…${quanto}`, tono: 'neutro', meta };
  }
  if (errore?.motivo === 'rete') {
    return { testo: daInviare ? `Senza rete, ${attesa}` : 'Senza rete', tono: 'attesa', meta };
  }
  if (errore) return { testo: 'Errore di sincronizzazione', tono: 'attenzione', meta };
  if (conflitti) {
    const testo = conflitti === 1 ? '1 scelta da fare' : `${conflitti} scelte da fare`;
    return { testo, tono: 'attenzione', meta: '#/conflitti' };
  }
  if (daInviare) return { testo: attesa, tono: 'attesa', meta };
  return { testo: 'Aggiornato', tono: 'neutro', meta };
}
