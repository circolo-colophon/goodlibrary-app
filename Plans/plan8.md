# Piano 8 - Messa in sicurezza e versione 1.0

Stato: in corso (Parti A, B, C e D completate)
Dipende da: 7 (Parti A, B e C pubblicate). I piani 5, 6, 6b, 6c e 7 restano `in corso` solo per prove con telefoni e persone vere: **non aspettarle**, sono raccolte tutte nella Parte E di questo piano.

Sostituisce la prima versione, scritta prima di inviti, amicizie e copie di sicurezza.

## Obiettivo

1. I dati di tutti sopravvivono a un errore, a un telefono rotto e a una chiave finita in mani sbagliate.
2. L'app si può ancora pubblicare tra due anni, senza dipendere da server di altri.
3. Un amico che non sa nulla di GitHub trova nell'app le risposte che gli servono.
4. Versione 1.0.

Cinque parti. **Alla fine di ognuna fermarsi, dire che cosa cambia e chiedere l'ok per il push.**

## Decisioni già prese

Deciso con l'utente il 30/12/2026:

- **I dati veri stanno su `main`.** Il sito pubblicato usa solo quello.
- **Per le prove c'è un ramo a parte, con soli dati inventati.** Si chiama `test` e non `prova`: un telefono con la versione vecchia dell'app cerca ancora `prova`, e trovandoci dati inventati crederebbe che i suoi libri siano stati cancellati. Il nome `prova` non si riusa più.

## Regole che valgono ovunque

- In questa repository, che è pubblica, mai: nomi di persone, titoli reali, chiavi, inviti, nome dell'account di servizio. Vale anche per piani, note e messaggi dei commit.
- Nella repository dei dati non si scrive nulla durante il lavoro, tranne i passi della Parte A segnati con **ok dell'utente**. Le prove di ripristino si fanno in locale.
- Tutto gratuito e senza servizi nuovi.

## Parte A - Da `prova` a `main`

In `prova` ci sono già le librerie vere di più persone, quindi non si riparte da zero: `main` riceve gli stessi commit, con tutta la cronologia. Nessuno deve ricollegarsi, riscaricare tutto o perdere le modifiche non ancora inviate.

Oggi cambiare solo `ramoDati` fermerebbe tutti: `sincronizza.ts` lancia `altro-ramo` se il ramo annotato è diverso. La protezione è giusta e resta, tranne nel caso descritto qui sotto.

### 1. Preparare l'app, senza cambiare ramo
- [x] Se un dispositivo ha annotato `prova` e l'app usa `main`, continua da dove era **solo se `main` contiene il suo ultimo commit** (`github.contiene`). Archivio, modifiche da inviare, conflitti e invii in sospeso restano com'erano: cambia solo il nome del ramo. In ogni altro caso si ferma con `altro-ramo`, come oggi, senza toccare nulla.
- [x] Controllare ogni altro punto che scrive nella repository (inviti, chiave del circolo, amicizie): nessuno deve scrivere prima di questa verifica.
- [x] Il messaggio di `ramo-mancante` dice anche di aggiornare l'app, e che i libri e le modifiche sono al sicuro sul dispositivo.
- [x] In sviluppo (`npm run dev`) e nelle compilazioni di prova il ramo è `test`; il sito usa quello scelto in `config.ts`. Se `test` non esiste, l'app lo dice e lavora in locale. Un test controlla che nessuna compilazione diversa da quella del sito possa usare i dati veri.
- [x] Test, con il GitHub finto, in Chromium e WebKit:
  - dispositivo in pari: passa a `main` senza riscaricare né inviare nulla;
  - dispositivo con libri, letture, copertine e cancellazioni non inviati: partono tutti verso `main`, una volta sola;
  - dispositivo indietro di molti commit;
  - invio interrotto a metà subito prima del passaggio;
  - `main` con il solo README, o con una cronologia diversa: si ferma, e i libri restano;
  - versione vecchia con `prova` che non esiste più: si ferma, i libri restano, e dopo l'aggiornamento parte tutto;
  - persona nuova che entra con un invito dopo il passaggio.
