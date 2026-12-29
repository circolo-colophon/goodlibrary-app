# Piano 6b - Librerie separate e inviti senza account GitHub

Stato: in corso
Dipende da: 4, 6 (Parti A, B e C, anche se restano i giorni d'uso)

## Obiettivo

Due cose:

1. **Ogni persona ha la sua libreria.** Solo lei la modifica; tutti gli invitati possono guardarla. Come su Goodreads.
2. **Si entra con un link.** Chi riceve un invito entra nell'app **senza account, password o token, e senza sapere che esiste GitHub**. Chi invita scrive un nome e manda un link.

Nessun servizio nuovo: solo GitHub, come adesso.

Il lavoro è diviso in due parti. **Alla fine di ogni parte fermarsi, chiedere l'ok per il push e aspettare il parere dell'utente.**

## Parte A - Librerie separate

Oggi la Libreria mostra i libri di tutti e chiunque può correggere la scheda di un libro. Deve cambiare così:

| | Oggi | Dopo |
|---|---|---|
| Libreria, Diario, Statistiche | libri di tutti nella Libreria | solo i miei |
| Scheda e copertina di un libro | modificabili da tutti | solo da chi lo possiede |
| "Anch'io" | aggiunge la mia lettura allo stesso libro | ne crea una copia mia |
| Cancellare un libro | bloccato se lo ha letto un altro | sempre possibile, tocca solo me |

### Dati
- [x] Un libro appartiene a chi c'è in `creatoDa`, che non cambia mai. Nessuna migrazione: finora esiste un solo utente. Verificarlo sul ramo `prova` prima di procedere e, se non è così, fermarsi.
- [x] Nuovo campo facoltativo `copiaDi`: l'`id` del primo libro da cui deriva. Copiando una copia si conserva quello originale. Se il libro d'origine non esiste più, la copia continua a funzionare da sola.
- [x] Una lettura si riferisce sempre a un libro della stessa persona.
- [x] L'app modifica e cancella solo libri e copertine propri, oltre alle proprie letture e al proprio utente. La regola va applicata nell'archivio e nella sincronizzazione, non solo nascondendo i pulsanti.

### Interfaccia
- [x] Libreria, filtri, conteggi, Diario, Statistiche, "Raddrizza le copertine", esportazione: solo i miei libri.
- [x] La libreria di un amico: stessa vista, con i suoi stati, voti e recensioni, in sola lettura. Nella scheda di un suo libro nessun pulsante di modifica, solo **Anch'io**.
- [x] **Anch'io** copia dati e copertina nella mia libreria e chiede a che punto sono. Non copia letture, voto, recensione, etichette. Da lì in poi le due copie sono indipendenti.
- [x] Se il libro è già tra i miei, al posto di "Anch'io" c'è "Ce l'hai già", che porta alla mia scheda.
- [x] "In comune" e "chi altro ce l'ha": stessa origine tramite `copiaDi`, oppure stesso titolo e autore normalizzati. Il confronto completo arriva con il piano 7.
- [x] Nella mia scheda, le recensioni degli amici sullo stesso libro, trovate con la stessa regola.
- [x] Rivedere i testi che dicono "libreria di tutti" o "in comune", compresi cancellazione, "Che cosa vedono gli amici" e `CLAUDE.md`.
- [x] Controllare se `copie` ("Ne ho una copia") ha ancora senso: ora indica solo se possiedo il libro di carta. Proporre all'utente se tenerlo.

### Criteri di accettazione della Parte A
- [x] Test con tre utenti inventati: ognuno vede solo i propri libri in Libreria e tutti quelli degli altri nelle loro pagine.
- [x] Test: modificare, ricoprire o cancellare un mio libro non cambia un solo byte di quelli degli altri, e viceversa.
- [x] Test: il tentativo di scrivere un libro altrui è rifiutato dall'archivio e dalla sincronizzazione.
- [x] Test: una copia sopravvive alla cancellazione dell'originale, copertina compresa.
- [x] I libri dell'utente sul ramo `prova` restano tutti, con letture e copertine.

## Parte B - Inviti con un link

### Come funziona

- Un **account di servizio** GitHub (machine account), di proprietà dell'utente, possiede un solo token limitato a `goodlibrary`: la **chiave del circolo**.
- L'app di chi amministra registra il nome della persona e crea un **invito**: un link che contiene la chiave e l'identità, dopo il `#`.
- L'app di chi apre il link conserva chiave e identità, e da lì in poi funziona come oggi.

La chiave è la stessa per tutti. Per un gruppo di 3-5 amici fidati è un compromesso voluto, con due conseguenze **da dire chiaramente a chi invita**:
- a tenere separate le librerie è l'app, non GitHub: chi ha il link vede tutto e, con competenze tecniche, potrebbe modificare anche i dati altrui. Va mandato in privato, come una chiave di casa. La cronologia di git permette di recuperare;
- togliere l'accesso a una persona significa cambiare chiave per tutti.

### Prima di iniziare la Parte B (utente)

- [x] Creare a mano l'account di servizio (GitHub ne ammette uno gratuito oltre a quello personale), con un'email diversa. Non automatizzarne la creazione: è vietato.
- [x] Invitarlo nell'organizzazione come **Member**, con accesso **Write** al solo `goodlibrary`.

La chiave si crea **dopo**, quando la schermata per incollarla è online.

### Identità separata dal token
- [x] Oggi l'identità viene da `GET /user`. `servizio.collega` accetta anche `{ token, id, nome }`: con un invito vale l'identità dell'invito, non quella dell'account di servizio.
- [x] L'account di servizio non può essere usato come identità: se qualcuno incolla la chiave da sola, spiegare che serve un invito.
- [x] Il collegamento con il proprio token resta disponibile, sotto "Ho un account GitHub". Chi lo usa già non deve rifare nulla e conserva le sue letture.
- [x] I commit fatti con un invito portano come `author` il nome della persona e un'email fittizia `<id>@goodlibrary.invalid`.

### Invitare
- [x] In Amici, **Invita una persona**: solo il nome. L'app ricava un `id` valido e libero (`marco`, `marco-2`), crea subito `utenti/<id>.json` e prepara il link. È l'unica eccezione alla regola di scrivere solo i propri file: si può creare un utente nuovo, mai modificarne uno esistente.
- [x] La prima volta chiede la chiave del circolo, con le istruzioni per crearla. La verifica (repository privata, lettura, scrittura) e la conserva **solo su quel dispositivo**, fuori da esportazioni, log ed errori, come il token attuale.
- [x] Pulsanti **Condividi** (menu del telefono) e **Copia**, con un messaggio già scritto in parole semplici.
- [x] Elenco degli invitati, con **Manda di nuovo il link**.

### Entrare
- [x] Formato: `#/invito/<codice>`, dove il codice è un testo base64url con versione, chiave, id e nome. Validato con Zod. La parte dopo `#` non arriva a nessun server.
- [x] Appena letto, il codice sparisce dalla barra degli indirizzi e dalla cronologia (`history.replaceState`).
- [x] Pagina di benvenuto: "Ciao Marco", in tre righe cosa fa l'app e un solo pulsante per entrare. **Nessuna parola tecnica**: niente GitHub, token, repository, sincronizzazione.
- [x] **iPhone**: l'app installata ha un archivio separato da Safari. Se il link si apre in Safari, la pagina guida in ordine: copia il codice → aggiungi alla schermata Home → apri l'app → incolla. L'app installata, se non è collegata, si apre su "Incolla il tuo invito" e accetta sia il codice sia il link intero.
- [x] **Android**: installazione proposta dopo l'ingresso. Se il link si apre dentro WhatsApp o un altro browser interno, spiegare come passare a Chrome.
- [x] Link non valido, incompleto o con chiave scaduta: una frase che dice di chiederne uno nuovo a chi ha invitato.
- [x] Se il dispositivo è già collegato con un'altra identità: chiedere prima di cambiare, e mai perdere modifiche non inviate.
- [x] **Aggiungi un altro dispositivo**, in Impostazioni: mostra il proprio invito, anche come codice QR generato in locale.

### Rinnovo automatico della chiave
Le chiavi scadono (per le organizzazioni il limite predefinito è 366 giorni).

- [x] Leggere la scadenza dalla risposta di GitHub (`github-authentication-token-expiration`), se il browser la rende leggibile; altrimenti chiederla quando si incolla la chiave.
- [x] Avviso solo a chi amministra, 30 giorni prima.
- [x] Chi amministra incolla la chiave nuova. L'app la scrive in `goodlibrary` **cifrata** con una chiave derivata da quella vecchia (HKDF e AES-GCM di WebCrypto), mai in chiaro.
- [x] Le app degli amici la trovano alla prima sincronizzazione, la decifrano, la provano e la sostituiscono. Nessun nuovo link.
- [x] La vecchia chiave si elimina solo dopo che tutti sono passati alla nuova: mostrare chi manca. Chi non apre l'app in tempo riceve un nuovo link.

### Togliere l'accesso
- [x] **Rimuovi dal circolo**: spiega che serve una chiave nuova, guida nei passi e genera i link per tutti gli altri. In questo caso **non** usare il rinnovo automatico: chi viene rimosso potrebbe leggerlo.
- [x] Le letture della persona restano, come "non più nel circolo".

### Pulizia
- [x] Rimuovere dalla pagina Amici le istruzioni per invitare tramite GitHub.
- [x] Aggiornare `CLAUDE.md` (identità, chiave, eccezione su `utenti/`) e il piano 8, dove le istruzioni per gli amici sul token non servono più.

### Criteri di accettazione della Parte B

- [x] Test e2e: chi amministra invita, un secondo dispositivo apre il link, parte da una **libreria vuota**, aggiunge un libro e scrive una recensione; tutto risulta nella sua libreria e sotto il suo nome.
- [x] Test e2e dell'ingresso con codice incollato, come su iPhone, in WebKit.
- [x] Test: la chiave non compare in URL dopo l'ingresso, cronologia, log, errori, esportazioni.
- [x] Test: codici manomessi, troncati o con `id` malevoli rifiutati.
- [x] Test del rinnovo: due dispositivi passano alla chiave nuova da soli; un terzo, offline troppo a lungo, riceve il messaggio giusto.
- [x] Il file del rinnovo, letto a mano nella repository, non contiene la chiave in chiaro.
- [x] Chi è collegato con il proprio token continua a funzionare senza fare nulla.
- [ ] Utente: **una persona che non conosce GitHub** entra da sola con il solo link e aggiunge un libro. Annotare dove si è fermata.
- [ ] Se possibile la persona ha un iPhone: vale anche come prova rimasta aperta nel piano 5.

## Fuori ambito

Password, email, chiavi diverse per persona, ruoli, libri o recensioni nascosti agli altri.

## Note di chiusura

### Parte A - Librerie separate (29 dicembre 2026)

Approvata dall'utente il 29 dicembre 2026, dopo la pubblicazione.

La versione precedente di questo piano non era mai stata iniziata: nulla da recuperare o da togliere.

**Verifiche**

- Ramo `prova` prima di cominciare: un solo utente, 10 libri tutti suoi, 2 letture, 8 copertine.
- L'app nuova, su una copia locale di quei dati, in Chromium e WebKit: 10 libri, 2 letture e 8 copertine, nessun file da inviare e nessuno cambiato. Lo stesso partendo da un archivio scritto dalla versione pubblicata, senza `copiaDi`.
- Sequenze casuali su quattro dispositivi di tre persone (2.500 semi): nessun commit ha mai toccato un file di un'altra persona, nemmeno per un momento.

**Scelte**

- Un libro senza `creatoDa` è stato aggiunto prima di collegarsi: è di chi usa il dispositivo, e prende il suo nome alla prima sincronizzazione. Se arriva così da GitHub viene segnalato e scartato.
- Chi si scollega resta padrone dei libri su quel dispositivo e può continuare a modificarli.
- Se nell'archivio restano modifiche a cose di un'altra persona (telefono prestato, copia importata) non partono e non si perdono: Impostazioni dice quante sono.
- La copia riusa l'immagine che GitHub ha già: non la scarica e non la rispedisce. Per questo sopravvive alla cancellazione dell'originale anche offline.
- "Anch'io" si annulla, come prima. Annullare toglie la copia.
- Importando la copia di sicurezza di un'altra persona i suoi libri vengono scartati, con il motivo.
- Il completamento dei nomi in Aggiungi usa anche autori ed editori dei libri degli amici: suggerisce soltanto.
- I conflitti restano possibili solo tra due dispositivi della stessa persona.

- Tolta la casella "Ne ho una copia", su decisione dell'utente. Il campo `copie` resta nello schema e nei dati già scritti, ma l'app non lo mostra e non lo compila più. Cancellando un proprio libro il suo id sparisce anche da lì, come prima.
- Nella barra di navigazione il libro di un amico accende "Amici", il proprio "Libreria".

**Problemi aperti**

- Durante l'aggiornamento un dispositivo con la versione vecchia non conosce la regola nuova. Finché l'utente è uno solo non ha conseguenze.

### Parte B

Realizzata il 29 dicembre 2026 con il solo GitHub simulato: nessuna chiave vera è mai stata usata, e il ramo `prova` non è stato toccato. Restano le due prove dell'utente con una persona reale.

**Verifiche**

- Test unitari: codici troncati in ogni punto, con ogni carattere cambiato, con id e nomi malevoli; rinnovo, rimozione e riammissione tra più dispositivi; due inviti contemporanei con lo stesso nome.
- Test nel browser, Chromium e WebKit (`e2e/inviti.spec.ts`): invito completo, ingresso da iPhone con il codice incollato, Android e browser interni, cambio di persona, codice QR (riletto con `jsqr`), rinnovo e rimozione dalle schermate.
- La chiave è stata cercata in indirizzo, cronologia, pagina, console, `localStorage`, stato dell'app, errori, esportazioni, file e richieste: sta solo nell'archivio del dispositivo e nell'intestazione delle richieste.

**Scelte**

- La scadenza non si può leggere: GitHub non espone `github-authentication-token-expiration` al browser. L'app la chiede, proponendo un anno; se un giorno fosse leggibile, vale quella.
- `circolo.json`, alla radice di `goodlibrary`, contiene il login dell'account di servizio, un'impronta della chiave, i rinnovi cifrati e chi è uscito. Le versioni vecchie dell'app lo ignorano.
- Per sapere chi manca dopo un rinnovo, ogni dispositivo entrato con un invito scrive nel proprio profilo (`dispositivi`) l'impronta della chiave che usa. Dall'impronta non si ricava la chiave.
- Rimuovendo una persona i rinnovi precedenti si cancellano dal file. Restano nella cronologia, ma portano solo a chiavi ormai eliminate.
- La gestione degli inviti sta in Amici → Invita una persona, non in Impostazioni. La vede chi è collegato con un proprio token o ha la chiave sul dispositivo.
- Su un secondo dispositivo di chi amministra si può incollare un link d'invito al posto della chiave.
- Il campo della chiave rifiuta il token di una persona del circolo: finirebbe in tutti i link.
- Cambiando persona su un dispositivo con modifiche non inviate, "Entra" resta spento finché non si inviano o se ne salva una copia.
- Dove il testo diceva "sincronizzazione" ora dice "aggiornamento", per tutti.
- Dipendenze nuove: `uqr` (MIT) per disegnare il QR, `jsqr` (Apache-2.0) solo nei test.

**Aggiunte dopo la pubblicazione, chieste dall'utente**

- Se il nome c'è già, prima di creare un secondo invito l'app lo dice e propone "Manda di nuovo il link". Guarda anche gli inviti fatti da un altro dispositivo, e chi è uscito. Per un omonimo vero si conferma "È un'altra persona".
- **Annulla l'invito**, per chi non è mai entrato: toglie il profilo senza cambiare la chiave, e spiega che un link già mandato resta valido. È un'estensione dell'eccezione su `utenti/`. Se la persona entra proprio in quel momento l'annullamento si ferma.
- L'id di un invito annullato non si riassegna (`annullati` in `circolo.json`): altrimenti chi ha il vecchio link entrerebbe al posto di un'altra persona. Un nuovo invito a "Marco" diventa quindi `marco-2`; il nome mostrato resta "Marco".
- Chi usa un proprio token e non ha ancora nulla in libreria risulta "mai entrato". Annullandolo per errore il profilo si ricrea da solo alla sua prossima sincronizzazione.

**Problemi aperti**

- Il file scaricato con "Salva una copia" non si può ancora reimportare da una schermata. Le modifiche restano comunque anche nell'archivio del dispositivo, e ripartono se quella persona rientra.
- I browser interni delle app si riconoscono da come si presentano: uno sconosciuto può sfuggire, e allora si vede la pagina di benvenuto normale.
- Condividi, installazione e guida per iPhone sono provati solo in simulazione: vanno guardati sul telefono.
