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
| 6b    | Librerie separate, inviti con link | 4, 6      |
| 6c    | Amicizie: chi vede la libreria di chi | 6b     |
| 7     | Doppioni, edizioni, ricerca       | 6          |
| 8     | Messa in sicurezza e versione 1.0 | 7          |

## Vincoli non negoziabili

- **Tutto gratuito, per sempre.** Niente servizi a pagamento, periodi di prova, carte di credito, API a consumo, App Store. Se una soluzione richiede denaro, scartala.
- **Nessun server nostro.** Solo file statici su GitHub Pages e chiamate dal browser ad `api.github.com`.
- **OCR sul dispositivo.** Le foto non vanno mai inviate a terzi.
- **L'ISBN non identifica un libro.** È un campo facoltativo: mai chiave, mai obbligatorio.
- **Ognuno ha la sua libreria.** Un libro è di chi sta in `creatoDa`, che non cambia mai. L'app scrive solo libri, copertine, letture, citazioni e profilo di chi la usa; quelli degli altri si guardano soltanto. Unica eccezione: chi invita crea il profilo `utenti/<id>.json` di una persona nuova, e può togliere quello di chi non è mai entrato. Non modifica mai un profilo esistente.
- **Una libreria la vedono solo gli amici** (piano 6c), e chi amministra il circolo, che è amico di tutti: chi entra lo legge prima. Degli altri si vedono solo il nome e l'emblema. L'app nasconde, non cifra: nei testi mai "privata", "segreta" o "protetta".
- **L'utente conferma sempre** i dati estratti prima del salvataggio.
- **L'app funziona offline**; la sincronizzazione avviene quando c'è rete.

## Due repository distinte

| Repository                          | Visibilità  | Contenuto                            |
| ----------------------------------- | ----------- | ------------------------------------ |
| `goodlibrary-app` (questa cartella) | pubblica    | solo codice                          |
| `goodlibrary`                       | **privata** | solo dati: libri, letture, citazioni, copertine |

GitHub Pages gratuito richiede che il codice sia pubblico, quindi qui **non devono mai entrare**:

- token, password, file `.env`;
- foto di libri e testi OCR completi (stanno in `samples/`, esclusa da git). Vale anche per le pagine delle citazioni: nei test, nel README e nei commit solo pagine inventate;
- dati di lettura reali, nomi o recensioni degli amici.

Prima di ogni commit guarda `git status` e `git diff --staged`. Nei test usa colophon e libri inventati.

## Stack

- Vite, React, TypeScript in modalità `strict`
- `vite-plugin-pwa` per installazione e offline
- Dexie (IndexedDB) per l'archivio locale, Zod per validare i dati
- PaddleOCR.js con il modello `v5-latin` (PP-OCRv5_mobile_det + latin_PP-OCRv5_mobile_rec), scelto nel piano 1. `v6-tiny` è la riserva: solo in `#/prova-ocr`, mai scaricata in anticipo, fino alla prova su iPhone. Il motore si cambia con la sola riga `modelloOcr` in `src/config.ts`
- Vitest per i test unitari, Playwright (Chromium e WebKit) per quelli nel browser
- Biome per lint e formattazione

Prima di aggiungere una dipendenza chiediti se bastano 30 righe di codice. Licenze ammesse: MIT, Apache-2.0, BSD, ISC; per i caratteri anche OFL-1.1.

## Struttura

