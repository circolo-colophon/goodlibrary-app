# Piano 5 - Aggiunta di un libro dalle foto

Stato: in corso
Dipende da: 2, 3

Prima di partire leggere "Per i piani successivi" nelle note di chiusura del piano 3.

**Ordine:** prima le due correzioni alle regole, poi le prove sui telefoni. Le prove sono **bloccanti**: senza non si comincia il resto.

## Obiettivo

Aggiungere un libro in meno di un minuto, con il telefono in una mano e il libro nell'altra.

## Prima di iniziare (utente)

- [x] Tenere pronti 5 libri **non** usati nei piani 1 e 2, per la prova finale.
- [ ] Avere a portata di mano un iPhone e un Android per le prove qui sotto. _Android sì, iPhone non ancora: l'utente ha autorizzato a procedere (vedi note)._

## Attività

### Due correzioni alle regole di estrazione (prima attività)

Decise dall'utente dopo aver visto gli errori del piano 2. Ognuna con test su colophon **inventati**, scritti prima della correzione.

- [x] "Cura editoriale di ..." non indica un curatore: `curatori` resta vuoto. "A cura di" e "Edizione a cura di" continuano a valere.
- [x] Il numero di una "Ristampa" va solo in `ristampa`, mai in `edizione`, anche quando la parola "edizione" compare altrove nella pagina. Resta valida la convenzione del piano 2: una sequenza sotto la parola "Edizione" riempie entrambi.
- [x] Tutti i test del piano 2 passano ancora e `npm run ocr:bench -- --campi sviluppo` non peggiora.

**I risultati del piano 2 restano l'ultima misura valida** (76 campi giusti, 5 sbagliati, 2 vuoti da riempire su 7 libri, con Chromium). I libri di verifica ormai sono noti: rieseguirli dopo queste correzioni non dice quanto l'algoritmo funzioni su libri nuovi, e un numero migliore non va riportato come progresso. Per una nuova misura servono libri mai visti.

### Prove sui telefoni (bloccante, dai piani 1 e 4)

Il limite di 15 secondi per foto non è mai stato verificato su un telefono. Claude dà i passi esatti, l'utente prova e riporta l'esito; Claude lo annota nelle note di chiusura **prima** di scrivere altro codice oltre alle due correzioni qui sopra.

- [ ] Su un iPhone e un Android, da `#/prova-ocr`, almeno 3 libri con `v5-latin` e poi con `v6-tiny`: **secondi per foto**, separati dalla preparazione del motore.
- [ ] Annotare se la **pagina si chiude o si ricarica da sola**: su iPhone indica memoria insufficiente.
- [ ] iPhone: l'app **si installa** (Safari → Condividi → Aggiungi alla schermata Home) e si apre dall'icona.
- [ ] iPhone: l'app installata funziona in **modalità aereo**. L'OCR va provato in Safari, perché l'app installata non ha la barra degli indirizzi per aprire `#/prova-ocr`.
- [ ] iPhone: annotare cosa riporta **"Archivio protetto"** in Impostazioni.
- [ ] iPhone (dal piano 4): nell'app installata e collegata, attivare la modalità aereo, aggiungere un libro inventato da Impostazioni → "Pagina di prova della sincronizzazione", chiudere del tutto l'app e riaprirla. Il libro c'è ancora, con una modifica da inviare; tolta la modalità aereo, torna "Aggiornato" da sola entro circa un minuto.
- [ ] Decidere con l'utente. `v5-latin` entro 15 secondi e senza chiusure: si tiene e si toglie `v6-tiny`. Altrimenti si passa a `v6-tiny`. Se nemmeno quello basta, fermarsi: la via principale diventa il testo incollato e il piano va rivisto. Riportare la scelta in `CLAUDE.md`.

### Foto

- [x] Quattro riquadri: copertina, frontespizio, colophon, "Finito di stampare" (facoltativo). Tutti facoltativi, in qualsiasi ordine, con un disegno che mostra quale pagina cercare.
- [x] Su telefono: scelta tra fotocamera e galleria. Su computer: file, trascinamento, incolla dagli appunti.
- [x] Anteprima con ruota, ritaglia e rifai.
- [x] Avviso, non blocco, se la foto è sfocata o troppo scura.
- [x] L'OCR parte appena una foto è pronta, mentre si scatta la successiva. Avanzamento visibile e annullabile.
- [x] Immagini elaborate una alla volta e memoria liberata subito: iOS chiude le pagine che ne usano troppa.

