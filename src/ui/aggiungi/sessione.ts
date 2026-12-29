import type { Archivio } from '../../archivio/archivio';
import { CONFIG } from '../../config';
import { creaLettura, creaLibro, modificaLettura } from '../../dominio/crea';
import { istante } from '../../dominio/date';
import { type Angoli, giraAngoli } from '../../dominio/prospettiva';
import type { Riquadro } from '../../dominio/riquadro';
import type { Lettura, Stato } from '../../dominio/schemi';
import type { TipoFoto } from '../../estrazione/tipi';
import type { Foto, normalizza } from '../../ocr/foto';
import type { Lettore } from '../../ocr/lettore';
import type { Rotazione } from '../../ocr/prepara';
import { RITOCCO_INIZIALE, type Ritocco } from '../copertina/ritocco';
import {
  BOZZA_VUOTA,
  type Bozza,
  daLeggere,
  type FotoBozza,
  SCHEMA_BOZZA,
  TIPI_FOTO,
} from './bozza';
import type { VoceRegistro } from './registro';
import type { CampoScheda, Correzione, Scelta, Valori } from './scheda';

/** Ciò che tocca il browser, separato per poter provare la sessione senza. */
export interface Strumenti {
  archivio: Archivio;
  lettore: Pick<Lettore, 'leggi' | 'riposa'>;
  normalizza: typeof normalizza;
  giraFoto(foto: Blob, rotazione: Rotazione): Promise<Foto>;
  ritagliaFoto(foto: Blob, riquadro: Riquadro): Promise<Foto>;
  /** I bordi del libro nella foto di copertina, o `null` se non si capisce. */
  cercaAngoli(foto: Blob): Promise<Angoli | null>;
  preparaCopertina(foto: Blob, ritocco: Ritocco): Promise<Blob>;
}

export type Salvato = VoceRegistro & { libroId: string; lettura: Lettura | null };

export interface StatoSessione {
  fase: 'carico' | 'aperta' | 'salvo' | 'salvato';
  bozza: Bozza;
  immagini: { [T in TipoFoto]?: Blob | undefined };
  /** Foto appena scelte, non ancora ridotte. */
  inArrivo: TipoFoto[];
  /** Foto che non si sono potute aprire. */
  rifiutate: { [T in TipoFoto]?: string | undefined };
  /** La bozza viene da una volta precedente. */
  ripresa: boolean;
  /** Lo spazio è finito o l'archivio non risponde: chiudendo l'app si perderebbe la bozza. */
  nonConservata: boolean;
  errore: string | null;
  salvato: Salvato | null;
}

const INIZIALE: StatoSessione = {
  fase: 'carico',
  bozza: BOZZA_VUOTA,
  immagini: {},
  inArrivo: [],
  rifiutate: {},
  ripresa: false,
  nonConservata: false,
  errore: null,
  salvato: null,
};

const BOZZA = 'nuovo';
const chiaveFoto = (tipo: TipoFoto) => `${BOZZA}/${tipo}`;
const CHIAVI = [BOZZA, ...TIPI_FOTO.map(chiaveFoto)];

const messaggio = (errore: unknown) =>
  errore instanceof Error ? errore.message : 'Qualcosa è andato storto.';

/**
 * Il libro che si sta aggiungendo. Vive fuori dalle pagine: le letture continuano anche passando
 * alla libreria, e ogni cambiamento finisce subito nella bozza.
 */
export class Sessione {
  readonly #strumenti: Strumenti;
  readonly #ascoltatori = new Set<() => void>();
  #stato = INIZIALE;
  #caricamento: Promise<void> | null = null;
  /** Una foto alla volta: aprirne una da 12 megapixel occupa circa 50 MB. */
  #preparazione: Promise<unknown> = Promise.resolve();
  readonly #letture = new Map<TipoFoto, AbortController>();
  /** Le foto come sono uscite dal telefono, tenute solo fino alla prima lettura. */
  readonly #originali = new Map<TipoFoto, Blob>();
  readonly #turni = new Map<TipoFoto, number>();
  /** Immagini cambiate dall'ultima scrittura. */
  readonly #fotoDaScrivere = new Set<TipoFoto>();
  #daScrivere = false;
  #scrittura: Promise<void> | null = null;
  #valutazione: Promise<void> = Promise.resolve();

  constructor(strumenti: Strumenti) {
    this.#strumenti = strumenti;
  }

  readonly leggiStato = (): StatoSessione => this.#stato;

  readonly osserva = (ascoltatore: () => void): (() => void) => {
    this.#ascoltatori.add(ascoltatore);
    return () => this.#ascoltatori.delete(ascoltatore);
  };

