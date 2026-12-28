# Piano 0 - Fondamenta, PWA e pubblicazione

Stato: completato
Dipende da: nessuno

## Obiettivo

Un'app vuota ma vera: si apre da un indirizzo pubblico, si installa su telefono e computer, funziona offline e si aggiorna a ogni push.

## Prima di iniziare (utente)

- [x] Creare un'organizzazione GitHub con piano **Free** (nessuna carta richiesta).
- [x] Trasferire `goodlibrary` nell'organizzazione (Settings → Transfer ownership) e verificare che resti **privata**. Serve perché i token limitati a una sola repository non funzionano per i semplici collaboratori di un account personale.
- [x] Creare nell'organizzazione la repository **pubblica** `goodlibrary-app`, vuota.
- [x] In `goodlibrary-app`: Settings → Pages → Source → **GitHub Actions**.
- [x] Avere Node 22.12 o successivo.
- [x] Comunicare a Claude il nome dell'organizzazione.

## Attività

### Cartella e git

- [x] Guardare cosa contiene già `library/` e non sovrascrivere nulla. Se esiste un remote che punta a `goodlibrary` (i dati), fermarsi e chiedere: il codice va in `goodlibrary-app`.
- [x] Creare **per primo** `.gitignore` con `node_modules/`, `dist/`, `samples/`, `.env*`, `*.token`, `playwright-report/`, `test-results/`.
- [x] `git init` su `main` e collegamento a `goodlibrary-app`.

### Progetto

- [x] Vite + React + TypeScript `strict`, con la struttura di cartelle di `CLAUDE.md`.
- [x] Usare le ultime versioni stabili compatibili tra loro. Combinazione controllata il 28/12/2026 sui requisiti dichiarati: Vite 8, plugin-react 6, vite-plugin-pwa 2, Vitest 5.
- [x] Vitest, Playwright (Chromium e WebKit), Biome e gli script npm elencati in `CLAUDE.md`.
- [x] `src/config.ts` con organizzazione, repository dati e ramo. Il ramo dei dati è `prova` ovunque, anche sul sito pubblicato: si passa a `main` solo nel piano 8.

### Interfaccia minima

- [x] Routing con hash e quattro pagine segnaposto: Libreria, Aggiungi, Amici, Impostazioni.
- [x] Navigazione in basso su telefono, laterale da 900 px in su. Tema chiaro e scuro secondo il sistema.
- [x] Impostazioni mostra versione e data di compilazione: serve a capire se un telefono è aggiornato.

### PWA

- [x] Manifest: nome, `display: standalone`, `lang: it`, icone 192 e 512 px, icona maskable e `apple-touch-icon`. Icona originale e semplice.
- [x] Service worker con precache dell'app e avviso "Nuova versione disponibile - Aggiorna". Mai ricaricare da soli: l'utente potrebbe avere una scheda a metà.
- [x] Richiesta di `navigator.storage.persist()`, con l'esito visibile in Impostazioni.

### Sicurezza

- [x] CSP in `<meta>`, solo nella compilazione di produzione: `default-src 'self'`; `script-src 'self' 'wasm-unsafe-eval'`; `worker-src 'self' blob:`; `img-src 'self' blob: data:`; `connect-src 'self' https://api.github.com`; `object-src 'none'`; `base-uri 'none'`.
- [x] Nessuno script, font o analytics di terzi.

### Pubblicazione

- [x] Workflow GitHub Actions: `npm ci`, `npm run check`, build, pubblicazione su Pages. Usare solo runner standard, gratuiti per le repository pubbliche.
- [x] README breve: cos'è l'app, come si avvia in locale, dove stanno i dati (senza contenuti privati).

## Criteri di accettazione

- [x] `npm run check` e `npm run test:e2e` passano.
- [x] L'app si apre all'indirizzo `https://<organizzazione>.github.io/goodlibrary-app/` e un ricaricamento su una pagina interna non dà 404.
- [x] Con la rete staccata, l'app già aperta una volta si riapre.
- [x] La console non mostra violazioni della CSP.
- [x] Utente: installazione riuscita su Android e su Mac (Safari → Aggiungi al Dock). La prova su iPhone è spostata nel piano 1.
- [x] `git ls-files` non contiene foto, token o file `.env`.

## Fuori ambito

OCR, archivio dati, accesso a GitHub dall'app.

## Note di chiusura

Sito pubblicato il 2026-12-28 e provato in Chromium e WebKit: ricaricamento di una pagina interna, apertura a rete staccata, nessun errore in console.

Prove dell'utente, 2026-12-28: su Android e su Mac (Safari, Aggiungi al Dock) l'app si installa, si apre dall'icona e funziona senza rete.

Deviazione: la prova di installazione su iPhone non era possibile ora. Per decisione dell'utente è diventata un criterio di accettazione del piano 1.

Scelte fatte:

- La registrazione del service worker è scritta da noi (`src/ui/aggiornamento.ts`). Quella di `vite-plugin-pwa` ricarica tutte le schede aperte quando se ne aggiorna una, e nella scheda della prima visita il pulsante "Aggiorna" non avrebbe effetto.
- I test nel browser usano un piccolo server proprio (`e2e/sito.ts`) che si spegne davvero, invece della modalità offline simulata.
- Le icone si rigenerano con `npm run icone`.
- Biome non tocca i file Markdown.

Problemi aperti:

- iPhone non ancora provato: installazione, uso offline e "Archivio protetto" vanno verificati nel piano 1.
- L'esito di "Archivio protetto" sui dispositivi reali non è stato rilevato: serve saperlo per il piano 3.
- L'avviso di nuova versione è coperto dai test nel browser, ma non è ancora stato visto su un dispositivo reale.
- Vitest 5 dichiara supporto per Node 22, 24 e 26 ma non 25: in locale con Node 25 funziona, con un avviso. In CI si usa Node 24.
- `npm audit` segnala 4 vulnerabilità moderate in `workbox-build` e dipendenze (`glob`, `minimatch`). Servono solo a compilare: nell'app pubblicata non entrano.
