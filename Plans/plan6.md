# Piano 6 - Libreria, letture, voti, amici

Stato: da fare
Dipende da: 4, 5

## Obiettivo

La parte che si usa ogni giorno: cosa sto leggendo, cosa ho letto, cosa ne pensano gli amici.

## Prima di iniziare (utente)

- [ ] Avere nel ramo `prova` almeno 10 libri aggiunti con l'app.
- [ ] Dire se ci sono abitudini di Goodreads da conservare o da evitare.

## Attività

### Libreria

- [ ] Vista a griglia di copertine e vista a elenco; la scelta viene ricordata.
- [ ] Schede: In lettura, Da leggere, Letti, Abbandonati, Tutti.
- [ ] Ordinamento per data di lettura, titolo, autore (per cognome), voto, data di aggiunta.
- [ ] Copertina segnaposto generata da titolo e autore quando manca la foto.
- [ ] Elenco virtualizzato: fluido anche con 2.000 libri.
- [ ] Stato vuoto che porta ad aggiungere il primo libro.

### Scheda del libro

- [ ] Tutti i dati dell'edizione; i campi vuoti non si mostrano.
- [ ] La mia lettura: stato, date, voto, recensione. Cambio di stato con un tocco: "Inizio" e "Finito" propongono la data di oggi.
- [ ] Riletture: più letture dello stesso libro, dalla più recente.
- [ ] Letture e recensioni degli amici, in sola lettura.
- [ ] Modifica dei dati del libro: è condivisa, quindi mostra chi l'ha modificato per ultimo.
- [ ] Cancellazione secondo le regole del piano 3, con conferma e possibilità di annullare.

### Voti e recensioni

- [ ] Mezze stelle, usabili con tocco e tastiera, con valore scritto accanto (`4,5`).
- [ ] Recensione in testo semplice con a capo rispettati. **Mai interpretata come HTML.**
- [ ] Opzione "contiene spoiler": testo coperto finché non si tocca. Aggiungere il campo `spoiler` allo schema della lettura.
- [ ] Salvataggio automatico della recensione mentre si scrive.

### Amici

- [ ] Ultime attività ricavate dalle letture: iniziato, finito, recensito.
- [ ] Pagina di ogni amico: i suoi libri e quanti ne abbiamo in comune.
- [ ] "Anch'io": aggiunge ai miei un libro già inserito da un amico, senza rifare le foto.
- [ ] Nome visibile modificabile in Impostazioni.
- [ ] Spiegazione chiara in Impostazioni: tutto ciò che si scrive è visibile a tutti gli amici collegati e resta nella cronologia di git anche dopo la cancellazione.

### Statistiche

- [ ] Per anno: libri letti, pagine (solo dove note, dicendo per quanti libri mancano), voto medio, autori ed editori più letti.
- [ ] Una data parziale come `2026` conta nell'anno, non in un mese.

## Criteri di accettazione

- [ ] Test e2e: aggiungo, inizio, finisco, voto, recensisco; il risultato è corretto dopo la sincronizzazione su un secondo dispositivo simulato.
- [ ] Test: una recensione con `<script>` o tag HTML appare come testo.
- [ ] Test: conteggi annuali corretti con riletture, date parziali e libri abbandonati.
- [ ] Con 2.000 libri finti lo scorrimento resta fluido su un telefono reale.
- [ ] Contrasto e dimensioni dei pulsanti adeguati in tema chiaro e scuro.
- [ ] Utente e almeno un amico usano l'app per qualche giorno sul ramo `prova`: problemi raccolti nelle note di chiusura.

## Fuori ambito

Commenti alle recensioni, notifiche, obiettivi di lettura annuali.

## Note di chiusura

_(da compilare al termine)_