```
library/
  CLAUDE.md
  Plans/               piani, da plan0.md a plan8.md
  samples/             foto di prova (esclusa da git)
  public/ocr/          motore e modelli OCR serviti dal nostro sito
  public/licenze/      licenze di ciò che il sito ridistribuisce
  public/aspetto.js    sceglie aspetto e tinta prima del primo disegno; blocca la pagina, tenerlo minimo
  scripts/             banco di prova e strumenti da riga di comando; `copia/` fa le copie di sicurezza dei dati; `pagine/` cerca in SBN i numeri di pagina: `sbn.mjs` (protocollo Z39.50), `regole.mjs` (quale numero proporre); `fluidita/` misura con il processore rallentato: `fluidita.ts` i movimenti con 500 libri, `circolo.ts` il primo ingresso in un circolo di 30 persone e 3.300 libri e poi le pagine; `schermate/` rifà le immagini del README: `libri.ts` (libreria inventata), `copertine.ts` (copertine disegnate), `foto.ts` (pagine da far leggere all'app), `schermate.ts` (quali schermate)
  docs/schermate/      le immagini del README, fatte solo da `npm run schermate`
  src/
    dominio/           tipi, schemi Zod, normalizzazione. Codice puro. `stesso.ts`: di chi è un libro e da dove viene. `confronta.ts`: se due libri salvati sono la stessa edizione, un'altra o libri diversi. `unisci.ts`: due doppioni in uno. `parole.ts`: parole simili. `cerca.ts`: ricerca scritta, con un errore di battitura. `filtri.ts`: filtri oltre allo stato. `traAmici.ts`: «Chi ce l'ha?». `ritrova.ts`: se un libro appena fotografato c'è già, dal testo o dall'`impronta.ts` della copertina. `amicizie.ts`: chi è amico di chi. `anno.ts` e `mosaico.ts`: «Il tuo anno in libri», quali libri e quando proporlo, e dove va ogni copertina. `numeriPagina.ts`: il file dei numeri di pagina, e quando un numero non si può scrivere. `generi.ts`: l'elenco comune dei generi, in che ordine proporli, e quando uno scritto a mano c'è già. `emblemi.ts`: simboli, colori e motivi del profilo, e quali opere si sono lette. `obiettivo.ts`: quanti libri si vogliono leggere in un anno, come si scrive e come si fonde. `citazioni.ts`: ordine, elenco e ricerca delle citazioni, e come si scrive una pagina. `personale.ts`: i cinque libri in cima alla propria pagina e l'ex libris. `stagioni.ts`: quale effetto c'è in un giorno dell'anno. `goodreads.ts`: dal file di Goodreads alle sue righe. `importa.ts`: quali di quei libri ho già, che cosa si scrive, quali date si possono completare
    ocr/               adattatori OCR e preparazione delle immagini. `spiana.ts` raddrizza una pagina curva e `confini.ts` ne trova i lati, se si vede anche quella accanto (codice puro); `pagina.ts` lo fa in un worker
    estrazione/        da righe OCR a campi candidati, e in `citazione.ts` al testo di una citazione. Codice puro
    archivio/          Dexie; `identita.ts` dice chi usa il dispositivo, `visibili.ts` è l'unico filtro su ciò che è di altri, `copia.ts` esporta e ripristina, `svuotamento.ts` ricorda chi ha cancellato tutto
    sync/              client GitHub e fusione; `gruppi.ts` (molti file con una richiesta sola), `invito.ts` (codice dei link), `chiave.ts` (rinnovo cifrato), `circolo.ts` (`circolo.json`), `allarme.ts` (molti miei libri stanno per sparire: ci si ferma e si chiede), `ramo.ts` (di quale ramo sono i dati, e il passaggio da `prova` a `main`)
    ui/                componenti e pagine. `movimento.ts`: quando non animare, copie di copertine, `quiete`; `passaggio.ts`: da una voce del menu all'altra; `premuto.ts`: la pagina resta ferma finché si preme un pulsante; `tinte.ts`: le tinte dei due aspetti
      amici/           «Anch'io», richieste di amicizia, frase su chi gestisce; attività in `dominio/amici.ts`
      aiuto/           l'Aiuto; `pulsanti.ts` elenca le scritte dell'app che cita
      anno/            «Il tuo anno in libri»: `disegna.ts` fa l'immagine, `immagine.ts` la tiene pronta, `InvitoAnno.tsx` la propone, `ricordo.ts` conserva scelte e risposte
      aggiungi/        libro dalle foto: `sessione.ts` (bozza e letture), `scheda.ts` (campi, codice puro), `modulo.tsx` (campi e barra comuni ai passi), `GiaPresente.tsx` (avviso «ce l'hai già»), `QuantePagine.tsx` (le pagine di un libro già salvato), `impronte.ts` (impronte conservate)
      citazioni/       `sessione.ts` (bozza, lettura e righe scelte), `FotoPagina.tsx` (la pagina da toccare), `BordiPagina.tsx` (i suoi lati da trascinare), `Citazioni.tsx` (elenchi, correzione, eliminazione); la pagina è `pagine/AggiungiCitazione.tsx`
      copertina/       editor degli angoli, anteprima; `gesto.ts` (dito lento, movimento fine); `elabora.ts` va dalla foto alla copertina da salvare; `proponi.ts` cerca i bordi e il verso
      diario/          ciò che Diario e Statistiche hanno in comune; i conti stanno in `dominio/diario.ts`. `Schede.tsx`: Letture, Statistiche e Citazioni, in cima alle tre pagine. `Obiettivo.tsx` è l'obiettivo dell'anno, solo in Statistiche
      doppioni/        unione di due doppioni; `unioni.ts` tiene in memoria quelle ancora annullabili
      emblemi/         il medaglione accanto ai nomi: `Medaglione.tsx` lo disegna, `SceltaEmblema.tsx` lo fa scegliere dalla propria pagina, `EmblemaAmico.tsx` dice l'opera al tocco
      generi/          i pulsanti dei generi: `SceltaGeneri.tsx` li mostra, `GeneriLibro.tsx` li salva da soli dopo un salvataggio, `NuovoGenere.tsx` è la finestra per scriverne uno
      importa/         «Importa da Goodreads»: `Gruppi.tsx` gli elenchi dell'anteprima, `AnnullaImportazione.tsx` l'esito, anche in Impostazioni, `ricordo.ts` l'ultima importazione; la pagina è `pagine/Importa.tsx`
      inviti/          link, codice QR, chiave del circolo; `codice.ts` toglie l'invito dall'indirizzo
      installa/        «Installa l'app»: `ComeInstallare.tsx` il pulsante o i passi, `Installa.tsx` in Impostazioni, `Promemoria.tsx` in Libreria, `ricordo.ts` ciò che si è già detto; browser e proposta di Chrome in `inviti/dispositivo.ts`
      latua/           «La tua libreria» in Impostazioni: copia, ripristino, cancellazione di tutto
      libreria/        Vetrina, Scaffale, copertine e colori dei dorsi. `Cornice.tsx`: la copertina del libro scelto in Scaffale, che si posa mentre quella di prima svanisce; `crescita.ts`: la copertina che cresce nella scheda, in Vetrina
      libro/           scheda di un libro: `LibroAmico.tsx` se è di un altro (sola lettura), per i miei i moduli di dati, lettura, copertina, cancellazione
      personale/       la pagina di una persona: `Personale.tsx` ciò che vedono gli amici, `LaMiaScheda.tsx` la propria scheda in cima agli Amici, `LaTuaPagina.tsx` i pulsanti che vede solo chi la possiede, `SceltaNome.tsx` il proprio nome, `ExLibris.tsx` i tre disegni, `scritte.ts` dove va il testo (codice puro), `immagine.ts` il file per la stampa
      stagioni/        neve, petali, lucciole e foglie dietro alcune pagine: `Stagione.tsx` dice quali, `moto.ts` forme e traiettorie (codice puro), `effetti.ts` li fa passare, `Fascia.tsx` li mostra anche sopra al fondo del libro scelto, `scelta.ts` l'interruttore di questo dispositivo e chi non li vuole
      stile/           caratteri, variabili CSS dei due aspetti, regole comuni; `deco.css` e i disegni in `deco/` sono solo dello Scaffale
```

`dominio/` ed `estrazione/` non importano nulla da React, dal DOM o dalla rete: devono girare anche in Node.

## Convenzioni

- Interfaccia, commenti, commit e documentazione in italiano.
- Nomi di dominio in italiano senza accenti (`libro`, `lettura`, `annoEdizione`); termini tecnici in inglese.
- Niente `any`. I dati che arrivano da rete, OCR o IndexedDB passano da Zod.
- Date come stringhe ISO: `2026-12-28`, oppure `2026-12` o `2026` se il giorno non è noto.
- Test scritti insieme al codice, soprattutto per `estrazione/` e `sync/`.
- Aspetto: vale `Plans/stile.md`. Nei componenti niente colori scritti a mano, solo le variabili di `ui/stile/variabili.css`.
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
npm run schermate    rifà le immagini del README in docs/schermate/: da lanciare quando la grafica cambia, poi guardarle
npm run fluidita     misura la fluidità dei movimenti: con altri programmi pesanti aperti i numeri peggiorano;
                     `-- circolo` solo il circolo grande, circa 40 secondi, e con `LIBRI=300` davanti un termine di paragone
