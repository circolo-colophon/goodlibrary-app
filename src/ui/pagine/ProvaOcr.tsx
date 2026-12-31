import { useEffect, useRef, useState } from 'react';
import { CONFIG } from '../../config';
import { type Lettura, leggiFoto } from '../../ocr/leggi';
import type { MotoreOcr } from '../../ocr/motore';
import type { ModelloPaddle } from '../../ocr/paddle';
import { apriFoto, prepara } from '../../ocr/prepara';

interface Esito extends Lettura {
  avvio: number;
  ms: number;
}

// Non si importa da `paddle.ts`, che porterebbe con sé tutta la libreria.
const MODELLI: ModelloPaddle[] = ['v5-latin', 'v6-tiny'];

/** Pagina nascosta, raggiungibile solo da `#/prova-ocr`: serve a provare l'OCR sui telefoni. */
export function ProvaOcr() {
  const tela = useRef<HTMLCanvasElement>(null);
  const motore = useRef<Promise<MotoreOcr> | null>(null);
  const [modello, setModello] = useState<ModelloPaddle>(CONFIG.modelloOcr);
  const [occupato, setOccupato] = useState(false);
  const [stato, setStato] = useState('');
  const [esito, setEsito] = useState<Esito | null>(null);

  useEffect(() => () => chiudi(motore), []);

  async function leggi(file: File) {
    setEsito(null);
    setOccupato(true);
    try {
      setStato('Preparo il motore… la prima volta scarica circa 25 MB.');
      const inizio = performance.now();
      motore.current ??= import('../../ocr/paddle').then(({ creaPaddle }) =>
        creaPaddle({ modello }),
      );
      const pronto = await motore.current;
      const avvio = performance.now() - inizio;
      setStato('Leggo la foto…');
      const foto = await apriFoto(file);
      const partenza = performance.now();
      const lettura = await leggiFoto(pronto, foto);
      const ms = performance.now() - partenza;
      if (tela.current) disegna(tela.current, foto, lettura);
      setEsito({ ...lettura, avvio, ms });
      setStato('');
    } catch (errore) {
      motore.current = null;
      setStato(`Non riuscito: ${errore instanceof Error ? errore.message : String(errore)}`);
    } finally {
      setOccupato(false);
    }
  }

  return (
    <>
      <p>La foto resta su questo dispositivo.</p>
      <p>
        <label>
          Modello{' '}
          <select
            value={modello}
            disabled={occupato}
            onChange={(evento) => {
              chiudi(motore);
              setModello(evento.target.value as ModelloPaddle);
            }}
          >
            {MODELLI.map((nome) => (
              <option key={nome} value={nome}>
                {nome} {nome === CONFIG.modelloOcr ? '(quello dell’app)' : '(di riserva)'}
              </option>
            ))}
          </select>
        </label>
      </p>
      <input
        type="file"
        accept="image/*"
        aria-label="Scegli una foto"
        disabled={occupato}
        onChange={(evento) => {
          const file = evento.target.files?.[0];
          if (file) void leggi(file);
        }}
      />
      <p role="status">{stato}</p>
      {esito && (
        <p>
          <strong>{secondi(esito.ms)} s</strong> per la foto, {secondi(esito.avvio)} s per preparare
          il motore. {esito.righe.length} righe, {esito.tentativi.length} tentativi, pagina girata
          di {esito.rotazione}°.
        </p>
      )}
      <canvas ref={tela} style={{ maxWidth: '100%', display: esito ? 'block' : 'none' }} />
      {esito && (
        <ol>
          {esito.righe.map((riga) => (
            <li key={`${riga.box.x} ${riga.box.y} ${riga.testo}`}>
              {riga.testo} <small>({Math.round(riga.confidenza * 100)}%)</small>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

type Riferimento = { current: Promise<MotoreOcr> | null };

function chiudi(motore: Riferimento) {
  motore.current?.then((pronto) => pronto.chiudi()).catch(() => {});
  motore.current = null;
}

const secondi = (ms: number) => (ms / 1000).toFixed(1).replace('.', ',');

function disegna(tela: HTMLCanvasElement, foto: HTMLImageElement, lettura: Lettura) {
  const immagine = prepara(foto, { lato: 1200, rotazione: lettura.rotazione });
  tela.width = immagine.width;
  tela.height = immagine.height;
  const disegno = tela.getContext('2d');
  if (!disegno) return;
  disegno.drawImage(immagine, 0, 0);
  disegno.strokeStyle = getComputedStyle(tela).getPropertyValue('--accento');
  disegno.lineWidth = 3;
  for (const { box } of lettura.righe) {
    disegno.strokeRect(
      box.x * tela.width,
      box.y * tela.height,
      box.w * tela.width,
      box.h * tela.height,
    );
  }
}
