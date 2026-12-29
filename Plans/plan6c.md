# Piano 6c - Amicizie

Stato: in corso
Dipende da: 6b (Parti A e B, anche se restano le prove con persone vere)

## Obiettivo

Persone di compagnie diverse usano la stessa app senza vedersi i libri. Chi entra vede **i nomi** degli iscritti; per vedere una libreria chiede l'amicizia e aspetta che l'altra persona accetti.

## Decisione già presa

**L'app nasconde, non cifra.** Tutti hanno la stessa chiave, quindi i dati arrivano su ogni dispositivo e una persona esperta potrebbe leggerli. L'utente lo ha scelto sapendolo: sono libri, e gli invitati sono persone che conosce. Perciò nei testi si dice "gli altri non vedono la tua libreria", **mai** "privata", "segreta" o "protetta".

## Regole

- L'amicizia è reciproca: o si vedono entrambi, o nessuno dei due.
- Chi non è amico vede solo il nome: niente libri, copertine, numeri, attività, "chi altro ce l'ha", "in comune".
- Rifiutare non avvisa nessuno: per chi ha chiesto, la richiesta resta "inviata".
- Togliere un'amicizia è immediato, vale per entrambi e non avvisa.
- Chi invita e chi è invitato sono amici da subito.
- Le copie già fatte con "Anch'io" restano a chi le ha fatte.
- **Chi amministra il circolo è amico di tutti, sempre.** L'amicizia con lui è automatica, vale nei due sensi e non si può togliere né rifiutare. È una scelta dell'utente, a una condizione: **chi entra deve saperlo prima**, e poterlo rileggere quando vuole. Mai un accesso nascosto.

## Attività

### Dati
- [x] Nuovo campo `amicizie` in `utenti/<login>.json`: ciò che **questa** persona ha deciso verso ciascuna altra. Ognuno scrive solo nel proprio file: la relazione si ricava confrontando i due lati.
- [x] Funzione pura in `src/dominio/amicizie.ts` che, dati i due lati, restituisce: nessuna, inviata, ricevuta, amici. Casi da coprire:
  - accettare, rifiutare, annullare una richiesta;
  - richieste incrociate, fatte da entrambi prima di sincronizzare: diventano subito amici;
  - A toglie l'amicizia mentre il "sì" di B è ancora scritto: **non** deve sembrare una nuova richiesta di B;
  - dopo un rifiuto o una rimozione, l'altro può chiedere di nuovo, e si distingue dalla richiesta vecchia.
- [x] Per distinguere richieste vecchie e nuove usare un contatore, non l'ora: gli orologi dei telefoni possono essere sbagliati.
- [x] Due dispositivi della stessa persona che decidono su persone diverse non creano conflitti: fusione voce per voce.
- [x] `utente` conserva già i campi sconosciuti: verificare con un test che una versione vecchia dell'app non cancelli `amicizie`.

### Chi amministra
- [x] Il login di chi amministra sta nel file comune del circolo, scritto dalla sua app. Uno solo. Finché non c'è, valgono le regole normali.
- [x] La relazione con lui è sempre "amici", qualunque cosa dicano i due lati. Nella sua pagina, al posto di "Togli l'amicizia", c'è scritto che gestisce il circolo e quindi vede tutte le librerie.
- [x] Nella pagina di benvenuto dell'invito, **prima** del pulsante "Entra" e anche nel percorso iPhone: "<Nome>, che gestisce il circolo, vede la libreria di tutti. Gli altri la vedono solo se diventate amici."
- [x] La stessa frase in Impostazioni e nella pagina Amici.
- [x] Chi è già iscritto la legge una volta, alla prima apertura della nuova versione.
- [x] Può leggere, non modificare: le librerie altrui restano in sola lettura anche per lui.

### Chi c'è già
- [x] Chi usa l'app oggi è amico di tutti gli altri che ci sono oggi, senza fare nulla. Il campo mancante vuol dire "profilo di prima": due profili di prima sono amici. Chi viene invitato da ora in poi nasce con il campo presente.
- [x] Coprire il periodo in cui uno ha già aggiornato l'app e l'altro no.
- [x] Un invito già mandato ma non ancora usato deve funzionare come quelli nuovi: amico di chi ha invitato, non degli altri.

### Un solo filtro
- [x] La visibilità si decide **in un punto solo**, tra l'archivio e l'interfaccia, non in ogni pagina: chi legge libri e letture altrui passa da lì. Oggi lo fanno Amici, pagina dell'amico, scheda del libro, attività, "chi altro ce l'ha", "in comune", `SchedaLibro` in Aggiungi.
- [x] Un test che fallisce se un file di `src/ui/` legge i libri di altri senza passare dal filtro.
- [x] Aprendo direttamente l'indirizzo della libreria o del libro di chi non è amico: una pagina con il nome e "Chiedi l'amicizia", senza rivelare se il libro esiste.
- [x] Le copertine di chi non è amico non si scaricano. Quelle già scaricate si eliminano quando finisce l'amicizia, se non sono anche mie.
- [x] L'esportazione contiene solo i miei dati, come già ora.

