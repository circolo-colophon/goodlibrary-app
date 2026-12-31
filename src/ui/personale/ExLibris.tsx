import { type ReactNode, type RefObject, useId, useMemo } from 'react';
import { emblemaDi, iniziali, SIMBOLI, type Simbolo } from '../../dominio/emblemi';
import { DISEGNI_EXLIBRIS, type DisegnoExLibris } from '../../dominio/personale';
import { DISEGNI } from '../emblemi/disegni';
import type { Persona } from '../emblemi/Medaglione';
import { useMisuraLettere } from './misura';
import { disponiNome, lungoIlCerchio, type Misura } from './scritte';
import './personale.css';

/*
 * I tre ex libris, in una cornice di 300 x 420. Sono fatti per la stampa: hanno i loro inchiostri,
 * uguali in ogni aspetto e in ogni tinta, e per questo qui i colori sono scritti a mano. Tutto ciò
 * che si vede è negli attributi, non nel CSS: `immagine.ts` ne fa un file.
 */
export const LARGO = 300;
export const ALTO = 420;
const ORO = '#d9b566';
const ORO_CHIARO = '#f0d38f';
const BLU = '#1a2142';
const CARTA = '#f4ecd9';
const VINO = '#7d1d3f';
const AVORIO = '#fbf8f0';

/** Una cornice con gli angoli a gradini, come quelle dello Scaffale. */
function gradini(margine: number): string {
  const [largo, alto, s] = [LARGO - 2 * margine, ALTO - 2 * margine, 9];
  const [w, h] = [largo - 4 * s, alto - 4 * s];
  return `M${margine + 2 * s} ${margine}h${w}v${s}h${s}v${s}h${s}v${h}h-${s}v${s}h-${s}v${s}h-${w}v-${s}h-${s}v-${s}h-${s}v-${h}h${s}v-${s}h${s}z`;
}

const punto = (raggio: number, gradi: number, x = 0, y = x) => {
  const angolo = (gradi * Math.PI) / 180;
  return `${(x + raggio * Math.cos(angolo)).toFixed(2)} ${(y + raggio * Math.sin(angolo)).toFixed(2)}`;
};

/** Il sole dell'alba: 25 raggi, uno lungo e uno corto. Quelli ai lati si fermano alla cornice. */
const RAGGI_ALBA = Array.from({ length: 25 }, (_, k) => {
  const gradi = 180 + k * 7.5;
  const lungo = Math.min(
    k % 2 ? 150 : 118,
    118 / Math.max(0.01, Math.abs(Math.cos((gradi * Math.PI) / 180))),
  );
  return `M${punto(74, gradi)}L${punto(lungo, gradi)}`;
}).join('');
const ONDE = Array.from(
  { length: 7 },
  (_, k) => `M${45 + k * 30} 278a15 13 0 0 1 30 0M${51 + k * 30} 278a9 8 0 0 1 18 0`,
).join('');
const RAGGI_TIMBRO = Array.from(
  { length: 30 },
  (_, k) => `M150 150L${punto(86, k * 12, 150)}A86 86 0 0 1 ${punto(86, (k + 0.5) * 12, 150)}Z`,
).join('');

/** I libri ai lati della nicchia: posizione, colore, larghezza e altezza. */
const LIBRI = [
  [34, '#22304e', 14, 150],
  [49, '#e2a33f', 11, 132],
  [61, '#2f6b57', 20, 142],
  [219, '#b3402a', 16, 140],
  [236, '#22304e', 11, 152],
  [248, '#1d5c63', 18, 128],
] as const;

interface Posto {
  x: number;
  /** La base del disegno, e quella delle iniziali. */
  y: number;
  lato: number;
  tratto: number;
  colore: string;
  /** Il corpo delle iniziali. */
  corpo: number;
  misura: Misura;
}

/** Il simbolo dell'emblema, o le iniziali, appoggiato a `y` e centrato in `x`. */
function Segno({ persona, posto }: { persona: Persona; posto: Posto }) {
  const { simbolo } = emblemaDi(persona);
  const { x, y, lato, tratto, colore, corpo, misura } = posto;
  if (!simbolo) {
    const testo = iniziali(persona.nome, persona.login);
    // Due lettere larghe, come MW, prendono più posto di una.
    const sta = Math.min(corpo, (lato * 0.95) / Math.max(0.01, misura(testo)));
    return (
      <Scritta x={x} y={y - (lato - sta * 0.72) / 2} corpo={sta} colore={colore}>
        {testo}
      </Scritta>
    );
  }
  const scala = lato / 64;
  return (
    <g
      transform={`translate(${x - lato / 2} ${y - lato}) scale(${scala})`}
      className="exlibris-segno"
      color={colore}
      fill="none"
      stroke={colore}
      strokeWidth={tratto / scala}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {DISEGNI[simbolo]}
    </g>
  );
}

