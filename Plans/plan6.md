# Piano 6 - Aspetto, libreria, letture, amici

Stato: in corso
Dipende da: 4, 5

## Obiettivo

Trasformare l'app da strumento di prova in qualcosa che si apre volentieri ogni giorno: una libreria bella da guardare, con cosa sto leggendo, cosa ho letto e cosa ne pensano gli amici.

## Prima di iniziare (utente)

- [ ] Copiare la cartella `samples/stile/` consegnata con questo piano. Contiene le bozze approvate e titoli di libri personali: **resta fuori da git**.
- [ ] Avere nel ramo `prova` almeno 10 libri aggiunti con l'app.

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
- [ ] Variabili CSS per tutti i colori e le misure di `stile.md`, attivate da `data-aspetto` sulla radice. Nessun colore scritto direttamente nei componenti.
- [ ] Caratteri dai pacchetti `@fontsource`, serviti dal nostro sito: niente Google Fonts. La licenza OFL è ammessa per i caratteri. Solo i pesi e i sottoinsiemi usati, `latin` e `latin-ext` (servono č, š, ł, ř).
- [ ] Applicare lo stile a **tutte** le pagine esistenti, compresi Aggiungi, scheda di conferma, Impostazioni, conflitti e collegamento a GitHub.
- [ ] Icona dell'app ridisegnata nello stesso stile: originale, semplice, leggibile a 48 px.

**Scelta dell'aspetto**
- [ ] Pulsante in Libreria e voce in Impostazioni. Cambia subito, senza ricaricare.
- [ ] È una preferenza del dispositivo: resta in locale e non si sincronizza.
- [ ] Il primo disegno della pagina usa già l'aspetto scelto, senza lampi dell'altro.

**Vetrina**
- [ ] In alto il libro in lettura, grande, con "L'ho finito" e "Apri la scheda". Se sono più di uno, gli altri accanto; se non ce n'è nessuno, il riquadro non compare.
- [ ] Griglia di copertine 2:3 con titolo e autore sotto, segnalibro sui libri letti.

**Scaffale**
- [ ] Libri di costa su mensole, divisi per stato. Toccando un dorso il libro si solleva e la sua copertina compare in evidenza, con "Apri la scheda".
- [ ] Colore del dorso preso dalla copertina con `colori.ts`; senza immagine, lo stesso colore del cartoncino. Il titolo ha sempre contrasto di almeno 4,5:1.
- [ ] Spessore dal numero di pagine se noto, altrimenti ricavato dall'`id`. Altezza ricavata dall'`id`. Sempre uguali su ogni dispositivo.
- [ ] Il colore calcolato si conserva in locale: non ricalcolarlo a ogni apertura e non aggiungerlo ai dati condivisi.
- [ ] Ogni dorso è un pulsante vero, con titolo e autore letti dagli screen reader, e si scorre con le frecce.

**Per entrambi**
- [ ] Filtri: Tutti, In lettura, Da leggere, Letti, Abbandonati. Si nascondono quelli vuoti.
- [ ] Ordinamento per data di lettura, titolo, autore (per cognome), voto, data di aggiunta.
- [ ] Ricerca semplice per titolo, autore ed editore. Quella completa è nel piano 7.
- [ ] Elenco virtualizzato: fluido con 2.000 libri.
- [ ] Libreria vuota: una frase e il pulsante per aggiungere il primo libro.

### Parte B - Copertine belle

- [ ] **Raddrizzamento**: dai quattro angoli della copertina si ricostruisce la vista frontale con un'omografia su canvas. Codice nostro, poche decine di righe, funzione pura con test.
- [ ] Il programma propone gli angoli da solo; l'utente li trascina se sbagliano, con una lente d'ingrandimento sotto il dito. Se non li trova, parte da un rettangolo leggermente rientrato.
- [ ] Correzione leggera di luce e dominante gialla, con un interruttore "Colori originali". Non deve cambiare il colore vero di una copertina tutta colorata.
- [ ] Risultato in proporzione reale del libro, non forzato a 2:3: è la griglia a gestire le differenze.
- [ ] **Cambia immagine**, dalla scheda di ogni libro: rifai la foto, carica un file dalla galleria o incollalo dagli appunti. Stesso ritaglio e stessi limiti del piano 3 (600 px, circa 100 kB, niente EXIF).
- [ ] La copertina è condivisa: se è stata messa da un amico, avvisare prima di sostituirla. La cronologia di git conserva la precedente.
- [ ] Togliere la copertina riporta al cartoncino.
- [ ] Ritoccare le copertine già salvate, partendo dall'immagine esistente.

