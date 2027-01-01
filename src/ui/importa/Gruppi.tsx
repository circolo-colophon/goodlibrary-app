import { memo, type ReactNode, useState } from 'react';
import { dataInParole } from '../../dominio/date';
import { scaffaleNoto } from '../../dominio/goodreads';
import type { DaGuardare, DataDiversa, DataPrecisa, Presente, Voce } from '../../dominio/importa';
import { DESTINAZIONI, type Destinazione } from '../../dominio/schemi';
import { dettaglioEdizione, NOMI_FILTRI, NOMI_STATI } from '../libreria/testi';
import { conChe, inBreve, libri, perche, quanti, titoloIntero } from './parole';

/** Fino a qui un elenco si apre da solo. */
const CORTO = 30;

/** Un elenco che si apre: finché è chiuso non si disegna, perché i libri possono essere migliaia. */
function Elenco({
  titolo,
  aperto = false,
  children,
}: {
  titolo: ReactNode;
  aperto?: boolean;
  children: () => ReactNode;
}) {
  const [visto, setVisto] = useState(aperto);
  return (
    <details
      className="scheda elenco-importa"
      open={visto}
      onToggle={(evento) => setVisto(evento.currentTarget.open)}
    >
      <summary>{titolo}</summary>
      {visto && children()}
    </details>
  );
}

function Descrizione({
  voce,
  dove,
  children,
}: {
  voce: Voce;
  dove: Destinazione | null;
  children?: ReactNode;
}) {
  const [breve, altro] = [inBreve(voce.libro), conChe(voce, dove)];
  return (
    <span>
      <strong>{titoloIntero(voce.libro)}</strong>
      {breve && <small>{breve}</small>}
      {altro && <small>{altro}</small>}
      {children}
    </span>
  );
}

const Spunta = memo(function Spunta({
  voce,
  dove,
  scelta,
  cambia,
}: {
  voce: Voce;
  dove: Destinazione | null;
  scelta: boolean;
  cambia: (codici: string[], scelta: boolean) => void;
}) {
  return (
    <li>
      <label className="opzione">
        <input
          type="checkbox"
          checked={scelta}
          onChange={(evento) => cambia([voce.riga.codice], evento.target.checked)}
        />
        <Descrizione voce={voce} dove={dove} />
      </label>
    </li>
  );
});

/** I libri nuovi che vanno nello stesso posto; `null` se il loro scaffale aspetta una risposta. */
export function DaAggiungere({
  dove,
  voci,
  tolti,
  cambia,
}: {
  dove: Destinazione | null;
  voci: Voce[];
  tolti: ReadonlySet<string>;
  cambia: (codici: string[], scelta: boolean) => void;
}) {
  const codici = voci.map(({ riga }) => riga.codice);
  const scelti = codici.filter((codice) => !tolti.has(codice)).length;
  const nome = dove ? NOMI_FILTRI[dove] : 'Senza un posto';
  return (
    <Elenco
      titolo={`${nome}: ${scelti === voci.length ? libri(scelti) : `${scelti} di ${libri(voci.length)}`}`}
      aperto={voci.length <= CORTO}
    >
      {() => (
        <>
          {!dove && <p className="nota">Prima scegli qui sopra dove mettere il loro scaffale.</p>}
          {voci.length > 1 && (
            <button
              type="button"
              className="secondario"
              onClick={() => cambia(codici, scelti === 0)}
            >
              {scelti ? 'Togli tutti' : 'Rimetti tutti'}
              <span className="nascosto">: {nome}</span>
            </button>
          )}
          <ul>
            {voci.map((voce) => (
              <Spunta
                key={voce.riga.codice}
                voce={voce}
                dove={dove}
                scelta={!tolti.has(voce.riga.codice)}
                cambia={cambia}
              />
            ))}
          </ul>
        </>
      )}
    </Elenco>
  );
}

export type Risposta = 'stesso' | 'aggiungi';

/** Un libro che somiglia a uno mio. Nulla è già scelto. */
export function Domanda({
  voce,
  dove,
  risposta,
  rispondi,
}: {
  voce: DaGuardare;
  dove: Destinazione | null;
  risposta: Risposta | undefined;
  rispondi: (risposta: Risposta) => void;
}) {
  const { codice } = voce.riga;
  const scelta = (quale: Risposta, testo: string, nota: string) => (
    <label className="opzione">
      <input
        type="radio"
        name={`guarda-${codice}`}
        checked={risposta === quale}
        onChange={() => rispondi(quale)}
      />
      <span>
        {testo}
        <small>{nota}</small>
      </span>
    </label>
  );
  return (
    <fieldset className="scheda domanda-importa">
      <legend>{titoloIntero(voce.libro)}</legend>
      <p>
        <small>{[inBreve(voce.libro), conChe(voce, dove)].filter(Boolean).join(' · ')}</small>
      </p>
      <p>{perche(voce)}:</p>
      <ul>
        {voce.simili.map(({ libro, nelFile }) => (
          <li key={libro.id}>
            <strong>{titoloIntero(libro)}</strong>
            <small>
              {inBreve(libro)}
              {nelFile && !voce.simili.every((altro) => altro.nelFile) && ' (nello stesso file)'}
            </small>
          </li>
        ))}
      </ul>
      {scelta('stesso', 'È lo stesso', 'Non si aggiunge, e il tuo resta com’è.')}
      {scelta('aggiungi', 'Aggiungilo', 'È un altro libro, o un’altra edizione che hai.')}
    </fieldset>
  );
}

