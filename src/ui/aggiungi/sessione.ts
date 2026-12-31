import type { Archivio } from '../../archivio/archivio';
import { CONFIG } from '../../config';
import {
  conDestinazione,
  creaLettura,
  creaLibro,
  datiOpera,
  modificaLettura,
} from '../../dominio/crea';
import { istante, oggi } from '../../dominio/date';
import { giraAngoli } from '../../dominio/prospettiva';
import type { Riquadro } from '../../dominio/riquadro';
import type { Destinazione, Lettura, Libro } from '../../dominio/schemi';
import type { TipoFoto } from '../../estrazione/tipi';
import type { Foto, normalizza } from '../../ocr/foto';
import type { Lettore } from '../../ocr/lettore';
import type { Rotazione } from '../../ocr/prepara';
import type { Bordi } from '../copertina/elabora';
import { RITOCCO_INIZIALE, type Ritocco } from '../copertina/ritocco';
import {
  BOZZA_VUOTA,
  type Bozza,
  daLeggere,
  daRiprendere,
  type FotoBozza,
  SCHEMA_BOZZA,
  TIPI_FOTO,
} from './bozza';
import type { VoceRegistro } from './registro';
import { type CampoScheda, type Correzione, inTesto, type Scelta, type Valori } from './scheda';

/** Ciò che tocca il browser, separato per poter provare la sessione senza. */
export interface Strumenti {
  archivio: Archivio;
  lettore: Pick<Lettore, 'leggi' | 'riposa'>;
  normalizza: typeof normalizza;
  giraFoto(foto: Blob, rotazione: Rotazione): Promise<Foto>;
  ritagliaFoto(foto: Blob, riquadro: Riquadro): Promise<Foto>;
  /** I bordi del libro nella foto di copertina, o `null` se non si capisce. */
  cercaBordi(foto: Blob): Promise<Pick<Bordi, 'angoli' | 'affidabile'> | null>;
  preparaCopertina(foto: Blob, ritocco: Ritocco): Promise<Blob>;
}

export type Salvato = Omit<VoceRegistro, 'modo'> &
  DelLibro & {
    /** `spostato`: era nella lista dei desideri, e il libro c'era già. */
    modo: VoceRegistro['modo'] | 'spostato';
    lettura: Lettura | null;
    /** Mancano i dati di frontespizio e colophon. */
    daCompletare: boolean;
  };

/** Com'è il libro al momento del salvataggio: ciò che serve per chiedere pagine e genere. */
type DelLibro = { libroId: string } & Pick<Libro, 'pagine' | 'autori' | 'generi'>;
const delLibro = ({ id, pagine, autori, generi }: Libro): DelLibro => ({
  libroId: id,
  pagine,
  autori,
  generi,
});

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

/** Come sono andate le proposte dell'app. */
export interface Esito {
  proposti: number;
  correzioni: Correzione[];
}
const NESSUN_ESITO: Esito = { proposti: 0, correzioni: [] };

/** Di che cosa è la bozza: di un libro nuovo, o di uno già salvato da completare. */
export type NomeBozza = 'nuovo' | 'completa';

const messaggio = (errore: unknown) =>
  errore instanceof Error ? errore.message : 'Qualcosa è andato storto.';

/**
 * Il libro che si sta aggiungendo. Vive fuori dalle pagine: le letture continuano anche passando
 * alla libreria, e ogni cambiamento finisce subito nella bozza.
 */
export class Sessione {
  readonly #strumenti: Strumenti;
  /** Il nome della bozza nell'archivio, e la prima parte di quello delle sue foto. */
  readonly #nome: NomeBozza;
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
  #ritocchi: Promise<unknown> = Promise.resolve();
  /** Se nell'archivio c'è un libro a metà, saputo prima di caricarlo. */
  #aMeta: boolean | null = null;

  constructor(strumenti: Strumenti, nome: NomeBozza = 'nuovo') {
    this.#strumenti = strumenti;
    this.#nome = nome;
  }

