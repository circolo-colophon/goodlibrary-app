import { Archivio } from '../archivio/archivio';
import { DepositoMemoria } from '../archivio/depositoMemoria';
import { DepositoOsservato } from '../archivio/depositoOsservato';
import { Visibili } from '../archivio/visibili';
import { z } from '../dominio/zod';
import type { GitHubFinto } from './githubFinto';
import { leggiInvito } from './invito';
import { Servizio } from './servizio';

/** Un telefono con la sua app, come lo vede chi la usa. Solo per i test. */
export class Telefono {
  readonly archivio: Archivio;
  readonly visibili: Visibili;
  readonly servizio: Servizio;
  inRete = true;
  /** `deposito` è quello di un telefono che c'era già: è la stessa app, aggiornata. */
  constructor(
    finto: GitHubFinto,
    readonly deposito = new DepositoOsservato(new DepositoMemoria()),
  ) {
    this.archivio = new Archivio(deposito);
    this.visibili = new Visibili(deposito);
    this.servizio = new Servizio(deposito, {
      ramo: finto.ramo,
      fetch: (r) => (this.inRete ? finto.fetch(r) : Promise.reject(new TypeError('rete'))),
      attendi: async () => {},
    });
  }
  async entra(codice: string | null) {
    const invito = leggiInvito(codice ?? '');
    if (!invito) throw new Error('invito non valido');
    await this.servizio.collega(invito);
    await this.servizio.sincronizza();
  }
  get stato() {
    return this.servizio.leggiStato();
  }
  token = async () =>
    (await this.archivio.leggiMeta('accesso', z.object({ token: z.string() })))?.token;
  miei = async () =>
    (await this.archivio.elenca('libri')).dati.filter((l) => l.creatoDa === this.stato.io);

  /** I titoli dei libri che questa persona vede, in ordine. */
  titoli = async () => (await this.visibili.tutto()).libri.map(({ titolo }) => titolo).sort();
  amici = async () =>
    [...(await this.visibili.relazioni())]
      .filter(([, relazione]) => relazione === 'amici')
      .map(([login]) => login)
      .sort();
}
