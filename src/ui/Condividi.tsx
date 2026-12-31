import { useState } from 'react';
import { scarica } from './scarica';

/** Se questo dispositivo sa condividere un file. Si prova con uno vuoto, prima che ce ne sia uno. */
function sannoCondividere(): boolean {
  try {
    const prova = new File([''], 'prova.jpg', { type: 'image/jpeg' });
    return typeof navigator.share === 'function' && navigator.canShare?.({ files: [prova] });
  } catch {
    return false;
  }
}

/**
 * «Condividi» e «Scarica» per un'immagine fatta qui. Il file dev'essere già pronto: finché è `null` i
 * pulsanti sono spenti.
 */
export function Comandi({ file }: { file: File | null }) {
  const [condivide] = useState(sannoCondividere);
  const [errore, setErrore] = useState(false);
  const condividi = () => {
    if (!file) return;
    setErrore(false);
    // Nello stesso tocco, senza aspettare nulla: altrimenti l'iPhone rifiuta.
    navigator.share({ files: [file] }).catch((problema: unknown) => {
      // Chi chiude il pannello senza scegliere ha solo cambiato idea.
      if (!(problema instanceof DOMException && problema.name === 'AbortError')) setErrore(true);
    });
  };
  return (
    <>
      <div className="azioni">
        {condivide && (
          <button type="button" disabled={!file} onClick={condividi}>
            Condividi
          </button>
        )}
        <button
          type="button"
          className={condivide ? 'secondario' : undefined}
          disabled={!file}
          onClick={() => file && scarica(file, file.name)}
        >
          Scarica
        </button>
      </div>
      {errore && (
        <p role="alert" className="errore">
          La condivisione non è riuscita. Tocca «Scarica» e manda il file da lì.
        </p>
      )}
      <p className="nota">L’immagine si crea su questo dispositivo e non parte da sola.</p>
    </>
  );
}
