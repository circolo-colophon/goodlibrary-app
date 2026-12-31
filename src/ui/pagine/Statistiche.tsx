import { type CSSProperties, type ReactNode, useId, useRef, useState } from 'react';
import { anniConLibri } from '../../dominio/anno';
import { MESI } from '../../dominio/date';
import {
  anniDaGuardare,
  annoDi,
  type Classifica,
  contaPerAnno,
  type Finita,
  statistiche,
} from '../../dominio/diario';
import { anniConObiettivo } from '../../dominio/obiettivo';
import { useOggi } from '../anno/ricordo';
import { useLargo } from '../aspetto';
import { useFinite } from '../diario/letture';
import { Obiettivo } from '../diario/Obiettivo';
import { Schede } from '../diario/Schede';
import { SenzaLetture } from '../diario/SenzaLetture';
import { indirizzoAnno } from '../rotte';
import { Stelle } from '../Voto';
import '../libreria/libreria.css';
import '../diario/diario.css';

const intero = new Intl.NumberFormat('it', { useGrouping: 'always' });
const decimale = new Intl.NumberFormat('it', { maximumFractionDigits: 1 });
const SEMPRE = 'sempre';

export function Statistiche() {
  const { finite, io, profilo, citazioni } = useFinite();
  const largo = useLargo();
  const oggi = useOggi();
  const corrente = Number(oggi.slice(0, 4));
  /** `volta` cambia solo scegliendo dall'elenco: chi scrive un obiettivo riparte da capo. */
  const [{ scelto, volta }, setScelta] = useState<{ scelto: string | null; volta: number }>({
    scelto: null,
    volta: 0,
  });
  const periodo = useRef<HTMLSelectElement>(null);
  if (!finite) return null;
  if (!io) return <SenzaLetture io={io} />;
  const anni = anniDaGuardare(finite, corrente, profilo ? anniConObiettivo(profilo) : []);
  // Si apre su quello in corso, e ci si torna se l'anno che si guardava non c'è più: può svuotarsi
  // cambiando una data, o togliendo l'obiettivo dell'anno prossimo.
  if (scelto !== null && scelto !== SEMPRE && !anni.includes(Number(scelto))) {
    setScelta({ scelto: null, volta });
  }
  const anno = scelto === SEMPRE ? null : (anni.find((uno) => String(uno) === scelto) ?? corrente);
  const sue = anno === null ? finite : finite.filter((f) => annoDi(f) === anno);
  /** Un anno non ancora cominciato: c'è solo il suo obiettivo. */
  const futuro = anno !== null && anno > corrente && !sue.length;
  /**
   * L'anno che si guarda, o l'ultimo con dei libri: se si guardano tutti, e in gennaio, quando
   * quello in corso è ancora vuoto e si vuole rivedere quello appena finito.
   */
  const conLibri = anno !== null && sue.length ? anno : anniConLibri(finite)[0];
  const daMostrare = sue.length > 0 || anno === corrente;
  const inLibri =
    daMostrare &&
    (conLibri !== undefined ? (
      <a className="bottone secondario" href={indirizzoAnno(conLibri)}>
        Il tuo {conLibri} in libri
      </a>
    ) : (
      finite.length > 0 && (
        <a className="bottone secondario" href="#/anno">
          Aggiungi le date
        </a>
      )
    ));
  const scegli = (nuovo: string) => setScelta({ scelto: nuovo, volta: volta + 1 });
  return (
    <>
      <Schede attuale="statistiche" io={io} citazioni={citazioni} />
      <div className="scelte">
        <label className="ordine">
          <span className="nascosto">Periodo</span>
          <select
            ref={periodo}
            value={anno ?? SEMPRE}
            onChange={(evento) => scegli(evento.target.value)}
          >
            {anni.map((uno) => (
              <option key={uno} value={uno}>
                {uno}
              </option>
            ))}
            <option value={SEMPRE}>Tutti gli anni</option>
          </select>
        </label>
      </div>
      {sue.length ? (
        <Numeri finite={sue} />
      ) : futuro ? null : finite.length ? (
        <p>
          {anno === corrente
            ? `Nel ${anno} non hai ancora finito nessun libro.`
            : `Nel ${anno} non hai finito nessun libro.`}
        </p>
      ) : (
        <SenzaLetture io={io} />
      )}
      {anno !== null && profilo ? (
        <Obiettivo
          key={volta}
          profilo={profilo}
          anno={anno}
          oggi={oggi}
          letti={sue.length}
          apriAnno={(uno) => {
            scegli(String(uno));
            // Il pulsante toccato sparisce: il fuoco va all'elenco, che dice quale anno si guarda.
            periodo.current?.focus();
          }}
        >
          {inLibri}
        </Obiettivo>
      ) : (
        inLibri && <div className="azioni">{inLibri}</div>
      )}
      {sue.length > 0 && <Dettagli finite={sue} anno={anno} />}
      {largo && finite.length > 0 && !futuro && (
        <p>
          <a href="#/diario">Vai al diario</a>
        </p>
      )}
    </>
  );
}

