import { Archivio } from '../archivio/archivio';
import { DepositoMemoria } from '../archivio/depositoMemoria';
import { ACCESSO } from '../archivio/identita';
import { Visibili } from '../archivio/visibili';
import { creaUtente } from '../dominio/crea';
import { scriviJson } from '../dominio/formato';
import { percorsoDi } from '../dominio/percorsi';
import { TIPI } from '../dominio/schemi';
import { GitHub } from './github';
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

  constructor(finto: GitHubFinto, login: string) {
    this.rete = finto.fetch;
    this.login = login;
    this.ramo = finto.ramo;
    this.locale = new Locale(this.deposito, login);
    this.token = finto.invita({ login });
    // Le transazioni vanno in fila: chi usa il dispositivo dopo trova già scritto chi è.
    void this.archivio.scriviMeta(ACCESSO, { token: this.token, login, nome: login });
  }

  sincronizza(avanzamento = (_: { fatti: number; totali: number }) => {}) {
    const attendi = async () => {};
    const github = new GitHub(this.token, {
      fetch: (r) => this.rete(r),
      attendi,
      ramo: this.ramo,
    });
    return sincronizza({ github, locale: this.locale, nome: this.login, attendi, avanzamento });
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
