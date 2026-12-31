import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { dorsoDi } from '../../dominio/forme';
import type { VoceLibreria } from '../../dominio/libreria';
import { calco, fermo, pronta } from '../movimento';
import { finisciScorrimento } from '../passaggio';
import { Copertina } from './Copertina';
import { type Fonte, useColori } from './colori';
import { coloriDorso, idDorso, TitoloDorso } from './Dorso';
import './volo.css';

/*
 * Il libro che esce dallo Scaffale: sfilarsi, girarsi e andare a posto sono un gesto solo, senza
 * pause. Si animano solo `transform` e `opacity`. Il volume è disegnato già grande come all'arrivo,
 * così il testo non diventa nitido di colpo alla fine.
 */

interface UnVolo {
  voce: VoceLibreria;
  /** Verso la mensola. Se cambia a metà strada, il libro torna indietro da dov'è. */
  torna: boolean;
  /** È al suo posto: sotto si vede già il libro fermo, e questo sta per sparire. */
  arrivato: boolean;
  /** La copertina che era in cornice, per chi parte da lì: dev'esserci dal primo istante. */
  copertina: HTMLElement | null;
}

export interface Voli {
  elenco: UnVolo[];
  /** Mette in volo il libro scelto e quello di prima. */
  scambia(prima: VoceLibreria, dopo: VoceLibreria): void;
  arriva(id: string): void;
  togli(id: string): void;
}

const inCornice = () => document.querySelector<HTMLElement>('.in-evidenza > .faccia');

/** `voci` sono i libri sulle mensole: se cambiano, chi è in volo va subito al suo posto. */
export function useVoli(voci: VoceLibreria[]): Voli {
  const [stato, setStato] = useState<{ voci: VoceLibreria[]; elenco: UnVolo[] }>({
    voci,
    elenco: [],
  });
  if (stato.voci !== voci) setStato({ voci, elenco: [] });
  const cambia = useCallback(
    (come: (elenco: UnVolo[]) => UnVolo[]) =>
      setStato((s) => {
        const elenco = come(s.elenco);
        return elenco === s.elenco ? s : { ...s, elenco };
      }),
    [],
  );
  const scambia = useCallback(
    (prima: VoceLibreria, dopo: VoceLibreria) => {
      if (fermo()) return cambia((elenco) => (elenco.length ? [] : elenco));
      finisciScorrimento();
      const cornice = inCornice();
      const copertina = cornice && calco(cornice);
      cambia((elenco) => {
        const nuovi = elenco.map((volo) => {
          const { id } = volo.voce.libro;
          if (id === prima.libro.id) return { ...volo, torna: true, arrivato: false };
          if (id === dopo.libro.id) return { ...volo, torna: false, arrivato: false };
          return volo;
        });
        const manca = ({ libro }: VoceLibreria) =>
          !nuovi.some(({ voce }) => voce.libro.id === libro.id);
        const arrivato = false;
        if (manca(prima)) nuovi.push({ voce: prima, torna: true, arrivato, copertina });
        if (manca(dopo)) nuovi.push({ voce: dopo, torna: false, arrivato, copertina: null });
        return nuovi;
      });
    },
    [cambia],
  );
  const arriva = useCallback(
    (id: string) =>
      cambia((elenco) =>
        elenco.map((volo) => (volo.voce.libro.id === id ? { ...volo, arrivato: true } : volo)),
      ),
    [cambia],
  );
  // Se nel frattempo è ripartito, resta.
  const togli = useCallback(
    (id: string) =>
      cambia((elenco) => elenco.filter(({ voce, arrivato }) => voce.libro.id !== id || !arrivato)),
    [cambia],
  );
  const { elenco } = stato;
  return useMemo(() => ({ elenco, scambia, arriva, togli }), [elenco, scambia, arriva, togli]);
}

/** Chi è via dalla sua mensola: il libro scelto, e chi non è ancora tornato. */
export function viaDi({ elenco }: Voli, scelto: string): ReadonlySet<string> {
  const inVolo = elenco.filter(({ torna, arrivato }) => !(torna && arrivato));
  return new Set([scelto, ...inVolo.map(({ voce }) => voce.libro.id)]);
}

/** Se la cornice è ancora vuota: il libro scelto sta arrivando. */
export const inArrivo = ({ elenco }: Voli, scelto: string): boolean =>
  elenco.some(({ voce, arrivato }) => voce.libro.id === scelto && !arrivato);

