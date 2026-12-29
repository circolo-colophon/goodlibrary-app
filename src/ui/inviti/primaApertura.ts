import { useEffect, useRef } from 'react';
import { useSync } from '../dati';
import { ambiente } from './dispositivo';

/**
 * L'app appena installata su iPhone non sa nulla di ciò che si è fatto in Safari: chi non è mai
 * entrato trova subito dove incollare l'invito. Succede una volta per apertura, e solo dalla
 * pagina iniziale: chi preferisce proseguire senza invito non viene riportato indietro.
 */
export function usePrimaApertura(): void {
  const { fase, io } = useSync();
  const fatto = useRef(false);
  useEffect(() => {
    if (fase === 'avvio' || fatto.current) return;
    fatto.current = true;
    const iniziale = ['', '#', '#/', '#/libri'].includes(window.location.hash);
    if (fase === 'scollegato' && !io && iniziale && ambiente() === 'installata') {
      window.location.replace('#/invito');
    }
  }, [fase, io]);
}