  #chiaveFoto(tipo: TipoFoto): string {
    return `${this.#nome}/${tipo}`;
  }

  get #chiavi(): string[] {
    return [this.#nome, ...TIPI_FOTO.map((tipo) => this.#chiaveFoto(tipo))];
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

  /**
   * Guarda soltanto se c'è un libro a metà, senza riprenderlo: farlo all'avvio dell'app rimetterebbe
   * in moto la lettura delle foto.
   */
  async guarda(): Promise<void> {
    try {
      const righe = await this.#strumenti.archivio.elencaBozze();
      const letta = SCHEMA_BOZZA.safeParse(righe.find((r) => r.id === this.#nome)?.contenuto);
      this.#aMeta = letta.success && daRiprendere(letta.data);
    } catch {
      // Non si sa: «Aggiungi» aprirà la sua pagina, che lo scoprirà.
    }
  }

  /** Se si sta aggiungendo un libro, anche passando da un'altra pagina; `null` se ancora non si sa. */
  aMeta(): boolean | null {
    const { fase, bozza, inArrivo } = this.#stato;
    if (fase === 'carico') return this.#aMeta;
    return fase === 'salvo' || inArrivo.length > 0 || daRiprendere(bozza);
  }

  /**
   * Si comincia un libro nuovo: via la schermata di quello appena salvato, o una bozza rimasta vuota.
   * Restituisce `false`, senza toccare nulla, se c'è un libro a metà o se non si sa ancora.
   */
  daCapo(): boolean {
    if (this.aMeta() !== false) return false;
    this.prosegui();
    if (this.#stato.fase === 'aperta' && this.#stato.bozza.iniziata !== null) {
      this.#svuota();
      for (const tipo of TIPI_FOTO) this.#fotoDaScrivere.add(tipo);
      this.#conserva();
    }
    return true;
  }

  /** Riprende la bozza, se c'è. Si può chiamare più volte. */
  carica(): Promise<void> {
    this.#caricamento ??= this.#carica();
    return this.#caricamento;
  }

  async #carica(): Promise<void> {
    try {
      const righe = await this.#strumenti.archivio.elencaBozze();
      const contenuto = (id: string) => righe.find((r) => r.id === id)?.contenuto;
      const letta = SCHEMA_BOZZA.safeParse(contenuto(this.#nome));
      if (!letta.success) return this.#cambia({ fase: 'aperta' });
      const bozza = { ...letta.data, foto: { ...letta.data.foto } };
      const immagini: StatoSessione['immagini'] = {};
      for (const tipo of TIPI_FOTO) {
        const byte = contenuto(this.#chiaveFoto(tipo));
        if (byte instanceof Uint8Array && bozza.foto[tipo]) {
          immagini[tipo] = new Blob([new Uint8Array(byte)], { type: 'image/jpeg' });
        } else delete bozza.foto[tipo];
      }
      this.#cambia({ fase: 'aperta', bozza, immagini, ripresa: daRiprendere(bozza) });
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
        const scritte: Record<string, unknown> = { [this.#nome]: bozza };
        const eliminate: string[] = [];
        for (const tipo of tipi) {
          const jpeg = immagini[tipo];
          if (jpeg) scritte[this.#chiaveFoto(tipo)] = new Uint8Array(await jpeg.arrayBuffer());
          else eliminate.push(this.#chiaveFoto(tipo));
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
    await this.#strumenti.archivio.aggiornaBozze({}, this.#chiavi).catch(() => {});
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

  /**
   * Da chiamare al primo gesto: da qui si conta il tempo per libro. `quando` serve se il gesto è
   * di poco prima, come aprire la fotocamera.
   */
  inizia(quando = Date.now()): void {
    this.prosegui();
    if (this.#stato.bozza.iniziata === null) {
      this.#cambiaBozza({ iniziata: quando, fotoDal: quando });
    }
  }

  imposta(
    parte: Partial<Pick<Bozza, 'passo' | 'testo' | 'ritocco' | 'libroId' | 'risposto'>>,
  ): void {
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
    // Tra un passo di controllo e l'altro il tempo delle foto è già stato sommato.
    if (bozza.passo !== 'foto') return {};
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

  /**
   * È un'altra edizione di `libro`: se ne riprende ciò che vale per tutte, da controllare come il
   * resto. Ciò che si è già scritto a mano non cambia.
   */
  altraEdizione(libro: Libro): void {
    this.inizia();
    const scelte = { ...this.#stato.bozza.scelte };
    for (const [campo, valore] of Object.entries(datiOpera(libro))) {
      const testo = inTesto(valore);
      const chiave = campo as keyof ReturnType<typeof datiOpera>;
      if (testo && !scelte[chiave]) scelte[chiave] = { testo, fonte: null, ripreso: true };
    }
    this.#cambiaBozza({ scelte, risposto: true });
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

  async aggiungiFoto(tipo: TipoFoto, file: Blob, iniziata?: number): Promise<void> {
    this.inizia(iniziata);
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
    const bordi = await this.#strumenti.cercaBordi(copertina).catch(() => null);
    if (!bordi) return RITOCCO_INIZIALE;
    return { ...RITOCCO_INIZIALE, angoli: bordi.angoli, dubbi: !bordi.affidabile };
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

  /** Un libro nuovo. `veloce`: salvato con titolo e autori soltanto, il resto si aggiunge dopo. */
  salva(
    valori: Valori & { titolo: string },
    login: string | null,
    esito: Esito,
    veloce = false,
  ): Promise<void> {
    return this.#concludi(veloce ? 'veloce' : 'completo', esito, async (registro) => {
      const copertina = await this.#copertinaMia();
      const libro = creaLibro(
        {
          ...valori,
          copertina: copertina !== null,
          copertinaDritta: copertina?.dritta ?? false,
          daCompletare: veloce,
        },
        login,
      );
      const voce = registro(libro.titolo);
      // Senza foto né testo non c'è nulla da imparare.
      const usato = voce.foto.length > 0 || this.#stato.bozza.testo.trim() !== '';
      await this.#strumenti.archivio.conferma(
        { libro, copertina: copertina?.jpeg, ...(usato && { registro: voce }) },
        this.#chiavi,
      );
      return { ...voce, ...delLibro(libro), lettura: null, daCompletare: veloce };
    });
  }

  /** Lo stesso libro di un amico: i suoi dati, con la mia copertina o la sua. */
  copia(id: string, copertina: 'mia' | 'sua'): Promise<void> {
    return this.#concludi('copia', NESSUN_ESITO, async (registro) => {
      const mia = copertina === 'mia' ? await this.#copertinaMia() : null;
      const libro = await this.#strumenti.archivio.confermaCopia(
        id,
        {
          copertina: mia ?? 'sua',
          registro: ({ titolo }) => registro(titolo),
        },
        this.#chiavi,
      );
      return { ...registro(libro.titolo), ...delLibro(libro), lettura: null, daCompletare: false };
    });
  }

  /** Il libro era nella mia lista dei desideri, e ora ce l'ho. Le foto fatte finora si buttano. */
  sposta({ id, copertina }: Libro): Promise<void> {
    return this.#concludi('completo', NESSUN_ESITO, async (registro) => {
      const mia = copertina ? null : await this.#copertinaMia();
      const { archivio } = this.#strumenti;
      const { libro, lettura } = await archivio.prendiDesiderato(id, mia, this.#chiavi);
      const { daCompletare, titolo } = libro;
      return { ...registro(titolo), ...delLibro(libro), modo: 'spostato', lettura, daCompletare };
    });
  }

  /** Riempie un libro già salvato. `cambia` parte da com'è al momento di scrivere. */
  completa(libro: Libro, cambia: (attuale: Libro) => Libro, esito: Esito): Promise<void> {
    return this.#concludi('completamento', esito, async (registro) => {
      const voce = registro(libro.titolo);
      const { archivio } = this.#strumenti;
      const completato = await archivio.completa(libro.id, cambia, voce, this.#chiavi);
      return { ...voce, ...delLibro(completato), lettura: null, daCompletare: false };
    });
  }

  async #copertinaMia(): Promise<{ jpeg: Blob; dritta: boolean } | null> {
    const { bozza, immagini } = this.#stato;
    if (!immagini.copertina) return null;
    const ritocco = bozza.ritocco ?? RITOCCO_INIZIALE;
    const jpeg = await this.#strumenti.preparaCopertina(immagini.copertina, ritocco);
    return { jpeg, dritta: ritocco.angoli !== null };
  }

  /** Salva e svuota la bozza; se non riesce, tutto resta com'era. */
  async #concludi(
    modo: VoceRegistro['modo'],
    esito: Esito,
    lavoro: (registro: (titolo: string) => VoceRegistro) => Promise<Salvato>,
  ): Promise<void> {
    if (this.#stato.fase !== 'aperta') return;
    this.#cambia({ fase: 'salvo', errore: null });
    try {
      await this.conservata();
      const salvato = await lavoro((titolo) => this.#registro(titolo, modo, esito));
      this.#svuota({ fase: 'salvato', salvato });
    } catch (errore) {
      this.#cambia({ fase: 'aperta', errore: `Non salvato. ${messaggio(errore)}` });
      this.#conserva();
    }
  }

  #registro(titolo: string, modo: VoceRegistro['modo'], esito: Esito): VoceRegistro {
    const { bozza } = this.#stato;
    const secondi = bozza.iniziata && Math.round((Date.now() - bozza.iniziata) / 1000);
    const secondiFoto = bozza.tempoFoto === null ? null : Math.round(bozza.tempoFoto / 1000);
    return {
      quando: istante(),
      titolo,
      modello: CONFIG.modelloOcr,
      modo,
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
  }

  /**
   * Dove sta il libro appena salvato, per chi usa l'app. Si salva a ogni scelta, e chi inizia un
   * libro lo inizia oggi. `null`, «Decido dopo», toglie ciò che si era detto; un libro che era nella
   * lista dei desideri resta tra quelli da leggere, altrimenti tornerebbe a mancare.
   */
  colloca(
    dove: Destinazione | null,
    login: string,
    { voto = null, fine = null }: { voto?: number | null; fine?: string | null } = {},
  ): Promise<void> {
    const { salvato } = this.#stato;
    if (!salvato) return Promise.resolve();
    const { libroId, lettura: prima, modo } = salvato;
    const posto = dove ?? (modo === 'spostato' ? 'da-leggere' : null);
    let lettura: Lettura | null = null;
    if (posto) {
      const inizio = posto === 'in-lettura' ? oggi() : null;
      const campi = { ...conDestinazione(posto), inizio, fine, voto };
      lettura = prima
        ? modificaLettura(prima, campi)
        : creaLettura({ ...campi, libroId, utente: login });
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
        this.#cambia({ errore: `La scelta non è salvata. ${messaggio(errore)}` });
      });
    return this.#valutazione;
  }

  /**
   * Il numero di pagine di un libro già salvato. Il libro si dice sempre, perché intanto può esserne
   * cominciato un altro.
   */
  scriviPagine(libroId: string, pagine: number | null): Promise<void> {
    return this.#ritocca((archivio) => archivio.scriviPagine(libroId, pagine));
  }

  /** I generi messi e tolti a un libro già salvato: anche qui si dice sempre quale. */
  cambiaGeneri(libroId: string, scelte: [string, boolean][]): Promise<void> {
    return this.#ritocca((archivio) => archivio.cambiaGeneri(libroId, scelte));
  }

  /** Una scrittura alla volta, nell'ordine in cui si è toccato: vale l'ultima. */
  #ritocca(scrivi: (archivio: Archivio) => Promise<void>): Promise<void> {
    const esito = this.#ritocchi.then(() => scrivi(this.#strumenti.archivio));
    this.#ritocchi = esito.catch(() => {});
    return esito;
  }
}

const DA_LEGGERE = {
  stato: 'attesa',
  righe: [],
  ms: null,
  tentativi: 0,
  errore: null,
} satisfies Partial<FotoBozza>;