npm run copia        copia completa dei dati in ~/GoodLibrary-copie; `-- --va-bene` se una «da controllare» è giusta
npm run copia:prova  apre l'ultima copia e dice che cosa contiene, solo in numeri
npm run copia:installa / copia:togli   copia automatica settimanale sul Mac: solo con l'ok dell'utente
npm run pagine       cerca in SBN le pagine dei miei libri con ISBN che non le hanno, dall'ultima copia, e scrive
                     `samples/pagine/da-caricare.json` per Impostazioni → «Carica i numeri di pagina»;
                     `-- --riprova` richiede anche gli ISBN che SBN non conosceva
npm run ocr:motori   mette motore e modelli OCR in public/ocr/ (esclusa da git)
npm run ocr:bench    banco di prova OCR, es. `npm run ocr:bench -- paddle/v5-latin/1600/zone0.4`
                     precisione dei campi estratti: `npm run ocr:bench -- --campi sviluppo`
                     solo un gruppo di libri: `--gruppo sviluppo`
                     bordi trovati nelle foto con gli angoli segnati a mano: `npm run ocr:bench -- --bordi`, anche con `--browser webkit`
                     doppioni trovati e falsi allarmi: `npm run ocr:bench -- --doppioni`; `--rifai` se cambia la ricerca dei bordi
