import { useRef } from 'react';

/** Il telefono ha una fotocamera da aprire subito; sul computer si sceglie un file. */
export const conFotocamera = () => matchMedia('(pointer: coarse)').matches;

export const immagineIn = (dati: DataTransfer | null): File | undefined =>
  [...(dati?.files ?? [])].find((file) => file.type.startsWith('image/'));

/** Un pulsante che apre la fotocamera, o la scelta di un'immagine. */
export function PrendiFoto({
  nome,
  fotocamera,
  prendi,
  inizia,
  secondario,
  children,
}: {
  /** A che cosa serve la foto, per chi sente solo il nome del pulsante. */
  nome: string;
  fotocamera: boolean;
  prendi: (file: File) => void;
  inizia?: () => void;
  secondario: boolean;
  children: string;
}) {
  const campo = useRef<HTMLInputElement>(null);
  // La foto è della pagina chiesta al tocco, anche se intanto «la prossima» è cambiata.
  const alTocco = useRef(prendi);
  return (
    <>
      <button
        type="button"
        className={secondario ? 'secondario' : undefined}
        aria-label={`${children}: ${nome}`}
        onClick={() => {
          alTocco.current = prendi;
          inizia?.();
          campo.current?.click();
        }}
      >
        {children}
      </button>
      <input
        ref={campo}
        type="file"
        accept="image/*"
        hidden
        {...(fotocamera && { capture: 'environment' as const })}
        onChange={(evento) => {
          const file = evento.target.files?.[0];
          // Così si può scegliere di nuovo lo stesso file.
          evento.target.value = '';
          if (file) alTocco.current(file);
        }}
      />
    </>
  );
}