function Scritta({
  x = LARGO / 2,
  y,
  corpo,
  colore,
  gira,
  children,
}: {
  x?: number;
  y: number;
  corpo: number;
  colore: string;
  gira?: string;
  children: ReactNode;
}) {
  return (
    <text
      x={x}
      y={y}
      transform={gira}
      textAnchor="middle"
      fontFamily="Josefin Sans"
      fontWeight="600"
      fontSize={corpo.toFixed(2)}
      fill={colore}
    >
      {children}
    </text>
  );
}

/** Il nome centrato intorno a `y`, su una o due righe. */
function Nome({
  nome,
  y,
  massimo,
  colore,
  misura,
}: {
  nome: string;
  y: number;
  massimo: number;
  colore: string;
  misura: Misura;
}) {
  const { righe, corpo } = disponiNome(nome, 226, massimo, misura);
  const passo = corpo * 0.98;
  return righe.map((riga, i) => (
    <Scritta
      key={riga}
      y={y + corpo * 0.33 + (i - (righe.length - 1) / 2) * passo}
      corpo={corpo}
      colore={colore}
    >
      {riga}
    </Scritta>
  ));
}

interface Parti {
  persona: Persona;
  misura: Misura;
}

function Alba({ persona, misura }: Parti) {
  const { simbolo } = emblemaDi(persona);
  return (
    <>
      <rect width={LARGO} height={ALTO} fill={BLU} />
      <g fill="none" stroke={ORO}>
        <path d={gradini(12)} strokeWidth="2.4" />
        <path d={gradini(20)} strokeWidth=".9" />
      </g>
      <Scritta y={72} corpo={31} colore={ORO}>
        Ex libris
      </Scritta>
      <g transform="translate(150 254)" fill="none" stroke={ORO}>
        <path d={RAGGI_ALBA} strokeWidth="1.5" />
        <path d="M-118 0H118M-74 0a74 74 0 0 1 148 0M-66 0a66 66 0 0 1 132 0" strokeWidth="2" />
      </g>
      <Segno
        persona={persona}
        posto={{
          ...(simbolo === 'cappotto' ? { y: 255, lato: 75 } : { y: 250, lato: 58 }),
          x: 150,
          tratto: 2.5,
          colore: ORO_CHIARO,
          corpo: 50,
          misura,
        }}
      />
      <g fill="none" stroke={ORO}>
        <path d={ONDE} />
        <path d="M32 278H268" strokeWidth="2" />
      </g>
      <Nome nome={persona.nome} y={318} massimo={42} colore="#f7e9c4" misura={misura} />
      <path d="M90 354h120M112 361h76M134 368h32" stroke={ORO} strokeWidth="2" />
    </>
  );
}

function Nicchia({ persona, misura }: Parti) {
  const { simbolo } = emblemaDi(persona);
  const appeso = simbolo === 'cappotto';
  return (
    <>
      <rect width={LARGO} height={ALTO} fill={CARTA} />
      <path d={gradini(12)} fill="none" stroke={BLU} strokeWidth="2.4" />
      <path
        d="M84 292V130h12v-14h14v-14h16V90h48v12h16v14h14v14h12v162"
        fill={VINO}
        stroke={BLU}
        strokeWidth="2"
      />
      <path
        d="M92 292V138h12v-14h14v-14h16V98h32v12h16v14h14v14h12v154"
        fill="none"
        stroke={ORO}
        strokeWidth="1.4"
      />
      <path d="M150 98v26" stroke={ORO} strokeWidth="2" />
      <circle cx="150" cy="127" r="3.4" fill={ORO} />
      <Segno
        persona={persona}
        posto={{
          ...(appeso ? { y: 246, lato: 120 } : { y: 262, lato: 98 }),
          x: 150,
          tratto: 3.1,
          colore: '#f7e4bd',
          corpo: 78,
          misura,
        }}
      />
      {LIBRI.map(([x, colore, largo, alto]) => (
        <g key={x}>
          <rect x={x} y={292 - alto} width={largo} height={alto} fill={colore} />
          <path
            d={`M${x + largo / 4} ${306 - alto}h${largo / 2}M${x + largo / 4} 278h${largo / 2}`}
            stroke={CARTA}
            strokeWidth="2.4"
          />
        </g>
      ))}
      <path d="M26 293H274" stroke={BLU} strokeWidth="4" />
      <path d="M26 300H274" stroke={BLU} />
      <path d="M108 62h84M124 54h52M138 46h24" stroke={BLU} strokeWidth="2" />
      <Scritta y={334} corpo={21} colore={BLU}>
        Dai libri di
      </Scritta>
      <Nome nome={persona.nome} y={365} massimo={40} colore={BLU} misura={misura} />
    </>
  );
}

