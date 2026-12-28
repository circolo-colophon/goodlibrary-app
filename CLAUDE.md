# GoodLibrary

Web app (PWA) che sostituisce Goodreads per 3-4 amici. Dalle foto di copertina, frontespizio e colophon ricava titolo, autore, editore, anno e altri dati dell'edizione. I dati stanno in una repository GitHub privata. I libri sono tutti in italiano.

## Come si lancia un piano

Quando l'utente scrive **"lancia il piano N"** (o "esegui", "fai partire" il piano N):

1. Leggi per intero `Plans/planN.md`.
2. Controlla la riga `Stato` dei piani in "Dipende da". Se uno non è `completato`, fermati e dillo: non eseguirlo di tua iniziativa.
3. Controlla la sezione "Prima di iniziare (utente)". Se manca qualcosa, elenca solo ciò che manca e fermati.
4. Imposta `Stato: in corso` ed esegui le attività nell'ordine, spuntando le caselle man mano.
5. Verifica **ogni** criterio di accettazione eseguendolo davvero. Quelli che richiedono un telefono o un account reale li prova l'utente: dagli i passi esatti e aspetta l'esito.
6. Compila "Note di chiusura" (scelte fatte, deviazioni, problemi aperti) e imposta `Stato: completato` solo se tutti i criteri sono soddisfatti.
7. Fermati. Non passare al piano successivo.

Se un piano è già `in corso`, riprendi dalla prima casella vuota. Se il piano contraddice la realtà (API cambiata, libreria abbandonata), spiega il problema e proponi un'alternativa prima di deviare.

| Piano | Contenuto                         | Dipende da |
| ----- | --------------------------------- | ---------- |
| 0     | Fondamenta, PWA e pubblicazione   | -          |
| 1     | Prova degli OCR su foto vere      | 0          |
| 2     | Algoritmo di estrazione dei campi | 1          |
| 3     | Modello dati e archivio locale    | 0          |
| 4     | Sincronizzazione con GitHub       | 3          |
| 5     | Aggiunta di un libro dalle foto   | 2, 3       |
| 6     | Libreria, letture, voti, amici    | 4, 5       |
| 7     | Doppioni, edizioni, ricerca       | 6          |
| 8     | Rifinitura e consegna agli amici  | 7          |

## Vincoli non negoziabili

- **Tutto gratuito, per sempre.** Niente servizi a pagamento, periodi di prova, carte di credito, API a consumo, App Store. Se una soluzione richiede denaro, scartala.
- **Nessun server nostro.** Solo file statici su GitHub Pages e chiamate dal browser ad `api.github.com`.
- **OCR sul dispositivo.** Le foto non vanno mai inviate a terzi.
- **L'ISBN non identifica un libro.** È un campo facoltativo: mai chiave, mai obbligatorio.
- **L'utente conferma sempre** i dati estratti prima del salvataggio.
- **L'app funziona offline**; la sincronizzazione avviene quando c'è rete.

## Due repository distinte

| Repository                          | Visibilità  | Contenuto                            |
| ----------------------------------- | ----------- | ------------------------------------ |
| `goodlibrary-app` (questa cartella) | pubblica    | solo codice                          |
| `goodlibrary`                       | **privata** | solo dati: libri, letture, copertine |

GitHub Pages gratuito richiede che il codice sia pubblico, quindi qui **non devono mai entrare**:

- token, password, file `.env`;
- foto di libri e testi OCR completi (stanno in `samples/`, esclusa da git);
- dati di lettura reali, nomi o recensioni degli amici.

Prima di ogni commit guarda `git status` e `git diff --staged`. Nei test usa colophon e libri inventati.

## Stack

- Vite, React, TypeScript in modalità `strict`
- `vite-plugin-pwa` per installazione e offline
- Dexie (IndexedDB) per l'archivio locale, Zod per validare i dati
- Tesseract.js con modello `ita`; PaddleOCR.js come alternativa (si decide nel piano 1)
- Vitest per i test unitari, Playwright (Chromium e WebKit) per quelli nel browser
- Biome per lint e formattazione