### Testo incollato

- [x] Casella "Incolla il testo del colophon", che usa lo stesso algoritmo.
- [ ] Istruzioni brevi: su iPhone tocco nel campo → "Scansiona testo"; su Android copia da Google Lens; su Mac copia da Anteprima. Verificare le istruzioni sui dispositivi reali prima di scriverle.

### Conferma

Nel piano 2 nessuno dei valori sbagliati era segnalato come incerto: il punteggio non basta a dire che un campo è giusto. La schermata deve quindi rendere immediato il controllo di **tutti** i valori.

- [x] Scheda precompilata. In evidenza titolo, autori, editore e anni (edizione, prima edizione, stampa).
- [x] Gli altri campi stanno sotto "Altri dettagli", ma i loro valori **restano visibili senza aprire nulla**: aprire la sezione serve solo a modificarli. Anche lì si vedono stato e ritaglio.
- [x] Tre stati, distinguibili non solo dal colore: **letto**, **da controllare** (punteggio basso), **vuoto**. **Nessun campo è mai mostrato come "sicuro"**, né a parole né con segni che lo suggeriscano, come una spunta verde. Rinominare di conseguenza `SOGLIA_SICURA` nel codice.
- [x] Accanto a ogni valore letto o da controllare si vede **sempre**, senza toccare nulla, il **ritaglio della foto** da cui viene. Il ritaglio segue il verso della pagina scelto da `leggiFoto` e si ingrandisce con un tocco.
- [x] Il ritaglio comprende tutte le righe usate: un titolo su tre righe, o "Prima edizione..." con la data sulla riga dopo. Oggi `prova` indica solo la prima riga: va estesa.
- [x] Se il valore viene dal testo incollato, al posto del ritaglio si vede la riga di testo.
- [x] Toccando un campo compaiono le **alternative** trovate, ciascuna con il proprio ritaglio. Un campo vuoto con dei suggerimenti lo dice.
- [x] Funzione "Prendi dal testo": elenco delle righe lette, un tocco assegna la riga al campo.
- [x] Completamento automatico di autori, editori, collane e traduttori già in libreria.
- [x] Titolo obbligatorio, tutto il resto no.
- [x] Ritaglio della copertina con angoli trascinabili. Si salva solo quella: **le foto di frontespizio e colophon si eliminano dopo la conferma**.
- [x] In modo facoltativo: stato della lettura e voto. _Dal 2026-12-29 si chiedono dopo il salvataggio, per decisione dell'utente (vedi note)._

### Robustezza

- [x] Inserimento del tutto manuale, senza foto.
- [x] Bozza salvata a ogni passo: chiudendo l'app si riprende da dove si era.
- [x] Controllo semplice dei doppioni (stesso titolo e autore normalizzati), con avviso. La versione completa è nel piano 7.
- [x] Se l'OCR fallisce, si passa alla scheda vuota con le foto accanto.

### Imparare dagli errori

- [x] Salvare **solo in locale** le differenze tra valore proposto e confermato.
- [x] In Impostazioni, "Esporta errori di lettura": un file che l'utente può mettere in `samples/` per migliorare le regole.

## Criteri di accettazione

- [x] Test e2e del percorso completo con un motore OCR finto, in Chromium e WebKit, a 375 px e 1280 px di larghezza.
- [x] Test: chiusura e riapertura a metà, bozza ripristinata.
- [x] Test: ogni valore proposto ha accanto il suo ritaglio, o la riga di testo incollato; i valori di "Altri dettagli" si leggono a sezione chiusa; nessun campo è presentato come sicuro.
- [x] Usabile da tastiera, con etichette lette dagli screen reader e testo ingrandito al 200%.
- [ ] Utente, 5 libri nuovi con il telefono: tempo per libro sotto il minuto (mediana), numero di correzioni annotato nelle note di chiusura.
- [x] Tutto il percorso funziona in modalità aereo, a parte la sincronizzazione.
- [x] Dopo il salvataggio, nell'archivio locale non restano foto di frontespizio e colophon, né i loro ritagli.

## Fuori ambito

Elenco dei libri, statistiche, lettura del codice a barre.

