# Piano 1 - Prova degli OCR su foto vere

Stato: completato
Dipende da: 0

## Obiettivo

Rispondere con dei numeri alla domanda più rischiosa del progetto: **un OCR gratuito nel browser legge abbastanza bene i nostri libri?** Qui si misura solo la lettura del testo; l'interpretazione è nel piano 2.

## Prima di iniziare (utente)

- [x] Fotografare almeno 12 libri, meglio 20-30, **vari**: editori diversi, tascabili e rilegati, vecchi e nuovi, copertine grafiche e tipografiche, qualche traduzione e qualche ristampa.
- [x] Per ogni libro creare una cartella in `samples/`:

```
samples/
  nome-della-rosa/
    copertina.jpg
    frontespizio.jpg
    colophon.jpg       pagina con ©, edizione, traduttore
    finito.jpg         facoltativa: ultima pagina, "Finito di stampare..."
```

- [x] Scattare come si farebbe davvero: telefono, luce di casa, niente scanner.

Le foto restano sul computer: `samples/` è esclusa da git.

## Attività

### Valori corretti

- [x] Per ogni libro Claude guarda le foto e prepara `verita.json` con i campi del piano 3, usando `null` per ciò che non compare.
- [x] **L'utente controlla ogni `verita.json` con il libro in mano.** Senza questo controllo i numeri non valgono nulla.
- [x] Aggiungere `"gruppo": "sviluppo"` o `"verifica"`: circa due terzi e un terzo, a caso. Il gruppo di verifica non si guarda mai mentre si scrivono le regole nel piano 2.

### Preparazione delle immagini (`src/ocr/prepara.ts`)

- [x] Orientamento EXIF, conversione in JPEG/PNG, riduzione del lato lungo (provare 1600, 2200, 3000 px).
- [x] Scala di grigi, aumento del contrasto locale e correzione della pendenza, ciascuno attivabile separatamente.
- [ ] _(non serviva: nessuna foto HEIC tra i campioni)_ Per le foto HEIC locali, conversione nello script con gli strumenti di sistema (`sips` su macOS, ImageMagick su Linux).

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

- [x] **Tesseract.js** con `ita`. Provare i due modelli di `@tesseract.js-data/ita`: `4.0.0_best_int` (1,7 MB) e `4.0.0` (6,9 MB), e più modalità di segmentazione della pagina: la copertina non è un paragrafo.
- [x] **PaddleOCR.js** (`@paddleocr/paddleocr-js`), con `lang: "it"` e `numThreads: 1`.
- [x] Servire tutto da `public/ocr/`: worker, WASM, modelli. Per Tesseract.js impostare `workerPath`, `corePath`, `langPath` e `workerBlobURL: false`; per PaddleOCR.js i percorsi dei modelli e di `wasmPaths`.
- [x] Verificare che ogni motore funzioni **con la CSP del piano 0**. PaddleOCR.js usa OpenCV.js, che potrebbe richiedere `unsafe-eval`: in quel caso è un punto a sfavore, non un motivo per allargare la CSP senza chiedere.

### Banco di prova (`npm run ocr:bench`)

- [x] Eseguire i motori in Chromium e WebKit tramite Playwright, non in Node: è l'ambiente reale.
- [x] Per ogni campo di `verita.json` misurare se il testo **compare** tra le righe lette, con somiglianza di almeno 0,9 dopo la normalizzazione. È il limite massimo che il piano 2 potrà raggiungere.
- [x] Rapporto in `samples/rapporto-ocr.md`: percentuali per motore, tipo di foto e campo; tempi per foto; peso da scaricare; conteggi assoluti accanto a ogni percentuale (con 12 libri un solo libro vale 8 punti).

### Prova sui telefoni

- [x] Pagina nascosta `#/prova-ocr`: si sceglie una foto e si vedono righe, riquadri e tempo impiegato.
- _Spostata nel piano 5 per decisione dell'utente:_ prova su un iPhone e un Android veri, con almeno 3 libri.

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

- [x] Rapporto completo per entrambi i motori, o spiegazione del perché uno è stato escluso.
- [x] Tutti i `verita.json` controllati dall'utente.
- [x] Il motore scelto funziona offline, senza alcuna richiesta di rete verso terzi.
- _Spostato nel piano 5 per decisione dell'utente, **non verificato**:_ meno di 15 secondi per foto su un telefono reale.
- [x] **La scelta del motore è approvata dall'utente** e riportata in `CLAUDE.md`.
- [x] Il motore scartato è rimosso dalle dipendenze.
- _Spostato nel piano 5 per decisione dell'utente, **non verificato**:_ (dal piano 0) su iPhone l'app si installa (Safari → Condividi → Aggiungi alla schermata Home), si apre dall'icona e funziona in modalità aereo. Annotare cosa riporta "Archivio protetto" in Impostazioni.

## Fuori ambito

Assegnare le righe ai campi, interfaccia definitiva.

## Note di chiusura

**Il limite di 15 secondi per foto NON è stato verificato.** Nessuna prova è stata fatta su un telefono: tutti i tempi qui sotto sono di un Mac. Per decisione dell'utente le prove su iPhone e Android (secondi per foto, chiusure della pagina, installazione e modalità aereo su iPhone, "Archivio protetto") sono la prima attività del piano 5, bloccante.

**Scelta dell'utente: PaddleOCR.js con `v5-latin`.** Tesseract.js, `misto` e `v6-small` sono stati rimossi. `v6-tiny` resta come riserva, solo in `#/prova-ocr` e scaricato solo se lo si sceglie: si tiene o si toglie nel piano 5, visti i tempi.