export function LibriInVolo({ voli, scelto, fonte }: { voli: Voli; scelto: string; fonte: Fonte }) {
  const quanti = voli.elenco.length;
  return (
    quanti > 0 && (
      <div className="voli" aria-hidden="true">
        {voli.elenco.map((volo) => (
          <Volume
            key={volo.voce.libro.id}
            volo={volo}
            scelto={scelto}
            fonte={fonte}
            arriva={voli.arriva}
            togli={voli.togli}
          />
        ))}
      </div>
    )
  );
}

const PASSI = 48;
/** Da fermo a fermo, senza scatti né all'inizio né alla fine. */
const dolce = (quando: number) => {
  const t = Math.min(1, Math.max(0, quando));
  return t * t * t * (10 - 15 * t + 6 * t * t);
};
const PEZZI = Array.from({ length: PASSI + 1 }, (_, n) => {
  const t = n / PASSI;
  return {
    offset: t,
    gira: dolce(t / 0.86),
    va: dolce((t - 0.06) / 0.94),
    alza: Math.sin(Math.PI * Math.min(1, t ** 0.72)) ** 2,
  };
});
/** Quanto dura il gesto intero: di più se la strada è lunga. */
const durata = (strada: number) => Math.min(1_050, 780 + strada * 0.35);
/** Tornando a posto si fa un po' prima. */
const RITORNO = 0.88;
const DISSOLVENZA = 220;

/** Il posto del libro sulla mensola, se si vede: non sotto il libro scelto né sotto il menu. */
function postoSulloSchermo(id: string): DOMRect | null {
  const posto = document.getElementById(idDorso(id))?.getBoundingClientRect();
  const evidenza = document.querySelector('.in-evidenza')?.getBoundingClientRect();
  const menu = document.querySelector('.navigazione')?.getBoundingClientRect();
  if (!posto || !evidenza) return null;
  const accanto = evidenza.right <= posto.left;
  const sopra = accanto ? 0 : evidenza.bottom;
  const sotto = menu && menu.top > innerHeight / 2 ? menu.top : innerHeight;
  const coperto = Math.max(0, sopra - posto.top) / posto.height;
  const visto = (Math.min(sotto, posto.bottom) - Math.max(sopra, posto.top)) / posto.height;
  return coperto <= 0.25 && visto >= 0.25 ? posto : null;
}

function siVede({ top, bottom, height }: DOMRect): boolean {
  return Math.min(innerHeight, bottom) - Math.max(0, top) >= height / 2;
}