## Note di chiusura

**Piano ancora aperto: manca la prova su iPhone.** Per decisione dell'utente (2026-12-28) il lavoro procede senza, ma il piano non si chiude finché non è fatta.

### Prove sui telefoni, annotate prima di scrivere l'interfaccia

- Android: `#/prova-ocr` funziona. L'utente non ha riportato secondi per foto, modello provato, numero di libri né eventuali ricariche della pagina: il limite dei 15 secondi **resta da misurare**, nella prova finale, dove la schermata mostra i secondi di ogni foto.
- iPhone: nessuna prova, il telefono non è disponibile. Restano aperte tutte le voci "iPhone" qui sopra.
- `v6-tiny` resta come riserva fino alla prova su iPhone. Per cambiare motore basta una riga: `modelloOcr` in `src/config.ts`.
- In evidenza nella scheda tutti e tre gli anni: edizione, prima edizione, stampa (confermato dall'utente).

### Interfaccia pronta (2026-12-29)

Verificato in Chromium e WebKit, a 375 e 1280 px: percorso completo con motore finto e GitHub simulato, bozza ripristinata, ritagli che contengono davvero le righe usate, tastiera, testo al 200%, archivio senza foto delle pagine interne. Con il motore **vero** e il server spento si aggiunge un libro inventato dalle foto. Passano 406 test unitari e 63 e2e; uno è saltato in WebKit, come dal piano 4. Le etichette per lo screen reader sono controllate nel codice della pagina, non con VoiceOver o TalkBack.

**Resta da fare, con l'utente:**

- 5 libri nuovi su Android: tempo per libro, secondi per foto, correzioni. Si leggono nella schermata finale e, riassunti, in Impostazioni → Errori di lettura.
- Istruzioni per il testo incollato: nell'app sono generiche finché non si provano su iPhone, Android e Mac.
- Tutte le prove su iPhone, poi la scelta definitiva tra `v5-latin` e `v6-tiny`.

**Scelte e deviazioni:**

- Una quarta etichetta, "Inserito da te", oltre ai tre stati: un valore scritto a mano non è "letto".
- La prima lettura usa il file originale; la foto ridotta a 2400 px (JPEG) serve per vederla, ritagliarla e rileggerla. Sui libri di sviluppo leggere quella ridotta peggiora di poco: 137 campi giusti e 3 sbagliati, contro 139 e 0 in Chromium. Succede dopo aver ruotato o ritagliato una pagina e quando si riprende una bozza non ancora letta.
- Il ritaglio è un rettangolo: non raddrizza la prospettiva. Sulla copertina cambia solo l'immagine salvata e non fa ripartire la lettura.
- Il testo incollato vale al posto della foto del colophon, non si somma.
- Annullando, il tentativo di lettura già iniziato finisce comunque in sottofondo e il risultato si scarta.
- Una sola bozza alla volta.
- Senza GitHub collegato si salva il libro, ma non lettura e voto: non si saprebbe di chi sono.
- Le soglie degli avvisi "sfocata" e "scura" vengono da 60 foto vere: quella della sfocatura confrontandole con copie sfocate apposta, quella del buio solo tenendosi ben sotto la più scura. Possono richiedere un ritocco.
- `modelloOcr` cambiato in `v6-tiny` in una copia: tipi, compilazione e test OCR passano senza altre modifiche.

### Prova finale su Android (2026-12-29)

5 libri nuovi con `v5-latin`, tutti salvati e sincronizzati. Riferito dall'utente: la bozza riprende dopo la chiusura dell'app, il testo incollato funziona, il libro aggiunto in modalità aereo si è sincronizzato da solo, l'app non si è mai chiusa da sola. Titoli e nomi non si scrivono qui: la repository è pubblica.

**Secondi per foto** (18 foto): mediana 3,1, massimo 6,4. Per tipo, mediana e massimo: copertina 3,2 e 4,9; frontespizio 2,6 e 3,0; colophon 4,6 e 6,4; "Finito di stampare" 2,5 (una sola). Motore pronto in 0,8-1,6 s, già scaricato. **Il limite dei 15 secondi è rispettato su Android.**

**Tempo per libro:** 127, 80, 122, 120 e 45 s, mediana **120 s**. **Il criterio "sotto il minuto" non è soddisfatto.** Le letture sommate richiedono circa 6-13 s per libro e vanno in sottofondo: il tempo se ne va quasi tutto tra foto, controllo e correzioni. Un libro è stato inserito una seconda volta (58 s) e poi cancellato dall'utente: non è contato.

**Campi**, sui 15 che l'app prova a leggere:

| Libro  | Accettati | Sbagliati | Vuoti riempiti a mano | Rimasti vuoti |
| ------ | --------- | --------- | --------------------- | ------------- |
| A      | 11        | 0         | 0                     | 4             |
| B      | 10        | 0         | 0                     | 5             |
| C      | 10        | 2         | 1                     | 2             |
| D      | 8         | 3         | 0                     | 4             |
| E      | 9         | 0         | 1                     | 5             |
| Totale | 48        | 5         | 2                     | 20            |

Correzioni fatte dall'utente: **5** (3 valori sbagliati, 2 vuoti). Gli altri **2 valori sbagliati sono stati salvati senza che nessuno se ne accorgesse**: il registro non li contiene, si sono visti rileggendo i libri sincronizzati. "Accettati" non vuol dire quindi verificati: senza le foto delle pagine interne non si possono ricontrollare, né si sa se i campi rimasti vuoti fossero stampati sul libro. Titoli, autori ed editori salvati concordano con le copertine e i 5 ISBN hanno la cifra di controllo giusta. Quattro libri su cinque sono dello stesso editore: il campione è poco vario.

**Errori per causa** (corretti dopo la prova, vedi sotto; le prime tre riprodotte con pagine inventate):

1. **Titolo di sole cifre** (libro D: titolo e autori, gravi). Le righe senza lettere si scartano, quindi il titolo vero non è nemmeno tra le alternative. Il nome dell'autore prende il posto del titolo e come autore resta la persona del copyright, un'erede. L'autore era "da controllare", il titolo sbagliato no (punteggio 0,92).
2. **Nome con una particella non prevista**, come la "i" catalana (libro C: titolo, autori e sottotitolo, gravi). Il nome non è riconosciuto come persona: l'autore resta vuoto. La riga del nome è finita anche dentro il titolo; con le pagine inventate si riproduce solo la mancanza dell'autore. Il titolo giusto era tra le alternative, ed è anche rimasto come sottotitolo: **errore non notato**.
3. **Titolo originale seguito sulla stessa riga da anno ed editore senza "©"** (libro D, dal testo incollato): il valore si porta dietro tutta la riga. **Errore non notato.** Con "©" o con un a capo la regola funziona.
4. **Anno di edizione lasciato vuoto** pur avendo il valore giusto tra le alternative (libro E). Causa ricostruita dopo, vedi sotto.

**Errori gravi su titolo, autori o editore:** 2 libri su 5, con titolo e autori sbagliati o mancanti in entrambi. Editore sempre accettato. Tutti corretti prima del salvataggio.

**Stesso libro letto due volte:** con le seconde foto mancavano l'anno di edizione e il titolo originale, trovati la prima volta. L'esito dipende anche dalla foto.

**Problemi aperti:**

- Tempo per libro: 120 s contro 60.
- Due valori sbagliati ancora nei dati di prova (un sottotitolo e un titolo originale): si correggono quando il piano 6 permetterà di modificare un libro.
- Il registro non dice quali campi sono stati accettati o lasciati vuoti: per contarli serve la repository dei dati.
- Istruzioni per il testo incollato su Android, indicate dall'utente il 2026-12-29 e **da verificare**: aprire la foto in Google Foto, toccare Lens, selezionare il testo, copiarlo, incollarlo nell'app. Finché non sono verificate, nell'app restano quelle generiche. Da verificare anche se Lens invia la foto a Google: in quel caso le istruzioni devono dirlo, perché l'app promette che le foto si leggono sul dispositivo. iPhone e Mac: ancora da provare.
- Tutte le prove su iPhone.

**Difetto corretto:** dopo il salvataggio "Vai alla libreria" apriva una pagina senza libri. Ora la Libreria mostra un elenco essenziale (titolo, autori, editore, anno), in attesa del piano 6.

### Regole corrette dopo la prova su Android (2026-12-29)

Ogni regola ha test su libri inventati, scritti prima e visti fallire, compresi i casi in cui **non** deve scattare.

- **Titolo di sole cifre:** ammesso se è grande almeno 0,6 volte la riga maggiore e, sul frontespizio, non sta in fondo, dove c'è l'anno di stampa. Prezzi, codici a barre e numeri di collana restano fuori.
- **Particelle straniere** nei nomi: aggiunte `i`, `do`, `das`, `ter`, `te`, `zum`, `zur`, `vom`, `av` (le altre c'erano già). La `i` vale solo dopo nome e cognome, perché altrove è un articolo. In un nome tutto maiuscolo tornano minuscole, tranne `DE` e `DA`, ambigue con l'italiano.
- **Titolo originale:** si ferma prima di un anno o di un editore, anche senza "©". Un anno dentro il titolo resta. Un editore straniero fuori elenco si riconosce solo se c'è anche una data.
- **Anno di edizione vuoto:** nel codice un anno può restare tra i suggerimenti solo se la riga dell'edizione nomina una collana diversa da quella in copertina. Il testo del colophon non è conservato, quindi il nome esatto non si può vedere. La regola resta per le collane davvero diverse (piano 2); se invece sono della **stessa linea**, cioè il nome di una collana dell'elenco apre entrambe, l'anno si compila **"da controllare"**.
- **Sottotitolo:** scartato se è contenuto nel titolo o quasi uguale, anche quando il titolo si corregge a mano nella scheda.
- **Eredi nel ©:** se copertina o frontespizio indicano un altro nome non si propongono, nemmeno tra i suggerimenti. Altrimenti restano, "da controllare": a volte la formula nomina proprio l'autore.

**Verifica:** gruppo sviluppo identico a prima, campo per campo: 139 giusti e 0 sbagliati con Chromium, 137 e 2 con WebKit. Le righe vere conservate nel registro, riprovate solo in locale, ora danno i valori giusti. **Non è una nuova misura:** quei libri ormai sono noti, per saperlo servono libri mai visti. Il gruppo di verifica non è stato rieseguito.

**Tempo per libro:** le modifiche decise sono qui sotto. Il frontespizio non si può togliere: sul gruppo sviluppo, senza, i campi giusti scendono da 139 a 127 su 13 libri e un titolo viene sbagliato; senza la lettura della copertina a 132, senza colophon a 68.

### Meno tempo per libro (2026-12-29)

Delle sei proposte l'utente ha scelto queste quattro. Restano fuori, per sua decisione, l'eliminazione di "Continua" e la fotocamera dentro l'app. L'estetica è rimandata al piano 6.

- **Tempi separati.** Il registro aggiunge i secondi per le foto (o il testo incollato) e quelli per il controllo, visibili dopo il salvataggio e, come mediane, in Impostazioni. Chi torna alle foto somma il tempo a quello delle foto. L'attesa delle letture dopo "Continua" conta come controllo; stato e voto non contano. Bozze e voci di prima si leggono ancora, senza i tempi separati.
- **Un pulsante solo**, "Scatta la prossima", in una barra fissa con "Galleria" e "Continua". Propone copertina, frontespizio, colophon e "Finito di stampare"; "Passa a questa" cambia ordine. I riquadri restano per rivedere, rifare, ruotare e ritagliare. La foto va sempre alla pagina chiesta al tocco. La barra ripete quali foto sono da rivedere, perché il riquadro con l'avviso può essere fuori dallo schermo. Su schermi molto bassi la barra non è fissa.
- **Un ritaglio per riga**, con accanto tutti i valori letti lì. Un dettaglio che viene dalla stessa riga di un campo in evidenza (per esempio la collana, con gli anni) sale tra i dati principali e si modifica senza aprire la sezione. I gruppi seguono i valori proposti: un campo non si sposta mentre lo si scrive. Se si sceglie un'altra possibilità, il suo ritaglio compare sotto il campo.
- **Stato e voto dopo il salvataggio**, salvati a ogni scelta. Passando oltre non si possono più indicare fino al piano 6.

Con il libro inventato dei test, su uno schermo da Pixel 7, la scheda passa da 3,6 a 3,2 schermate e da 13 a 11 ritagli e miniature: meno di quanto sperato, perché lì solo una riga si ripeteva. **Il tempo vero non è ancora misurato:** il criterio "sotto il minuto" resta aperto fino a una nuova prova con il telefono.
