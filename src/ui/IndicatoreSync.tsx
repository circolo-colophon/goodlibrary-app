import { giorniA } from '../dominio/date';
import type { StatoServizio } from '../sync/servizio';
import { useSync } from './dati';
import { oraDi } from './ora';

/** Sempre visibile accanto al titolo. Porta dove si può fare qualcosa. */
export function IndicatoreSync() {
  const { testo, tono, meta } = descrivi(useSync());
  return (
    <a className="indicatore" data-tono={tono} href={meta}>
      {testo}
    </a>
  );
}

/** Quanti giorni prima della scadenza si avvisa: vale per la chiave del circolo e per il proprio token. */
export const PREAVVISO = 30;

type Tono = 'neutro' | 'attesa' | 'attenzione';

export function descrivi({
  fase,
  conteggi,
  errore,
  pausa,
  allarme,
  avanzamento,
  chiave,
  token,
}: StatoServizio): {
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
    return { testo: `Aggiorno…${quanto}`, tono: 'neutro', meta };
  }
  if (allarme) {
    const testo = allarme.scelta === 'tieni' ? 'Aggiornamento fermo' : 'Controlla i tuoi libri';
    return { testo, tono: 'attenzione', meta: '#/conflitti' };
  }
  if (errore?.motivo === 'rete') {
    return { testo: daInviare ? `Senza rete, ${attesa}` : 'Senza rete', tono: 'attesa', meta };
  }
  if (pausa) return { testo: `Riprendo alle ${oraDi(pausa)}`, tono: 'attesa', meta };
  if (errore) return { testo: 'Non riesco ad aggiornare', tono: 'attenzione', meta };
  if (conflitti) {
    const testo = conflitti === 1 ? '1 scelta da fare' : `${conflitti} scelte da fare`;
    return { testo, tono: 'attenzione', meta: '#/conflitti' };
  }
  if (daInviare) return { testo: attesa, tono: 'attesa', meta };
  // Prima il proprio: senza, da qui non si può nemmeno rinnovare la chiave.
  if (token?.scadenza && giorniA(token.scadenza) <= PREAVVISO) {
    return { testo: 'Token da cambiare', tono: 'attesa', meta };
  }
  if (chiave && giorniA(chiave.scadenza) <= PREAVVISO) {
    return { testo: 'Chiave da rinnovare', tono: 'attesa', meta: '#/inviti' };
  }
  return { testo: 'Aggiornato', tono: 'neutro', meta };
}
