import { ALTO, LARGO } from './ExLibris';
import { preparaCarattere } from './misura';

/** Otto volte la cornice: 2400 x 3360, cioè 20 x 28 cm a 300 punti per pollice. */
const SCALA = 8;

/**
 * Il disegno che si vede, in un file per la stampa. I tratti li disegna il browser dallo stesso SVG;
 * i testi si scrivono dopo, perché un SVG usato come immagine non vede i caratteri della pagina.
 */
export async function inFile(svg: SVGSVGElement, nome: string): Promise<File> {
  const [largo, alto] = [LARGO * SCALA, ALTO * SCALA];
  const copia = svg.cloneNode(true) as SVGSVGElement;
  const testi = [...copia.querySelectorAll('text')];
  await preparaCarattere(testi.map(({ textContent }) => textContent).join(''));
  // Dove sta ogni testo lo dicono i suoi attributi, e quello dei gruppi che lo contengono.
  const scritte = testi.map((testo) => ({ testo, sposta: spostamento(testo) }));
  for (const testo of testi) testo.remove();
  copia.querySelector('title')?.remove();
  // Il CSS qui non arriva: vedi `.exlibris-segno .pieno`.
  for (const pieno of copia.querySelectorAll('.pieno')) {
    pieno.setAttribute('fill', pieno.closest('g[color]')?.getAttribute('color') ?? 'none');
    pieno.setAttribute('stroke', 'none');
  }
  copia.setAttribute('width', String(largo));
  copia.setAttribute('height', String(alto));
  const immagine = new Image();
  immagine.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(copia))}`;
  await immagine.decode();

  const elemento = document.createElement('canvas');
  [elemento.width, elemento.height] = [largo, alto];
  try {
    const tela = elemento.getContext('2d');
    if (!tela) throw new Error('Il browser non permette di creare l’immagine.');
    tela.drawImage(immagine, 0, 0, largo, alto);
    tela.textAlign = 'center';
    for (const { testo, sposta } of scritte) {
      const numero = (attributo: string) => Number(testo.getAttribute(attributo));
      tela.setTransform(SCALA, 0, 0, SCALA, 0, SCALA * sposta);
      const [gradi = 0, x = 0, y = 0] = (
        testo.getAttribute('transform')?.match(/-?[\d.]+/g) ?? []
      ).map(Number);
      tela.translate(x, y);
      tela.rotate((gradi * Math.PI) / 180);
      tela.translate(-x, -y);
      tela.font = `600 ${numero('font-size')}px "Josefin Sans"`;
      tela.fillStyle = testo.getAttribute('fill') ?? '';
      tela.fillText(testo.textContent, numero('x'), numero('y'));
    }
    const png = await new Promise<Blob | null>((fatto) => elemento.toBlob(fatto, 'image/png'));
    if (!png) throw new Error('Il browser non è riuscito a creare l’immagine.');
    return new File([png], nome, { type: 'image/png' });
  } finally {
    // iOS libera la memoria di un canvas solo così.
    elemento.width = 0;
  }
}

/** Nei disegni un gruppo può spostare i testi solo in verticale: `translate(0 60)`. */
function spostamento(testo: Element): number {
  const gruppo = testo.parentElement?.closest('g[transform]')?.getAttribute('transform');
  return Number(/^translate\(0 (\d+)\)$/.exec(gruppo ?? '')?.[1] ?? 0);
}