Fatto il 2026-12-28 con 12 libri e 36 foto. Il tredicesimo libro e i tre extra non sono mai arrivati (`colophon-obliqua`, `colophon-buia`, `colophon-curva`): il banco li riconosce dal nome e li riporta in una sezione a parte.

Tutti i 12 `verita.json` sono controllati. Due valori presi dal libro non compaiono nelle foto (un ISBN e un traduttore) e sono elencati a parte in `nonNelleFoto`, senza contare come errori. Risultati, 3 titoli in cirillico esclusi (nessun motore li legge), `altro` escluso. Dove la tiratura è chiamata "edizione", `edizione` e `ristampa` valgono due campi:

| Motore                           | Colophon | Frontespizio | Copertina | Accenti esatti | Da scaricare |
| -------------------------------- | -------- | ------------ | --------- | -------------- | ------------ |
| Tesseract.js, prova migliore     | 87/105   | 42/47        | 24/51     | 0/23           | 3 MB         |
| **PaddleOCR.js, `v5-latin`**     | 100/105  | 46/47        | 50/51     | 22/23          | 21 MB        |
| PaddleOCR.js, modello `v6-tiny`  | 104/105  | 45/47        | 50/51     | 16/23          | 15 MB        |
| PaddleOCR.js, modello `misto`    | 99/105   | 45/47        | 49/51     | 21/23          | 18 MB        |

`misto` trova le righe con PP-OCRv6_tiny e le legge con v5-latin. È quasi alla pari di `v5-latin` nei tempi (0,9 contro 1,0 s di mediana sul Mac) ma non lo supera in nessuna colonna: scartato.

Righe chiave intere del colophon (prima edizione, ristampa, ©, traduzione), 64 trascritte dalle foto. "Usabile": al massimo il 10% di errori nelle lettere, nessuno nelle cifre. Chromium / WebKit:

| Modello    | Esatte  | Usabili |
| ---------- | ------- | ------- |
| `v5-latin` | 58 / 57 | 60 / 59 |
| `misto`    | 55 / 56 | 59 / 59 |
| `v6-tiny`  | 55 / 54 | 59 / 60 |

**Righe ad arco.** Una riga lunga che si incurva verso la rilegatura sfugge a tutti e tre i modelli. La libreria chiude ogni zona in un rettangolo dritto: con un arco dentro, il punteggio medio di `v5-latin` scende a 0,30-0,40, sotto la soglia di 0,40. Abbassarla non basta: la riga viene trovata, ma il ritaglio dritto si legge male. Succede a "Prima edizione nella collana…" in 3 colophon su 12: resta leggibile la data, sulla riga dopo, ma non che cosa indichi. Il piano 2 deve quindi accettare una data isolata subito prima di una tiratura come probabile prima edizione, da segnalare incerta.

Scelte e scoperte:

- PaddleOCR.js importa OpenCV anche nella pagina, dove la CSP lo blocca. Un alias in `vite.config.ts` lo sostituisce con un file vuoto; la copia che serve sta nel worker, a cui la CSP della pagina non si applica. La CSP non è cambiata.
- `lang: "it"` non basta: il modello adatto (`latin_PP-OCRv5_mobile_rec`) va indicato per nome.
- La soglia di rilevamento passa da 0,6 a 0,4: prima saltavano intere righe curve.
- Contrasto e raddrizzamento non migliorano PaddleOCR; restano disponibili ma spenti. Lato lungo di 1600 px.
- 5 foto su 36 erano girate di 90 gradi senza dirlo nell'EXIF: `leggiFoto` riprova negli altri versi.
- Il cirillico (3 titoli originali) non è leggibile con questi modelli.
- Nessuna foto HEIC tra i campioni: la conversione nello script non è servita e non è stata scritta.

Problemi aperti:

- Tempi e memoria sui telefoni sconosciuti (piano 5).
- La configurazione è stata scelta sugli stessi 12 libri su cui è misurata: su libri nuovi aspettarsi qualcosa di meno.
- `npm run build` scarica i modelli dal server di PaddlePaddle, controllandone l'impronta. Se quel server sparisse, la pubblicazione si fermerebbe; il sito già online no.
- Foto oblique, buie e curve non misurate.

### Aggiunta: 8 libri nuovi (2026-12-28)

I campioni sono ora 20 libri e 60 foto, 13 di sviluppo e 7 di verifica. Con `v5-latin`, sui soli libri nuovi, che non sono serviti a scegliere la configurazione: colophon 55/55 in Chromium e 54/55 in WebKit, frontespizio 31/31, copertina 28/30. Su tutti e 20, in Chromium: 153/158, 77/78 e 78/81. Due campi in meno nel colophon dei primi 12 (98/103 invece di 100/105): per la convenzione sul © scritta nel piano 2, due `annoEdizione` sono diventati `null`. Tutti i `verita.json` sono controllati.

**Verso delle foto.** 23 foto su 60 sono girate di 90 gradi e l'EXIF non lo dice. `leggiFoto` le raddrizza tutte, 22 al primo tentativo e una al secondo. Mancava la pagina capovolta, mai riconosciuta: aggiunto il tentativo a 180 gradi. Su copie capovolte delle 60 foto, `v5-latin` ora trova il verso giusto in 60 casi su 60, in Chromium e WebKit. Nei versi sbagliati il testo credibile arriva al massimo a 10, in quello giusto parte da 26; la soglia è 25. Una copertina con meno testo di così costa quattro tentativi.

Nelle sequenze di tiratura l'OCR può scambiare `11` con `II` o `3` con `8`, visti nel gruppo di sviluppo: il piano 2 deve controllare che i numeri siano consecutivi.