- [x] Ok dell'utente e **primo push**, con `ramoDati` ancora `prova`. Aspettare che la pubblicazione riesca.

### 2. Controlli prima del passaggio (sola lettura)
- [x] Copia completa della repository dei dati in `~/GoodLibrary-copie`, con tutti i rami (`git bundle`), verificata. Senza copia riuscita non si prosegue.
- [x] `main` contiene solo il README ed è un antenato di `prova`, quindi può raggiungerlo senza `--force`. Se non lo è, fermarsi e dirlo.
- [x] In `prova` non sono rimasti libri o persone inventati dalle prime prove. Se ce ne sono, dire all'utente quanti e fargli decidere dall'app: non cancellarli da qui.
- [x] Preparare il commit che porta `ramoDati` a `main`, con tutti i test superati, **senza inviarlo**.
- [x] Dire all'utente di aprire l'app sui suoi dispositivi e aspettare "Aggiornato".

### 3. Il passaggio (**ok dell'utente**, una volta sola per tutti i passi)
Dura pochi minuti. Intanto chi usa l'app continua in locale: vede un avviso e non perde nulla.

- [x] Portare `main` sull'ultimo commit di `prova`, senza `force`.
- [x] Verificare che i due rami siano identici. Se intanto `prova` è avanzato, ripetere il passo di prima.
- [x] Eliminare il ramo `prova`: i suoi commit sono tutti in `main`. Da qui le versioni vecchie si fermano invece di continuare a scrivere altrove.
- [x] **Secondo push**, con `ramoDati` su `main`, e seguire la pubblicazione.
- [x] _(non è servito: pubblicazione riuscita al primo tentativo)_ Se la pubblicazione non riesce e non si rimedia in fretta: ricreare `prova` dall'ultimo commit di `main`, così tutti continuano come prima, e dirlo. Si ritenta un altro giorno.
- [x] L'utente aggiorna l'app su un dispositivo, aggiunge una modifica e vede "Aggiornato". Controllare che il commit sia arrivato su `main`.
- [x] Dare all'utente un messaggio breve da mandare agli amici: aprire l'app, premere il pulsante per aggiornarla, aspettare "Aggiornato". Usare il nome vero del pulsante.

### 4. Dopo
- [x] Creare il ramo `test` con soli dati inventati e senza parentela con `main`. **Ok dell'utente.**
- [x] `CLAUDE.md`: `main` di `goodlibrary` contiene i dati veri e durante sviluppo e test non si tocca mai; per le prove c'è `test`; il nome `prova` non si riusa. Aggiornare la tabella dei piani e il commento in `src/config.ts`.
- [x] Il passaggio automatico da `prova` a `main` resta nel codice almeno fino alla 1.0: qualcuno può riaprire l'app dopo settimane.

## Parte B - Solidità e sicurezza

### Pubblicare senza dipendere da altri
Oggi ogni pubblicazione scarica i modelli di lettura dal server di chi li produce (`scripts/ocr/motori.mjs`). L'impronta è controllata, quindi non possono essere sostituiti di nascosto, ma se quel server sparisce **il sito non si può più aggiornare**.

- [x] Verificare che la licenza dei modelli permetta di ridistribuirli, e riportarla nella repository.
- [x] Conservarne una copia tra i file di una Release di `goodlibrary-app`. Lo script prova prima quella, poi l'origine. L'impronta si controlla sempre.
- [x] Provare la compilazione da zero con l'origine irraggiungibile.
- [x] Azioni di GitHub fissate a un commit preciso e con permessi minimi.

### Controllo di sicurezza
- [x] Rileggere il codice cercando: chiavi che finiscono in log, errori, indirizzi, esportazioni o stato visibile; HTML non sicuro; percorsi costruiti da dati non controllati; file ricevuti dalla repository o da uno .zip che non rispettano gli schemi, enormi o malformati.
- [x] `npm audit`: nessuna vulnerabilità alta o critica nelle dipendenze di produzione.
- [x] Sul **sito pubblicato**: CSP attiva, e nessuna richiesta verso domini diversi da `api.github.com` e dal nostro durante aggiunta, lettura delle foto e sincronizzazione.
- [x] Controllare **tutta la cronologia** di `goodlibrary-app`: nessuna foto, chiave o dato personale. Se si trova qualcosa, fermarsi e dirlo, senza riscrivere la cronologia.
- [x] Scrivere nelle note, in parole semplici, che cosa può fare chi mette le mani su un link d'invito, compreso cancellare il ramo o riscriverne la cronologia, e come si rimedia. È il motivo della Parte C.

