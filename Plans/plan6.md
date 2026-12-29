# Piano 6 - Aspetto, libreria, letture, amici

Stato: in corso
Dipende da: 4, 5

## Obiettivo

Trasformare l'app da strumento di prova in qualcosa che si apre volentieri ogni giorno: una libreria bella da guardare, con cosa sto leggendo, cosa ho letto e cosa ne pensano gli amici.

## Prima di iniziare (utente)

- [x] Copiare la cartella `samples/stile/` consegnata con questo piano. Contiene le bozze approvate e titoli di libri personali: **resta fuori da git**.
- [x] Avere nel ramo `prova` almeno 10 libri aggiunti con l'app. _(10, ricontrollati il 29/12/2026; alla partenza erano 7, con l'autorizzazione dell'utente)_

Il piano 5 può essere ancora `in corso` se mancano solo la prova su iPhone e il tempo per libro. L'utente lo autorizza quando lancia questo piano.

## Riferimenti

- `Plans/stile.md`: colori, caratteri, misure e regole. **È la fonte che vale** in caso di dubbio.
- `samples/stile/vetrina.png` e `scaffale.png`: come deve apparire il risultato. Guardarle prima di scrivere codice.
- `samples/stile/*.dc.html`: sorgenti delle bozze. Servono per misure e struttura; il formato è di un altro strumento, quindi **non copiarne il codice così com'è**. Titoli, stati di lettura e disegni sulle copertine sono esempi.
- `samples/stile/colori.js`: estrazione dei colori da una foto, già provata. Portarla in TypeScript in `src/dominio/colori.ts`, con test.

## Decisioni già prese

- Due aspetti a scelta, **Vetrina** e **Scaffale**. Vetrina è quello iniziale.
- **La copertina è la foto dell'utente**, ritagliata e raddrizzata, oppure un'immagine caricata da lui. Nessuna ricerca automatica in rete: nella prova del 29/12/2026 una fonte dava immagini larghe 128 px e non leggibili dal browser, l'altra aveva la copertina giusta per 4 libri su 24. La CSP non cambia.
- Nessuna copertina illustrata generata: senza immagine si usa un cartoncino colorato con titolo e autore.
- Il Diario c'è. Obiettivi di lettura e Atlante dei Paesi vengono dopo la 1.0.

## Attività

Il lavoro è diviso in tre parti. **Alla fine di ogni parte fermarsi, chiedere l'ok per il push e aspettare il parere dell'utente** dopo averla vista sul telefono.

### Parte A - Aspetto e Libreria

**Fondamenta**
- [x] Variabili CSS per tutti i colori e le misure di `stile.md`, attivate da `data-aspetto` sulla radice. Nessun colore scritto direttamente nei componenti.
- [x] Caratteri dai pacchetti `@fontsource`, serviti dal nostro sito: niente Google Fonts. La licenza OFL è ammessa per i caratteri. Solo i pesi e i sottoinsiemi usati, `latin` e `latin-ext` (servono č, š, ł, ř).
- [x] Applicare lo stile a **tutte** le pagine esistenti, compresi Aggiungi, scheda di conferma, Impostazioni, conflitti e collegamento a GitHub.
- [x] Icona dell'app ridisegnata nello stesso stile: originale, semplice, leggibile a 48 px.

**Scelta dell'aspetto**
- [x] Pulsante in Libreria e voce in Impostazioni. Cambia subito, senza ricaricare.
- [x] È una preferenza del dispositivo: resta in locale e non si sincronizza.
- [x] Il primo disegno della pagina usa già l'aspetto scelto, senza lampi dell'altro.

**Vetrina**
- [x] In alto il libro in lettura, grande, con "L'ho finito" e "Apri la scheda". Se sono più di uno, gli altri accanto; se non ce n'è nessuno, il riquadro non compare.
- [x] Griglia di copertine 2:3 con titolo e autore sotto, segnalibro sui libri letti.

