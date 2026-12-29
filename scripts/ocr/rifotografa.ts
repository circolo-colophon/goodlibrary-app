import { apriFoto, contesto, inTela, libera } from '../../src/ocr/prepara';

/** Come cambia una copertina se la si fotografa di nuovo. Tutto facoltativo. */
export interface Variante {
  /** Rotazione della foto, in gradi. */
  gradi?: number;
  /** Quanto ci si avvicina: sopra 1 il bordo della foto si perde. */
  zoom?: number;
  /** Spostamento, in parti della foto. */
  sposta?: [number, number];
  /** Prospettiva: quanto si stringe il lato in alto, da 0 a 1. */
  inclina?: number;
  /** Luce: moltiplica rosso, verde e blu. */
  luce?: [number, number, number];
  /** Un'ombra che da sinistra a destra toglie fino a questa parte di luce. */
  ombra?: number;
  /** Raggio della sfocatura, in pixel su una foto di 2400. */
  sfoca?: number;
}

const LATO = 2400;

/** Una foto finta della stessa copertina, ricavata da quella vera. */
export async function rifotografa(originale: Blob, v: Variante): Promise<Blob> {
  const foto = await apriFoto(originale);
  const piccola = inTela(foto, LATO);
  foto.src = '';
  const { width: w, height: h } = piccola;
  const larga = conTavolo(piccola);
  libera(piccola);
  const tela = document.createElement('canvas');
  [tela.width, tela.height] = [w, h];
  const disegno = contesto(tela);
  disegno.imageSmoothingQuality = 'high';
  disegno.filter = v.sfoca ? `blur(${v.sfoca}px)` : 'none';
  const [dx, dy] = v.sposta ?? [0, 0];
  disegno.translate(w / 2 + dx * w, h / 2 + dy * h);
  disegno.rotate(((v.gradi ?? 0) * Math.PI) / 180);
  disegno.scale(v.zoom ?? 1, v.zoom ?? 1);
  const { width: W, height: H } = larga;
  // A strisce: ogni riga è un po' più stretta di quella sotto.
  const passo = v.inclina ? 4 : H;
  for (let y = 0; y < H; y += passo) {
    const stretta = 1 - (v.inclina ?? 0) * (1 - y / H);
    const sua = Math.min(v.inclina ? passo + 1 : passo, H - y);
    disegno.drawImage(larga, 0, y, W, sua, (-W * stretta) / 2, y - H / 2, W * stretta, sua);
  }
  libera(larga);
  const immagine = disegno.getImageData(0, 0, w, h);
  const { data } = immagine;
  const luce = v.luce ?? [1, 1, 1];
  for (let i = 0; i < data.length; i += 4) {
    const buio = 1 - (v.ombra ?? 0) * (((i / 4) % w) / w);
    for (let c = 0; c < 3; c++) data[i + c] = (data[i + c] ?? 0) * (luce[c] ?? 1) * buio;
  }
  disegno.putImageData(immagine, 0, 0);
  const jpeg = await new Promise<Blob | null>((f) => tela.toBlob(f, 'image/jpeg', 0.85));
  libera(tela);
  if (!jpeg) throw new Error('jpeg');
  return jpeg;
}

/** Attorno alla foto la sua immagine allo specchio: ruotandola, il tavolo continua. */
function conTavolo(foto: HTMLCanvasElement): HTMLCanvasElement {
  const { width: w, height: h } = foto;
  const [mx, my] = [Math.round(w * 0.2), Math.round(h * 0.2)];
  const tela = document.createElement('canvas');
  [tela.width, tela.height] = [w + 2 * mx, h + 2 * my];
  const disegno = contesto(tela);
  for (const i of [-1, 0, 1]) {
    for (const j of [-1, 0, 1]) {
      disegno.setTransform(
        i ? -1 : 1,
        0,
        0,
        j ? -1 : 1,
        mx + (i ? (i + 1) * w : 0),
        my + (j ? (j + 1) * h : 0),
      );
      disegno.drawImage(foto, 0, 0);
    }
  }
  disegno.resetTransform();
  return tela;
}
