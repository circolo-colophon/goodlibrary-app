import { type Archivio, TEMPI_CITAZIONI } from '../../archivio/archivio';
import { CONFIG } from '../../config';
import { paginaScritta } from '../../dominio/citazioni';
import { creaCitazione } from '../../dominio/crea';
import { istante } from '../../dominio/date';
import { CITAZIONE_MASSIMA } from '../../dominio/schemi';
import { z } from '../../dominio/zod';
import {
  componi,
  leggiPagina,
  paginaLeggibile,
  type RigaPagina,
  sceltaLeggibile,
} from '../../estrazione/citazione';
import type { Foto } from '../../ocr/foto';
import type { Lettore } from '../../ocr/lettore';
import type { FotoSpianata } from '../../ocr/pagina';
import type { Rotazione } from '../../ocr/prepara';
import {
  type Bordi,
  capovolto,
  contornoDi,
  type Griglia,
  latoA,
  nellaFoto,
  nellaPagina,
  type Scelta,
} from '../../ocr/spiana';
import {
  type Bozza,
  bozzaVuota,
  daRiprendere,
  type FotoCitazione,
  inLettura,
  type Punto,
  paginaDi,
  SCHEMA_BOZZA,
  testoDi,
} from './bozza';
import { SCHEMA_TEMPI, type Tempo } from './tempi';

/** Ciò che tocca il browser, separato per poter provare la sessione senza. */
export interface Strumenti {
  archivio: Archivio;
  lettore: Pick<Lettore, 'leggi' | 'riposa'>;
  spianaFoto(foto: Blob, segnale: AbortSignal, scelta?: Scelta): Promise<FotoSpianata>;
  giraFoto(foto: Blob, rotazione: Rotazione): Promise<Foto>;
}

export interface StatoCitazione {
  /** `carico` finché non si sa se c'è una citazione a metà. */
  fase: 'carico' | 'aperta' | 'salvo';
  bozza: Bozza | null;
  /** La foto da mostrare: prima com'è uscita dal telefono, poi la pagina spianata. */
  immagine: Blob | null;
  /** Si sta spianando la foto appena scelta. */
  preparo: boolean;
  /** La foto non si è potuta aprire. */
  rifiutata: string | null;
  /** Delle righe scelte non si legge abbastanza: il testo non si mostra. */
  sceltaIlleggibile: boolean;
  nonConservata: boolean;
  errore: string | null;
  /** Quanto ci mette di solito questo dispositivo, in millisecondi. */
  diSolito: number | null;
  /** L'ultima citazione salvata, finché la sua scheda non l'ha mostrata. */
  salvata: string | null;
}

const INIZIALE: StatoCitazione = {
  fase: 'carico',
  bozza: null,
  immagine: null,
  preparo: false,
  rifiutata: null,
  sceltaIlleggibile: false,
  nonConservata: false,
  errore: null,
  diSolito: null,
  salvata: null,
};

const NOME = 'citazione';
const FOTO = 'citazione/foto';
/** La foto com'è uscita dal telefono: serve a spianare l'altra pagina, o con altri bordi. */
const ORIGINALE = 'citazione/originale';

const SCHEMA_ORIGINALE = z.object({
  byte: z.instanceof(Uint8Array),
  griglia: z.object({
    colonne: z.number(),
    righe: z.number(),
    punti: z.instanceof(Float32Array),
  }),
});

const gira = ({ x, y }: Punto): Punto => ({ x: 1 - x, y: 1 - y });
/** Quanto fuori dalla pagina deve cadere un tocco per valere come un tocco sull'altra. */
const DI_LA = 0.01;

const messaggio = (errore: unknown) =>
  errore instanceof Error ? errore.message : 'Qualcosa è andato storto.';

/** La riga più vicina a un punto della pagina. */
export function rigaVicina(righe: Pick<RigaPagina, 'box'>[], { y }: Punto): number {
  const distanza = ({ box }: Pick<RigaPagina, 'box'>) => Math.abs(box.y + box.h / 2 - y);
  return righe.reduce((vicina, riga, i) => {
    const migliore = righe[vicina];
    return migliore && distanza(migliore) <= distanza(riga) ? vicina : i;
  }, 0);
}