**Scaffale**
- [x] Libri di costa su mensole, divisi per stato. Toccando un dorso il libro si solleva e la sua copertina compare in evidenza, con "Apri la scheda".
- [x] Colore del dorso preso dalla copertina con `colori.ts`; senza immagine, lo stesso colore del cartoncino. Il titolo ha sempre contrasto di almeno 4,5:1.
- [x] Spessore dal numero di pagine se noto, altrimenti ricavato dall'`id`. Altezza ricavata dall'`id`. Sempre uguali su ogni dispositivo.
- [x] Il colore calcolato si conserva in locale: non ricalcolarlo a ogni apertura e non aggiungerlo ai dati condivisi.
- [x] Ogni dorso è un pulsante vero, con titolo e autore letti dagli screen reader, e si scorre con le frecce.

**Per entrambi**
- [x] Filtri: Tutti, In lettura, Da leggere, Letti, Abbandonati. Si nascondono quelli vuoti.
- [x] Ordinamento per data di lettura, titolo, autore (per cognome), voto, data di aggiunta.
- [x] Ricerca semplice per titolo, autore ed editore. Quella completa è nel piano 7.
- [x] Elenco virtualizzato: fluido con 2.000 libri.
- [x] Libreria vuota: una frase e il pulsante per aggiungere il primo libro.

### Parte B - Copertine belle

Su richiesta dell'utente (29/12/2026) prima di questa parte si anticipano dalla Parte C la modifica dei dati del libro, la cancellazione e la modifica della propria lettura, con commit e push separati.

