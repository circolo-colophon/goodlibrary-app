# Piano 7 - Aggiungere in fretta, doppioni, ricerca

Stato: in corso (Parte A pronta, mancano le prove dell'utente; Parti B e C completate)
Dipende da: 6, 6b, 6c (anche se restano le prove con persone vere)

Sostituisce la prima versione, scritta quando la libreria era una sola per tutti.

## Obiettivo

1. **Aggiungere un libro deve pesare meno.** È la prima cosa che ha detto il primo amico. Oggi si fanno sempre tre foto e un controllo completo: mediana di 120 secondi nella prova del 29/12/2026, di cui solo 6-13 di lettura.
2. Riconoscere i doppioni nella propria libreria e distinguere le edizioni.
3. Trovare un libro in fretta, nella propria libreria e in quelle degli amici.

Il lavoro è in tre parti. **Alla fine di ognuna fermarsi, chiedere l'ok per il push e aspettare il parere dell'utente.**

## Regole che valgono ovunque

- I libri altrui si leggono **solo** dal filtro delle amicizie (piano 6c): mai suggerire, contare o lasciar intuire un libro di chi non è amico.
- Tutto sul dispositivo, senza rete e senza servizi esterni. L'ISBN resta un indizio, mai una chiave.
- Nulla si copia, si unisce o si completa senza una conferma.
- La strada completa di oggi, con tre foto e tutti i ritagli, resta e non perde precisione.

## Parte A - Aggiungere in fretta

### Prima, capire dove va il tempo
- [ ] Leggere i tempi separati già registrati (foto, controllo). Se bastano, riportarli qui; se no chiedere all'utente e agli amici lo screenshot delle mediane in Impostazioni. **Non** aspettarli per iniziare.

### Una foto sola, se il libro c'è già
Appena letta la copertina, cercarla tra i miei libri e quelli degli amici.

- [x] Confronto sul **testo** letto dall'OCR con titolo e autori dei libri visibili, tollerando gli errori dell'OCR. Funziona anche se la copertina dell'amico non è ancora stata scaricata.
- [x] Confronto sull'**immagine** raddrizzata, su tutti i libri visibili e indipendente da quello sul testo: ne basta uno dei due. Un'impronta di struttura e colori, scritta da noi, senza modelli nuovi. Ordina anche i candidati e riconosce un'edizione con la grafica diversa. Se titolo e autore letti con buona sicurezza sono di un altro libro, l'immagine da sola non basta: nella stessa collana la grafica è spesso la stessa.
- [x] Il riquadro compare mentre si continua a fotografare, e non blocca nulla. Al massimo tre candidati.
- [x] **Ce l'ha un amico**: "Ce l'ha Bea. È la stessa edizione?", con le due copertine affiancate, editore, collana e anno.
  - **Sì, è questa**: copia i dati come "Anch'io" e chiede solo a che punto sono e il voto. Come copertina propone la mia foto, con la sua come alternativa.
  - **È un'altra edizione**: copia solo ciò che riguarda l'opera (titolo, autori, titolo originale, generi) e si prosegue con le foto.
  - **No**: il riquadro sparisce e non torna per questo libro.
- [x] `ristampa` e `annoStampa` **non** si copiano: sono della copia dell'amico. Deciso con l'utente: vale anche per "Anch'io".
- [x] **Ce l'ho già**: "Sembra che tu ce l'abbia già", con le due copertine. "Sì, apri la mia scheda" (dove c'è "Aggiungi una rilettura"; la bozza si butta solo se lo si conferma), "È un'altra edizione", "No, è un altro libro".

### Aggiunta veloce
- [x] Dopo la copertina, se titolo e autore sono letti, accanto a "Continua" c'è **Salva e completa dopo**. Si controllano solo quei due campi, più stato e voto.
- [x] Prima di costruirla, misurare sul gruppo sviluppo quante volte titolo e autore sono giusti **dalla sola copertina**. Se è meno dell'80% per uno dei due, fermarsi e dirlo all'utente.
- [x] Il libro è segnato come **da completare**: si vede nella scheda e c'è un filtro in Libreria. Nella Libreria degli amici il segno non compare.
- [x] Dalla scheda, **Completa con le foto**: frontespizio e colophon, stessa lettura e stessi ritagli. Riempie i campi vuoti; se un valore già presente è diverso, si sceglie.
- [x] Il segno sparisce completando, oppure con "Va bene così".
- [x] Dopo il salvataggio, **Aggiungi un altro** riparte subito dalla copertina: chi comincia ha tanti libri da inserire di fila.

### Controllo più corto
- [x] Il pulsante per salvare sta in una barra fissa in basso, sempre raggiungibile, con quanti campi restano da controllare.
- [x] Toccando quel numero si va al primo campo da controllare, poi al successivo.
- [x] I dati principali stanno in una schermata su un telefono di 390 x 844, quando non ci sono campi da controllare.
- [x] Nessun campo torna a chiamarsi "sicuro": vale la decisione del piano 5.

### Criteri di accettazione della Parte A
- [x] Test: il riquadro non propone mai un libro di chi non è amico, nemmeno se l'amicizia finisce durante l'aggiunta.
- [x] Almeno 40 copertine inventate, con titoli simili, stesso autore, volumi di una serie ed errori OCR: nessun libro diverso proposto come primo candidato quando quello giusto c'è, e nessuna proposta sotto una soglia ragionevole quando non c'è.
- [x] Sulle foto di `samples/`: quante copertine ritrovano il proprio libro tra tutti gli altri. Riportare il numero.
- [x] La ricerca richiede meno di 300 ms con 2.000 libri visibili.
- [x] L'estrazione completa dà sul gruppo sviluppo gli stessi risultati di prima.
- [ ] Utente, con il telefono: tempi per 3 libri copiati da un amico, 3 veloci e 3 completi. Obiettivi: 20, 40 e 90 secondi. **Se non si raggiungono, riportare i numeri veri**, senza ritoccare gli obiettivi.
- [ ] Il primo amico riprova e dice se è cambiato qualcosa.

## Parte B - Doppioni ed edizioni

Ora ogni libreria è separata: un doppione può esistere solo tra i **miei** libri.

### Confronto (`src/dominio/confronta.ts`)
- [x] Funzione pura che restituisce una classe e un punteggio:

| Classe | Segnali |
|---|---|
| Stessa edizione | titolo, autore, editore, collana e anno di edizione concordi |
| Altra edizione | titolo e autore concordi, o stesso titolo originale e autore; editore, collana o anno diversi |
| Diverso | tutto il resto |

- [x] Tollerare errori dell'OCR, sottotitoli presenti da una sola parte, `Umberto Eco` ed `Eco, Umberto`, iniziali puntate, traslitterazioni diverse dello stesso autore russo.
- [x] Un campo mancante non è un disaccordo: abbassa la certezza, non la somiglianza. Conta molto per i libri "da completare".
- [x] Due **tirature** della stessa edizione non sono edizioni diverse: `ristampa`, `annoStampa` e il testo di `edizione` non contano nel confronto. Alcuni editori chiamano "edizione" la tiratura.
- [x] I volumi di una serie (`vol. 1`, `II`, `parte seconda`) non sono mai lo stesso libro.
- [x] ISBN uguale: indizio a favore, mai prova. ISBN diverso: nessuna penalità.
- [x] Sostituisce i confronti provvisori in `doppioni.ts` e `stesso.ts`, che non devono restare in due versioni.

### Dove si usa
- [x] All'aggiunta, al posto dell'avviso attuale: "Ce l'hai già" oppure "Hai un'altra edizione".
- [x] In "Chi altro ce l'ha" e "in comune": distinguere chi ha la stessa edizione da chi ne ha un'altra. Le recensioni valgono per entrambe.
- [x] Nella scheda, "Altre edizioni" tra i miei libri.

### Unire due doppioni
- [x] Impostazioni → "Possibili doppioni", solo se ce ne sono. "Non sono doppioni" si ricorda, anche sugli altri miei dispositivi.
- [x] Unione campo per campo, con le due copertine. Letture, recensioni ed etichette passano tutte al libro che resta.
- [x] Una sola sincronizzazione, con "Annulla" finché l'app è aperta.
- [x] Le copie fatte dagli amici con "Anch'io" non cambiano. Se il libro eliminato era l'origine di una copia, "chi altro ce l'ha" continua a riconoscerla.

### Criteri di accettazione della Parte B
- [x] Almeno 60 coppie inventate, divise tra le tre classi e con tutti i casi elencati: nessuna coppia "diversa" classificata "stessa edizione", almeno il 90% giuste.
- [x] Sui libri di `samples/` e su una copia del ramo `prova`, nessun falso doppione.
- [x] Test: unione su un dispositivo mentre un altro aggiunge una lettura al libro eliminato: la lettura non si perde.
- [x] Test: due unioni opposte fatte insieme su due dispositivi non fanno sparire nessuno dei due libri senza un conflitto da decidere.
- [x] Nessun byte dei libri altrui cambia.

## Parte C - Ricerca

- [x] Un'unica casella su titolo, sottotitolo, autori, traduttori, curatori, editore, collana, titolo originale, generi, etichette. Risultati mentre si scrive.
- [x] Senza distinzione di maiuscole e accenti, tollerante a un errore di battitura nelle parole di almeno 5 lettere.
- [x] Filtri combinabili oltre allo stato: voto, anno di lettura, genere, etichetta, da completare. Raccolti in un solo pannello, con il numero di quelli attivi e "Togli i filtri". Si mostrano solo quelli che hanno qualcosa da filtrare.
- [x] Ricerca nelle proprie recensioni, attivabile a parte.
- [x] In Amici, **Chi ce l'ha?**: cerca un libro nelle librerie di tutti gli amici insieme e mostra di chi è.
- [x] Funziona uguale in Vetrina e Scaffale, e nella libreria di un amico.

### Criteri di accettazione della Parte C
- [x] Test su accenti, apostrofi, errori di battitura, più parole in ordine diverso.
- [x] Con 2.000 libri: risultati in meno di 100 ms.
- [x] Test: "Chi ce l'ha?" non trova nulla di chi non è amico, e non lo lascia capire.
- [x] Usabile da tastiera e con screen reader, che annuncia quanti risultati ci sono.

## Fuori ambito

Cataloghi esterni, lettura del codice a barre, coda di più libri fotografati e controllati dopo, collegamento a mano tra edizioni con titoli diversi.

## Note di chiusura

### Parte A (29/12/2026)

**Tempi separati.** Il file esportato è di prima che si registrassero foto e controllo a parte: servono gli screenshot delle mediane in Impostazioni, che ora sono divise per modo di aggiungere.

**Sola copertina, gruppo sviluppo (13 libri):** titolo 12, autori 12 (92%), uguale nei due motori. Sopra l'80%, quindi l'aggiunta veloce c'è. Sui 7 libri di verifica: titolo 7 (6 in WebKit), autori 5. Le regole sono tarate sui primi, quindi il dato onesto per gli autori è 17 su 20.

**Riconoscere un libro che c'è già** (`npm run ocr:bench -- --doppioni`). 25 libri: 20 foto di `samples/` rifotografate per finta in 8 modi, più 5 copertine salvate. Soglie: testo 0,74, immagine 0,55.

| | Solo testo | Sola immagine | Insieme |
|---|---|---|---|
| Doppioni trovati, foto rifatte | 160/160 | 154/160 | 160/160 |
| Scansioni dell'editore, a volte con un'altra grafica | 14/21 | 12/21 | 16/21 |
| Falsi allarmi, un libro nuovo alla volta | 0/25 | 2/25 | 0/25 |
| Falsi allarmi, tutte le foto | 0/206 | 19/206 | 0/206 |

- Se il testo fosse illeggibile, l'immagine ne ritroverebbe 154 su 160.
- I falsi allarmi della sola immagine sono quasi tutti due libri della stessa collana: li toglie il testo.
- Sono foto simulate a partire dalle stesse foto, e i libri sono pochi: su una libreria grande e con foto vere i numeri saranno un po' peggiori.
- Con 44 libri inventati, scelti apposta simili: nessun libro diverso proposto per primo, al massimo 2 falsi allarmi. Si perdono alcuni titoli di una sola parola corta letta male.
- Ricerca tra 2.000 libri: circa 130 ms sul computer, con tutte le impronte.

**Estrazione completa:** invariata, 139 giusti e 0 sbagliati in Chromium, 137 e 2 in WebKit.

**Scelte**
- `dominio/ritrova.ts` sostituisce `doppioni.ts` e vale per i miei libri e per quelli degli amici, sempre da `visibili`. `stesso.ts` resta per "Chi altro ce l'ha": lo unisce la Parte B.
- L'avviso aspetta la lettura della copertina: prima mancherebbe il testo che esclude i libri della stessa collana.
- "No" e "È un'altra edizione" valgono per tutto il libro che si sta aggiungendo, anche riaprendo l'app.
- "È un'altra edizione" riprende i dati dell'opera anche dai miei libri. I campi ripresi lo dicono: "Dall'altra edizione".
- Le impronte stanno solo in `meta`. Degli amici si calcolano solo dalle immagini già sul dispositivo, e si buttano se l'amicizia finisce.
- L'aggiunta veloce salva solo titolo e autori, anche se in copertina si legge altro: il resto non è stato controllato.
- `daCompletare` di un amico esce da `visibili` sempre falso, e non si copia.
- Il numero dei campi da controllare scende man mano che si guardano; l'etichetta accanto al campo resta.
- Completare usa una bozza a parte: non tocca il libro che si sta aggiungendo.

**Restano all'utente:** i tempi su 3 libri copiati, 3 veloci e 3 completi; la prova del primo amico; gli screenshot delle mediane.

### Parte B (30/12/2026)

**Confronto.** 74 coppie inventate (37 stessa edizione, 11 altra edizione, 26 diverso): tutte giuste, ma le regole sono state scritte guardando quelle, quindi è un controllo e non una stima.

**Falsi doppioni**
- Libri di `samples/`: 0 su 190 coppie. Il controllo ora è nel rapporto di `--doppioni`.
- Copia del ramo `prova`, letta senza scriverci e poi cancellata: 0. Sono solo 10 libri, tutti di una persona.
- Numeri della Parte A invariati (160/160, 16/21, 0/25, 0/206). Nessuna delle 160 foto rifatte è detta a torto "un'altra edizione".

**Sincronizzazione.** Test mirati in `sync/unioni.test.ts`. In più 2.500 sequenze casuali con unioni e annullamenti: un libro manca solo se è confluito in un altro o se è stato cancellato apposta.

**Scelte**
- `dominio/confronta.ts` è l'unico confronto tra libri salvati; `stesso.ts` dice solo di chi è un libro e da dove viene. `ritrova.ts` resta per le foto, che hanno bisogno di più tolleranza, ma usa le stesse parole (`parole.ts`) e la stessa regola per l'edizione.
- "Non sono doppioni" sta nel libro (`distintoDa`), non nel profilo: funziona anche senza collegamento e sparisce con il libro.
- Resta sempre il libro aggiunto prima: due dispositivi che uniscono la stessa coppia concordano da soli.
- Il libro rimasto ricorda in `uniti` i doppioni assorbiti e le loro origini: serve alle copie degli amici e alle letture aggiunte altrove.
- Il volume indicato da una parte sola vale come "diverso": meglio un doppione non segnalato che due volumi uniti.
- Si può avere con "Anch'io" anche un'altra edizione di un libro che si ha già; la stessa no.
- "Hai un'altra edizione" compare durante l'aggiunta appena si leggono editore, collana o anno diversi. I dati incerti non contano.

**Da sapere**
- Due unioni opposte fatte insieme, a seconda dei casi: si apre un conflitto, oppure tornano tutti e due i libri. Per vederle serve scegliere a mano chi resta, cosa che l'app non permette.
- Per unire tenendo la copertina del libro che sparisce serve avere le immagini sul dispositivo: senza rete può chiedere di riprovare.
- Un libro senza editore né anno può sembrare il doppione di due edizioni diverse: l'app mostra due coppie e decide l'utente.
- Due letture uguali, una per doppione, restano tutte e due: si toglie a mano quella ripetuta.

### Parte C (30/12/2026)

**Tempi con 2.000 libri, sul computer e con tutti gli altri test in corso.** Ricerca in Libreria: 1-12 ms, con le recensioni fino a 60. «Chi ce l'ha?»: fino a 50 ms. Prima c'è una preparazione di 30-100 ms, che avviene entrando nella casella: fatta alla prima lettera, superava a volte i 100 ms. Sul telefono non misurati.

**Scelte**
- L'errore di battitura si tollera solo se la parola esatta non c'è: altrimenti cercando "carta" uscirebbero anche tutte le "carte". La pagina dice quando è successo.
- Un errore è una lettera sbagliata, mancante, di troppo o due scambiate. Vale anche a metà parola, mentre si scrive.
- "Da completare" è passato dai pulsanti degli stati al pannello: così si combina con lo stato.
- Il voto si filtra "da qui in su". L'anno è quello in cui si è finito, come nel Diario: gli abbandonati non contano, e un libro riletto sta in più anni.
- Le etichette di un amico si possono cercare, perché si vedono già nella scheda. Le sue recensioni no.
- "Chi ce l'ha?" mostra un libro una volta sola, con tutti gli amici che ce l'hanno e chi ne ha un'altra edizione. Servono almeno due lettere. Non cerca tra i miei.
- Se non si trova nulla la risposta è identica che il libro non esista o sia di chi non è un amico: il test confronta l'intera pagina.
