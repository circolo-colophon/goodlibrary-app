import { useAspetto } from './aspetto';

/**
 * In Scaffale, un piccolo sole che si apre accanto al titolo quando un libro diventa letto. È solo
 * un disegno: che cosa è successo lo dicono già le parole. Per ripeterlo si cambia `key`.
 */
export function Sole() {
  if (useAspetto() !== 'scaffale') return null;
  return (
    <svg className="sole" viewBox="0 0 32 16" aria-hidden="true">
      <path d="M11 15.4a5 5 0 0 1 10 0M20.6 14.1l9.6-4M19.5 12.5l7.4-7.4M17.9 11.4l4-9.6M16 11V.6M14.1 11.4l-4-9.6M12.5 12.5L5.1 5.1M11.4 14.1l-9.6-4" />
    </svg>
  );
}