### Correzioni chieste dopo il controllo
- [x] Se una sincronizzazione sta per togliere molti dei miei libri, o la cronologia è stata riscritta, l'app si ferma prima di toccare l'archivio e chiede.
- [x] Limiti al peso delle copertine, alla lunghezza dei testi e a quanto occupa uno .zip aperto. Nessun libro o copia esistente rifiutato.

### Misure
- [x] Prima apertura, motore di lettura escluso: sotto i 300 kB compressi. Se è di più, dire di quanto e perché prima di intervenire. **Sono 404 kB: l'utente ha deciso che va bene così (30/12/2026).**
- [x] Il motore di lettura si scarica solo entrando in "Aggiungi", poi funziona senza rete.
- [x] Un test di velocità non deve bloccare la pubblicazione solo perché la macchina di GitHub è lenta: verificare che i limiti larghi valgano per tutti i test di quel tipo.

## Parte C - Copie di sicurezza

Lo .zip di Impostazioni contiene solo la propria libreria. La cronologia di GitHub protegge dagli errori, ma non da chi ha la chiave e la cancella. Serve una copia completa **fuori da GitHub**.

- [x] Comando `npm run copia`, che rende ripetibile la copia fatta a mano nella Parte A: salva sul computer l'intera repository dei dati, con tutti i rami e la cronologia, in un solo file con la data (`git bundle`), e ne verifica l'integrità. Usa l'accesso a GitHub già presente sul computer; nessuna chiave nel comando, nel file o nei messaggi.
- [x] Le copie stanno in `~/GoodLibrary-copie`, **fuori** da questa cartella. Se ne tengono 8 settimanali e una al mese. Una copia non riuscita, o con meno libri della precedente di oltre un quinto, non ne elimina nessuna e lo segnala.
- [x] Comando `npm run copia:prova`: apre l'ultima copia in una cartella temporanea e dice quanti libri, copertine, letture e persone contiene e di quando è, senza elencare titoli né nomi.
- [x] Precisazioni dell'utente: se quel giorno il Mac era spento, si recupera appena possibile; una notifica se una copia non riesce o se l'ultima ha più di 15 giorni; la cartella la legge solo il suo utente e non sta in iCloud; le copie già presenti non si cancellano mai da sole.
- [x] Copia automatica ogni settimana sul Mac dell'utente (`launchd`). **Chiedere l'ok prima di installarla.** Attenzione: un'attività automatica può non avere accesso alla Scrivania e non trova `node` e `gh` nei percorsi abituali. Va provata facendola partire davvero da `launchd`, non dal terminale. Dire anche come si toglie.
- [x] Prova di ripristino completa, in locale: da una copia a una repository vuota, con gli stessi file byte per byte. Poi l'app, con il GitHub finto, legge quei dati senza errori.
- [x] `RIPRISTINO.md`, solo nella cartella dell'utente e in `.gitignore` come `RINNOVO.md`: recuperare un libro cancellato; tornare a com'era tutto un certo giorno; ricostruire tutto da una copia se la repository è rovinata o sparita. Comandi pronti, ognuno con una riga che dice che cosa fa.
- [x] In `RINNOVO.md`, sostituire il comando per la copia con `npm run copia`.

## Parte D - Aiuto e pulizia

### Aiuto dentro l'app
Gli amici non vanno su GitHub: la guida sta nell'app e funziona senza rete.