/** Il motore ha letto solo la pagina: le sue righe si riportano sull'immagine intera. */
function nellaFotoIntera(
  riga: RigaPagina,
  { da, a }: NonNullable<FotoCitazione['taglio']>['tratto'],
): RigaPagina {
  const { box } = riga;
  return { ...riga, box: { ...box, x: da + box.x * (a - da), w: box.w * (a - da) } };
}

/**
 * La citazione che si sta aggiungendo. Come quella dei libri, vive fuori dalle pagine e finisce subito
 * nella bozza: la lettura continua anche cambiando pagina, e chiudendo l'app non si perde nulla.
 */
export class SessioneCitazione {
  readonly #strumenti: Strumenti;
  readonly #ascoltatori = new Set<() => void>();
  #stato = INIZIALE;
  #caricamento: Promise<void> | null = null;
  /** Ferma ciò che si sta facendo con la foto. */
  #lavoro: AbortController | null = null;
  /** La pagina senza compressione, tenuta solo fino alla prima lettura. */
  #daLeggere: Blob | null = null;
  #originale: { foto: Blob; griglia: Griglia } | null = null;
  /** L'immagine di prima che cambiasse, e dove finiscono ora i suoi punti: un tocco può arrivare tardi. */
  #prima: { immagine: Blob; porta: (punto: Punto) => Punto } | null = null;
  #fotoDaScrivere = false;
  #daScrivere = false;
  #scrittura: Promise<void> | null = null;

  constructor(strumenti: Strumenti) {
    this.#strumenti = strumenti;
  }

  readonly leggiStato = (): StatoCitazione => this.#stato;

  readonly osserva = (ascoltatore: () => void): (() => void) => {
    this.#ascoltatori.add(ascoltatore);
    return () => this.#ascoltatori.delete(ascoltatore);
  };

  #cambia(parte: Partial<StatoCitazione>): void {
    this.#stato = { ...this.#stato, ...parte };
    for (const ascoltatore of this.#ascoltatori) ascoltatore();
  }