/** Libri, pagine e voto medio. Senza libri sarebbero tre zeri: al loro posto c'è una frase. */
function Numeri({ finite }: { finite: Finita[] }) {
  const s = statistiche(finite);
  return (
    <dl className="numeri">
      <Numero nome={s.letti === 1 ? 'Libro letto' : 'Libri letti'} valore={intero.format(s.letti)}>
        {s.riletture > 0 &&
          (s.riletture === 1 ? 'di cui 1 rilettura' : `di cui ${s.riletture} riletture`)}
      </Numero>
      <Numero
        nome="Pagine"
        valore={s.senzaPagine < s.letti ? intero.format(s.pagine) : 'Non si sa'}
      >
        {s.senzaPagine > 0 &&
          (s.senzaPagine === 1
            ? 'manca il numero di 1 libro'
            : `manca il numero di ${s.senzaPagine} libri`)}
      </Numero>
      <Numero
        nome="Voto medio"
        valore={s.votoMedio === null ? 'Nessuno' : decimale.format(s.votoMedio)}
      >
        {s.votoMedio !== null && (
          <>
            <Stelle voto={s.votoMedio} /> {s.conVoto === 1 ? 'da 1 voto' : `da ${s.conVoto} voti`}
          </>
        )}
      </Numero>
    </dl>
  );
}

/** Grafici e classifiche di un anno, o di tutti se `anno` è `null`. */
function Dettagli({ finite, anno }: { finite: Finita[]; anno: number | null }) {
  const s = statistiche(finite);
  const conti = contaPerAnno(finite);
  const anni = [...conti.keys()].filter((uno) => uno !== null);
  const senzaData = conti.get(null) ?? 0;
  return (
    <>
      {anno === null ? (
        <Barre
          titolo="Libri per anno"
          voci={anni.map((uno) => ({ nome: String(uno), quanti: conti.get(uno) ?? 0 }))}
          nota={
            senzaData > 0 &&
            (senzaData === 1 ? '1 libro è senza data.' : `${senzaData} libri sono senza data.`)
          }
        />
      ) : (
        <Barre
          titolo="Libri per mese"
          voci={MESI.map((nome, i) => ({ nome, quanti: s.mesi[i] ?? 0 }))}
          nota={
            s.senzaMese > 0 &&
            (s.senzaMese === 1
              ? 'Di 1 libro non si sa il mese.'
              : `Di ${s.senzaMese} libri non si sa il mese.`)
          }
        />
      )}
      <PiuLetti titolo="Autori più letti" classifica={s.autori} />
      <PiuLetti titolo="Editori più letti" classifica={s.editori} />
      <PiuLetti
        titolo="Generi più letti"
        classifica={s.generi}
        vuota="Nessun genere indicato. Si scelgono dopo aver aggiunto un libro, o da «Modifica i dati» nella sua scheda."
      />
      <p className="nota">
        Contano i libri finiti, non quelli abbandonati. Un libro riletto conta ogni volta.
      </p>
    </>
  );
}

function Numero({
  nome,
  valore,
  children,
}: {
  nome: string;
  valore: string;
  children?: ReactNode;
}) {
  return (
    <div>
      <dt>{nome}</dt>
      <dd>
        <strong>{valore}</strong>
        {children && <small>{children}</small>}
      </dd>
    </div>
  );
}

function PiuLetti({
  titolo,
  classifica: { primi, altri },
  vuota,
}: {
  titolo: string;
  classifica: Classifica;
  vuota?: string;
}) {
  if (!primi.length && !vuota) return null;
  const nota = altri > 0 && (altri === 1 ? 'E un altro.' : `E altri ${altri}.`);
  return <Barre titolo={titolo} voci={primi} nota={primi.length ? nota : vuota} />;
}

/** Barre con il valore sempre scritto accanto: si leggono anche come una tabella. */
function Barre({
  titolo,
  voci,
  nota,
}: {
  titolo: string;
  voci: { nome: string; quanti: number }[];
  nota?: ReactNode;
}) {
  const id = useId();
  const massimo = Math.max(1, ...voci.map(({ quanti }) => quanti));
  return (
    <section aria-labelledby={id} className="barre">
      <h2 id={id}>{titolo}</h2>
      {voci.length > 0 && (
        <dl>
          {voci.map(({ nome, quanti }) => (
            <div key={nome}>
              <dt>{nome}</dt>
              <dd style={{ '--parte': quanti / massimo } as CSSProperties}>
                {quanti > 0 && <span className="barra" aria-hidden="true" />}
                {quanti}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {nota && <p className="nota">{nota}</p>}
    </section>
  );
}
