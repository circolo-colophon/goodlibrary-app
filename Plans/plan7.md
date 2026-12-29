# Piano 7 - Doppioni, edizioni, ricerca

Stato: da fare
Dipende da: 6

## Obiettivo

Senza ISBN come chiave, l'app deve capire da sola se due schede sono **lo stesso libro**, **un'altra edizione della stessa opera** o **libri diversi**.

## Prima di iniziare (utente)

- [ ] Indicare, se ci sono, casi reali difficili: stessa opera con editori diversi, ristampe con copertina nuova, titoli cambiati tra un'edizione e l'altra.

## Attività

### Confronto (`src/dominio/confronta.ts`)

- [ ] Funzione pura che restituisce un punteggio e una classe:

| Classe          | Segnali                                                                                        |
| --------------- | ---------------------------------------------------------------------------------------------- |
| Stessa edizione | titolo, autore, editore, collana e anno di edizione concordi                                   |
| Altra edizione  | titolo e autore concordi (o stesso titolo originale e autore), editore, collana o anno diversi |
| Diverso         | tutto il resto                                                                                 |

- [ ] Tollerare errori dell'OCR, sottotitoli presenti da una sola parte, `Umberto Eco` ed `Eco, Umberto`, iniziali puntate.
- [ ] Un campo mancante non è un disaccordo: abbassa la certezza, non la somiglianza.
- [ ] Due **tirature** della stessa edizione non sono edizioni diverse: `ristampa`, `annoStampa` e il testo di `edizione` non contano nel confronto. Alcuni editori chiamano "edizione" la tiratura: "Decima edizione" e "Tredicesima edizione" con lo stesso `annoEdizione` sono la stessa edizione.
- [ ] I volumi di una serie (`vol. 1`, `II`, `parte seconda`) non sono mai doppioni tra loro.
- [ ] ISBN uguale: indizio a favore, mai prova. ISBN diverso: nessuna penalità.
- [ ] Preselezione per parole del titolo e autore, per non confrontare ogni coppia.

### All'aggiunta

- [ ] Sostituire il controllo semplice del piano 5. Se esiste la stessa edizione: "È questo?", con le copertine affiancate, e si aggiunge solo la lettura.
- [ ] Se esiste un'altra edizione: proporre di collegarle.
- [ ] Mai unire o collegare senza conferma.

### Opere ed edizioni

- [ ] Collegamento tramite `operaId`. La scheda del libro mostra "Altre edizioni" e le letture degli amici fatte su di esse (solo da `visibili`, piano 6c).
- [ ] Possibilità di collegare e scollegare a mano.

### Unione di doppioni già presenti

- [ ] Pagina "Possibili doppioni" in Impostazioni.
- [ ] Unione guidata campo per campo.
- [ ] **Letture degli amici**: l'app scrive solo le proprie, quindi non può spostarle. Il libro eliminato resta come scheda con il campo `unitoIn: "<id>"`, che l'app segue ovunque. Aggiungere il campo allo schema.
- [ ] Rilevare e impedire rimandi circolari, anche nati da unioni contemporanee su due dispositivi.
- [ ] Unione annullabile.

### Ricerca

- [ ] Un'unica casella su titolo, sottotitolo, autori, traduttori, editore, collana, titolo originale; risultati mentre si scrive.
- [ ] Senza distinzione di maiuscole e accenti, tollerante a un errore di battitura.
- [ ] Filtri combinabili: stato, voto, anno di lettura, editore, amico.
- [ ] Ricerca nel testo delle recensioni, attivabile a parte.

## Criteri di accettazione

- [ ] Almeno 60 coppie di prova inventate, divise tra le tre classi e con tutti i casi elencati: nessuna coppia "diversa" classificata come "stessa edizione", almeno il 90% di classificazioni corrette.
- [ ] Sui libri di `samples/`, nessun falso doppione.
- [ ] Test: unione su un dispositivo mentre un altro aggiunge una lettura al libro eliminato; la lettura resta visibile.
- [ ] Test: due unioni opposte contemporanee non creano cicli.
- [ ] Con 2.000 libri: ricerca sotto i 100 ms e controllo dei doppioni sotto i 200 ms.

## Fuori ambito

Consultazione di cataloghi esterni.

## Note di chiusura

_(da compilare al termine)_