- [x] **Raddrizzamento**: dai quattro angoli della copertina si ricostruisce la vista frontale con un'omografia su canvas. Codice nostro, poche decine di righe, funzione pura con test.
- [x] Il programma propone gli angoli da solo; l'utente li trascina se sbagliano, con una lente d'ingrandimento sotto il dito. Se non li trova, parte da un rettangolo leggermente rientrato.
- [x] Correzione leggera di luce e dominante gialla, con un interruttore "Colori originali". Non deve cambiare il colore vero di una copertina tutta colorata.
- [x] Risultato in proporzione reale del libro, non forzato a 2:3: è la griglia a gestire le differenze.
- [x] **Cambia immagine**, dalla scheda di ogni libro: rifai la foto, carica un file dalla galleria o incollalo dagli appunti. Stesso ritaglio e stessi limiti del piano 3 (600 px, circa 100 kB, niente EXIF).
- [x] La copertina è condivisa: se è stata messa da un amico, avvisare prima di sostituirla. La cronologia di git conserva la precedente.
- [x] Togliere la copertina riporta al cartoncino.
- [x] Ritoccare le copertine già salvate, partendo dall'immagine esistente.
- [x] **Raddrizza le copertine**, da Impostazioni (chiesto dall'utente dopo la prova): cerca i bordi in tutte quelle salvate a foto intera, mostra prima e dopo, le salva insieme e si annulla.

### Parte C - Scheda, letture, amici, diario

**Scheda del libro**
- [x] Copertina grande e tutti i dati dell'edizione; i campi vuoti non si mostrano.
- [x] La mia lettura: stato, date, voto _(fatti in anticipo)_, recensione, etichette. "Inizio" e "Finito" propongono la data di oggi.
- [x] Riletture: più letture dello stesso libro, dalla più recente.
- [x] Letture e recensioni degli amici, in sola lettura.
- [x] Modifica dei dati del libro: è condivisa, quindi mostra chi l'ha modificato per ultimo.
- [x] Cancellazione secondo le regole del piano 3, con conferma e possibilità di annullare.
- [x] "Ne ho una copia": aggiorna `copie` nel proprio file utente. La scheda mostra chi possiede il libro.

**Voti e recensioni**
- [x] Mezze stelle, usabili con tocco e tastiera, con il valore scritto accanto (`4,5`).
- [x] Recensione in testo semplice con gli a capo rispettati. **Mai interpretata come HTML.**
- [x] "Contiene spoiler": testo coperto finché non si tocca. Aggiungere `spoiler` allo schema della lettura; se manca vale falso.
- [x] Salvataggio automatico mentre si scrive, ma sincronizzazione solo quando ci si ferma: niente un commit per ogni parola.

**Amici**
- [x] Ultime attività ricavate dalle letture: iniziato, finito, recensito.
- [x] Pagina di ogni amico: i suoi libri, nell'aspetto scelto da chi guarda, e quanti ne abbiamo in comune.
- [x] "Anch'io": aggiunge ai miei un libro già inserito da un amico, senza rifare le foto.
- [x] Nome visibile modificabile in Impostazioni.
- [x] Spiegazione in Impostazioni: tutto ciò che si scrive è visibile agli amici collegati e resta nella cronologia di git anche dopo la cancellazione.

**Diario**
- [x] Le mie letture finite, dalla più recente, per anno e mese, con copertina, voto e prime parole della recensione.
- [x] Date parziali: `2026` va in fondo all'anno sotto "Senza mese". Le letture senza data hanno un gruppo a parte.

**Statistiche**
- [x] Per anno: libri letti, pagine (dicendo per quanti libri mancano), voto medio, autori, editori e generi più letti.
- [x] Una data parziale come `2026` conta nell'anno, non in un mese.

## Criteri di accettazione

Parte A
- [x] Le due viste affiancate alle bozze di `samples/stile/`, a 390 e 1280 px: stesse proporzioni, colori e caratteri. Le differenze volute sono spiegate all'utente.
- [x] Test e2e in Chromium e WebKit: cambio aspetto, filtri, scelta di un dorso con tocco e tastiera, scelta ricordata dopo la riapertura.
- [x] Nessuna richiesta di rete verso terzi e nessuna violazione della CSP.
- [x] Contrasto di almeno 4,5:1 verificato con uno strumento, in ogni aspetto e tema. Testo ingrandito al 200% senza perdite.
- [x] Con 2.000 libri finti lo scorrimento è fluido sul telefono dell'utente, in entrambi gli aspetti.

Parte B
- [x] Test del raddrizzamento su un'immagine sintetica deformata: scarto massimo di 2 px sugli angoli.
- [x] Sulle foto di copertina di `samples/`: in quante gli angoli proposti vanno bene senza correzioni. Riportare il numero, senza soglia. _(19 su 20)_
- [x] Una copertina uniforme molto colorata non perde il suo colore.
- [x] Nessun EXIF nelle immagini salvate.

Parte C
- [x] Test e2e: aggiungo, inizio, finisco, voto, recensisco; il risultato è corretto su un secondo dispositivo simulato.
- [x] Test: una recensione con `<script>` o tag HTML appare come testo.
- [x] Test: Diario e Statistiche corretti con riletture, date parziali e libri abbandonati.
- [ ] L'utente, e se possibile un amico, usano l'app per qualche giorno sul ramo `prova`. Problemi raccolti nelle note di chiusura.

## Fuori ambito

Commenti alle recensioni, notifiche, Obiettivi, Atlante, ricerca automatica delle copertine, copertine illustrate generate.

## Note di chiusura

### Parte A (29/12/2026)

**Approvata dall'utente il 29/12/2026**, dopo la pubblicazione: lo Scaffale e i colori dei dorsi gli piacciono molto. Lo scorrimento con 2.000 libri va bene sul suo telefono (confermato con la Parte B).

**Scelte**
- L'aspetto si legge da `public/aspetto.js`, caricato prima del resto: la CSP vieta gli script in linea.
- Virtualizzazione scritta da noi, senza dipendenze nuove. Le uniche aggiunte sono i caratteri `@fontsource`.
- I colori dei dorsi stanno nella tabella `meta`, sotto `colori-copertine`, e si ricalcolano se cambia `modificatoIl` del libro. **Parte B**: cambiare la copertina deve aggiornare quel campo.
- Contrasto, testo al 200%, titoli tagliati e altezza dei comandi si controllano in `e2e/aspetto.spec.ts`. axe-core ha una licenza non ammessa (MPL-2.0).
- `#/prova-libreria`: 2.000 libri inventati, solo in memoria.

**Differenze volute dalle bozze**
- Filtri, ordine, ricerca e cambio aspetto ci sono anche nello Scaffale, che nelle bozze non li aveva.
- In Vetrina "Apri la scheda" compare anche su telefono; "Tutti" comprende i libri in lettura.
- Su telefono la barra ha Diario al posto di Statistiche, come in `stile.md`; i filtri scorrono di lato.
- Didascalie della griglia ad altezza fissa, con il titolo su due righe al massimo; il titolo intero è nella scheda.
- Su telefono i dorsi hanno le stesse misure del computer.
- Al posto dei disegni delle bozze ci sono le foto o i cartoncini, come deciso nel piano.

**Provvisorio fino alla Parte C**
- La scheda del libro è essenziale e in sola lettura; Amici, Diario e Statistiche sono pagine segnaposto. Lo stato di un libro già inserito si cambia solo con "L'ho finito" o da `#/prova-sync`.

**Problemi aperti**
- Fluidità con 2.000 libri: misurata solo in Chromium con il processore rallentato 4 volte (95% dei fotogrammi entro 45 ms scorrendo veloce). Sul telefono dell'utente va bene.
- La schermata di avvio dell'app installata è sempre chiara, anche con lo Scaffale: il manifest ammette un colore solo.

### Anticipi dalla Parte C (29/12/2026)

- Modificando un libro si salvano solo i campi cambiati, sopra la versione più recente: una modifica arrivata nel frattempo da un amico non si perde. Salvare senza cambiare nulla non segna una modifica.
- La cancellazione si annulla dalla scheda del libro finché l'app resta aperta, anche se è già arrivata su GitHub.
- Il libro non si cancella nemmeno se un altro lo ha solo tra le sue `copie`, come nel piano 3. Restano le regole della sincronizzazione: se un amico lo segna mentre lo si cancella, il libro torna.
- La data di oggi si propone passando a "In lettura", e a "Letto" o "Abbandonato" solo da una lettura in corso: per un libro letto anni fa sarebbe quasi sempre sbagliata. C'è comunque il pulsante "Oggi".
- Riportando una lettura a "Da leggere" le sue date si tolgono; recensione ed etichette restano.
- Difetto corretto: su iPhone i menu a tendina erano alti 25 px invece di 44.

### Parte B (29/12/2026)

**Approvata dall'utente il 29/12/2026**, provata sul telefono, compreso "Raddrizza le copertine" (qui sotto), aggiunto dopo la prima prova.

**Misure**
- **Angoli proposti giusti senza correzioni: 19 foto su 20** di `samples/`, giudicate a occhio sulle sovrapposizioni. In quella sbagliata il lato in basso taglia un angolo della copertina. Le soglie sono state scelte sulle stesse 20 foto, tutte sullo stesso tavolo: su altri sfondi il risultato può essere peggiore.
- Raddrizzamento: scarto sotto i 2 px sull'immagine sintetica.
- Proporzioni ricavate, confrontate con quelle delle copertine ufficiali di 14 libri: 13 entro il 3% circa, una al 6%.
- Tempi sul computer: circa 0,1 s per cercare i bordi e 0,15 s per preparare la copertina. Sul telefono non misurati.

**Scelte**
- La proporzione vera si ricava dalla prospettiva supponendo la focale tipica di un telefono: un errore sulla focale pesa poco, stimarla dalla foto sarebbe instabile.
- La correzione dei colori usa come riferimento i punti chiari quasi senza colore. Se non ce ne sono, la tinta non si tocca. È parziale: la carta color crema resta crema.
- In Aggiungi i bordi si cercano appena si sceglie la foto, e la copertina mostrata è già quella che si salverà. Se non si trovano si salva la foto intera, e lo si dice.
- L'editor è uno solo, per Aggiungi, "Cambia immagine" e ritocco. Il ritaglio rettangolare resta per le altre pagine, dove serve a togliere quella accanto.
- Ritoccando si parte dall'immagine intera, con il pulsante "Cerca i bordi": su una copertina già pulita la ricerca può scambiare una cornice stampata per il bordo (succede in 6 casi su 20). Vale anche per le immagini già pulite prese dalla galleria: c'è "Foto intera".
- Nuovo campo `copertinaDa` nei libri: chi ha messo l'immagine. Nei libri di prima manca, e vale chi li ha aggiunti. Nella fusione segue la modifica più recente e non chiede mai nulla.
- "Annulla" dopo aver cambiato, aggiunto o tolto la copertina, finché si resta sulla scheda. Se quella di prima sta solo su GitHub e non c'è rete, dopo una sostituzione non si può annullare: resta nella cronologia di git.
- In griglia i libri vicini a 2:3 riempiono la casella; gli altri si vedono interi, sul proprio colore. Nella scheda la copertina ha la sua forma vera.
- Difetto corretto: chiudendo una finestra con la tastiera il fuoco andava perso.

**Limiti**
- Le ombre del telefono e i riflessi restano: toglierli cambierebbe anche i disegni.
- Ritoccare una copertina già corretta la corregge di nuovo, di poco. Con "Colori originali" si evita.
- Una copertina salvata è al massimo 600 px: ritoccandola non si recupera nitidezza, conviene rifare la foto.

### Raddrizza le copertine (29/12/2026)

- Pagina `#/raddrizza`, da Impostazioni. Provata in locale su una copia delle 10 copertine del ramo `prova`: 7 proposte già spuntate e tutte giuste, 1 dubbia (sbagliata, non spuntata), 2 senza bordi trovati, da indicare a mano. Sono libri chiari su un centrino o su un fondo confuso.
- "Affidabile" è una soglia più severa di quella per proporre gli angoli. Sulle 30 foto intere disponibili passano 26 proposte, e una taglia un angolo.
- Nuovo campo `copertinaDritta` nei libri: vero se si sono scelti i bordi, falso se si è salvata la foto intera. Dove manca vale `copertinaDa`: l'app che lo scriveva ritagliava già.
- "Applica" scrive tutto in una transazione, quindi parte un commit solo. Oltre 30 copertine i commit diventano di più: è il limite di GitHub scelto nel piano 4.
- Una copertina cambiata da un amico mentre si guarda la griglia non si tocca, e lo si dice. Lo stesso vale annullando.
- "Annulla" resta finché l'app è aperta, anche se la modifica è già su GitHub.
- Verificato il percorso di un libro nuovo: in Libreria e su GitHub arriva la copertina raddrizzata, con gli stessi byte. Il test e2e è stato provato anche rompendo apposta il salvataggio, e se ne accorge.

### Titolo incompleto (29/12/2026)

- Un libro era stato salvato senza le prime parole del titolo. Rileggendo la sua copertina in locale: l'OCR le aveva lette, ma `SE`, da solo su una riga, è anche il nome di un editore e veniva scartato. Ora un editore che si chiama come una parola comune, scritto grande e non in fondo alla pagina, resta nel titolo.
- Controllo aggiunto per gli altri casi (`titoloIntero` in `estrazione/pagina.ts`): se attaccato al titolo c'è altro testo grande che non è autore, sottotitolo, collana, credito, editore o slogan, il titolo diventa "Da controllare" e la versione completa è il primo suggerimento. Guarda anche le righe lette con poca sicurezza.
- Gruppo sviluppo: tutti i campi identici a prima, in Chromium e WebKit, e nessun titolo giusto segnalato a torto.

### Parte C, punto 1: recensioni, riletture, etichette, copie (29/12/2026)

- L'utente ha chiesto di saltare ciò che era già anticipato, voto compreso: il menu da 0,5 a 5 è rimasto fino al punto 2, dove l'utente ha voluto le mezze stelle.
- Recensione: si salva sul dispositivo poco dopo l'ultima lettera, e subito quando si cambia pagina o app. Verso GitHub parte con "Fatto" o dopo 30 secondi di pausa (`servizio.staScrivendo`), in un commit solo.
- Se la stessa recensione cambia intanto su un altro dispositivo, resta quella che si sta scrivendo, e lo si dice.
- Le letture degli amici sono già nella scheda, prima della pagina Amici: senza, gli spoiler coperti non si potrebbero provare.
- Più letture dello stesso libro si ordinano per data di lettura, non di inserimento (`dallaPiuRecente`). Vale anche in Libreria: aggiungere dopo una lettura del 2008 non cambia lo stato di oggi.
- `spoiler` aggiunto allo schema della lettura; dove manca vale falso.

### Parte C, punto 2: mezze stelle, Diario e Statistiche (29/12/2026)

Confermate dall'utente le due scelte su libri abbandonati e riletture.

- Le stelle sono dieci pulsanti di scelta veri, uno per metà stella: si toccano, o si cambiano con le frecce. Ogni stella è 44 x 44 px, quindi la metà da toccare è larga 22 px. Accanto c'è sempre il valore, e "Togli il voto". Stanno nella scheda e nell'ultimo passo di Aggiungi.
- Nel Diario entrano solo le letture finite ("Letto"). Le **abbandonate** non ci sono e non contano nelle Statistiche, nemmeno nel voto medio: il piano parla di letture finite e libri letti.
- Una **rilettura** è una voce a sé nel Diario e conta ogni volta tra libri, pagine, autori, editori e generi; le Statistiche dicono quante sono. È rilettura solo se il libro era già stato finito un'altra volta.
- Conta la data di fine. Una lettura finita con la sola data di inizio va in "Senza data", e nelle Statistiche compare solo in "Tutti gli anni".
- Le date con il solo mese vanno in fondo al loro mese, quelle con il solo anno in fondo all'anno.
- Aggiunti rispetto al piano: libri per mese, e "Tutti gli anni" con i libri per anno.
- Classifiche di cinque nomi, con scritto quanti restano fuori. Grafie diverse dello stesso nome contano insieme.
- Il Diario mostra 60 letture per volta, per non caricare insieme tutte le copertine.
- Su telefono alle Statistiche si arriva dal Diario, come in `stile.md`; su computer dalla barra.

### Parte C, punto 3: Amici (29/12/2026)

Confermate dall'utente le due scelte su ordine delle attività e libri di una persona. Il piano resta in corso per qualche giorno d'uso con un amico sul ramo `prova`.

Provato solo con utenti inventati, in locale: finché nessun altro si collega, sul telefono si vede solo la pagina di chi è solo.

- **Da soli**: la pagina dice che cosa ci sarà e come invitare qualcuno, in cinque passi con i collegamenti a GitHub (controllati sulla sua documentazione il 29/12/2026). Se la libreria non è ancora stata scaricata lo dice, invece di affermare che non c'è nessuno. Con almeno un amico i passi restano in fondo, chiusi.
- **I libri di una persona** sono quelli che ha inserito, segnato o che ha in casa. "In comune" usa la stessa regola per entrambi.
- **Ultime attività**: conta la data di lettura, non quando è stata scritta, così chi inserisce i libri letti anni fa non riempie l'elenco. Chi non indica la data compare nel giorno in cui ha aggiunto la lettura. I libri "Da leggere" non sono attività.
- **Recensito**: aggiunto alla lettura il campo `recensitoIl`, scritto dall'app quando la recensione compare. Se è successivo alla fine è un'attività a parte, altrimenti si legge "ha finito e recensito". Correggere il testo non la fa tornare nuova. Le recensioni di prima non ce l'hanno e restano unite alla lettura.
- Le recensioni con spoiler nelle attività non si vedono: si leggono nella scheda, coperte.
- **"Anch'io"** chiede solo a che punto sei, e si annulla. È accanto a ogni attività e nella scheda, al posto di "Segna a che punto sei", per i libri di un amico. "L'ho letto" non mette una data, come già nella scheda.
- **La pagina di un amico** è la stessa vista della Libreria, con i suoi stati e i suoi voti, in sola lettura.
- **Il nome** si cambia in Impostazioni dopo la prima sincronizzazione. Il login di GitHub resta lo stesso.
