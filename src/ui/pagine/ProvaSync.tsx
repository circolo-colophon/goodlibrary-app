import { type FormEvent, type ReactNode, useState } from 'react';
import { creaMiniatura } from '../../archivio/miniatura';
import { creaLettura, creaLibro, modificaLettura, modificaLibro } from '../../dominio/crea';
import { type Lettura, type Libro, STATI } from '../../dominio/schemi';
import { eMio } from '../../dominio/stesso';
import { BottoneConferma } from '../BottoneConferma';
import { Copertina } from '../Copertina';
import { archivio, useDati, useSync } from '../dati';

// Modulo essenziale per provare la sincronizzazione. Sparirà con l'interfaccia vera (piani 5 e 6).

const carica = async () => ({
  libri: (await archivio.elenca('libri')).dati,
  letture: (await archivio.elenca('letture')).dati,
});

export function ProvaSync() {
  const { io } = useSync();
  const dati = useDati(carica);
  const [errore, setErrore] = useState<string | null>(null);
  if (!dati) return null;

  const prova = (lavoro: () => Promise<unknown>) => {
    setErrore(null);
    lavoro().catch((problema: unknown) => {
      setErrore(problema instanceof Error ? problema.message : 'Non riuscito.');
    });
  };

  return (
    <>
      <p>Una pagina provvisoria per provare che i dati arrivino sugli altri dispositivi.</p>
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
      <details className="scheda">
        <summary>Aggiungi un libro</summary>
        <ModuloLibro
          salva={(campi, foto) =>
            prova(async () => {
              const libro = creaLibro({ ...campi, copertina: foto !== null }, io);
              const miniatura = foto && (await creaMiniatura(foto));
              await archivio.salva('libri', libro);
              if (miniatura) await archivio.salvaCopertina(libro.id, miniatura);
            })
          }
        />
      </details>
      <p>Libri: {dati.libri.length}</p>
      {dati.libri.map((libro) => (
        <section key={libro.id} className="scheda" aria-label={libro.titolo}>
          <h2>{libro.titolo}</h2>
          <Copertina libroId={libro.id} titolo={libro.titolo} />
          <p>
            {[libro.autori.join(', '), libro.editore, libro.annoEdizione, libro.generi.join(', ')]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {eMio(libro, io) && (
            <details>
              <summary>Modifica</summary>
              <ModuloLibro
                // Se il libro cambia, qui o altrove, il modulo riparte dai valori nuovi.
                key={libro.modificatoIl}
                libro={libro}
                salva={(campi, foto) =>
                  prova(async () => {
                    const copertina = libro.copertina || foto !== null;
                    const miniatura = foto && (await creaMiniatura(foto));
                    await archivio.salva(
                      'libri',
                      modificaLibro(libro, { ...campi, copertina }, io),
                    );
                    if (miniatura) await archivio.salvaCopertina(libro.id, miniatura);
                  })
                }
              />
            </details>
          )}
          {dati.letture
            .filter(({ libroId }) => libroId === libro.id)
            .map((lettura) => (
              <SchedaLettura
                key={lettura.id}
                lettura={lettura}
                mia={lettura.utente === io}
                prova={prova}
              />
            ))}
          {io && eMio(libro, io) && (
            <details>
              <summary>Aggiungi una lettura</summary>
              <ModuloLettura
                salva={(campi) =>
                  prova(() =>
                    archivio.salva(
                      'letture',
                      creaLettura({ ...campi, libroId: libro.id, utente: io }),
                    ),
                  )
                }
              />
            </details>
          )}
          {eMio(libro, io) && (
            <BottoneConferma
              domanda={`Cancellare «${libro.titolo}» con le tue letture?`}
              conferma="Sì, cancella"
              esegui={() => prova(() => archivio.cancellaLibro(libro.id))}
            >
              Cancella il libro
            </BottoneConferma>
          )}
        </section>
      ))}
    </>
  );
}

function SchedaLettura({
  lettura,
  mia,
  prova,
}: {
  lettura: Lettura;
  mia: boolean;
  prova: (lavoro: () => Promise<unknown>) => void;
}) {
  return (
    <div className="lettura">
      <p>
        {lettura.utente}: {lettura.stato}
        {lettura.voto && `, voto ${String(lettura.voto).replace('.', ',')}`}
        {lettura.recensione && `. ${lettura.recensione}`}
      </p>
      {mia && (
        <details>
          <summary>Modifica la lettura</summary>
          <ModuloLettura
            key={lettura.modificatoIl}
            lettura={lettura}
            salva={(campi) =>
              prova(() => archivio.salva('letture', modificaLettura(lettura, campi)))
            }
          />
          <button
            type="button"
            className="secondario"
            onClick={() => prova(() => archivio.cancellaLettura(lettura.id))}
          >
            Cancella la lettura
          </button>
        </details>
      )}
    </div>
  );
}

const elenco = (testo: string) => testo.split(',').map((voce) => voce.trim());

function ModuloLibro({
  libro,
  salva,
}: {
  libro?: Libro;
  salva: (
    campi: Pick<Libro, 'titolo' | 'autori' | 'editore' | 'annoEdizione' | 'generi'>,
    foto: File | null,
  ) => void;
}) {
  return (
    <Modulo
      invia={(leggi, foto) =>
        salva(
          {
            titolo: leggi('titolo'),
            autori: elenco(leggi('autori')),
            editore: leggi('editore') || null,
            annoEdizione: Number(leggi('anno')) || null,
            generi: elenco(leggi('generi')),
          },
          foto,
        )
      }
    >
      <label>
        Titolo
        <input name="titolo" defaultValue={libro?.titolo} required />
      </label>
      <label>
        Autori, separati da virgole
        <input name="autori" defaultValue={libro?.autori.join(', ')} />
      </label>
      <label>
        Editore
        <input name="editore" defaultValue={libro?.editore ?? ''} />
      </label>
      <label>
        Anno
        <input name="anno" inputMode="numeric" defaultValue={libro?.annoEdizione ?? ''} />
      </label>
      <label>
        Generi, separati da virgole
        <input name="generi" defaultValue={libro?.generi.join(', ')} />
      </label>
      <label>
        Copertina
        <input name="foto" type="file" accept="image/*" />
      </label>
    </Modulo>
  );
}

function ModuloLettura({
  lettura,
  salva,
}: {
  lettura?: Lettura;
  salva: (campi: Pick<Lettura, 'stato' | 'voto' | 'recensione'>) => void;
}) {
  return (
    <Modulo
      invia={(leggi) =>
        salva({
          stato: STATI.find((stato) => stato === leggi('stato')) ?? 'da-leggere',
          voto: Number(leggi('voto')) || null,
          recensione: leggi('recensione'),
        })
      }
    >
      <label>
        Stato
        <select name="stato" defaultValue={lettura?.stato}>
          {STATI.map((stato) => (
            <option key={stato}>{stato}</option>
          ))}
        </select>
      </label>
      <label>
        Voto
        <input
          name="voto"
          type="number"
          min="0.5"
          max="5"
          step="0.5"
          defaultValue={lettura?.voto ?? ''}
        />
      </label>
      <label>
        Recensione
        <textarea name="recensione" defaultValue={lettura?.recensione} />
      </label>
    </Modulo>
  );
}

function Modulo({
  invia,
  children,
}: {
  invia: (leggi: (campo: string) => string, foto: File | null) => void;
  children: ReactNode;
}) {
  return (
    <form
      className="modulo"
      onSubmit={(evento: FormEvent<HTMLFormElement>) => {
        evento.preventDefault();
        const modulo = evento.currentTarget;
        const dati = new FormData(modulo);
        const foto = dati.get('foto');
        invia(
          (campo) => String(dati.get(campo) ?? '').trim(),
          foto instanceof File && foto.size ? foto : null,
        );
        modulo.reset();
        modulo.closest('details')?.removeAttribute('open');
      }}
    >
      {children}
      <button type="submit">Salva</button>
    </form>
  );
}