  #cambiaBozza(parte: Partial<Bozza>): void {
    const { bozza } = this.#stato;
    if (!bozza) return;
    this.#cambia({ bozza: { ...bozza, ...parte } });
    this.#conserva();
  }

  #cambiaFoto(parte: Partial<FotoCitazione>): void {
    const foto = this.#stato.bozza?.foto;
    if (foto) this.#cambiaBozza({ foto: { ...foto, ...parte } });
  }

  // Bozza

  /** Cerca una citazione a metà, senza rimettere in moto la lettura. Si può chiamare più volte. */
  carica(): Promise<void> {
    this.#caricamento ??= this.#carica();
    return this.#caricamento;
  }

  async #carica(): Promise<void> {
    const { archivio } = this.#strumenti;
    try {
      const righe = await archivio.elencaBozze();
      const contenuto = (id: string) => righe.find((riga) => riga.id === id)?.contenuto;
      const letta = SCHEMA_BOZZA.safeParse(contenuto(NOME));
      const byte = contenuto(FOTO);
      const immagine =
        byte instanceof Uint8Array
          ? new Blob([new Uint8Array(byte)], { type: 'image/jpeg' })
          : null;
      const originale = SCHEMA_ORIGINALE.safeParse(contenuto(ORIGINALE));
      if (originale.success) {
        const { byte: intera, griglia } = originale.data;
        this.#originale = { foto: new Blob([new Uint8Array(intera)]), griglia };
      }
      let bozza = letta.success ? letta.data : null;
      if (bozza && !immagine) bozza = { ...bozza, foto: null };
      if (bozza && !daRiprendere(bozza)) bozza = null;
      const tempi = await archivio.leggiMeta(TEMPI_CITAZIONI, SCHEMA_TEMPI);
      this.#cambia({
        fase: 'aperta',
        bozza,
        immagine: bozza?.foto ? immagine : null,
        diSolito: diSolito(tempi ?? []),
      });
    } catch {
      this.#cambia({ fase: 'aperta', nonConservata: true });
    }
  }

  /** Il libro di cui si è lasciata una citazione a metà. */
  aMeta(): string | null {
    const { bozza, preparo } = this.#stato;
    return bozza && (preparo || daRiprendere(bozza)) ? bozza.libroId : null;
  }

  /**
   * Si apre la pagina per aggiungere una citazione a questo libro. Restituisce `false` se ce n'è una a
   * metà di un altro: prima si decide che farne.
   */
  apri(libroId: string): boolean {
    const altro = this.aMeta();
    if (altro && altro !== libroId) return false;
    if (!altro) this.#cambia({ ...this.#pulito(), bozza: bozzaVuota(libroId) });
    else if (!this.#lavoro && inLettura(this.#stato.bozza?.foto ?? null)) void this.#leggi();
    return true;
  }

  #pulito(): StatoCitazione {
    const { diSolito: solito, salvata } = this.#stato;
    return { ...INIZIALE, fase: 'aperta', diSolito: solito, salvata };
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
      const conFoto = this.#fotoDaScrivere;
      this.#fotoDaScrivere = false;
      const { bozza, immagine } = this.#stato;
      if (!bozza) return;
      try {
        const scritte: Record<string, unknown> = { [NOME]: bozza };
        const eliminate: string[] = [];
        if (conFoto && bozza.foto && immagine) {
          scritte[FOTO] = new Uint8Array(await immagine.arrayBuffer());
          if (this.#originale) {
            const { foto, griglia } = this.#originale;
            scritte[ORIGINALE] = { byte: new Uint8Array(await foto.arrayBuffer()), griglia };
          }
        } else if (conFoto) eliminate.push(FOTO, ORIGINALE);
        await this.#strumenti.archivio.aggiornaBozze(scritte, eliminate);
        if (this.#stato.nonConservata) this.#cambia({ nonConservata: false });
      } catch {
        this.#fotoDaScrivere ||= conFoto;
        this.#cambia({ nonConservata: true });
      }
    }
  }

  /** Aspetta che la bozza su disco sia uguale a quella a schermo. */
  async conservata(): Promise<void> {
    while (this.#scrittura) await this.#scrittura;
  }

  /** Butta via la citazione a metà, foto compresa. */
  async butta(): Promise<void> {
    this.#dimentica();
    this.#strumenti.lettore.riposa();
    this.#daScrivere = false;
    this.#cambia(this.#pulito());
    await this.conservata();
    await this.#strumenti.archivio.aggiornaBozze({}, [NOME, FOTO, ORIGINALE]).catch(() => {});
  }

  // Foto

  async aggiungiFoto(file: Blob): Promise<void> {
    this.#dimentica();
    this.#cambia({ immagine: file, rifiutata: null });
    // Ciò che veniva dalla foto di prima non vale più; ciò che si è scritto a mano sì.
    this.#cambiaBozza({ modo: 'foto', foto: null });
    await this.#prepara(file, {});
  }

  /** Spiana la foto e ne legge una pagina: la più grande, o quella scelta. */
  async #prepara(file: Blob, scelta: Scelta, tocchi: Punto[] = []): Promise<void> {
    this.#ferma();
    const lavoro = new AbortController();
    this.#lavoro = lavoro;
    const prima = this.#stato.immagine;
    const daQui = this.#versoFoto();
    const giaCapovolta = this.#stato.bozza?.foto?.capovolta ?? false;
    this.#cambia({ preparo: true, sceltaIlleggibile: false, errore: null });
    this.#cambiaBozza({ tocchi, ...SENZA_RIGHE, paginaLetta: null, avvio: null });
    this.#cambiaFoto({ stato: 'attesa', errore: null, righe: [], msLettura: null, scelta });
    try {
      const spianata = await this.#strumenti.spianaFoto(file, lavoro.signal, scelta);
      if (lavoro.signal.aborted) return;
      const { griglia, testo, bordi, tratto, accanto, dubbie, incerti } = spianata;
      let foto: Foto = spianata;
      let taglio = { bordi, tratto, accanto, dubbie, incerti };
      if (giaCapovolta) {
        foto = await this.#strumenti.giraFoto(spianata.jpeg, 180);
        if (lavoro.signal.aborted) return;
        taglio = capovolto(taglio);
      }
      const porta = (punto: Punto) => {
        const dove = nellaPagina(griglia, daQui(punto));
        return giaCapovolta ? gira(dove) : dove;
      };
      this.#originale = { foto: file, griglia };
      this.#daLeggere = spianata.daLeggere;
      this.#prima = prima && { immagine: prima, porta };
      this.#fotoDaScrivere = true;
      const portati = (this.#stato.bozza?.tocchi ?? []).map(porta);
      this.#cambia({ immagine: foto.jpeg, preparo: false });
      this.#cambiaBozza({
        tocchi: portati,
        foto: {
          larghezza: foto.larghezza,
          altezza: foto.altezza,
          avvisi: spianata.avvisi,
          stato: testo ? 'attesa' : 'illeggibile',
          errore: null,
          righe: [],
          msSpiana: spianata.ms,
          msLettura: null,
          taglio,
          scelta,
          capovolta: giaCapovolta,
        },
      });
      // Si era già toccata l'altra pagina, prima di sapere che ce n'erano due.
      const ultimo = portati.at(-1);
      if (ultimo && !scelta.punto && !scelta.lati && this.#diLa(ultimo)) {
        await this.#passaDiLa(ultimo);
      } else if (testo) await this.#leggi();
      else this.#lavoro = null;
    } catch (errore) {
      if (lavoro.signal.aborted) return;
      this.#lavoro = null;
      this.#cambia({ preparo: false, immagine: null, rifiutata: messaggio(errore) });
      this.#cambiaBozza({ foto: null, tocchi: [] });
    }
  }

  /** Da un punto dell'immagine che si vede a quello della foto com'era. */
  #versoFoto(): (punto: Punto) => Punto {
    const griglia = this.#originale?.griglia;
    const foto = this.#stato.bozza?.foto;
    if (!griglia || !foto) return (punto) => punto;
    return (punto) => nellaFoto(griglia, foto.capovolta ? gira(punto) : punto);
  }

  /** Se un punto cade su un'altra pagina, e non solo nel margine di questa. */
  #diLa({ x, y }: Punto): boolean {
    const { taglio = null, scelta = {} } = this.#stato.bozza?.foto ?? {};
    if (!taglio || !this.#originale) return false;
    const { bordi, accanto } = taglio;
    // Con i lati messi a mano non si sa che cosa ci sia di là.
    const aMano = scelta.lati !== undefined;
    return (
      ((accanto.sinistra || aMano) && x < latoA(bordi.sinistra, y) - DI_LA) ||
      ((accanto.destra || aMano) && x > latoA(bordi.destra, y) + DI_LA)
    );
  }

  /** Si legge l'altra pagina, e il tocco dice già da quale riga si comincia. */
  async #passaDiLa(dove: Punto): Promise<void> {
    if (!this.#originale) return;
    const punto = this.#versoFoto()(dove);
    await this.#prepara(this.#originale.foto, { punto }, [dove]);
  }

  /** Si rilegge la pagina con i lati messi a mano, com'è nell'immagine che si vede. */
  usaBordi({ sinistra, destra }: Bordi): void {
    if (!this.#originale) return;
    const porta = this.#versoFoto();
    const lato = (punti: number[]) =>
      punti.map((x, i) =>
        porta({ x: Math.min(1, Math.max(0, x)), y: i / Math.max(1, punti.length - 1) }),
      );
    const capovolta = this.#stato.bozza?.foto?.capovolta;
    const [a, b] = [lato(sinistra), lato(destra)];
    const lati = capovolta ? { sinistra: b, destra: a } : { sinistra: a, destra: b };
    void this.#prepara(this.#originale.foto, { lati });
  }

  /** Ferma la lettura, davvero: il motore si spegne anche a metà pagina. La foto e i tocchi restano. */
  annulla(): void {
    const { bozza, preparo } = this.#stato;
    this.#ferma();
    this.#strumenti.lettore.riposa();
    if (preparo) this.#cambia({ preparo: false, ...(!bozza?.foto && { immagine: null }) });
    if (inLettura(bozza?.foto ?? null)) this.#cambiaFoto({ stato: 'annullata' });
  }

  rileggi(): void {
    void this.#leggi();
  }

  /** L'utente ha lasciato la pagina: finita la lettura in corso, la memoria si libera. */
  riposa(): void {
    this.#strumenti.lettore.riposa();
  }

  #ferma(): void {
    this.#lavoro?.abort();
    this.#lavoro = null;
    this.#daLeggere = null;
    this.#prima = null;
  }

  /** Come `ferma`, e non serve più nemmeno la foto. */
  #dimentica(): void {
    this.#ferma();
    this.#originale = null;
  }

  async #leggi(): Promise<void> {
    const { immagine, bozza } = this.#stato;
    if (!immagine || !bozza?.foto) return;
    const { taglio, scelta, capovolta } = bozza.foto;
    if (!this.#daLeggere && taglio && this.#originale) {
      // Riaprendo l'app il ritaglio non c'è più: si rifà, uguale.
      return this.#prepara(this.#originale.foto, scelta, bozza.tocchi);
    }
    const daLeggere = this.#daLeggere ?? immagine;
    this.#daLeggere = null;
    this.#lavoro?.abort();
    const lavoro = new AbortController();
    const { signal: segnale } = lavoro;
    this.#lavoro = lavoro;
    this.#cambiaFoto({ stato: 'attesa', errore: null });
    try {
      const { righe, rotazione, ms, avvio } = await this.#strumenti.lettore.leggi(daLeggere, {
        segnale,
        interrompi: true,
        // Se era coricata si è già messa in piedi spianandola: può solo essere capovolta.
        versi: capovolta ? [180, 0] : [0, 180],
        avanza: (stato) => {
          if (!segnale.aborted) this.#cambiaFoto({ stato });
        },
      });
      if (segnale.aborted) return;
      const girata = rotazione === 180;
      if (girata !== capovolta) {
        const dritta = await this.#strumenti.giraFoto(immagine, 180);
        if (segnale.aborted) return;
        this.#fotoDaScrivere = true;
        this.#cambia({ immagine: dritta.jpeg });
        const tocchi = this.#stato.bozza?.tocchi ?? [];
        this.#cambiaBozza({ tocchi: tocchi.map(gira) });
        this.#cambiaFoto({ capovolta: girata, taglio: taglio && capovolto(taglio) });
      }
      const suo = this.#stato.bozza?.foto?.taglio ?? null;
      const letta = leggiPagina(righe, suo ? contornoDi(suo) : undefined);
      if (suo) letta.righe = letta.righe.map((riga) => nellaFotoIntera(riga, suo.tratto));
      this.#lavoro = null;
      const leggibile = paginaLeggibile(letta);
      this.#cambiaFoto({
        stato: leggibile ? 'letta' : 'illeggibile',
        righe: leggibile ? letta.righe : [],
        msLettura: ms,
      });
      this.#cambiaBozza({ avvio, paginaLetta: leggibile ? letta.pagina : null });
      const tocchi = this.#stato.bozza?.tocchi ?? [];
      if (leggibile && tocchi.length) {
        this.#scegli(tocchi.map((punto) => rigaVicina(letta.righe, punto)));
      }
    } catch (errore) {
      if (segnale.aborted) return;
      this.#lavoro = null;
      this.#cambiaFoto({ stato: 'errore', errore: messaggio(errore) });
    }
  }

  // Righe

  /**
   * Un tocco sulla foto `immagine`: il primo dice da dove si comincia, il secondo dove si finisce, il
   * terzo ricomincia. Vale anche prima che la pagina sia letta. Toccando la pagina accanto si legge
   * quella.
   */
  tocca(punto: Punto, immagine = this.#stato.immagine): void {
    const { bozza, preparo } = this.#stato;
    if (!bozza) return;
    const dove =
      immagine !== this.#stato.immagine && immagine === this.#prima?.immagine
        ? this.#prima.porta(punto)
        : punto;
    if (!preparo && this.#diLa(dove)) void this.#passaDiLa(dove);
    else if (bozza.foto?.stato === 'letta') this.toccaRiga(rigaVicina(bozza.foto.righe, dove));
    else
      this.#cambiaBozza({ tocchi: bozza.tocchi.length === 1 ? [...bozza.tocchi, dove] : [dove] });
  }

  toccaRiga(riga: number): void {
    const { estremi = [] } = this.#stato.bozza ?? {};
    this.#scegli(estremi.length === 1 ? [...estremi, riga] : [riga]);
  }

  /** Sposta di una riga l'inizio o la fine della scelta. */
  sposta(quale: 'prima' | 'ultima', di: 1 | -1): void {
    const [prima, ultima] = this.#stato.bozza?.estremi ?? [];
    if (prima === undefined || ultima === undefined) return;
    this.#scegli(quale === 'prima' ? [prima + di, ultima] : [prima, ultima + di]);
  }

  /** Si torna alla foto per scegliere altre righe. */
  cambiaRighe(): void {
    this.#cambia({ sceltaIlleggibile: false });
    this.#cambiaBozza({ ...SENZA_RIGHE, tocchi: [] });
  }

  #scegli(toccate: number[]): void {
    const righe = this.#stato.bozza?.foto?.righe ?? [];
    const estremi = toccate
      .map((riga) => Math.min(righe.length - 1, Math.max(0, riga)))
      .sort((a, b) => a - b);
    const [prima, ultima] = estremi;
    if (prima === undefined || ultima === undefined) {
      this.#cambia({ sceltaIlleggibile: false });
      this.#cambiaBozza({ ...SENZA_RIGHE, estremi });
      return;
    }
    const scelte = righe.slice(prima, ultima + 1);
    if (!sceltaLeggibile(scelte)) {
      this.#cambia({ sceltaIlleggibile: true });
      this.#cambiaBozza({ ...SENZA_RIGHE, tocchi: [] });
      return;
    }
    this.#cambia({ sceltaIlleggibile: false });
    this.#cambiaBozza({ estremi, ...componi(scelte), corretto: false });
  }

  // Testo

  /** Si passa da un modo all'altro senza perdere nulla di ciò che c'è nell'altro. */
  passaA(modo: Bozza['modo']): void {
    this.#cambia({ errore: null });
    this.#cambiaBozza({ modo });
  }

  scrivi(testo: string): void {
    const { bozza } = this.#stato;
    if (bozza?.modo === 'mano') this.#cambiaBozza({ aMano: testo });
    else this.#cambiaBozza({ testo, corretto: true });
  }

  scriviPagina(pagina: string): void {
    this.#cambiaBozza({ pagina });
  }

  /** Che cosa impedisce di salvare, o `null` se si può. */
  problema(): string | null {
    const { bozza } = this.#stato;
    return bozza && problemaDi(testoDi(bozza), paginaDi(bozza));
  }

  /** Salva la citazione e butta via la foto. Se non riesce, tutto resta com'era. */
  async salva(utente: string): Promise<boolean> {
    const { fase, bozza } = this.#stato;
    if (fase !== 'aperta' || !bozza) return false;
    const problema = this.problema();
    if (problema) {
      this.#cambia({ errore: problema });
      return false;
    }
    this.#cambia({ fase: 'salvo', errore: null });
    try {
      await this.conservata();
      const citazione = creaCitazione({
        libroId: bozza.libroId,
        utente,
        testo: testoDi(bozza),
        pagina: paginaScritta(paginaDi(bozza)) ?? null,
      });
      const tempo = tempoDi(bozza);
      await this.#strumenti.archivio.confermaCitazione(citazione, tempo, [NOME, FOTO, ORIGINALE]);
      this.#dimentica();
      this.#daScrivere = false;
      this.#fotoDaScrivere = false;
      this.#cambia({
        ...this.#pulito(),
        salvata: citazione.id,
        ...(tempo && { diSolito: tempo.lettura + tempo.spiana }),
      });
      return true;
    } catch (errore) {
      this.#cambia({ fase: 'aperta', errore: `Non salvata. ${messaggio(errore)}` });
      this.#conserva();
      return false;
    }
  }

  /** La scheda ha mostrato la citazione appena salvata. */
  vista(): void {
    if (this.#stato.salvata) this.#cambia({ salvata: null });
  }
}

