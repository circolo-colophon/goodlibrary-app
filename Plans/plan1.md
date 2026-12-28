# Piano 1 - Prova degli OCR su foto vere

Stato: da fare
Dipende da: 0

## Obiettivo

Rispondere con dei numeri alla domanda più rischiosa del progetto: **un OCR gratuito nel browser legge abbastanza bene i nostri libri?** Qui si misura solo la lettura del testo; l'interpretazione è nel piano 2.

## Prima di iniziare (utente)

- [ ] Fotografare almeno 12 libri, meglio 20-30, **vari**: editori diversi, tascabili e rilegati, vecchi e nuovi, copertine grafiche e tipografiche, qualche traduzione e qualche ristampa.
- [ ] Per ogni libro creare una cartella in `samples/`:

```
samples/
  nome-della-rosa/
    copertina.jpg
    frontespizio.jpg
    colophon.jpg       pagina con ©, edizione, traduttore
    finito.jpg         facoltativa: ultima pagina, "Finito di stampare..."
```

- [ ] Scattare come si farebbe davvero: telefono, luce di casa, niente scanner.

Le foto restano sul computer: `samples/` è esclusa da git.

## Attività

### Valori corretti

- [ ] Per ogni libro Claude guarda le foto e prepara `verita.json` con i campi del piano 3, usando `null` per ciò che non compare.
- [ ] **L'utente controlla ogni `verita.json` con il libro in mano.** Senza questo controllo i numeri non valgono nulla.
- [ ] Aggiungere `"gruppo": "sviluppo"` o `"verifica"`: circa due terzi e un terzo, a caso. Il gruppo di verifica non si guarda mai mentre si scrivono le regole nel piano 2.

### Preparazione delle immagini (`src/ocr/prepara.ts`)

- [ ] Orientamento EXIF, conversione in JPEG/PNG, riduzione del lato lungo (provare 1600, 2200, 3000 px).
- [ ] Scala di grigi, aumento del contrasto locale e correzione della pendenza, ciascuno attivabile separatamente.
- [ ] Per le foto HEIC locali, conversione nello script con gli strumenti di sistema (`sips` su macOS, ImageMagick su Linux).

### Motori, con interfaccia comune (`src/ocr/motore.ts`)

```ts
interface RigaOcr {
  testo: string;
  confidenza: number; // 0-1
  box: { x: number; y: number; w: number; h: number }; // 0-1, relativi all'immagine
  altezza: number; // altezza dei caratteri, relativa
}
interface MotoreOcr {
  nome: string;
  leggi(img: ImageBitmap | Blob): Promise<RigaOcr[]>;
}
```

- [ ] **Tesseract.js** con `ita`. Provare i due modelli di `@tesseract.js-data/ita`: `4.0.0_best_int` (1,7 MB) e `4.0.0` (6,9 MB), e più modalità di segmentazione della pagina: la copertina non è un paragrafo.
- [ ] **PaddleOCR.js** (`@paddleocr/paddleocr-js`), con `lang: "it"` e `numThreads: 1`.
- [ ] Servire tutto da `public/ocr/`: worker, WASM, modelli. Per Tesseract.js impostare `workerPath`, `corePath`, `langPath` e `workerBlobURL: false`; per PaddleOCR.js i percorsi dei modelli e di `wasmPaths`.
- [ ] Verificare che ogni motore funzioni **con la CSP del piano 0**. PaddleOCR.js usa OpenCV.js, che potrebbe richiedere `unsafe-eval`: in quel caso è un punto a sfavore, non un motivo per allargare la CSP senza chiedere.

### Banco di prova (`npm run ocr:bench`)

- [ ] Eseguire i motori in Chromium e WebKit tramite Playwright, non in Node: è l'ambiente reale.
- [ ] Per ogni campo di `verita.json` misurare se il testo **compare** tra le righe lette, con somiglianza di almeno 0,9 dopo la normalizzazione. È il limite massimo che il piano 2 potrà raggiungere.
- [ ] Rapporto in `samples/rapporto-ocr.md`: percentuali per motore, tipo di foto e campo; tempi per foto; peso da scaricare; conteggi assoluti accanto a ogni percentuale (con 12 libri un solo libro vale 8 punti).

### Prova sui telefoni

- [ ] Pagina nascosta `#/prova-ocr`: si sceglie una foto e si vedono righe, riquadri e tempo impiegato.
- [ ] L'utente la prova su un iPhone e un Android veri, con almeno 3 libri.

## Come si decide

Sui dati del **colophon**, che è la fonte principale:

| Campi leggibili | Decisione                                                        |
| --------------- | ---------------------------------------------------------------- |
| ≥ 85%           | Si procede con il motore migliore                                |
| 70-85%          | Si migliora la preparazione delle immagini e si ripete una volta |
| < 70%           | Si procede, ma la via principale diventa il testo incollato      |

**Testo incollato:** l'iPhone ha "Scansiona testo" nel menu dei campi di testo e Android ha Google Lens. Sono OCR gratuiti e probabilmente migliori dei nostri. Il piano 5 prevede comunque una casella "Incolla il testo del colophon".

A parità di risultati vince il motore più leggero.

## Criteri di accettazione

- [ ] Rapporto completo per entrambi i motori, o spiegazione del perché uno è stato escluso.
- [ ] Tutti i `verita.json` controllati dall'utente.
- [ ] Il motore scelto funziona offline, senza alcuna richiesta di rete verso terzi.
- [ ] Meno di 15 secondi per foto su un telefono reale.
- [ ] **La scelta del motore è approvata dall'utente** e riportata in `CLAUDE.md`.
- [ ] Il motore scartato è rimosso dalle dipendenze.
- [ ] Utente (dal piano 0): su iPhone l'app si installa (Safari → Condividi → Aggiungi alla schermata Home), si apre dall'icona e funziona in modalità aereo. Annotare cosa riporta "Archivio protetto" in Impostazioni.

## Fuori ambito

Assegnare le righe ai campi, interfaccia definitiva.

## Note di chiusura

_(da compilare al termine)_