- [x] Pagina **Aiuto**, raggiungibile da Impostazioni e dalla Libreria vuota. Breve, a domande:
  - Come aggiungo un libro in fretta? (sola copertina, "Salva e completa dopo", "Anch'io")
  - Come fotografo bene il colophon?
  - Chi vede i miei libri? (gli amici e chi gestisce il circolo; l'app nasconde, non cifra)
  - Come uso l'app anche su un altro dispositivo?
  - Come salvo una copia? Che cosa succede se cancello la mia libreria?
  - Ho cambiato o perso il telefono: che cosa faccio?
  - Che cosa vuol dire quello che leggo in alto? ("Aggiornato", "modifiche da inviare", "scelte da fare", "Controlla i tuoi libri", "Aggiornamento fermo", "Non riesco ad aggiornare")
  - Ho aperto il mio link d'invito: devo cancellarlo? (sì: chi lo ha entra al posto mio. Dopo essere entrati conviene cancellare il messaggio con il link, e toglierlo dalla cronologia del browser, dove resta anche se l'app lo leva dalla barra. Per un altro dispositivo se ne fa uno nuovo dall'app)
- [x] Le voci per chi gestisce il circolo compaiono solo a lui.
- [x] I nomi dei pulsanti citati nell'Aiuto sono controllati da un test: se un pulsante cambia nome, il test fallisce.
- [x] Se l'app gira in Safari su iPhone senza essere installata, avviso che i dati non ancora inviati potrebbero essere cancellati dopo un periodo senza usarla. Verificare prima che cosa dice oggi la documentazione di WebKit.
- [x] Rileggere le istruzioni per la chiave del circolo e per il token sulle pagine attuali di GitHub.

### Pulizia
- [x] "Pagina di prova della sincronizzazione" e le altre pagine di prova spariscono dal sito pubblicato e restano in sviluppo. `#/prova-ocr` si toglie solo dopo la prova su iPhone della Parte E.
- [x] "Raddrizza le copertine" in Impostazioni compare solo a chi ha copertine da raddrizzare.
- [x] Impostazioni, che è cresciuta molto: ordine per frequenza d'uso, tempi ed errori di lettura in fondo, informazioni tecniche in un blocco chiudibile. Leggibile a 390 px.
- [x] README: togliere "In costruzione".

## Parte E - Prove vere e 1.0

Sono le prove rimaste aperte nei piani 5, 6, 6b, 6c e 7, unite e ridotte. Mentre si aspettano non serve fare altro. Chiusa una prova, spuntare anche la casella nel piano d'origine e completarlo se non ha altro di aperto. Ciò che si decide di non provare va scritto, non spuntato.

### Utente, sul telefono
- [ ] Tempi in secondi per 3 libri con la sola copertina e 3 completi. Obiettivi: 40 e 90. Una prima misura del 30/12/2026: un libro completo in 94 secondi, di cui 37 di foto e 57 di controllo. **Riportare i numeri veri.**
- [ ] Angoli della copertina, ricerca e filtri usati per qualche giorno.
- [ ] `npm run copia:prova` dopo la prima copia automatica.

_Primi esiti, dal telefono dell'utente, 30/12/2026:_ gli angoli della copertina sono fluidi; la ricerca con un errore di battitura funziona anche su una parola incompleta; nel libro da 94 secondi i 57 di controllo sono serviti a rileggere tutti i campi. Restano da provare i filtri, l'uso per qualche giorno e gli altri tempi.

### Una persona con iPhone
- [ ] Entra con il solo link, installa l'app e aggiunge un libro. Annotare dove si ferma.
- [ ] La lettura di una foto richiede meno di 15 secondi e la pagina non si chiude da sola. Se è così, togliere `v6-tiny` e `#/prova-ocr`; se no, fermarsi e parlarne.
- [ ] In modalità aereo aggiunge un libro, chiude l'app e la riapre: il libro c'è, e parte quando torna la rete.

### Una persona nuova
- [ ] Non vede i libri degli altri, chiede un'amicizia e la ottiene. Può essere la stessa persona.

### Chiusura
- [ ] Una settimana di uso da parte di almeno due persone senza perdere dati.
- [ ] Versione 1.0.0, con una Release che dice in italiano che cosa fa l'app, senza nomi né titoli reali.

## Criteri di accettazione

- [x] I dati veri sono su `main` con tutta la cronologia di prima, e ogni libro, copertina, lettura e profilo che era in `prova` c'è, byte per byte.
- [ ] Nessuno ha dovuto ricollegarsi o ha perso modifiche.
- [x] Nessuna compilazione di sviluppo può scrivere tra i dati veri.
- [ ] Il sito si compila da zero con il server dei modelli irraggiungibile.
- [ ] Copia automatica partita da sola almeno una volta, e ripristino riuscito byte per byte.
- [ ] Una persona trova nell'Aiuto, senza chiedere, come salvare una copia e chi vede i suoi libri.
- [ ] Test unitari e nel browser superati in Chromium e WebKit.
- [ ] Nessuna carta di credito o servizio a pagamento in tutto il percorso, per nessuno.

## Idee per dopo la 1.0

Non realizzarle ora; ognuna richiede un piano a parte.

- Accorciare ancora il controllo dei dati, in base ai tempi raccolti.
- Importare una libreria dall'esportazione CSV di Goodreads.
- ~~Obiettivo di lettura annuale e riepilogo di fine anno.~~ Fatti prima della 1.0, su richiesta dell'utente: «Il tuo anno in libri», e l'obiettivo nelle Statistiche (31/12/2026).
- Prestiti tra amici.

## Note di chiusura

### Parte A

Preparazione dell'app (30/12/2026):

- La verifica del ramo è `verificaRamo` in `sync/ramo.ts`. Prima avveniva **dopo** il recupero di un invio interrotto, che poteva già cambiare l'archivio: ora viene prima di tutto. Vale solo da `prova` a `main`, mai per altri nomi, nemmeno se il commit c'è.
- Inviti, chiave del circolo, rimozioni e «chi gestisce» scrivevano senza guardare il ramo: ora passano dalla stessa verifica prima di ogni commit. Resta un'eccezione innocua: per sapere se una chiave può scrivere, l'app crea in GitHub un blob di prova con un testo fisso, che nessun ramo contiene. Succede anche prima della verifica, perché chi ha una chiave scaduta deve prima passare a quella nuova.
- I dati veri li usa solo la compilazione fatta da `pubblica.yml`, che imposta una variabile. Senza, vale `test`: così anche `npm run build` su un computer non può toccarli. Se la variabile mancasse per errore, il sito cercherebbe `test` e si fermerebbe senza perdere nulla.
- Chi ha usato `npm run dev` con dati di `prova` vedrà l'avviso `altro-ramo`: è voluto. Per ripartire si cancellano i dati di `localhost` nel browser.
- Test: 15 unitari in `sync/trasloco.test.ts`, compresa la rete che cade a ogni richiesta prima e dopo il passaggio, e 10 nel browser in `e2e/trasloco.spec.ts`. Tolta una per volta ogni protezione, almeno un test fallisce.

Controlli prima del passaggio (30/12/2026), in sola lettura:

- Primo push pubblicato, con il ramo ancora `prova`.
- Copia completa in `~/GoodLibrary-copie`, riaperta e confrontata: stessi rami e stessi file. `git fsck` senza errori.
- `main` ha solo il README e un commit; `prova` lo contiene ed è avanti di 46. Si può portare `main` in pari senza `force`.
- Passaggio simulato in locale su quei dati, per ogni persona: nessun file scartato, nulla da riscaricare o inviare, ogni file identico.
- In `prova` restano due libri di prova. Decide l'utente dall'app.
- Chiesto dall'utente: `pubblica.yml` si ferma prima di caricare i file se il ramo compilato non è `main` (`scripts/controllaRamo.mjs`). Provato con compilazioni vere: `main` passa; `prova`, e la variabile mancante, bloccano.

Il passaggio (30/12/2026): `main` portato sull'ultimo commit di `prova` senza `force`, rami identici, `prova` eliminato, sito pubblicato con `main`. I file su `main` sono identici byte per byte a quelli della copia, con tutta la cronologia. Come modifica di verifica l'utente ha cancellato i due libri di prova, dopo aver aggiornato un computer e un telefono Android: su `main` sono arrivati due commit con quelle sole cancellazioni, tutto il resto è identico.

Ramo `test`: un commit solo, senza genitori, con 2 persone, 5 libri e 5 letture inventati e nessuna copertina. Creato con le funzioni dell'app e riletto senza scarti. Non ha `circolo.json`: per provare gli inviti serve una chiave.

Ancora aperto: il criterio «Nessuno ha dovuto ricollegarsi» si potrà spuntare quando anche gli amici avranno aggiornato l'app.

### Parte B

**Licenza dei modelli.** Apache 2.0: si possono copiare, ridistribuire e usare gratis, anche modificati. Bisogna allegare il testo della licenza, lasciare le indicazioni di chi li ha fatti, dire se si modificano e non usare il marchio come se ci sostenessero. I nostri file sono identici a quelli pubblicati dagli autori con quella licenza (stessa impronta); quelli di `v5` la dichiarano anche al loro interno. Testo e indicazioni sono in `public/licenze/modelli-ocr.txt`, servito anche dal sito.

**Cronologia di `goodlibrary-app`.** Controllati tutti i 92 commit, messaggi compresi: nessuna chiave, invito o foto; nessun nome di amici, titolo o autore dei libri veri o dei campioni. Di personale c'è solo il nome di chi firma i commit, con l'indirizzo anonimo di GitHub.

**Sito pubblicato**, con il GitHub finto, in Chromium e WebKit: la CSP blocca richieste a terzi, immagini esterne, script in linea ed `eval`. Durante accesso, foto, lettura, salvataggio e invio le richieste vanno solo ad `api.github.com` e al nostro sito. Il motore si scarica solo leggendo la prima foto in Aggiungi; poi, senza rete, legge ancora.

**Dipendenze.** Nessuna vulnerabilità in ciò che arriva a chi usa l'app. Quattro moderate negli strumenti di compilazione, che leggono solo file nostri: il rimedio proposto è tornare a una versione vecchia, non conviene.

**Che cosa può fare chi mette le mani su un link d'invito.** Il link contiene la chiave del circolo, uguale per tutti. Chi ce l'ha, anche senza usare l'app, può:

- leggere tutto: libri, voti, recensioni e nomi di tutti, compreso ciò che l'app nasconde a chi non è amico;
- modificare o cancellare i libri di chiunque, e farlo sembrare opera di un altro;
- cancellare il ramo o riscriverne la cronologia. Se cancella il ramo, le app si fermano e i libri restano sui dispositivi. Se invece cancella i file, o riporta il ramo indietro, l'app di ciascuno si ferma e chiede prima di togliere i suoi libri (vedi sotto). Prima di questa correzione sparivano anche dai dispositivi.

Non può entrare nell'account di nessuno né toccare il sito o altre repository, se la chiave ha i soli permessi indicati nell'app.

Come si rimedia: chi gestisce elimina subito la chiave su GitHub, così nessuno entra più; rimette il ramo da una copia; crea una chiave nuova e manda link nuovi. È il motivo della Parte C.

**Altri punti trovati.** Il primo non si può correggere e va nell'Aiuto (Parte D), gli altri due sono corretti.

- Dopo aver aperto un invito il link resta nella cronologia di Chrome, oltre che nella chat. L'app lo toglie dalla barra, ma una pagina non può togliere altro.
- Chi ha la chiave può caricare una copertina di molti MB o un nome lunghissimo: l'app li accettava, e poteva rallentare o bloccarsi.
- Una copia .zip costruita apposta poteva occupare tutta la memoria: mezzo MB se ne apre 490. Riguarda solo chi la sceglie dal proprio dispositivo.

**Prima apertura: 404 kB compressi, 104 oltre l'obiettivo.** Codice 271, caratteri 121 (di cui 88 quello dei titoli), stile e pagina 12. Nel codice pesano React (circa 66), Dexie (31), Zod (30) e, già alla prima apertura, tutte le pagine e l'estrazione dei campi. L'utente ha deciso che va bene così: nulla è stato cambiato.

**Test di velocità.** Uno, quello sull'estrazione, non aveva il limite largo e su una macchina lenta avrebbe superato anche i 5 secondi predefiniti: corretto. Ora tutti i test unitari hanno 30 secondi. Quelli nel browser non girano durante la pubblicazione.

**Release dei modelli.** `modelli-ocr-1`, con i 4 file e la licenza. Provata una compilazione in una cartella nuova, con dipendenze riscaricate e l'origine irraggiungibile: i modelli arrivano dalla nostra copia e le impronte coincidono. Una copia manomessa si scarta e si passa all'origine.

**Cancellazioni sospette.** Prima di scrivere qualunque cosa ricevuta l'app confronta i file con ciò che c'è qui.

- _Quando si ferma._ Se almeno **3** dei miei libri sparirebbero, o resterebbero senza una lettura o la copertina; oppure sempre, se l'ultimo commit visto non è più nella cronologia. Uno o due libri si cancellano o si uniscono di continuo e non devono disturbare; dal terzo una domanda di troppo costa un tocco, una di meno può costare i libri. Il segno di «Cancella la mia libreria» non evita la domanda.
- _«Sono stato io»_ vale per i libri mostrati: se poi ne spariscono altri, si chiede di nuovo.
- _«Non sono stato io»_ ferma tutto su quel dispositivo. Si riparte da soli solo quando nel circolo sono tornati **tutti**; altrimenti quando la persona preme «Rimetti i miei libri nel circolo», che rimanda libri, letture, copertine e profilo. Tra due versioni dello stesso libro vale la più recente.
- _Copertine presenti solo su GitHub._ Sono quelle mai aperte su quel dispositivo. Se i file sono stati soltanto cancellati si recuperano dalla cronologia. Se la cronologia è stata riscritta GitHub può eliminarle quando fa pulizia, senza preavviso: **si possono perdere**. Per questo l'app le scarica appena si risponde «Non sono stato io», e di quelle che non trova più lascia il libro senza copertina. Un altro mio dispositivo, o una copia, può averle ancora.
- _Che cosa resta scoperto._ Chi cancella uno o due libri alla volta, aspettando ogni volta che i dispositivi si aggiornino, o chi cambia i testi invece di cancellarli. Il rimedio sono le copie della Parte C.
- Un file che cambia il proprietario di un mio libro si scarta: sarebbe stato un altro modo di toglierlo.

**Limiti.** Copertine: 2 MB e 4.000 px per lato (l'app le fa di 1.200 px, la più pesante oggi è 44 kB). Testi: 5.000 caratteri per campo, 100.000 per una recensione. Uno .zip aperto: 50 MB più il doppio del suo peso, così una copia vera passa anche con migliaia di libri. Ciò che supera un limite si salta e si elenca, il resto si aggiorna. Controllato in locale sull'ultima copia dei dati: 35 file su 35 accettati, sincronizzazione, copia e ripristino uguali a prima.

### Parte C

**La copia.** `scripts/copia/copia.mjs`, un file solo, senza dipendenze: scarica tutto con l'accesso di git già presente, lo chiude in un `git bundle`, lo riapre, controlla ogni oggetto e confronta i rami. Prende il suo nome solo alla fine, quindi un file con quel nome è una copia riuscita.

- Quelle fatte a mano, e quelle che c'erano già, stanno in `~/GoodLibrary-copie` e **non si cancellano mai da sole**. Quelle automatiche stanno nella sottocartella `automatiche`, l'unico posto dove si elimina qualcosa: restano le ultime 8 e la prima di ogni mese.
- Con oltre un quinto dei libri in meno, senza il ramo `main` o con la cronologia riscritta, la copia si conserva con `da-controllare` nel nome, si avvisa e non se ne elimina nessuna. Il confronto resta con l'ultima buona finché l'utente non dice `npm run copia -- --va-bene`: altrimenti dopo una settimana quella povera sembrerebbe normale.
- Una copia vecchia rovinata sul disco non impedisce di farne di nuove: si salta, si avvisa e non se ne elimina nessuna.
- Cartella `700`, file `600`, rimessi a ogni copia. Lo script si rifiuta di scrivere in iCloud, Scrivania o Documenti, anche attraverso un collegamento.

**Ripristino.** Da una copia vera a una repository vuota, in locale: 36 file identici byte per byte, stessi rami, e l'app con il GitHub finto li legge senza scarti. I comandi di `RIPRISTINO.md` sono stati eseguiti così come sono scritti, su una repository locale, per tutti i casi. Nessuno usa `--force`: se `main` è rovinato si unisce la cronologia buona a quella di adesso, e le app ripartono senza credere a una cronologia riscritta.

**Copia automatica, installata il 30/12/2026 con l'ok dell'utente.** `npm run copia:installa` mette il programma in `~/Library/Application Support/GoodLibrary` e l'attività in `~/Library/LaunchAgents`; `npm run copia:togli` toglie tutto e lascia le copie.

- Il Mac la avvia all'accesso e ogni ora. Fa una copia solo se l'ultima automatica ha 7 giorni o più: così recupera da sola dopo uno spegnimento o uno stop.
- Avviata da `launchd`: copia riuscita, codice d'uscita 0. Il secondo avvio non ha fatto nulla, come deve. L'accesso a GitHub funziona anche da lì, e macOS non ha bloccato nulla.
- Avvisi provati da `launchd` con un'attività temporanea, un indirizzo inesistente e una cartella finta: copia non riuscita, copie ferme da più di 15 giorni, programma che non parte. macOS li ha accettati senza errori; che si vedano sullo schermo lo conferma l'utente.

### Parte D

**Aiuto** (`#/aiuto`, `src/ui/aiuto/`). Domande che si aprono con un tocco, dentro l'app: funziona senza rete. Ci si arriva da Impostazioni e dalla Libreria vuota.

- Le scritte dell'app citate stanno tutte in `pulsanti.ts`, con il file da cui vengono. `aiuto.test.tsx` le cerca lì, intere, e pretende che ogni parola in grassetto sia una di quelle.
- Lo stesso test rifiuta parole tecniche, promesse di segretezza e frasi oltre le 24 parole. Unica eccezione le due scritte con «token», che compaiono solo a chi entra con un accesso proprio e le legge davvero sullo schermo, e la frase che dice a chi gestisce dove si elimina la chiave.
- Le domande per chi gestisce compaiono solo a chi è `gestisce` in `circolo.json`. Una dice ciò che non è ovvio: se un link finisce in mani sbagliate, rinnovare la chiave non basta, perché il rinnovo raggiunge anche chi ha il link vecchio. Bisogna rimuovere e poi riammettere. Se il telefono perso è di chi gestisce vale lo stesso, ma non può rimuovere sé stesso: elimina prima la chiave vecchia e solo dopo ne crea una nuova. I passi sono provati in `circolo.test.ts`.

**Avviso su iPhone.** La documentazione di WebKit (`webkit.org/tracking-prevention`, riletta il 30/12/2026) conferma: dopo 7 giorni senza usare un sito Safari cancella tutto ciò che conserva, IndexedDB compreso; le app sulla schermata Home ne sono escluse. L'avviso compare in Libreria finché non si tocca «Ho capito», e resta in Impostazioni. Non compare a chi non ha ancora nulla da perdere. Su iPad vale lo stesso; su Mac lo dice solo l'Aiuto.

**Istruzioni di GitHub.** Rilette sulla documentazione attuale: nomi dei campi, ordine, link già compilato e approvazione corrispondono. Nessuna modifica. Non sono state riviste le pagine vere, che richiedono di entrare con l'account.

**Pagine di prova.** `#/prova-sync` e `#/prova-libreria`, con il loro codice, non ci sono nel sito compilato con `DATI_VERI`; restano in sviluppo e nei test (`__PAGINE_DI_PROVA__`). `#/prova-ocr` resta fino alla prova su iPhone.

**Impostazioni.** Nell'ordine: link all'Aiuto, collegamento con gli amici, possibili doppioni e copertine da raddrizzare (solo se ce ne sono), la tua libreria, aspetto, chi vede che cosa, tempi ed errori di lettura, informazioni tecniche chiuse. «Copertine» resta anche dopo averle raddrizzate tutte, finché si può annullare. Dal 31/12/2026 tempi ed errori di lettura restano in vista solo per chi gestisce: gli altri li trovano dentro «Informazioni tecniche».