### Pagina Amici
- [x] In quest'ordine: richieste ricevute, se ce ne sono; i miei amici e le loro attività; "Altre persone", con i soli nomi e **Chiedi l'amicizia**.
- [x] Richiesta ricevuta: nome, **Accetta**, **Rifiuta**. Con una riga che spiega che accettando ci si vede a vicenda.
- [x] Richiesta inviata: "Hai chiesto l'amicizia", con **Annulla**.
- [x] Sulla pagina di un amico: **Togli l'amicizia**, con conferma.
- [x] Un numero sull'icona Amici per le richieste in attesa, letto anche dagli screen reader. Nessuna notifica del telefono.
- [x] Chi non ha ancora amici: una frase che invita a chiedere l'amicizia, non una pagina vuota.
- [x] Due persone con lo stesso nome si devono poter distinguere: consigliare il cognome in Inviti e in "Il tuo nome".

### Testi
- [x] Riscrivere "Che cosa vedono gli amici" in Impostazioni: cosa vedono gli amici, cosa vedono gli altri (solo il nome), e in una frase onesta che i dati stanno nello stesso archivio e chi sa come fare potrebbe leggerli.
- [x] Pagina di benvenuto dell'invito: una riga che spiega le amicizie, senza parole tecniche.
- [x] Aggiornare `CLAUDE.md`.

### Correzioni dalle prime prove
- [ ] Le problematiche emerse con i primi amici, se l'utente le indica lanciando il piano.

## Criteri di accettazione

- [x] Test con quattro persone inventate, due compagnie e chi amministra: ognuno vede solo i propri amici, in **ogni** pagina che mostra dati altrui; chi amministra vede tutti, e tutti vedono lui.
- [x] Test: la frase su chi amministra compare prima di entrare, su Android, su iPhone e con il codice incollato.
- [x] Test di sequenze casuali di richieste, rifiuti, rimozioni e sincronizzazioni in ordine qualsiasi: i due lati concordano sempre su amici o non amici, e nessuno vede una libreria senza il "sì" di entrambi.
- [x] Test: dopo la rimozione le attività, le copertine e i conteggi dell'altra persona spariscono da tutte le pagine.
- [x] Test: gli utenti di oggi restano amici tra loro con qualunque ordine di aggiornamento dell'app.
- [x] Test: una versione vecchia dell'app che scrive il profilo non perde `amicizie`.
- [x] Controllato su una copia del ramo `prova`, senza scriverci: le persone presenti si vedono ancora tutte tra loro.
- [ ] Utente: una persona nuova entra, non vede i libri degli altri, chiede un'amicizia e la ottiene.

## Fuori ambito

Cifratura, gruppi, blocco di una persona, notifiche, amicizie a senso unico, singoli libri nascosti.

## Note di chiusura

Codice e test completi il 2026-12-29. Resta la prova dell'utente con una persona nuova, e nessuna correzione dalle prime prove è stata ancora indicata: per questo lo stato è `in corso`.

### Scelte
- Ognuno scrive in `amicizie.verso.<login>` che cosa ha detto (`si`, `rifiuto`, `tolta`), a che `volta`, e fino a quale volta dell'altro ha `chiuse`. Un «sì» vale solo se è più nuovo dell'ultima chiusura dell'altro; amici se valgono tutti e due.
- Fusione tra dispositivi per persona, mai un conflitto; nel dubbio vince il «no».
- Profilo senza `amicizie`: è di prima. L'app aggiornata scrive `diPrima: true` nel proprio. Un profilo senza il campo, senza dispositivi né libri è un invito mai usato: chi lo apre nasce amico solo di chi gestisce.
- Il filtro è `src/archivio/visibili.ts`. I tipi tolgono all'interfaccia le letture dirette dell'archivio, e `soloVisibili.test.ts` controlla i sorgenti.
- L'invito porta anche il nome di chi gestisce (formato 2), così la frase compare prima di qualunque richiesta di rete.

### Deviazioni
- **Libro di un non amico**: la pagina non mostra il nome né "Chiedi l'amicizia". È identica a quella di un libro inesistente, perché il nome avrebbe rivelato che il libro c'è. La pagina della **libreria** invece mostra nome e pulsante.
- Con un link mandato prima di questo piano il benvenuto dice "Chi gestisce il circolo" senza il nome: quel link non lo contiene. L'app lo dice con il nome alla prima apertura.

### Limiti noti
- Chi non ha ancora aggiornato l'app continua a vedere tutto, e non può aprire i link nuovi: si risolve da sé al primo aggiornamento.
- Chi è entrato con il proprio token, non ha libri e non ha ancora aggiornato non si distingue da un invito mai usato: torna amico appena aggiorna.
- Se uno annulla la richiesta mentre l'altro la accetta, senza rete, a chi ha annullato appare una richiesta ricevuta. Nessuno vede nulla senza un nuovo sì.

### Verifiche
- Sequenze casuali: 1.200 semi su quattro dispositivi con sincronizzazioni interrotte, 5.000 sulla sola logica.
- Compatibilità provata con il codice vero della versione pubblicata: riscrive il profilo e `amicizie` resta.
- Copia del ramo `prova` letta senza scriverci, in due ordini di aggiornamento: chi c'è si vede ancora, libri, letture e copertine identici byte per byte. La copia è stata cancellata.
- Nel browser (Chromium e WebKit): due compagnie e chi gestisce in ogni pagina, richieste, rifiuto, rimozione, frase prima di "Entra" su Android, iPhone e con il codice incollato.
