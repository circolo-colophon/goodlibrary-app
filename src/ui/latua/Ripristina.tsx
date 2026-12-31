import { useRef, useState } from 'react';
import type { Diverso } from '../../archivio/archivio';
import type { EsitoImportazione } from '../../archivio/copia';
import { Copertina, Immagine } from '../Copertina';
import { nomeCampo, valoreCampo } from '../campi';
import { quanteCitazioni } from '../citazioni/quante';
import { archivio, ripristinaCopia, useSync } from '../dati';
import { Finestra } from '../Finestra';

const quanti = (n: number, uno: string, molti: string) => (n === 1 ? uno : `${n} ${molti}`);

/** Aggiunge ciò che manca da una copia .zip; per ciò che è diverso apre le scelte. */
export function Ripristina() {
  const { io } = useSync();
  const campo = useRef<HTMLInputElement>(null);
  const [attesa, setAttesa] = useState(false);
  const [esito, setEsito] = useState<EsitoImportazione | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [aperte, setAperte] = useState(false);
  const [sostituiti, setSostituiti] = useState(0);

  const leggi = async (file: File) => {
    setErrore(null);
    setEsito(null);
    setSostituiti(0);
    setAttesa(true);
    try {
      const trovato = await ripristinaCopia(file);
      setEsito(trovato);
      setAperte(trovato.diversi.length > 0);
    } catch (problema) {
      setErrore(problema instanceof Error ? problema.message : 'Non riuscito.');
    }
    setAttesa(false);
  };
  return (
    <>
      <input
        ref={campo}
        type="file"
        accept=".zip,application/zip"
        aria-label="Copia da ripristinare"
        hidden
        onChange={(evento) => {
          const file = evento.target.files?.[0];
          // Scegliere due volte lo stesso file deve valere.
          evento.target.value = '';
          if (file) void leggi(file);
        }}
      />
      <button
        type="button"
        className="secondario"
        disabled={attesa}
        onClick={() => campo.current?.click()}
      >
        {attesa ? 'Leggo la copia…' : 'Ripristina da una copia'}
      </button>
      <div role="status" className="esito-copia">
        {esito && <Riassunto esito={esito} sostituiti={sostituiti} collegato={io !== null} />}
      </div>
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
      {esito && aperte && (
        <Scelte
          diversi={esito.diversi}
          chiudi={(quante) => {
            setSostituiti(quante);
            setAperte(false);
          }}
        />
      )}
    </>
  );
}

function Riassunto({
  esito: { libri, letture, citazioni, aggiunti, diversi, scartati },
  sostituiti,
  collegato,
}: {
  esito: EsitoImportazione;
  sostituiti: number;
  collegato: boolean;
}) {
  const parti = [
    libri && quanti(libri, 'un libro', 'libri'),
    letture && quanti(letture, 'una lettura', 'letture'),
    citazioni && quanteCitazioni(citazioni),
  ].filter(Boolean);
  const lasciati = diversi.length - sostituiti;
  return (
    <p>
      {parti.length
        ? `Rimessi al loro posto ${parti.join(' e ')}.`
        : aggiunti
          ? 'Rimesso ciò che mancava.'
          : 'Non mancava nulla.'}{' '}
      {sostituiti > 0 &&
        `${quanti(sostituiti, 'Una voce presa', 'voci prese')} dalla copia al posto di com’era. `}
      {diversi.length > 0 &&
        lasciati > 0 &&
        `${quanti(lasciati, 'Una voce diversa è rimasta', 'voci diverse sono rimaste')} com’è ora. `}
      {scartati.length > 0 &&
        (collegato
          ? `${quanti(scartati.length, 'Un file saltato', 'file saltati')}: di un’altra persona, o non leggibili.`
          : 'Alcuni libri sono di chi ha un nome: per rimetterli, prima collegati.')}
    </p>
  );
}