Prima di aggiungere una dipendenza chiediti se bastano 30 righe di codice. Licenze ammesse: MIT, Apache-2.0, BSD, ISC.

## Struttura

```
library/
  CLAUDE.md
  Plans/               piani, da plan0.md a plan8.md
  samples/             foto di prova (esclusa da git)
  public/ocr/          motore e modelli OCR serviti dal nostro sito
  scripts/             banco di prova e strumenti da riga di comando
  src/
    dominio/           tipi, schemi Zod, normalizzazione. Codice puro
    ocr/               adattatori OCR e preparazione delle immagini
    estrazione/        da righe OCR a campi candidati. Codice puro
    archivio/          Dexie
    sync/              client GitHub e fusione
    ui/                componenti e pagine
```

`dominio/` ed `estrazione/` non importano nulla da React, dal DOM o dalla rete: devono girare anche in Node.

## Convenzioni

- Interfaccia, commenti, commit e documentazione in italiano.
- Nomi di dominio in italiano senza accenti (`libro`, `lettura`, `annoEdizione`); termini tecnici in inglese.
- Niente `any`. I dati che arrivano da rete, OCR o IndexedDB passano da Zod.
- Date come stringhe ISO: `2026-12-28`, oppure `2026-12` o `2026` se il giorno non è noto.
- Test scritti insieme al codice, soprattutto per `estrazione/` e `sync/`.
- Per confrontare i testi usa solo le funzioni di `dominio/normalizza.ts`.

## Comandi

Li crea il piano 0; se cambiano, aggiorna questa sezione.

```
npm run dev          sviluppo locale
npm run build        compilazione di produzione
npm test             test unitari
npm run test:e2e     test nel browser
npm run check        tipi, lint e test: deve passare prima di ogni commit
npm run format       corregge formattazione e lint
npm run icone        rigenera le icone in public/icone/
npm run ocr:motori   mette motori e modelli OCR in public/ocr/ (esclusa da git)
npm run ocr:bench    banco di prova OCR, es. `npm run ocr:bench -- paddle/v5-latin/1600/zone0.4`
```

## Git

- Commit piccoli, con messaggi come `estrazione: riconosce le ristampe`.
- I commit locali sono liberi. **Chiedi prima di fare push**: un push su `main` pubblica il sito.
- Mai `--force` e mai riscrivere la cronologia.
- **Non scrivere mai sul ramo `main` di `goodlibrary`** durante sviluppo e test: usa il ramo `prova`.

## Trappole note

- Pages non riscrive gli URL: usa il routing con hash (`#/libri/...`) e `base: '/goodlibrary-app/'`.
- Pages non permette di impostare header HTTP: niente `SharedArrayBuffer`, quindi WASM a thread singolo. La CSP va in un tag `<meta>`.
- Tesseract.js restituisce posizioni e altezze delle righe solo chiedendo `{ blocks: true }` come terzo argomento di `recognize`. Di default scarica worker, core e lingua da un CDN: vanno serviti da `public/ocr/`.
- Safari può cancellare i dati dei siti non usati per 7 giorni; le app aggiunte alla schermata Home hanno un conteggio proprio e un archivio separato da Safari. Su iPhone: prima si installa, poi si inserisce il token.
- Le foto dell'iPhone possono essere HEIC, ruotate via EXIF e molto grandi: normalizzale sempre prima dell'OCR.
- `api.github.com` può rispondere dalla cache del browser: usa `cache: 'no-store'`.
- GitHub risponde `404`, non `403`, se il token non vede una repository privata.
- Zod usa `new Function`, vietato dalla CSP: importa `z` da `dominio/zod.ts`, che lo disattiva, mai da `'zod'`.
- Dexie tiene aperta una transazione tra un `await` e l'altro solo se la funzione passata è dichiarata `async`. Il deposito in memoria non mostra questo errore: ciò che tocca IndexedDB va provato anche in `e2e/`.
- WebKit scrive un blocco EXIF nei JPEG prodotti dal canvas: passa sempre da `senzaMetadati`.
