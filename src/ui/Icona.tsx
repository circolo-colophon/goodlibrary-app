/** Disegni in una cornice di 22 x 20, tutti con lo stesso tratto. */
const DISEGNI = {
  libreria: 'M2 2h4v16H2zM8 5h4v13H8zM14.5 4.5l3.9-1 3.6 14-3.9 1z',
  aggiungi: 'M2 5h4l2-3h6l2 3h4v13H2zM11 7.5a3.5 3.5 0 1 0 .01 0z',
  amici: 'M8 2a4 4 0 1 0 .01 0zM1 19q1-7 7-7t7 7M14 2.5a4 4 0 0 1 0 7M17 13q3.5 1.5 4 6',
  diario: 'M4 2h14v16H4zM8 2v16M11.5 7h3.5M11.5 11h3.5',
  impostazioni:
    'M11 4a6 6 0 1 0 .01 0zM11 7.5a2.5 2.5 0 1 0 .01 0zM11 1v3M11 16v3M2 10h3M17 10h3M4.6 3.6l2.2 2.2M15.2 14.2l2.2 2.2M4.6 16.4l2.2-2.2M15.2 5.8l2.2-2.2',
  cerca: 'M9.5 3a6 6 0 1 0 .01 0zM14 13.5l5 5',
  chiudi: 'M5 4l12 12M17 4L5 16',
  vetrina: 'M3 2h6v7H3zM13 2h6v7h-6zM3 12h6v6H3zM13 12h6v6h-6z',
  scaffale: 'M1 18h20M4 5h4v13M4 5v13M8 3h4v15M8 3v15M12 7h5v11',
} as const;

export function Icona({ nome }: { nome: keyof typeof DISEGNI }) {
  return (
    <svg className="icona" viewBox="0 0 22 20" aria-hidden="true">
      <path d={DISEGNI[nome]} />
    </svg>
  );
}