/** Ciò che c'è e ciò che dice la copia, una accanto all'altra. Se non si tocca nulla resta com'è ora. */
function Scelte({
  diversi,
  chiudi,
}: {
  diversi: Diverso[];
  /** Quante voci si sono prese dalla copia. */
  chiudi: (quante: number) => void;
}) {
  const [scelti, setScelti] = useState<ReadonlySet<string>>(new Set());
  const [errore, setErrore] = useState<string | null>(null);
  const [attesa, setAttesa] = useState(false);
  const metti = (id: string, dallaCopia: boolean) => {
    const nuovi = new Set(scelti);
    if (dallaCopia) nuovi.add(id);
    else nuovi.delete(id);
    setScelti(nuovi);
  };
  const applica = async () => {
    setErrore(null);
    setAttesa(true);
    try {
      await archivio.prendiDallaCopia(diversi.filter(({ mio }) => scelti.has(mio.id)));
      chiudi(scelti.size);
    } catch (problema) {
      setErrore(problema instanceof Error ? problema.message : 'Non riuscito.');
      setAttesa(false);
    }
  };
  return (
    <Finestra titolo="Che cosa tieni?" chiudi={() => chiudi(0)}>
      <p>
        Ciò che mancava è già al suo posto.{' '}
        {diversi.length === 1
          ? 'Questo invece c’è già, ma nella copia è diverso.'
          : `Questi ${diversi.length} invece ci sono già, ma nella copia sono diversi.`}
      </p>
      {diversi.length > 1 && (
        <div className="azioni">
          <button
            type="button"
            className="secondario"
            onClick={() => setScelti(new Set(diversi.map(({ mio }) => mio.id)))}
          >
            Prendi tutto dalla copia
          </button>
          <button type="button" className="secondario" onClick={() => setScelti(new Set())}>
            Tieni tutto com’è ora
          </button>
        </div>
      )}
      {diversi.map((voce) => (
        <Voce
          key={voce.mio.id}
          voce={voce}
          dallaCopia={scelti.has(voce.mio.id)}
          scegli={(dallaCopia) => metti(voce.mio.id, dallaCopia)}
        />
      ))}
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
      <div className="azioni">
        <button type="button" disabled={attesa} onClick={() => void applica()}>
          Conferma
        </button>
        <button type="button" className="secondario" onClick={() => chiudi(0)}>
          Lascia tutto com’è
        </button>
      </div>
    </Finestra>
  );
}

function Voce({
  voce,
  dallaCopia,
  scegli,
}: {
  voce: Diverso;
  dallaCopia: boolean;
  scegli: (dallaCopia: boolean) => void;
}) {
  const { tipo, mio, copia, campi } = voce;
  const titolo =
    tipo === 'libri'
      ? `«${mio.titolo}»`
      : tipo === 'letture'
        ? `La tua lettura di «${voce.titolo}»`
        : `Una tua citazione da «${voce.titolo}»`;
  const immagine = tipo === 'libri' ? voce.copertina : null;
  const righe = (dati: object) =>
    campi
      .filter((campo) => campo !== 'copertina' || !immagine)
      .map((campo) => (
        <small key={campo}>
          {nomeCampo(campo)}: {valoreCampo((dati as Record<string, unknown>)[campo])}
        </small>
      ));
  return (
    <fieldset className="scelta-copia">
      <legend>{titolo}</legend>
      <label className="opzione">
        <input type="radio" name={mio.id} checked={!dallaCopia} onChange={() => scegli(false)} />
        <span>
          <strong>Com’è ora</strong>
          {righe(mio)}
          {immagine && tipo === 'libri' && <Copertina libroId={mio.id} titolo={mio.titolo} />}
        </span>
      </label>
      <label className="opzione">
        <input type="radio" name={mio.id} checked={dallaCopia} onChange={() => scegli(true)} />
        <span>
          <strong>Dalla copia</strong>
          {righe(copia)}
          {immagine && <ImmagineCopia byte={immagine} />}
        </span>
      </label>
    </fieldset>
  );
}

function ImmagineCopia({ byte }: { byte: Uint8Array<ArrayBuffer> }) {
  const [blob] = useState(() => new Blob([byte], { type: 'image/jpeg' }));
  return <Immagine blob={blob} alt="Copertina nella copia" />;
}
