import {
  COLORI,
  type Emblema,
  SFONDI,
  SIMBOLI,
  TUTTI_GLI_SFONDI,
  TUTTI_I_COLORI,
  TUTTI_I_SIMBOLI,
} from '../../dominio/emblemi';
import { TUTTI_I_DISEGNI } from '../../dominio/personale';
import { Medaglione } from '../emblemi/Medaglione';
import { ExLibris } from '../personale/ExLibris';

/*
 * Pagina nascosta, solo da `#/prova-emblemi`: tutti i medaglioni insieme, per guardarli dopo aver
 * cambiato un disegno, un colore o un motivo. L'aspetto è quello scelto in Impostazioni.
 */

const persona = (emblema: Partial<Emblema>, nome = 'Anna Verdi') => ({
  login: 'anna',
  nome,
  emblema,
});
const NOMI_DIFFICILI = [
  'Al',
  'Mara Wolf',
  'Maria Giovanna Bellinzona Ventimiglia',
  'Wolfeschlegelsteinhausenbergerdorffwelch',
  'Šárka Dvořáková',
];
const colore = (i: number) => TUTTI_I_COLORI[i % TUTTI_I_COLORI.length] ?? 'notte';
const riga = { display: 'flex', flexWrap: 'wrap', gap: '1rem', margin: '1rem 0' } as const;
const voce = { width: '8.5rem', textAlign: 'center' } as const;

export function ProvaEmblemi() {
  return (
    <>
      <section id="grandi" aria-label="Grandi">
        <h2>I 24 emblemi</h2>
        <div style={riga}>
          {TUTTI_I_SIMBOLI.map((simbolo, i) => (
            <div key={simbolo} style={voce}>
              <Medaglione persona={persona({ simbolo, colore: colore(i) })} misura={112} />
              <div>
                <strong>{SIMBOLI[simbolo].nome}</strong>
              </div>
              <small>{SIMBOLI[simbolo].opera}</small>
            </div>
          ))}
        </div>
      </section>
      <section id="piccoli" aria-label="Piccoli">
        <h2>A 32 px, in ogni colore</h2>
        {TUTTI_I_COLORI.map((uno) => (
          <div key={uno} style={{ ...riga, gap: '0.375rem', margin: '0.375rem 0' }}>
            {TUTTI_I_SIMBOLI.map((simbolo) => (
              <Medaglione key={simbolo} persona={persona({ simbolo, colore: uno })} misura={32} />
            ))}
            <Medaglione persona={persona({ colore: uno })} misura={32} />
          </div>
        ))}
      </section>
      <section id="sfondi" aria-label="Sfondi">
        <h2>Gli sfondi</h2>
        {[96, 48].map((misura) =>
          TUTTI_GLI_SFONDI.map((sfondo) => (
            <div key={`${misura}-${sfondo}`} style={riga}>
              <span style={{ width: '100%' }}>{SFONDI[sfondo]}</span>
              {TUTTI_I_COLORI.map((uno, i) => {
                const simbolo = TUTTI_I_SIMBOLI[(i * 3 + 2) % TUTTI_I_SIMBOLI.length] ?? null;
                return (
                  <Medaglione
                    key={uno}
                    persona={persona({ simbolo, colore: uno, sfondo })}
                    misura={misura}
                  />
                );
              })}
              <Medaglione persona={persona({ sfondo }, 'Mara Wolf')} misura={misura} />
            </div>
          )),
        )}
      </section>
      <section id="tutti" aria-label="Ogni simbolo su ogni sfondo">
        <h2>Ogni simbolo su ogni sfondo</h2>
        {TUTTI_GLI_SFONDI.map((sfondo) => (
          <div key={sfondo} style={{ ...riga, gap: '0.375rem' }}>
            {TUTTI_I_SIMBOLI.map((simbolo, i) => (
              <Medaglione
                key={simbolo}
                persona={persona({ simbolo, colore: colore(i + 4), sfondo })}
                misura={40}
              />
            ))}
          </div>
        ))}
      </section>
      <section id="exlibris" aria-label="Ex libris">
        <h2>Gli ex libris</h2>
        {TUTTI_I_DISEGNI.map((disegno) => (
          <div key={disegno} style={riga}>
            {[...TUTTI_I_SIMBOLI, null].map((simbolo) => (
              <div key={simbolo} style={{ width: '9.375rem' }}>
                <ExLibris persona={persona({ simbolo })} disegno={disegno} />
              </div>
            ))}
            {NOMI_DIFFICILI.map((nome) => (
              <div key={nome} style={{ width: '9.375rem' }}>
                <ExLibris persona={persona({}, nome)} disegno={disegno} />
              </div>
            ))}
          </div>
        ))}
      </section>
      <section id="colori" aria-label="Colori">
        <h2>I colori</h2>
        <div style={riga}>
          {TUTTI_I_COLORI.map((uno) => (
            <div key={uno} style={voce}>
              <Medaglione persona={persona({ colore: uno })} misura={72} />
              <div>{COLORI[uno]}</div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