const SENZA_RIGHE = { estremi: [], testo: '', corretto: false, dubbi: [] } satisfies Partial<Bozza>;

/** Che cosa non va in un testo e in un numero di pagina, prima di salvarli. */
export function problemaDi(testo: string, pagina: string): string | null {
  const lunga = testo.trim().length;
  if (!lunga) return 'Manca il testo della citazione.';
  if (lunga > CITAZIONE_MASSIMA) {
    const inCifre = (n: number) => n.toLocaleString('it', { useGrouping: 'always' });
    return `È troppo lunga: ${inCifre(lunga)} caratteri, e ce ne stanno ${inCifre(CITAZIONE_MASSIMA)}.`;
  }
  return paginaScritta(pagina) === undefined
    ? 'La pagina si scrive in cifre, per esempio 128. Puoi anche lasciarla vuota.'
    : null;
}

function tempoDi({ foto, avvio }: Bozza): Tempo | null {
  if (!foto || foto.msLettura === null) return null;
  return {
    quando: istante(),
    modello: CONFIG.modelloOcr,
    spiana: Math.round(foto.msSpiana),
    lettura: Math.round(foto.msLettura),
    avvio: avvio === null ? null : Math.round(avvio),
  };
}

const diSolito = (tempi: Tempo[]): number | null => {
  const ordinati = tempi.map(({ spiana, lettura }) => spiana + lettura).sort((a, b) => a - b);
  return ordinati[ordinati.length >> 1] ?? null;
};
