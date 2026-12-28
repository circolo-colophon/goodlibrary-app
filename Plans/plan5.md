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

- [ ] Quattro riquadri: copertina, frontespizio, colophon, "Finito di stampare" (facoltativo). Tutti facoltativi, in qualsiasi ordine, con un disegno che mostra quale pagina cercare.
- [ ] Su telefono: scelta tra fotocamera e galleria. Su computer: file, trascinamento, incolla dagli appunti.
- [ ] Anteprima con ruota, ritaglia e rifai.
- [ ] Avviso, non blocco, se la foto è sfocata o troppo scura.
- [ ] L'OCR parte appena una foto è pronta, mentre si scatta la successiva. Avanzamento visibile e annullabile.
- [ ] Immagini elaborate una alla volta e memoria liberata subito: iOS chiude le pagine che ne usano troppa.

### Testo incollato

- [ ] Casella "Incolla il testo del colophon", che usa lo stesso algoritmo.
- [ ] Istruzioni brevi: su iPhone tocco nel campo → "Scansiona testo"; su Android copia da Google Lens; su Mac copia da Anteprima. Verificare le istruzioni sui dispositivi reali prima di scriverle.

### Conferma

Nel piano 2 nessuno dei valori sbagliati era segnalato come incerto: il punteggio non basta a dire che un campo è giusto. La schermata deve quindi rendere immediato il controllo di **tutti** i valori.

- [ ] Scheda precompilata. In evidenza titolo, autori, editore e anni (edizione, prima edizione, stampa).
- [ ] Gli altri campi stanno sotto "Altri dettagli", ma i loro valori **restano visibili senza aprire nulla**: aprire la sezione serve solo a modificarli. Anche lì si vedono stato e ritaglio.
- [ ] Tre stati, distinguibili non solo dal colore: **letto**, **da controllare** (punteggio basso), **vuoto**. **Nessun campo è mai mostrato come "sicuro"**, né a parole né con segni che lo suggeriscano, come una spunta verde. Rinominare di conseguenza `SOGLIA_SICURA` nel codice.
- [ ] Accanto a ogni valore letto o da controllare si vede **sempre**, senza toccare nulla, il **ritaglio della foto** da cui viene. Il ritaglio segue il verso della pagina scelto da `leggiFoto` e si ingrandisce con un tocco.
- [ ] Il ritaglio comprende tutte le righe usate: un titolo su tre righe, o "Prima edizione..." con la data sulla riga dopo. Oggi `prova` indica solo la prima riga: va estesa.
- [ ] Se il valore viene dal testo incollato, al posto del ritaglio si vede la riga di testo.
- [ ] Toccando un campo compaiono le **alternative** trovate, ciascuna con il proprio ritaglio. Un campo vuoto con dei suggerimenti lo dice.
- [ ] Funzione "Prendi dal testo": elenco delle righe lette, un tocco assegna la riga al campo.
- [ ] Completamento automatico di autori, editori, collane e traduttori già in libreria.
- [ ] Titolo obbligatorio, tutto il resto no.
- [ ] Ritaglio della copertina con angoli trascinabili. Si salva solo quella: **le foto di frontespizio e colophon si eliminano dopo la conferma**.
- [ ] Nella stessa schermata, in modo facoltativo: stato della lettura e voto.

### Robustezza

- [ ] Inserimento del tutto manuale, senza foto.
- [ ] Bozza salvata a ogni passo: chiudendo l'app si riprende da dove si era.
- [ ] Controllo semplice dei doppioni (stesso titolo e autore normalizzati), con avviso. La versione completa è nel piano 7.
- [ ] Se l'OCR fallisce, si passa alla scheda vuota con le foto accanto.

### Imparare dagli errori

- [ ] Salvare **solo in locale** le differenze tra valore proposto e confermato.
- [ ] In Impostazioni, "Esporta errori di lettura": un file che l'utente può mettere in `samples/` per migliorare le regole.

## Criteri di accettazione

- [ ] Test e2e del percorso completo con un motore OCR finto, in Chromium e WebKit, a 375 px e 1280 px di larghezza.
- [ ] Test: chiusura e riapertura a metà, bozza ripristinata.
- [ ] Test: ogni valore proposto ha accanto il suo ritaglio, o la riga di testo incollato; i valori di "Altri dettagli" si leggono a sezione chiusa; nessun campo è presentato come sicuro.
- [ ] Usabile da tastiera, con etichette lette dagli screen reader e testo ingrandito al 200%.
- [ ] Utente, 5 libri nuovi con il telefono: tempo per libro sotto il minuto (mediana), numero di correzioni annotato nelle note di chiusura.
- [ ] Tutto il percorso funziona in modalità aereo, a parte la sincronizzazione.
- [ ] Dopo il salvataggio, nell'archivio locale non restano foto di frontespizio e colophon, né i loro ritagli.

## Fuori ambito

Elenco dei libri, statistiche, lettura del codice a barre.

## Note di chiusura

**Piano ancora aperto: manca la prova su iPhone.** Per decisione dell'utente (2026-12-28) il lavoro procede senza, ma il piano non si chiude finché non è fatta.

### Prove sui telefoni, annotate prima di scrivere l'interfaccia

- Android: `#/prova-ocr` funziona. L'utente non ha riportato secondi per foto, modello provato, numero di libri né eventuali ricariche della pagina: il limite dei 15 secondi **resta da misurare**, nella prova finale, dove la schermata mostra i secondi di ogni foto.
- iPhone: nessuna prova, il telefono non è disponibile. Restano aperte tutte le voci "iPhone" qui sopra.
- `v6-tiny` resta come riserva fino alla prova su iPhone. Per cambiare motore basta una riga: `modelloOcr` in `src/config.ts`.
- In evidenza nella scheda tutti e tre gli anni: edizione, prima edizione, stampa (confermato dall'utente).