### Parte C - Scheda, letture, amici, diario

**Scheda del libro**
- [ ] Copertina grande e tutti i dati dell'edizione; i campi vuoti non si mostrano.
- [ ] La mia lettura: stato, date, voto, recensione, etichette. "Inizio" e "Finito" propongono la data di oggi.
- [ ] Riletture: più letture dello stesso libro, dalla più recente.
- [ ] Letture e recensioni degli amici, in sola lettura.
- [ ] Modifica dei dati del libro: è condivisa, quindi mostra chi l'ha modificato per ultimo.
- [ ] Cancellazione secondo le regole del piano 3, con conferma e possibilità di annullare.
- [ ] "Ne ho una copia": aggiorna `copie` nel proprio file utente. La scheda mostra chi possiede il libro.

**Voti e recensioni**
- [ ] Mezze stelle, usabili con tocco e tastiera, con il valore scritto accanto (`4,5`).
- [ ] Recensione in testo semplice con gli a capo rispettati. **Mai interpretata come HTML.**
- [ ] "Contiene spoiler": testo coperto finché non si tocca. Aggiungere `spoiler` allo schema della lettura; se manca vale falso.
- [ ] Salvataggio automatico mentre si scrive, ma sincronizzazione solo quando ci si ferma: niente un commit per ogni parola.

**Amici**
- [ ] Ultime attività ricavate dalle letture: iniziato, finito, recensito.
- [ ] Pagina di ogni amico: i suoi libri, nell'aspetto scelto da chi guarda, e quanti ne abbiamo in comune.
- [ ] "Anch'io": aggiunge ai miei un libro già inserito da un amico, senza rifare le foto.
- [ ] Nome visibile modificabile in Impostazioni.
- [ ] Spiegazione in Impostazioni: tutto ciò che si scrive è visibile agli amici collegati e resta nella cronologia di git anche dopo la cancellazione.

**Diario**
- [ ] Le mie letture finite, dalla più recente, per anno e mese, con copertina, voto e prime parole della recensione.
- [ ] Date parziali: `2026` va in fondo all'anno sotto "Senza mese". Le letture senza data hanno un gruppo a parte.

**Statistiche**
- [ ] Per anno: libri letti, pagine (dicendo per quanti libri mancano), voto medio, autori, editori e generi più letti.
- [ ] Una data parziale come `2026` conta nell'anno, non in un mese.

## Criteri di accettazione

Parte A
- [ ] Le due viste affiancate alle bozze di `samples/stile/`, a 390 e 1280 px: stesse proporzioni, colori e caratteri. Le differenze volute sono spiegate all'utente.
- [ ] Test e2e in Chromium e WebKit: cambio aspetto, filtri, scelta di un dorso con tocco e tastiera, scelta ricordata dopo la riapertura.
- [ ] Nessuna richiesta di rete verso terzi e nessuna violazione della CSP.
- [ ] Contrasto di almeno 4,5:1 verificato con uno strumento, in ogni aspetto e tema. Testo ingrandito al 200% senza perdite.
- [ ] Con 2.000 libri finti lo scorrimento è fluido sul telefono dell'utente, in entrambi gli aspetti.

Parte B
- [ ] Test del raddrizzamento su un'immagine sintetica deformata: scarto massimo di 2 px sugli angoli.
- [ ] Sulle foto di copertina di `samples/`: in quante gli angoli proposti vanno bene senza correzioni. Riportare il numero, senza soglia.
- [ ] Una copertina uniforme molto colorata non perde il suo colore.
- [ ] Nessun EXIF nelle immagini salvate.

Parte C
- [ ] Test e2e: aggiungo, inizio, finisco, voto, recensisco; il risultato è corretto su un secondo dispositivo simulato.
- [ ] Test: una recensione con `<script>` o tag HTML appare come testo.
- [ ] Test: Diario e Statistiche corretti con riletture, date parziali e libri abbandonati.
- [ ] L'utente, e se possibile un amico, usano l'app per qualche giorno sul ramo `prova`. Problemi raccolti nelle note di chiusura.

## Fuori ambito

Commenti alle recensioni, notifiche, Obiettivi, Atlante, ricerca automatica delle copertine, copertine illustrate generate.

## Note di chiusura

_(da compilare al termine)_