function Volume({
  volo: { voce, torna, arrivato, copertina },
  scelto,
  fonte,
  arriva,
  togli,
}: {
  volo: UnVolo;
  scelto: string;
  fonte: Fonte;
  arriva: (id: string) => void;
  togli: (id: string) => void;
}) {
  const { libro, letto } = voce;
  const { id } = libro;
  const nodo = useRef<HTMLDivElement>(null);
  const faccia = useRef<HTMLDivElement>(null);
  const luci = useRef<Animation[]>([]);
  const verso = useRef(torna);
  const colori = useColori(libro, fonte);
  const dorso = dorsoDi(libro);

  useLayoutEffect(() => {
    if (copertina) faccia.current?.replaceChildren(copertina);
  }, [copertina]);

  // Parte appena c'è. Se si sceglie un altro libro e la pagina si sposta, si rifanno i conti senza
  // toccare il tempo già passato.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `scelto` dice quando rimisurare.
  useLayoutEffect(() => {
    const cornice = inCornice()?.getBoundingClientRect();
    const quadro = nodo.current;
    if (!cornice || !quadro) return;
    const posto = siVede(cornice) ? postoSulloSchermo(id) : null;
    const pezzi = posto ? disponi(quadro, posto, cornice) : disponi(quadro, cornice, cornice);
    const daSfumare = quadro.dataset.sfuma !== undefined;
    if (luci.current.length) {
      if (posto && !daSfumare) {
        for (const [i, luce] of luci.current.entries()) {
          (luce.effect as KeyframeEffect | null)?.setKeyframes(pezzi[i] ?? []);
        }
      }
      return;
    }
    const [scatola, ...ombre] = pezzi;
    let tempo = DISSOLVENZA;
    let mosse: [Element, Keyframe[]][];
    if (posto) {
      const strada = Math.hypot(
        cornice.left - posto.right,
        cornice.top + cornice.height / 2 - (posto.top + posto.height / 2),
      );
      tempo = durata(strada) * (torna ? RITORNO : 1);
      mosse = [[quadro.firstElementChild as Element, scatola ?? []]];
      quadro.querySelectorAll('.ombra').forEach((ombra, i) => {
        mosse.push([ombra, ombre[i] ?? []]);
      });
    } else {
      // Un posto solo non basta per un viaggio: la copertina compare o svanisce in cornice.
      quadro.dataset.sfuma = '';
      mosse = [[quadro, [{ opacity: 0 }, { opacity: 1 }]]];
    }
    luci.current = mosse.map(([chi, come]) =>
      chi.animate(come, {
        duration: tempo,
        direction: torna ? 'reverse' : 'normal',
        fill: 'both',
      }),
    );
    const prima = luci.current[0];
    if (prima) prima.onfinish = () => arriva(id);
  }, [scelto]);

  useLayoutEffect(() => {
    if (verso.current === torna) return;
    verso.current = torna;
    for (const luce of luci.current) luce.reverse();
  }, [torna]);

  // Chi scorre sposta i due posti: ognuno va subito dove stava andando.
  useEffect(() => {
    const finisci = () => {
      for (const luce of luci.current) luce.finish();
    };
    window.addEventListener('scroll', finisci, { passive: true });
    window.addEventListener('resize', finisci);
    return () => {
      window.removeEventListener('scroll', finisci);
      window.removeEventListener('resize', finisci);
    };
  }, []);

  useEffect(() => {
    if (!arrivato) return;
    let attivo = true;
    void pronta(torna ? null : inCornice()).then(() => attivo && togli(id));
    return () => {
      attivo = false;
    };
  }, [arrivato, torna, id, togli]);

  return (
    <div ref={nodo} className="volo" data-torna={copertina ? '' : undefined}>
      <div className="scatola">
        <div className="volume-dorso">
          <span className="dorso" {...coloriDorso(libro, dorso, colori)}>
            <TitoloDorso dorso={dorso} />
          </span>
          <i className="ombra" />
        </div>
        <div className="volume-copertina">
          <div ref={faccia}>
            {!copertina && <Copertina libro={libro} fonte={fonte} grande letto={letto} />}
          </div>
          <i className="ombra" />
        </div>
        <span className="volume-pagine" />
      </div>
    </div>
  );
}

/**
 * Dà al volume le sue misure e restituisce i suoi movimenti, dalla mensola alla cornice: la scatola,
 * poi l'ombra sul dorso e quella sulla copertina.
 */
function disponi(quadro: HTMLElement, posto: DOMRect, cornice: DOMRect): Keyframe[][] {
  // Quanto il libro è più piccolo sulla mensola.
  const scala = posto.height / cornice.height;
  // Il volume sta su pixel interi, e la frazione va nel movimento: il browser la arrotonderebbe, e
  // all'arrivo il titolo si sposterebbe di mezzo pixel.
  const spessore = Math.round(posto.width / scala);
  const x = Math.round(posto.right) - spessore;
  const y = Math.round(posto.top + (posto.height - cornice.height) / 2);
  const da = {
    x: posto.right - (x + spessore),
    y: posto.top + (posto.height - cornice.height) / 2 - y,
  };
  const [dx, dy] = [cornice.left - (x + spessore) - da.x, cornice.top - y - da.y];
  const misure = {
    '--volo-x': `${x}px`,
    '--volo-y': `${y}px`,
    '--spessore': `${spessore}px`,
    '--alto': `${cornice.height}px`,
    '--largo': `${cornice.width}px`,
    '--dorso-largo': `${posto.width}px`,
    '--dorso-alto': `${posto.height}px`,
    '--ingrandito': String(1 / scala),
  };
  for (const [nome, valore] of Object.entries(misure)) quadro.style.setProperty(nome, valore);
  return [
    PEZZI.map(({ offset, gira, va, alza }) => {
      const sposta = [da.x + dx * va, da.y + dy * va - 30 * alza, 46 * alza].map(
        (v) => `${v.toFixed(2)}px`,
      );
      const grande = (scala + (1 - scala) * va).toFixed(4);
      const girato = (-90 * gira).toFixed(2);
      const transform = `translate3d(${sposta.join(', ')}) scale(${grande}) rotateY(${girato}deg)`;
      return { offset, transform };
    }),
    PEZZI.map(({ offset, gira }) => ({ offset, opacity: 0.55 * gira })),
    PEZZI.map(({ offset, gira }) => ({ offset, opacity: 0.5 * (1 - gira) })),
  ];
}