  #cambia(parte: Partial<StatoSessione>): void {
    this.#stato = { ...this.#stato, ...parte };
    for (const ascoltatore of this.#ascoltatori) ascoltatore();
  }

  #cambiaBozza(parte: Partial<Bozza>): void {
    this.#cambia({ bozza: { ...this.#stato.bozza, ...parte } });
    this.#conserva();
  }

  #cambiaFoto(tipo: TipoFoto, parte: Partial<FotoBozza>): void {
    const { foto } = this.#stato.bozza;
    const attuale = foto[tipo];
    if (attuale) this.#cambiaBozza({ foto: { ...foto, [tipo]: { ...attuale, ...parte } } });
  }

  // Bozza

  /** Riprende la bozza, se c'è. Si può chiamare più volte. */
  carica(): Promise<void> {
    this.#caricamento ??= this.#carica();
    return this.#caricamento;
  }

  async #carica(): Promise<void> {
    try {
      const righe = await this.#strumenti.archivio.elencaBozze();
      const contenuto = (id: string) => righe.find((r) => r.id === id)?.contenuto;
      const letta = SCHEMA_BOZZA.safeParse(contenuto(BOZZA));
      if (!letta.success) return this.#cambia({ fase: 'aperta' });
      const bozza = { ...letta.data, foto: { ...letta.data.foto } };
      const immagini: StatoSessione['immagini'] = {};
      for (const tipo of TIPI_FOTO) {
        const byte = contenuto(chiaveFoto(tipo));
        if (byte instanceof Uint8Array && bozza.foto[tipo]) {
          immagini[tipo] = new Blob([new Uint8Array(byte)], { type: 'image/jpeg' });
        } else delete bozza.foto[tipo];
      }
      this.#cambia({ fase: 'aperta', bozza, immagini, ripresa: bozza.iniziata !== null });
      if (immagini.copertina && !bozza.ritocco) {
        // Una bozza di una versione precedente, o interrotta a metà.
        this.#cambiaBozza({ ritocco: await this.#proponi(immagini.copertina) });
      }
      for (const tipo of TIPI_FOTO) if (daLeggere(bozza.foto[tipo])) this.#leggi(tipo);
    } catch {
      this.#cambia({ fase: 'aperta', nonConservata: true });
    }
  }

  /** Scrive lo stato attuale. Se una scrittura è in corso, ne seguirà una sola con l'ultimo. */
  #conserva(): void {
    this.#daScrivere = true;
    // Durante il salvataggio la bozza sta per sparire: scriverla ora la farebbe tornare.
    if (this.#stato.fase === 'salvo') return;
    this.#scrittura ??= this.#scrivi().finally(() => {
      this.#scrittura = null;
    });
  }

  async #scrivi(): Promise<void> {
    while (this.#daScrivere) {
      this.#daScrivere = false;
      const tipi = [...this.#fotoDaScrivere];
      this.#fotoDaScrivere.clear();
      const { bozza, immagini } = this.#stato;
      try {
        const scritte: Record<string, unknown> = { [BOZZA]: bozza };
        const eliminate: string[] = [];
        for (const tipo of tipi) {
          const jpeg = immagini[tipo];
          if (jpeg) scritte[chiaveFoto(tipo)] = new Uint8Array(await jpeg.arrayBuffer());
          else eliminate.push(chiaveFoto(tipo));
        }
        await this.#strumenti.archivio.aggiornaBozze(scritte, eliminate);
        if (this.#stato.nonConservata) this.#cambia({ nonConservata: false });
      } catch {
        for (const tipo of tipi) this.#fotoDaScrivere.add(tipo);
        this.#cambia({ nonConservata: true });
      }
    }
  }

  /** Aspetta che la bozza su disco sia uguale a quella a schermo. */
  async conservata(): Promise<void> {
    while (this.#scrittura) await this.#scrittura;
  }

  async ricomincia(): Promise<void> {
    this.#svuota();
    await this.conservata();
    await this.#strumenti.archivio.aggiornaBozze({}, CHIAVI).catch(() => {});
  }

  #svuota(parte: Partial<StatoSessione> = {}): void {
    for (const tipo of TIPI_FOTO) {
      this.#ferma(tipo);
      this.#avanzaTurno(tipo);
    }
    this.#originali.clear();
    this.#fotoDaScrivere.clear();
    this.#daScrivere = false;
    this.#cambia({ ...INIZIALE, fase: 'aperta', ...parte });
  }

  /** Dopo un salvataggio, passa al libro successivo. */
  prosegui(): void {
    if (this.#stato.fase === 'salvato')
      this.#cambia({ fase: 'aperta', salvato: null, errore: null });
  }

  /** Da chiamare al primo gesto: da qui si conta il tempo per libro. */
  inizia(): void {
    this.prosegui();
    const ora = Date.now();
    if (this.#stato.bozza.iniziata === null) this.#cambiaBozza({ iniziata: ora, fotoDal: ora });
  }

  imposta(parte: Partial<Pick<Bozza, 'passo' | 'testo' | 'ritocco'>>): void {
    this.inizia();
    // Con un altro testo le righe scelte prima indicherebbero punti sbagliati.
    const scelte = parte.testo === undefined ? {} : { scelte: this.#senzaFonte('colophon') };
    this.#cambiaBozza({ ...scelte, ...this.#cronometra(parte.passo), ...parte });
  }

  /** Il tempo delle foto si somma se dalla scheda si torna indietro; il resto è controllo. */
  #cronometra(passo: Bozza['passo'] | undefined): Partial<Bozza> {
    const { bozza } = this.#stato;
    if (!passo || passo === bozza.passo) return {};
    if (passo === 'foto') return { fotoDal: Date.now() };
    const { tempoFoto, fotoDal } = bozza;
    const noto = tempoFoto !== null && fotoDal !== null;
    return { fotoDal: null, tempoFoto: noto ? tempoFoto + Date.now() - fotoDal : null };
  }

  /** `null` torna al valore proposto. */
  scegli(campo: CampoScheda, scelta: Scelta | null): void {
    this.inizia();
    const scelte = { ...this.#stato.bozza.scelte };
    if (scelta) scelte[campo] = scelta;
    else delete scelte[campo];
    this.#cambiaBozza({ scelte });
  }

  #senzaFonte(tipo: TipoFoto): Bozza['scelte'] {
    return Object.fromEntries(
      Object.entries(this.#stato.bozza.scelte).map(([campo, scelta]) => [
        campo,
        scelta?.fonte?.foto === tipo ? { ...scelta, fonte: null } : scelta,
      ]),
    );
  }

  // Foto

  async aggiungiFoto(tipo: TipoFoto, file: Blob): Promise<void> {
    this.inizia();
    await this.#prepara(tipo, async () => {
      const { avvisi, ...foto } = await this.#strumenti.normalizza(file);
      return {
        foto,
        dati: { avvisi, dritta: false },
        originale: file,
        ...(tipo === 'copertina' && { ritocco: await this.#proponi(foto.jpeg) }),
      };
    });
  }

  /** Un quarto di giro in senso orario. Da qui in poi il verso è quello scelto dall'utente. */
  async gira(tipo: TipoFoto): Promise<void> {
    await this.#prepara(tipo, async (jpeg) => {
      const foto = await this.#strumenti.giraFoto(jpeg, 90);
      return { foto, dati: { dritta: true }, ...(tipo === 'copertina' && this.#ritoccoGirato(90)) };
    });
  }

  async #proponi(copertina: Blob): Promise<Ritocco> {
    const angoli = await this.#strumenti.cercaAngoli(copertina).catch(() => null);
    return { ...RITOCCO_INIZIALE, angoli };
  }

  /** Gli angoli scelti seguono la foto della copertina quando si gira. */
  #ritoccoGirato(rotazione: Rotazione): { ritocco?: Ritocco } {
    const { ritocco } = this.#stato.bozza;
    if (!ritocco?.angoli) return {};
    let { angoli } = ritocco;
    for (let gradi = 0; gradi < rotazione; gradi += 90) angoli = giraAngoli(angoli);
    return { ritocco: { ...ritocco, angoli } };
  }

  /**
   * Taglia davvero la pagina e la rilegge: è il modo per escludere quella accanto. La copertina
   * invece resta intera, e cambia solo il suo `ritocco`.
   */
  async ritaglia(tipo: TipoFoto, riquadro: Riquadro): Promise<void> {
    await this.#prepara(tipo, async (jpeg) => ({
      foto: await this.#strumenti.ritagliaFoto(jpeg, riquadro),
      dati: {},
    }));
  }

  togli(tipo: TipoFoto): void {
    this.#ferma(tipo);
    this.#originali.delete(tipo);
    this.#avanzaTurno(tipo);
    this.#fotoDaScrivere.add(tipo);
    const { bozza, immagini, inArrivo } = this.#stato;
    this.#cambia({
      immagini: { ...immagini, [tipo]: undefined },
      inArrivo: inArrivo.filter((t) => t !== tipo),
      rifiutate: { ...this.#stato.rifiutate, [tipo]: undefined },
    });
    const foto = { ...bozza.foto };
    delete foto[tipo];
    this.#cambiaBozza({
      foto,
      scelte: this.#senzaFonte(tipo),
      ...(tipo === 'copertina' && { ritocco: null }),
    });
  }

  /** Ciò che era in preparazione per questa pagina non conta più. */
  #avanzaTurno(tipo: TipoFoto): number {
    const turno = (this.#turni.get(tipo) ?? 0) + 1;
    this.#turni.set(tipo, turno);
    return turno;
  }

  async #prepara(
    tipo: TipoFoto,
    lavoro: (jpeg: Blob) => Promise<{
      foto: Foto;
      dati: Partial<FotoBozza>;
      originale?: Blob;
      ritocco?: Ritocco;
    }>,
  ): Promise<void> {
    const turno = this.#avanzaTurno(tipo);
    this.#ferma(tipo);
    const { inArrivo, rifiutate } = this.#stato;
    this.#cambia({
      inArrivo: [...new Set([...inArrivo, tipo])],
      rifiutate: { ...rifiutate, [tipo]: undefined },
    });
    const esito = this.#preparazione.then(async () => {
      if (this.#turni.get(tipo) !== turno) return;
      const prima = this.#stato.immagini[tipo] ?? new Blob();
      const { foto, dati, originale, ritocco } = await lavoro(prima);
      // Nel frattempo la foto può essere stata cambiata o tolta.
      if (this.#turni.get(tipo) !== turno) return;
      if (originale) this.#originali.set(tipo, originale);
      else this.#originali.delete(tipo);
      if (ritocco) this.#cambiaBozza({ ritocco });
      this.#sostituisci(tipo, foto, dati);
      this.#leggi(tipo);
    });
    this.#preparazione = esito.catch(() => {});
    try {
      await esito;
    } catch (errore) {
      if (this.#turni.get(tipo) !== turno) return;
      this.#cambia({ rifiutate: { ...this.#stato.rifiutate, [tipo]: messaggio(errore) } });
      if (daLeggere(this.#stato.bozza.foto[tipo])) this.#leggi(tipo);
    } finally {
      if (this.#turni.get(tipo) === turno) {
        this.#cambia({ inArrivo: this.#stato.inArrivo.filter((t) => t !== tipo) });
      }
    }
  }

  /** Mette un'immagine nuova al posto di quella di prima; le righe lette non valgono più. */
  #sostituisci(tipo: TipoFoto, { jpeg, ...misure }: Foto, dati: Partial<FotoBozza>): void {
    this.#fotoDaScrivere.add(tipo);
    this.#cambia({ immagini: { ...this.#stato.immagini, [tipo]: jpeg } });
    const prima = this.#stato.bozza.foto[tipo];
    const foto: FotoBozza = {
      avvisi: prima?.avvisi ?? [],
      dritta: prima?.dritta ?? false,
      ...DA_LEGGERE,
      ...misure,
      ...dati,
      id: crypto.randomUUID(),
    };
    this.#cambiaBozza({
      foto: { ...this.#stato.bozza.foto, [tipo]: foto },
      scelte: this.#senzaFonte(tipo),
    });
  }

  // Lettura

  rileggi(tipo: TipoFoto): void {
    this.#leggi(tipo);
  }

  annulla(tipo: TipoFoto): void {
    this.#ferma(tipo);
    if (daLeggere(this.#stato.bozza.foto[tipo])) this.#cambiaFoto(tipo, { stato: 'annullata' });
  }

  /** L'utente ha lasciato la pagina: finite le letture in corso, la memoria si libera. */
  riposa(): void {
    this.#strumenti.lettore.riposa();
  }

  #ferma(tipo: TipoFoto): void {
    this.#letture.get(tipo)?.abort();
    this.#letture.delete(tipo);
  }

  async #leggi(tipo: TipoFoto): Promise<void> {
    const foto = this.#stato.bozza.foto[tipo];
    const jpeg = this.#stato.immagini[tipo];
    if (!foto || !jpeg) return;
    this.#ferma(tipo);
    const controllo = new AbortController();
    const { signal: segnale } = controllo;
    this.#letture.set(tipo, controllo);
    this.#cambiaFoto(tipo, DA_LEGGERE);
    try {
      const { righe, rotazione, ms, avvio, tentativi } = await this.#strumenti.lettore.leggi(
        this.#originali.get(tipo) ?? jpeg,
        {
          segnale,
          ...(foto.dritta && { verso: 0 }),
          avanza: (stato) => {
            if (!segnale.aborted) this.#cambiaFoto(tipo, { stato });
          },
        },
      );
      // Le posizioni delle righe si riferiscono alla pagina dritta: si raddrizza anche la foto.
      const dritta = rotazione ? await this.#strumenti.giraFoto(jpeg, rotazione) : null;
      if (segnale.aborted) return;
      this.#originali.delete(tipo);
      if (avvio !== null) this.#cambiaBozza({ avvio });
      if (dritta) {
        this.#sostituisci(tipo, dritta, {});
        if (tipo === 'copertina') this.#cambiaBozza(this.#ritoccoGirato(rotazione));
      }
      const letta = { stato: 'letta', dritta: true, tentativi: tentativi.length } as const;
      this.#cambiaFoto(tipo, { ...letta, righe, ms });
    } catch (errore) {
      if (segnale.aborted) return;
      this.#originali.delete(tipo);
      this.#cambiaFoto(tipo, { stato: 'errore', errore: messaggio(errore) });
    } finally {
      if (this.#letture.get(tipo) === controllo) this.#letture.delete(tipo);
    }
  }

  // Conferma

  async salva(
    valori: Valori & { titolo: string },
    login: string | null,
    esito: { proposti: number; correzioni: Correzione[] },
  ): Promise<void> {
    if (this.#stato.fase !== 'aperta') return;
    this.#cambia({ fase: 'salvo', errore: null });
    try {
      const { bozza, immagini } = this.#stato;
      const { preparaCopertina, archivio } = this.#strumenti;
      const copertina = immagini.copertina
        ? await preparaCopertina(immagini.copertina, bozza.ritocco ?? RITOCCO_INIZIALE)
        : null;
      const copertinaDritta = Boolean(copertina && bozza.ritocco?.angoli);
      const libro = creaLibro({ ...valori, copertina: copertina !== null, copertinaDritta }, login);
      const secondi = bozza.iniziata && Math.round((Date.now() - bozza.iniziata) / 1000);
      const secondiFoto = bozza.tempoFoto === null ? null : Math.round(bozza.tempoFoto / 1000);
      const registro: VoceRegistro = {
        quando: istante(),
        titolo: libro.titolo,
        modello: CONFIG.modelloOcr,
        secondi,
        secondiFoto,
        secondiControllo:
          secondi === null || secondiFoto === null ? null : Math.max(0, secondi - secondiFoto),
        avvioMs: bozza.avvio,
        foto: TIPI_FOTO.flatMap((tipo) => {
          const foto = bozza.foto[tipo];
          return foto ? [{ tipo, ms: foto.ms, tentativi: foto.tentativi }] : [];
        }),
        ...esito,
      };
      // Senza foto né testo non c'è nulla da imparare.
      const usato = registro.foto.length > 0 || bozza.testo.trim() !== '';
      await this.conservata();
      await archivio.conferma({ libro, copertina, ...(usato && { registro }) }, CHIAVI);
      const salvato = { ...registro, libroId: libro.id, lettura: null };
      this.#svuota({ fase: 'salvato', salvato });
    } catch (errore) {
      this.#cambia({ fase: 'aperta', errore: `Non salvato. ${messaggio(errore)}` });
      this.#conserva();
    }
  }

  /**
   * Stato della lettura e voto, chiesti quando il libro è già in libreria. Si salvano a ogni
   * scelta; senza stato la lettura si toglie.
   */
  valuta(stato: Stato | null, voto: number | null, login: string): Promise<void> {
    const { salvato } = this.#stato;
    if (!salvato) return Promise.resolve();
    const { libroId, lettura: prima } = salvato;
    let lettura: Lettura | null = null;
    if (stato) {
      lettura = prima
        ? modificaLettura(prima, { stato, voto })
        : creaLettura({ libroId, utente: login, stato, voto });
    }
    this.#cambia({ salvato: { ...salvato, lettura }, errore: null });
    const { archivio } = this.#strumenti;
    // Una alla volta: due scelte veloci devono arrivare nell'archivio nello stesso ordine.
    this.#valutazione = this.#valutazione
      .then(async () => {
        if (lettura) await archivio.salva('letture', lettura);
        else if (prima) await archivio.cancellaLettura(prima.id);
      })
      .catch((errore) => {
        if (this.#stato.salvato?.libroId !== libroId) return;
        this.#cambia({ errore: `Stato e voto non salvati. ${messaggio(errore)}` });
      });
    return this.#valutazione;
  }
}

const DA_LEGGERE = {
  stato: 'attesa',
  righe: [],
  ms: null,
  tentativi: 0,
  errore: null,
} satisfies Partial<FotoBozza>;
