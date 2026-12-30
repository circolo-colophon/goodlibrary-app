import { Archivio } from '../archivio/archivio';
import { DepositoMemoria } from '../archivio/depositoMemoria';
import { ACCESSO } from '../archivio/identita';
import { Visibili } from '../archivio/visibili';
import { creaUtente } from '../dominio/crea';
import { scriviJson } from '../dominio/formato';
import { percorsoDi } from '../dominio/percorsi';
import { TIPI } from '../dominio/schemi';
import type { Risposta } from './allarme';
import { ErroreSync, GitHub } from './github';
import type { GitHubFinto } from './githubFinto';
import { Locale } from './locale';
import { sincronizza } from './sincronizza';

/** Profili di chi usava l'app prima delle amicizie: tra loro sono amici. */
export const profiliDiPrima = (...login: string[]): Record<string, string> =>
  Object.fromEntries(
    login
      .map((uno) => creaUtente(uno, uno, [], { diPrima: true, verso: {} }))
      .map((utente) => [percorsoDi('utenti', utente), scriviJson('utenti', utente)]),
  );

/** Un telefono o un computer con il suo archivio, collegato a un GitHub simulato. Solo per i test. */
export class Dispositivo {
  readonly deposito = new DepositoMemoria();
  readonly archivio = new Archivio(this.deposito);
  readonly visibili = new Visibili(this.deposito);
  readonly locale: Locale;
  readonly token: string;
  readonly login: string;
  /** Quello che usa la versione dell'app installata qui. */
  ramo: string;
  rete: (richiesta: Request) => Promise<Response>;
  /** Che cosa rispondere se l'app chiede di molti libri spariti. Senza, la domanda è un errore. */
  risponde: (() => Promise<Risposta>) | null = null;

  constructor(finto: GitHubFinto, login: string) {
    this.rete = finto.fetch;
    this.login = login;
    this.ramo = finto.ramo;
    this.locale = new Locale(this.deposito, login);
    this.token = finto.invita({ login });
    // Le transazioni vanno in fila: chi usa il dispositivo dopo trova già scritto chi è.
    void this.archivio.scriviMeta(ACCESSO, { token: this.token, login, nome: login });
  }

  async sincronizza(avanzamento = (_: { fatti: number; totali: number }) => {}): Promise<void> {
    try {
      await this.#unGiro(avanzamento);
    } catch (errore) {
      if (!(errore instanceof ErroreSync) || errore.motivo !== 'cancellazioni') throw errore;
      if (!this.risponde) throw errore;
      await this.rispondi(await this.risponde());
      await this.#unGiro(avanzamento);
    }
  }

  /** Come `Servizio.rispondi`: prima di rimettere i libri si scaricano le copertine che mancano. */
  async rispondi(risposta: Risposta): Promise<void> {
    if (risposta === 'rimetti') {
      for (const { id, sha } of await this.locale.copertineSoloLi()) {
        const byte = await this.#github()
          .blob(sha)
          .catch((errore) => {
            if (errore instanceof ErroreSync && errore.motivo === 'non-visibile') return null;
            throw errore;
          });
        if (byte) await this.locale.conservaCopertina(id, sha, byte);
      }
    }
    await this.locale.rispondi(risposta);
  }

  #github(): GitHub {
    const attendi = async () => {};
    return new GitHub(this.token, { fetch: (r) => this.rete(r), attendi, ramo: this.ramo });
  }

  #unGiro(avanzamento: (stato: { fatti: number; totali: number }) => void) {
    const attendi = async () => {};
    return sincronizza({
      github: this.#github(),
      locale: this.locale,
      nome: this.login,
      attendi,
      avanzamento,
    });
  }

  async contenuto() {
    const elenchi = await Promise.all(TIPI.map((tipo) => this.archivio.elenca(tipo)));
    return Object.fromEntries(
      TIPI.flatMap((tipo, i) =>
        (elenchi[i]?.dati ?? []).map((dati) => [
          percorsoDi(tipo, dati as never),
          scriviJson(tipo, dati as never),
        ]),
      ),
    );
  }

  conteggi = () => this.locale.conteggi();
  titolo = async (id: string) => (await this.archivio.leggi('libri', id))?.titolo;
}