/** Dove va uno scaffale che l'app non conosce: si chiede una volta per tutti i suoi libri. */
export function Scaffale({
  nome,
  quanti: n,
  dove,
  scegli,
}: {
  nome: string;
  quanti: number;
  dove: Destinazione | undefined;
  scegli: (dove: Destinazione | null) => void;
}) {
  return (
    <label>
      <span>
        {nome ? `Scaffale «${nome}»` : 'Senza scaffale'}: {libri(n)}
      </span>
      <select
        value={dove ?? ''}
        onChange={(evento) =>
          scegli(DESTINAZIONI.find((una) => una === evento.target.value) ?? null)
        }
      >
        <option value="">Scegli dove metterli</option>
        {DESTINAZIONI.map((una) => (
          <option key={una} value={una}>
            {NOMI_STATI[una]}
          </option>
        ))}
      </select>
    </label>
  );
}

export function GiaPresenti({
  voci,
  anche,
  cambia,
}: {
  voci: Presente[];
  /** Le altre edizioni da aggiungere lo stesso. */
  anche: ReadonlySet<string>;
  cambia: (codici: string[], scelta: boolean) => void;
}) {
  const altre = voci.filter(({ altraEdizione }) => altraEdizione);
  const stesse = voci.filter(({ altraEdizione }) => !altraEdizione);
  const sembra = ({ mio }: Presente) =>
    `La tua: ${dettaglioEdizione(mio) || 'senza dati sull’edizione'}`;
  return (
    <Elenco titolo={`Mostra ${voci.length === 1 ? 'il libro' : `i ${voci.length} libri`}`}>
      {() => (
        <>
          {altre.length > 0 && (
            <>
              <h3>In un’altra edizione</h3>
              <p className="nota">Se hai tutte e due le edizioni, puoi aggiungere anche questa.</p>
              <ul>
                {altre.map((voce) => (
                  <li key={voce.riga.codice}>
                    <label className="opzione">
                      <input
                        type="checkbox"
                        checked={anche.has(voce.riga.codice)}
                        onChange={(evento) => cambia([voce.riga.codice], evento.target.checked)}
                      />
                      <Descrizione voce={voce} dove={scaffaleNoto(voce.riga.scaffale)}>
                        <small>{sembra(voce)}</small>
                      </Descrizione>
                    </label>
                  </li>
                ))}
              </ul>
              {stesse.length > 0 && <h3>Gli stessi</h3>}
            </>
          )}
          <ul>
            {stesse.map(({ riga, libro, mio }) => (
              <li key={riga.codice} className="gia-mio">
                <strong>{titoloIntero(mio)}</strong>
                <small>{inBreve(mio)}</small>
                {titoloIntero(libro) !== titoloIntero(mio) && (
                  <small>Su Goodreads: {titoloIntero(libro)}</small>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </Elenco>
  );
}

/** Il giorno che Goodreads sa e l'app no. Gli anni diversi si mostrano, e non si toccano. */
export function DatePrecise({
  precise,
  diverse,
  completa,
  cambia,
}: {
  precise: DataPrecisa[];
  diverse: DataDiversa[];
  completa: boolean;
  cambia: (completa: boolean) => void;
}) {
  return (
    <section aria-labelledby="date-importa">
      <h2 id="date-importa">Date</h2>
      {precise.length > 0 && (
        <>
          <p>
            Di {quanti(precise.length, 'libro che hai già', 'libri che hai già')} Goodreads sa il
            giorno in cui l’hai finito, e l’app solo l’anno o il mese. È facoltativo, e cambia solo
            la data.
          </p>
          <label className="opzione">
            <input
              type="checkbox"
              checked={completa}
              onChange={(evento) => cambia(evento.target.checked)}
            />
            <span>Completa le date</span>
          </label>
          <ul className="date-importa">
            {precise.map(({ libro, lettura, fine }) => (
              <li key={lettura.id}>
                <strong>{libro.titolo}</strong>
                <small>
                  {dataInParole(lettura.fine ?? '')} → {dataInParole(fine)}
                </small>
              </li>
            ))}
          </ul>
        </>
      )}
      {diverse.length > 0 && (
        <>
          <h3>Gli anni non coincidono</h3>
          <p className="nota">
            Qui non cambia nulla: se serve, correggi tu dalla scheda del libro.
          </p>
          <ul className="date-importa">
            {diverse.map(({ libro, mia, sua }) => (
              <li key={libro.id}>
                <strong>{libro.titolo}</strong>
                <small>
                  Qui: {dataInParole(mia)}. Su Goodreads: {dataInParole(sua)}.
                </small>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
