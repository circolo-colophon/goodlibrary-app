import { type CSSProperties, type ReactNode, useId, useState } from 'react';
import { MESI } from '../../dominio/date';
import { annoDi, type Classifica, contaPerAnno, statistiche } from '../../dominio/diario';
import { useFinite } from '../diario/letture';
import { SenzaLetture } from '../diario/SenzaLetture';
import { indirizzoAnno } from '../rotte';
import { Stelle } from '../Voto';
import '../libreria/libreria.css';
import '../diario/diario.css';

const intero = new Intl.NumberFormat('it', { useGrouping: 'always' });
const decimale = new Intl.NumberFormat('it', { maximumFractionDigits: 1 });
const SEMPRE = 'sempre';

export function Statistiche() {
  const { finite, io } = useFinite();
  const [scelto, setScelto] = useState<string | null>(null);
  if (!finite) return null;
  if (!finite.length) return <SenzaLetture io={io} />;
  const conti = contaPerAnno(finite);
  const anni = [...conti.keys()].filter((anno) => anno !== null);
  // L'anno che si guardava può svuotarsi, se intanto cambia una data.
  const periodo =
    scelto === SEMPRE || anni.some((anno) => String(anno) === scelto)
      ? scelto
      : String(anni[0] ?? SEMPRE);
  const sempre = periodo === SEMPRE;
  const s = statistiche(sempre ? finite : finite.filter((f) => String(annoDi(f)) === periodo));
  const senzaData = conti.get(null) ?? 0;
  /** L'anno che si guarda, o l'ultimo se si guardano tutti. */
  const ultimo = sempre ? anni[0] : Number(periodo);
  return (
    <>
      <div className="scelte">
        <label className="ordine">
          <span className="nascosto">Periodo</span>
          <select value={periodo ?? SEMPRE} onChange={(evento) => setScelto(evento.target.value)}>
            {anni.map((anno) => (
              <option key={anno} value={anno}>
                {anno}
              </option>
            ))}
            <option value={SEMPRE}>Tutti gli anni</option>
          </select>
        </label>
      </div>
      <dl className="numeri">
        <Numero
          nome={s.letti === 1 ? 'Libro letto' : 'Libri letti'}
          valore={intero.format(s.letti)}
        >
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
      {ultimo !== undefined && (
        <p>
          <a className="bottone secondario" href={indirizzoAnno(ultimo)}>
            Il tuo {ultimo} in libri
          </a>
        </p>
      )}
      {sempre ? (
        <Barre
          titolo="Libri per anno"
          voci={anni.map((anno) => ({ nome: String(anno), quanti: conti.get(anno) ?? 0 }))}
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
      <p>
        <a href="#/diario">Vai al diario</a>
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