function Timbro({ persona, misura }: Parti) {
  const { simbolo } = emblemaDi(persona);
  const giro = (testo: string, inBasso: boolean) => {
    const raggio = inBasso ? 121 : 104;
    const { lettere, corpo } = lungoIlCerchio(
      testo,
      { raggio, ampiezza: 144, massimo: inBasso ? 28 : 30, inBasso },
      misura,
    );
    return lettere.map(({ lettera, gradi }, i) => (
      <Scritta
        // biome-ignore lint/suspicious/noArrayIndexKey: le lettere si ripetono, e non si spostano.
        key={i}
        // Le lettere piccole starebbero contro il bordo: così restano in mezzo alla fascia.
        y={150 + (inBasso ? raggio - (28 - corpo) * 0.35 : -raggio)}
        corpo={corpo}
        colore={VINO}
        gira={`rotate(${gradi.toFixed(2)} 150 150)`}
      >
        {lettera}
      </Scritta>
    ));
  };
  return (
    <>
      <rect width={LARGO} height={ALTO} fill={AVORIO} />
      <g transform="translate(0 60)">
        <g fill="none" stroke={VINO}>
          <circle cx="150" cy="150" r="136" strokeWidth="4" />
          <circle cx="150" cy="150" r="129" strokeWidth="1.3" />
          <circle cx="150" cy="150" r="90" strokeWidth="2.4" />
        </g>
        <path d={RAGGI_TIMBRO} fill={VINO} />
        <circle cx="150" cy="150" r="61" fill={AVORIO} stroke={VINO} strokeWidth="2" />
        <Segno
          persona={persona}
          posto={{
            ...(simbolo === 'cappotto' ? { y: 206, lato: 112 } : { y: 192, lato: 84 }),
            x: 150,
            tratto: 3,
            colore: VINO,
            corpo: 66,
            misura,
          }}
        />
        <path d="M34 150l7-7 7 7-7 7zM252 150l7-7 7 7-7 7z" fill={VINO} />
        {giro('Ex libris', false)}
        {giro(persona.nome.trim().replace(/\s+/g, ' '), true)}
      </g>
    </>
  );
}

const PARTI = { alba: Alba, nicchia: Nicchia, timbro: Timbro };

/** Che cosa si vede, per chi ascolta. */
export function descriviExLibris(persona: Persona, disegno: DisegnoExLibris): string {
  const { simbolo } = emblemaDi(persona);
  const segno = simbolo ? SIMBOLI[simbolo as Simbolo].nome.toLowerCase() : 'iniziali';
  return `Ex libris di ${persona.nome}: ${DISEGNI_EXLIBRIS[disegno].toLowerCase()}, con ${simbolo ? 'il disegno' : 'le'} ${simbolo ? `«${segno}»` : segno}`;
}

export function ExLibris({
  persona,
  disegno,
  nodo,
  muto = false,
}: {
  persona: Persona;
  disegno: DisegnoExLibris;
  nodo?: RefObject<SVGSVGElement | null>;
  /** Se accanto c'è già scritto che cos'è. */
  muto?: boolean;
}) {
  const id = useId();
  const testo = useMemo(() => `Ex libris Dai libri di ${persona.nome}`, [persona.nome]);
  const misura = useMisuraLettere(testo);
  const Parte = PARTI[disegno];
  return (
    // biome-ignore lint/a11y/noSvgWithoutTitle: il titolo manca solo quando è nascosto a chi ascolta.
    <svg
      ref={nodo}
      className="exlibris"
      viewBox={`0 0 ${LARGO} ${ALTO}`}
      {...(muto ? { 'aria-hidden': true } : { role: 'img', 'aria-labelledby': id })}
    >
      {!muto && <title id={id}>{descriviExLibris(persona, disegno)}</title>}
      <Parte persona={persona} misura={misura} />
    </svg>
  );
}