```

## Git

- Commit piccoli, con messaggi come `estrazione: riconosce le ristampe`.
- I commit locali sono liberi. **Chiedi prima di fare push**: un push su `main` pubblica il sito.
- Mai `--force` e mai riscrivere la cronologia.
- **Il ramo `main` di `goodlibrary` contiene i dati veri: durante sviluppo e test non si tocca mai.** Per le prove c'è `test`, con soli dati inventati e senza parentela con `main`: `npm run dev` lo usa da solo. I due rami non si uniscono mai.
- Il nome `prova` non si riusa: era il ramo dei dati veri fino al 30/12/2026, e una versione vecchia dell'app lo cerca ancora. Trovandoci altri dati crederebbe cancellati i suoi libri.

## Trappole note

- Pages non riscrive gli URL: usa il routing con hash (`#/libri/...`) e `base: '/goodlibrary-app/'`.
- Pages non permette di impostare header HTTP: niente `SharedArrayBuffer`, quindi WASM a thread singolo. La CSP va in un tag `<meta>`.
- PaddleOCR.js di default scarica motore e modelli da terzi: ogni percorso va indicato e servito da `public/ocr/`. Importa OpenCV anche nella pagina, dove la CSP lo blocca: gli alias in `vite.config.ts` lo sostituiscono, quello vero sta nel worker.
- Le righe lunghe che si incurvano verso la rilegatura sfuggono all'OCR (vedi le note del piano 1): il testo di un colophon può mancare di una riga intera.
- Safari può cancellare i dati dei siti non usati per 7 giorni; le app aggiunte alla schermata Home hanno un conteggio proprio e un archivio separato da Safari. Su iPhone: prima si installa, poi si inserisce il token.
- Le foto dell'iPhone possono essere HEIC, ruotate via EXIF e molto grandi: normalizzale sempre prima dell'OCR.
- `api.github.com` può rispondere dalla cache del browser: usa `cache: 'no-store'`.
- I modelli OCR si scaricano prima dalla Release `modelli-ocr-1`, poi dall'origine, e si controlla sempre l'impronta in `scripts/ocr/modelli.json`. Cambiando un modello serve una Release nuova con un altro nome, mai modificare quella. La licenza sta in `public/licenze/modelli-ocr.txt`, che va anche tra i file della Release.
- In `pubblica.yml` ogni azione è fissata a un commit, con la versione nel commento: aggiornandola si cambiano insieme. `datiVeri.test.ts` controlla anche i permessi.
- `scripts/copia/copia.mjs` gira anche da launchd, in una copia fuori dalla Scrivania: resta un file solo, senza dipendenze, e se cambia va rifatto `npm run copia:installa`. Non stampa mai titoli o nomi. Cancella solo dentro `automatiche/`.
- Le copie contengono i dati di tutti: mai in questa cartella, mai nei test. `RIPRISTINO.md`, come `RINNOVO.md`, non entra in git.
- Non pubblicare altri siti Pages nell'organizzazione: avrebbero lo stesso indirizzo di base, e potrebbero leggere l'archivio dell'app, token compreso.
- Il ramo dei dati veri lo usa solo la compilazione di `pubblica.yml`, che imposta `DATI_VERI`: ogni altra usa `test`. Non impostarla mai altrove. Prima di pubblicare `scripts/controllaRamo.mjs` si ferma se il ramo compilato non è `main`. Nei test e2e un altro ramo si prova con `sito.usaRamo(...)`, che cambia i file mentre li serve.
- Il ramo di un dispositivo si controlla solo con `verificaRamo` (`sync/ramo.ts`), prima di toccare l'archivio e prima di ogni commit. Il passaggio automatico da `prova` a `main` resta almeno fino alla 1.0: qualcuno può riaprire l'app dopo settimane. Chi aggiunge un modo di scrivere nella repository deve passare di lì.
- GitHub risponde `404`, non `403`, se il token non vede una repository privata.
- Zod usa `new Function`, vietato dalla CSP: importa `z` da `dominio/zod.ts`, che lo disattiva, mai da `'zod'`.
- Dexie tiene aperta una transazione tra un `await` e l'altro solo se la funzione passata è dichiarata `async`. Il deposito in memoria non mostra questo errore: ciò che tocca IndexedDB va provato anche in `e2e/`.
- WebKit scrive un blocco EXIF nei JPEG prodotti dal canvas: passa sempre da `senzaMetadati`, anche per le foto finte dei test.
- Playwright, in WebKit, non intercetta con `route` le richieste di una pagina con un service worker attivo: finirebbero al vero GitHub. Nei test di sincronizzazione i service worker sono bloccati.
- Dentro una transazione dell'archivio non si può usare `crypto.subtle`, che è asincrono: gli SHA di git si calcolano con `dominio/sha.ts`.
- La prima lettura OCR usa la foto originale, non il JPEG ridotto della bozza: leggere quello peggiora un po' i campi estratti.
- Le scritture nella tabella `bozze` non avvisano le altre schede e non ridisegnano la pagina: la bozza si legge solo attraverso `ui/aggiungi/sessione.ts`.
- Ci sono due sessioni: `sessione` per un libro nuovo e `completamento` per uno già salvato. I componenti di `ui/aggiungi/` usano `useSessioneAttuale()`, mai `sessione` direttamente.
- Le soglie di `dominio/ritrova.ts` e i pesi di `dominio/impronta.ts` sono misurati: chi li cambia rifà `--doppioni`. Cambiando la forma dell'impronta deve cambiare la sua lunghezza, così quelle conservate si scartano.
- L'immagine da sola non fa scattare l'avviso se titolo e autore si leggono bene e sono di un altro libro: le collane hanno la stessa grafica.
- Ciò che una persona scrive si cerca solo con `cerca` di `dominio/cerca.ts` (`cercaVoci` in Libreria). Tollera un errore solo se non trova nulla di esatto, e lo dice con `simili`: la pagina deve dirlo. I testi si preparano entrando nella casella, non alla prima lettera.
- I test di velocità hanno il limite moltiplicato per `VITE_LENTEZZA`, che vale 5 in `pubblica.yml` e 1 altrove, e un timeout di 30 secondi, che `vite.config.ts` dà a tutti i test unitari.
- Per sapere se due libri salvati sono lo stesso si usa solo `cercaUguali` o `confronta` di `dominio/confronta.ts`. `ritrova.ts` è per le foto. `ristampa`, `annoStampa` ed `edizione` non contano mai.
- Unendo due doppioni resta il più vecchio (`inOrdine`), che tiene in `uniti` gli id assorbiti: non toglierli, servono alle copie degli amici e a `#segueUnioni` in `sync/locale.ts`, che sposta le letture aggiunte altrove. `libroId` di una lettura cambia solo così.
- Prima di scrivere ciò che arriva da GitHub si chiama `locale.sorveglia`, in `ricevi` di `sync/sincronizza.ts`: se `SOGLIA` (3) o più dei miei libri sparirebbero, o la cronologia è riscritta, lancia `cancellazioni` senza toccare nulla. Chi aggiunge un modo di ricevere deve passare di lì. Il segno `svuotata` non evita la domanda: chi ha la chiave può scriverlo.
- Nei test un `Dispositivo` davanti alla domanda lancia un errore, a meno che si imposti `risponde`.
- Dopo «Non sono stato io» si riparte da soli solo se non manca più nulla. `rimetti` rimanda i byte delle copertine, non lo SHA: dopo una cronologia riscritta GitHub può averle eliminate.
- Una copertina che arriva da fuori passa da `copertinaRicevuta` di `dominio/jpeg.ts`, che ha i limiti; `senzaMetadati` non ne ha. Abbassare un limite, o quelli in `schemi.ts`, renderebbe illeggibile ciò che c'è già: prima si prova su una copia dei dati.
- Cancellare tutta la propria libreria è `archivio.cancellaLibreria`, non tante `cancellaLibro`: lascia un segno in `svuotata`, nel profilo, che annullando si toglie. Un altro dispositivo che lo riceve tiene sospesi (riga `svuotamento` di `meta`) i libri con modifiche non inviate: si vedono, ma non partono finché non si decide in `#/conflitti`. Cancellando un libro solo, invece, una lettura aggiunta altrove lo fa ancora tornare.
- Dalla copia `.zip` non si riprende mai il profilo, se c'è già: riporterebbe le amicizie di allora. Fanno eccezione `cinque` ed `exlibris`, e solo se nel profilo mancano.
- Importando da Goodreads un libro è già mio se lo dice `confronta`, o se ISBN e autore sono gli stessi; con lo stesso autore e una parola importante in comune si chiede. Queste due regole stanno solo in `dominio/importa.ts`: dentro `confronta` farebbero unire libri diversi. Chi le tocca rifà `node samples/goodreads/misura.mjs <cartella dei dati>` sull'ultima copia, in sola lettura: nessun libro che c'è già tra i nuovi.
- Il file vero di Goodreads sta in `samples/goodreads/` e non si importa mai durante lo sviluppo. Nei test si usa `dominio/goodreadsFinto.ts`.
- `importata` in una lettura non ha un valore predefinito: dice solo che senza una data non è una notizia per gli amici. Le note private di Goodreads si contano e basta: il testo non esce da `leggiGoodreads`.
- Si importa solo con `archivio.importa`, che scrive tutto insieme e si ferma se intanto è arrivato un mio libro che l'anteprima non conosceva (`visti`). `annullaImportazione` lascia ogni libro toccato dopo.
- Il confronto di un'importazione va a pezzi (`dividiAPassi`): tutto insieme, con 2.000 libri, bloccherebbe un telefono per secondi.
- La scelta del .csv non ha `accept`: su Android il tipo cambia secondo l'app che l'ha scaricato, e il file può restare grigio.
- «Non sono doppioni» è `distintoDa` nel libro, e basta che lo dica uno dei due.
- Due edizioni diverse sono due libri: `archivio.copiaLibro` rifiuta solo la stessa edizione.
- `daCompletare` di un amico esce da `visibili` sempre falso. `ristampa` e `annoStampa` non si copiano mai da un altro libro.
- Un link ad «Aggiungi» è sempre `ui/ApriAggiungi.tsx`: sul telefono apre la fotocamera nello stesso tocco. La casella sta in `App`, fuori dalle pagine, perché quella che sparisce perde la foto. Se c'è un libro a metà lo dice `sessione.guarda()`, chiamata all'avvio: dopo un'attesa il telefono non aprirebbe più la fotocamera. Nei test, prima di toccarlo, `waitForEvent('filechooser')`.
- In Aggiungi la pagina cambia da sola mentre si leggono le foto, e un pulsante che si sposta sotto il dito perde il tocco. Per questo ciò che si mostra passa da `useFermoMentreSiPreme` (`ui/premuto.ts`), e un componente non legge `sessione.leggiStato()` per decidere che cosa disegnare: riceve `stato`. Ciò che si disegna dopo, come `CopertinaPronta`, tiene il suo posto da subito.
- Dove mettere un libro si chiede una volta sola, dopo il salvataggio, in `ui/aggiungi/DoveLoMetto.tsx`: mai prima, e mai con una risposta già scelta. La scrive `sessione.colloca`.
- «Quante pagine ha?» (`ui/aggiungi/QuantePagine.tsx`) si salva quando si è finito di scrivere (fuoco perso, pagina cambiata, app nascosta), mai a ogni cifra: un invio già in corso manderebbe un pezzo di numero. Il fuoco da solo non basta: un iPhone può non toglierlo toccando un pulsante. L'id del libro si passa sempre a `sessione.scriviPagine`. Nella schermata finale nulla si deve spostare: il campo si nasconde lasciando il posto, e l'errore copre la nota, quindi deve restare più corto. L'etichetta sta a sinistra della casella, e a destra c'è il posto per un'icona, «Fotografa il numero».
- I generi si scelgono solo con `SceltaGeneri`, che riceve `dati` dalla pagina: leggendoli da sé comparirebbe dopo, spostando ciò che segue. L'ordine si decide una volta, quando compare. Un genere scelto cambia solo colore, mai larghezza. Dopo il salvataggio si scrive con `sessione.cambiaGeneri`, che dice quali mettere e togliere e lascia gli altri.
- Un genere personalizzato non sta in nessun elenco: esiste finché un mio libro lo usa. Non contiene virgole, perché nella scheda i generi viaggiano come testo. I nomi di `GENERI` si confrontano con `stessoGenere`, mai con `===`.
- La schermata finale di Aggiungi a 360×640 in Scaffale ha 3 px liberi sopra la barra: chi aggiunge qualcosa rifà `e2e/generi.spec.ts` e `quantePagine.spec.ts`.
- Dopo un completamento è `PaginaLibro`, non `Completa`, a chiamare `completamento.prosegui()`: prima guarda se deve chiedere le pagine.
- Dopo il salvataggio `PrendiFoto` non deve chiamare `sessione.inizia()` al tocco: la pagina cambierebbe e la foto andrebbe persa. L'ora del tocco si passa ad `aggiungiFoto`.
- I test e2e di Aggiungi usano il motore finto di `e2e/libroInventato.ts`. Prima di un `page.evaluate` che cerca un elemento, aspettalo: `evaluate` non attende che la pagina sia disegnata.
- Oltre 20 file JSON (`SOGLIA_GRUPPI`) si chiedono a gruppi di 100 con GraphQL (`sync/gruppi.ts`, `GitHub.testi`): una richiesta per file, con 30 persone, supererebbe le 5.000 all'ora che la chiave del circolo ha per tutti. GraphQL ha un limite a parte; un gruppo costa un punto e circa un secondo (misurato il 02/01/2027). Un gruppo per volta: GitHub limita anche il lavoro al minuto.
- Un testo arrivato con GraphQL vale solo se il suo SHA, ricalcolato, è quello chiesto: GitHub taglia i testi a 512.000 caratteri e sostituisce quelli non validi senza dire nulla. Gli altri si riscaricano con `blob`, e se GraphQL non va si fa così per tutti, ma lasciando agli altri `RISERVA` (1.000) richieste. Se invece è il limite di GraphQL a essere finito ci si ferma, senza ripiegare.
- Ogni gruppo si scrive appena arriva, in una transazione sola (`locale.riceviInsieme`); `stato` si scrive solo alla fine, in `concludiRicezione`. Così una ricezione a metà riprende da dov'era, e un file non arrivato non sembra mai cancellato.
- `pausa` in `StatoServizio` c'è solo per chi non ha ancora finito di entrare e ha trovato le richieste finite: la mostrano `ui/InArrivo.tsx` e l'indicatore. Gli altri vedono l'errore `limite` di sempre.
- Mentre si scarica, `useDati` aspetta prima di rileggere e il servizio non riconta le modifiche: chi scrive deve aspettare chi legge, e con 3.300 libri l'ingresso durava 41 secondi invece di 8, con il processore 4 volte più lento.
- I circoli grandi dei test li fa `sync/circoloInventato.ts`; `finto.limiti` mette un limite alle richieste e `finto.ritocca` rovina i testi di GraphQL.
- I test di sincronizzazione usano `sync/githubFinto.ts`. Per cercare più a fondo: `VITE_DAL=1000 VITE_SEMI=2000 npx vitest run casuale`.
- La CSP vieta gli script in linea e i font `data:`: per questo l'aspetto si legge in `public/aspetto.js` e Vite non incorpora i `.woff2`.
- La soglia tra telefono e computer (900 px, `56.25em`) è scritta sia nel CSS sia in `useLargo()`: vanno cambiate insieme.
- Per cambiare una copertina usa `archivio.cambiaCopertina` con `conCopertina`: scrive insieme immagine, `copertinaDa` e `modificatoIl`.
- Per cambiarne molte insieme c'è `archivio.cambiaCopertine`. `giaDritta(libro)` dice se una copertina è già ritagliata sui bordi.
- Un testo che si salva da solo deve chiamare `servizio.staScrivendo()` quando si apre e la funzione che restituisce quando si chiude: altrimenti ogni pausa fa un commit.
- Il voto è un gruppo di radio trasparenti sopra le stelle (`ui/Voto.tsx`): nei test si sceglie con `getByRole('radio', { name: '4,5 su 5' }).check()`.
- `recensitoIl` lo scrivono solo `creaLettura` e `modificaLettura`, e nella fusione segue la recensione: non è mai un conflitto.
- `VistaLibreria` mostra anche i libri di un amico (`diAltri`): lì non c'è `azioni`, e nulla si può modificare.
- Nell'interfaccia «mio» è `eMio(libro, io)`, con `io` da `useSync()`. `login` dice solo se si è collegati: chi si scollega resta padrone dei suoi libri. Un libro senza `creatoDa` è stato aggiunto qui prima di collegarsi: prende il nome alla prima sincronizzazione.
- La proprietà la controllano `Archivio` (`ErroreNonTuo`) e, all'invio, `sync/locale.ts`: chi aggiunge un modo di scrivere deve passare di lì. Ciò che è di altri e non può partire si conserva e si conta in `soloQui`.
- Si entra in due modi (`tramite` in `StatoServizio`): con il proprio token, e chi si è lo dice GitHub, o con un invito, e lo dice l'invito. L'account di servizio non è mai una persona.
- Con un invito il token è la **chiave del circolo**, uguale per tutti. Sta solo in `meta` (righe `accesso` e `chiave-circolo`): mai in stato, errori, log, esportazioni, indirizzi. Nella repository va solo cifrata, dentro `circolo.json`, e solo per i rinnovi: dopo una rimozione mai.
- Annullare un invito (`servizio.annullaInvito`) non cambia la chiave: il link già mandato vale ancora. Per questo l'id finisce in `annullati` di `circolo.json` e non si riassegna.
- Il codice di un invito vive in memoria (`ui/inviti/codice.ts`): `ascoltaInviti()` va chiamato in `main.tsx` prima di disegnare la pagina.
- Gli errori di `sync/` per chi è entrato con un invito passano da `testoErrore(motivo, 'invito')`, senza parole tecniche. Nei test e2e l'espressione `TECNICHE` di `inviti.spec.ts` le cerca.
- Il browser non può leggere la scadenza del token dalle risposte di GitHub: si chiede a chi incolla la chiave.
- La scadenza del proprio token sta nella riga `accesso` di `meta`: se il campo manca non la si è mai chiesta, e l'app la chiede in ogni pagina finché non si risponde; `null` vuol dire che non scade o non si sa. Il token si cambia con `servizio.cambiaToken`, che accetta solo la stessa persona.
- Nei test `GitHubFinto.invita({ login }, segno)` dà token diversi alla stessa persona: serve per provare i rinnovi.
- L'interfaccia legge libri, letture, profili e copertine solo da `visibili` (`useVisibili()` in `ui/visibili.ts`), mai da `archivio`: lo impediscono i tipi in `ui/dati.ts` e `ui/soloVisibili.test.ts`.
- `amicizie` nel profilo non ha un valore predefinito: se manca, il profilo è di prima del piano 6c, e tra due profili di prima si è amici. Metterci un default cambierebbe chi vede chi.
- Un'amicizia si cambia solo con `archivio.decidiAmicizia`, che scrive nel proprio profilo. I contatori `volta` e `chiuse` distinguono un «sì» vecchio da uno nuovo: mai ore, mai azzerarli.
- Di chi non ha un profilo leggibile non si vede nulla: nei test ogni persona con dei libri deve averne uno. `profiliDiPrima('anna', 'bea')` li crea già amici.
- Chi amministra è `gestisce` in `circolo.json`, scritto dalla sua app. Una versione vecchia che riscrive il file lo perde, e la nuova lo rimette al giro dopo.
- La pagina di un libro che non si può vedere è identica a quella di un libro inesistente, titolo e barra compresi: ogni differenza direbbe che il libro c'è.
- Il codice di un invito ha un formato con versione: la 2 porta il nome di chi gestisce, la 1 si legge ancora.
- «Anch'io» è `archivio.copiaLibro`: la copia tiene in `copiaDi` l'id del primo libro, anche se non esiste più. La copertina non si scarica né si rispedisce: si riusa lo SHA che GitHub ha già.
- Una lettura sta solo su un libro della stessa persona, e i conflitti nascono solo tra dispositivi della stessa persona.
- `apriLibreria` nei test e2e mette sempre un'amica, Bea: per provare chi è solo passa `amici: {}`. Con `diBea` su un libro mio, Bea ne ha una copia sua: il suo id è `idCopia(id, 'bea')`.
- Un `Archivio` nuovo nei test non sa chi lo usa, e rifiuta i libri che hanno un nome: scrivi prima `accesso` in `meta`.
- La lista dei desideri non è uno stato: nei file è `da-leggere` con `desiderato: true`, perché una versione di prima scarterebbe uno stato che non conosce. Mai aggiungere un valore a `STATI`. Si legge con `destinazioneDi` e si scrive con `conDestinazione`, mai a mano: su un libro letto il segno può restare, e non conta.
- Chi un libro lo desidera soltanto non ce l'ha: chi dice «ce l'ha» passa da `desideratiDi` di `ui/visibili.ts`, o usa `posseduti` di un `Amico` e non `libri`. Lo stesso libro fotografato si sposta con `archivio.prendiDesiderato`.
- Dove l'app installata ha un archivio suo (`SEPARATI` in `inviti/dispositivo.ts`, con le fonti) si parla dell'invito e delle modifiche non inviate prima dei passi. Safari sul Mac è tra questi: copia nell'app solo i cookie.
- La proposta di Chrome (`beforeinstallprompt`) può arrivare 30 secondi dopo l'apertura, o mai: ogni pagina deve reggere anche senza. Vale una volta sola. `installata` in `meta` (`installazione`) dice che l'app c'è anche se la si guarda dal browser; la toglie una proposta nuova.
- Nei test e2e chi entra con un invito da un computer o da Android trova «Continua senza installare» prima della Libreria. `apriLibreria` dà il promemoria per chiuso, a meno di `promemoria: true`.
- Ogni avviso che può comparire in Libreria chiama `useAvviso` di `ui/avvisi.ts`, prima di decidere se disegnarsi: l'invito a «Il tuo anno in libri» compare solo se non ce n'è nessun altro. `undefined` vuol dire «non lo so ancora», e l'invito aspetta.
- `apriLibreria` nei test e2e spegne l'invito dell'anno: tra il 15 dicembre e il 15 gennaio cambierebbe l'esito dei test. Per provarlo `invitoAnno: true` e `page.clock.setFixedTime`.
- L'immagine dell'anno prende colori e caratteri dalle variabili CSS dell'aspetto attivo. Il file è pronto prima del tocco: tra il tocco su «Condividi» e `navigator.share` non ci deve essere nessun `await`, o l'iPhone rifiuta. Non ci entrano mai nomi di persone, recensioni o dati degli amici.
- In `disponiMosaico` nessuna copertina supera la sua misura vera; una molto piccola ha un posto più grande, e `disegna.ts` la mette al centro sul suo colore. Cambiando i pesi di `giudica` si riguardano le immagini, non solo i test: esempi in `samples/anno/`.
- Le copertine per l'immagine dell'anno le raccoglie `ui/anno/raccolta.ts`: prima quelle che sono qui, poi scarica le altre, e solo alla fine si disegna. L'elenco nella pagina usa le stesse, per non scaricarle due volte. `servizio.cercaCopertina` dice se una che manca non esiste o se conviene riprovare; `servizio.copertina` no.
- Scelte e risposte dell'anno in libri stanno in `meta` (`anno-in-libri`), per persona: non si sincronizzano.
- L'ordine delle letture di un libro lo decide `dallaPiuRecente` in `dominio/libreria.ts`, non l'id.
- La ricerca dei bordi (`dominio/bordi.ts`) va usata sulle foto, non sulle copertine già ritagliate: lì può scambiare le cornici stampate per il bordo. Soglie e pesi sono misurati sulle 32 foto di `samples/angoli-veri.json` e sulle loro varianti (specchiate, girate, scure, sfocate, con grana): chi li cambia rifà `--bordi` nei due browser e `--doppioni`. Nessuna proposta sbagliata deve risultare `affidabile`.
- Se `affidabile` è falso l'app deve dirlo: `Ritocco.dubbi`, con la scritta `BORDI_DUBBI`, dovunque si propone una copertina. Sistemando gli angoli a mano il dubbio sparisce.
- In «Cambia immagine» e «Raddrizza» i bordi si propongono con `proponi` di `ui/copertina/proponi.ts`, che mette in piedi i libri coricati leggendo il testo. In Aggiungi al verso pensa già la lettura della foto. Il motore OCR è uno solo per tutta l'app, `lettore` di `ui/dati.ts`.
- Mentre si trascina un angolo in `EditorCopertina` non si aggiorna lo stato: `useMostra` sposta a mano maniglia, contorno e lente, una volta per fotogramma. Misure solo all'inizio, anteprima solo al rilascio: con il processore rallentato 4 volte si passa da 34 a 17 ms per fotogramma.
- Un angolo spostato a mano resta dove lo si lascia: niente aggancio automatico al bordo, per scelta dell'utente.
- I numeri di pagina si cercano solo dal Mac: SBN risponde in Z39.50, che un browser non può usare. Una richiesta al secondo, e parte solo l'ISBN. `sbn.json` conserva ciò che si è trovato, `verificati.json` i numeri letti sul libro vero, che valgono di più. Open Library trovava un libro su cinque, spesso con un altro numero: non si usa.
- `scripts/pagine/` legge la copia e non scrive mai nei dati. Il formato del file è sia lì sia in `dominio/numeriPagina.ts`: `pagine.test.mjs` controlla che l'app lo accetti.
- «Pagine» è l'ultima pagina numerata in cifre arabe: le romane non contano.
- Molti numeri insieme si scrivono con `archivio.riempiPagine`, che salta i libri con un altro `modificatoIl`. `annullaPagine` rimette anche la data di prima, così lo stesso file si può ricaricare.
- `emblema` nel profilo per lo schema è un valore qualsiasi: uno sconosciuto non deve rendere illeggibile il profilo, che nasconderebbe la libreria di quella persona. Si legge solo con `emblemaDi` e si scrive con `archivio.cambiaEmblema`. Dagli elenchi di `dominio/emblemi.ts` non si toglie e non si rinomina nulla.
- `obiettivi` nel profilo, come `emblema`, per lo schema è un valore qualsiasi: `{ "2027": 24 }`. Si legge con `obiettivoDi` e si scrive con `archivio.cambiaObiettivo`. Lo vede solo chi l'ha scritto: agli altri lo toglie `visibili.tutto`, anche a chi gestisce. Si fonde anno per anno; per lo stesso anno resta quello di chi arriva per ultimo, senza domande.
- Le Statistiche si aprono sempre sull'anno in corso, anche vuoto (`anniDaGuardare`): nei test e2e che le guardano serve `page.clock.setFixedTime`, o a gennaio cambiano esito. Il numero dell'obiettivo è lo stesso di «Libri letti»: non si conta mai a parte. Per quale anno si può fissare lo dice solo `annoDaFissare`: dal 15 dicembre è il prossimo.
- `cinque` ed `exlibris` nel profilo, come `emblema`, per lo schema sono valori qualsiasi. Si leggono solo con `cinqueDi` ed `exlibrisDi`, e si scrivono con `archivio.scegliCinque` e `cambiaExLibris`. `cinqueDi` cerca i libri quando si legge, anche tra gli `uniti`: cancellando o unendo un libro il profilo non si tocca. `visibili.tutto` li toglie a chi non è un amico, e l'ex libris a tutti finché `mostra` è falso.
- Un ex libris si disegna una volta sola, nell'SVG. `immagine.ts` ne copia gli attributi e riscrive i testi sul canvas, perché un SVG usato come immagine non vede i caratteri della pagina: niente stile nel CSS, e un gruppo può spostare i testi solo con `translate(0 y)`.
- «Condividi» e «Scarica» di un'immagine sono `Comandi` di `ui/Condividi.tsx`, che vuole il file già pronto.
- Una scelta fatta di tanti tocchi chiama `servizio.staScegliendo()`: finché non si chiama la funzione che restituisce non parte nulla. `staScrivendo` invece manda lo stesso dopo una pausa lunga.
- Le iniziali del medaglione le scrive il CSS (`data-iniziali`): come testo finirebbero in ciò che si copia, e nei test in `toHaveText`.
- Safari non dà il fuoco ai pulsanti con un clic: nei test e2e sul ritorno del fuoco apri con `press('Enter')`.
- Una tinta è `data-colore` sulla pagina, da non confondere con `data-tinta`, che è dei medaglioni. Il suo `--fondo` è scritto sia in `variabili.css` sia in `public/aspetto.js`, per la barra del browser: `contrasto.test.ts` controlla che siano uguali. Un `.svg` usato come sfondo non legge le variabili: può contenere solo l'oro.
- Gli effetti di stagione stanno in fondo a `body`, con lo stesso `z-index: -1` delle squame dello Scaffale: conta l'ordine nella pagina. Forme, quantità e velocità le ha scelte l'utente: non si ritoccano. I loro movimenti non finiscono mai e hanno `id` `DI_FONDO`, che `quiete` salta: chi guarda `document.getAnimations()` deve fare lo stesso.
- `Stagione` sta in `App`, così l'effetto continua tra le pagine che ce l'hanno, e parte quando sotto il titolo c'è qualcosa (`CONTENUTO` in `effetti.ts`): una pagina nuova va aggiunta a `PAGINE` e deve avere dei libri o stare in `.pagina`.
- Il libro scelto in Scaffale tiene il suo fondo, o si vedrebbero i dorsi che gli scorrono sotto. Gli effetti ci passano con dei gemelli dei pezzi, dentro a `Fascia`: stesso `startTime`, `position: fixed` e ritaglio con `clip-path`. Un `transform` o un `filter` su un elemento che la contiene li sposterebbe.
- Nei test gli effetti di stagione sono spenti, perché `e2e/sito.ts` aggiunge una riga ad `aspetto.js`: si chiedono con `effetti: true` in `apriLibreria` o con `sito.conEffetti()`, e con la data fissata.
- I movimenti usano `animate`, solo su `transform` e `opacity`, e chiedono prima a `fermo()`. Niente `startViewTransition` per pagine ed elenchi: blocca i tocchi e ferma `requestAnimationFrame`, che serve agli elenchi.
- In `Cornice.tsx` le copertine sono strati, e a muoversi è lo strato: la cornice, che è il `::before` del contenitore, resta ferma. Uno strato con `data-attende` c'è ma non si vede ancora.
- Il segno della voce attiva del menu è il suo `::after`, in tutte e quattro le varianti: `spostaSegno` muove quello.
- Un lavoro di fondo che blocca la pagina aspetta `quiete()`: il calcolo di un'impronta, su un telefono lento, dura un quinto di secondo.
- Nei test e2e, prima di `page.reload()` dopo una scelta, si aspetta che sia nell'archivio: la pagina la mostra prima.
- Le decorazioni dello Scaffale stanno tutte in `ui/stile/deco.css`, che si carica per ultimo, e ogni regola comincia con `[data-aspetto="scaffale"]`: la Vetrina non deve cambiare. `e2e/deco.spec.ts` controlla che non si leggano e non si tocchino.
- In Scaffale i pulsanti sono targhe, tranne quelli elencati nel `:not()` di `deco.css`: un pulsante nuovo che è un'icona, un link o una copertina va aggiunto lì.
- Il titolo di un libro vuole la classe `titolo-libro`, o `diLibro` in `Testata`: senza, in Scaffale finisce in Josefin Sans.
- Josefin Sans non è tra i file che il service worker scarica per tutti: la mette da parte `ui/stile/josefin.ts` quando si usa lo Scaffale.
- I colori dei dorsi stanno solo in locale (tabella `meta`) e si ricalcolano quando cambia `modificatoIl` del libro: chi cambia una copertina deve aggiornarlo.
- Anche le impronte delle copertine stanno solo in `meta` e seguono `modificatoIl`. Le righe elencate in `SILENZIOSE` (`depositoOsservato.ts`) non fanno ridisegnare la pagina.
- `#/prova-libreria` mostra 2.000 libri inventati, solo in memoria: serve a provare la fluidità senza toccare l'archivio. Come `#/prova-sync` e `#/prova-emblemi` non esiste nel sito pubblicato (`__PAGINE_DI_PROVA__`): chi aggiunge una pagina di prova la mette in `SOLO_IN_SVILUPPO` di `ui/rotte.ts`.
- Le strade che l'Aiuto descrive a parole («In Amici tocca…») le percorre `e2e/percorsi.spec.ts`: spostando qualcosa si corregge anche lì.
- Nell'Aiuto il grassetto è solo per le scritte dell'app, prese da `ui/aiuto/pulsanti.ts`. Cambiando il nome di un pulsante citato, `aiuto.test.tsx` fallisce: si corregge lì e si rilegge la risposta. Niente parole tecniche, nemmeno per chi gestisce.
- I test in WebKit si presentano come un iPhone: con dei libri, in Impostazioni c'è anche l'avviso «GoodLibrary non è sulla schermata Home». In Libreria `apriLibreria` lo dà per letto, a meno di `avvisoLetto: false`: spingerebbe in basso i libri.
- Griglia e mensole disegnano solo ciò che è vicino allo schermo: nei test e2e che contano i libri serve uno schermo alto.
- `test.use({ serviceWorkers: 'block' })` fa scrivere all'app "Service worker non registrato": nei test non è un errore.
- In `scripts/schermate/` titoli, autori, editori e persone sono inventati e cercati uno per uno in SBN e nei dati veri: chi ne aggiunge rifà la ricerca. Le copertine usano i caratteri di macOS, quindi le immagini si rifanno su un Mac. Il README dice solo cose verificate: se cambia una funzione o una misura, si corregge anche lì.
- Una citazione è un file, `citazioni/<persona>/<id>.json`, e non fa mai nascere un conflitto: campi diversi si fondono, sullo stesso vale l'ultima correzione, e l'eliminazione vince sempre. Una nuova fa tornare un libro cancellato altrove, come una lettura. Sta solo su un libro della stessa persona, lo segue quando si unisce, e «Anch'io» non la copia. Il messaggio del commit non ne dice mai il testo.
- Per le citazioni l'allarme delle cancellazioni ha una soglia sua, `SOGLIA_CITAZIONI` in `sync/allarme.ts`: un libro solo può perderne molte.
- La tabella `citazioni` è nella versione 2 di `depositoDexie.ts`. Una versione vecchia dell'app riapre l'archivio e non la perde: lo prova `e2e/archivio.spec.ts`. Aggiungendo una tabella serve una versione nuova, mai cambiare una già pubblicata.
- La pagina di una citazione si legge solo dopo averla spianata: senza, quasi metà del testo è sbagliata. Al motore si dà il PNG, non il JPEG che si mostra. Soglie e pesi di `ocr/spiana.ts` e `estrazione/citazione.ts` sono misurati sulle foto di `samples/citazioni/foto`: chi li cambia rifà la misura con `vera.mjs` e `composte.mjs`, che stanno lì. Le foto di `samples/citazioni/verifica` servono solo a misurare.
- L'altra pagina si toglie prima di misurare le curve, o le sue righe piegano anche queste. Il motore legge un ritaglio, largo un multiplo di 32 perché non lo stiri, e si mostra la foto intera: `Taglio.tratto` riporta le righe da uno all'altra.
- Una riga che può contenere parole dell'altra pagina è `sospetta`, e si segnala intera. Chi tocca `confini.ts` o `sospette` rifà, in `samples/citazioni/`, `vera.mjs` con l'ultimo argomento a 0, 0.04 e 0.08 (il taglio spostato apposta) e poi `sospette.mjs`: le righe «mute» devono essere zero.
- Il verso di una foto si sceglie da quanto le zone vicine sono d'accordo, a parità di misura (`accordo`): la sola forza coricava le foto larghe.
- La foto di partenza di una citazione sta in `bozze` finché non si salva: serve a leggere l'altra pagina, o con altri bordi.
- L'app non corregge mai una parola di una citazione: segnala le righe con confidenza bassa (`dubbi`), e se una pagina o una scelta non è leggibile non mostra il testo.
- Quando una foto è «poco leggibile» lo dice `fotoPocoLeggibile` di `estrazione/citazione.ts`. Conta solo la confidenza: i nomi stranieri si segnalano anche quando sono letti bene. Chi cambia la soglia rifà `samples/citazioni/soglia-conf.mjs`: zero falsi allarmi nelle pagine buone.
- Annullare la lettura di una pagina spegne il worker (`interrompi` in `ocr/lettore.ts`, `ferma` in `ocr/paddle.ts`, che passa da un campo fuori dai tipi della libreria: lo controlla `paddle.test.ts`). Chromium lo toglie comunque fino a 2 secondi dopo.
- Un tocco sulla foto può arrivare mentre la foto cambia da curva a spianata: a `sessione.tocca` si passa sempre l'immagine che si vede.
- I tempi di lettura delle citazioni stanno in `meta` (`tempi-citazioni`), senza testo né libro.
- Dopo «Annulla» una citazione resta nell'elenco di `useTolte` finché non torna dall'archivio: sparendo per un attimo porterebbe via il fuoco.
- La pagina di romanzo dei test è `e2e/paginaInventata.ts`; con il motore finto si passa `righe: LETTE`, perché spianata non ha più il segno da riconoscere.
- Safari ignora `min-height` sui `<select>` finché li disegna lui: serve `appearance: none`, già messo per `.modulo select`.
