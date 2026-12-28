# Piano 3 - Modello dati e archivio locale

Stato: in corso
Dipende da: 0

## Obiettivo

Definire una volta per tutte come sono fatti libri e letture, e conservarli nel browser. Lo stesso formato finirà nella repository privata, quindi deve essere leggibile a mano e adatto a git.

## Prima di iniziare (utente)

- [x] Leggere la sezione "Schemi" e dire se manca un campo che interessa. Cambiarli dopo costa di più.

## Schemi

**Libro** - una precisa _edizione_, condivisa tra tutti:

```jsonc
{
  "schema": 1,
  "id": "verdi-il-faro-di-carta-1994-k7x2m9",
  "titolo": "Il faro di carta",
  "sottotitolo": null,
  "autori": ["Anna Verdi"],
  "curatori": [],
  "traduttori": [],
  "editore": "Edizioni Inventate",
  "collana": null,
  "numeroCollana": null,
  "annoEdizione": 1994, // edizione che si ha in mano
  "annoPrimaEdizione": 1987, // prima edizione italiana, se nota
  "edizione": "Prima edizione", // testo libero, come stampato
  "ristampa": 5,
  "annoStampa": 2021,
  "titoloOriginale": null,
  "pagine": null,
  "isbn": null, // facoltativo, mai usato come chiave
  "altro": "Copertina rigida", // testo libero
  "generi": ["Romanzo"], // facoltativo, compilato a mano
  "operaId": null, // collega edizioni diverse della stessa opera
  "copertina": true, // esiste copertine/<id>.jpg
  "creatoDa": "login",
  "creatoIl": "2026-12-28T19:10:00Z",
  "modificatoDa": "login",
  "modificatoIl": "2026-12-28T19:10:00Z"
}
```

**Lettura** - di una sola persona; una rilettura è un nuovo file:

```jsonc
{
  "schema": 1,
  "id": "01JGEXAMPLE...", // ULID
  "libroId": "verdi-il-faro-di-carta-1994-k7x2m9",
  "utente": "login",
  "stato": "letto", // da-leggere | in-lettura | letto | abbandonato
  "inizio": "2026-11",
  "fine": "2026-12-20",
  "voto": 4.5, // da 0,5 a 5 a passi di 0,5, oppure null
  "recensione": "",
  "etichette": ["da rileggere"], // facoltative, compilate a mano; di chi legge, non del libro
  "creatoIl": "...",
  "modificatoIl": "..."
}
```

**Utente**:

```jsonc
{
  "schema": 1,
  "login": "...",
  "nome": "...",
  "copie": ["verdi-il-faro-di-carta-1994-k7x2m9"] // facoltativo, a mano: id dei libri che possiede
}
```

Struttura nella repository `goodlibrary`:

```
schema.json                    { "versione": 1 }
libri/<id>.json
copertine/<id>.jpg
letture/<login>/<id>.json
utenti/<login>.json
```

Un file per oggetto: due persone che aggiungono libri insieme non toccano mai lo stesso file.

## Attività

### Dominio

- [ ] Schemi Zod e tipi derivati. Obbligatorio solo `titolo`: libri anonimi, vecchi o senza anno devono poter entrare.
- [ ] Intervalli plausibili: anni tra 1450 e l'anno prossimo, voti a passi di 0,5, `fine` non precedente a `inizio` tenendo conto delle date parziali.
- [ ] `id` del libro: cognome, titolo e anno ridotti a minuscole e trattini, più 6 caratteri casuali. **Non cambia mai**, nemmeno se si corregge il titolo.
- [ ] Un `id` letto da rete o da file va validato con un'espressione regolare stretta: finisce in un percorso.
- [ ] Scrittura JSON deterministica: ordine dei campi fisso, 2 spazi, a capo finale. Lo stesso dato produce sempre gli stessi byte.
- [ ] Campi sconosciuti conservati in lettura e riscritti: una versione vecchia dell'app non deve cancellare i dati di una più nuova.
- [ ] Funzioni di migrazione dello schema, anche se per ora esiste solo la versione 1. Uno schema più recente di quello noto si apre in sola lettura.

### Archivio (`src/archivio/`)

- [ ] Tabelle Dexie: `libri`, `letture`, `utenti`, `copertine` (Blob), `bozze`, `meta`.
- [ ] Per ogni oggetto sincronizzabile anche `base` (ultima versione vista su GitHub, con il suo SHA) e `modificato` (sì/no). Servono al piano 4 per fondere le modifiche: prevederli ora evita una migrazione.
- [ ] Le cancellazioni restano segnate localmente finché non sono sincronizzate.
- [ ] Un libro con letture di altre persone non si può cancellare.
- [ ] Interfaccia `Archivio` indipendente da Dexie, con una versione in memoria per i test.

### Copertine

- [ ] Miniatura JPEG con lato lungo di 600 px, obiettivo sotto i 100 kB.
- [ ] Ricodifica tramite canvas, che elimina i metadati EXIF: **le foto dei telefoni contengono la posizione GPS**.

### Esportazione

- [ ] Esportare e importare tutto come `.zip` con la stessa struttura della repository. È anche la copia di sicurezza.

## Criteri di accettazione

- [ ] Test: ogni oggetto scritto e riletto è identico byte per byte.
- [ ] Test: campi sconosciuti conservati, `id` malevoli (`../`, barre, maiuscole) rifiutati, date parziali confrontate correttamente.
- [ ] Test: esportazione, archivio svuotato, importazione, stesso contenuto.
- [ ] Una miniatura ricavata da una foto con GPS non contiene EXIF.
- [ ] 2.000 libri finti: elenco caricato in meno di 500 ms sul computer.
- [ ] I dati restano dopo la chiusura e riapertura del browser, in Chromium e WebKit.

## Fuori ambito

Rete, interfaccia definitiva, ricerca di doppioni.

## Note di chiusura

_(da compilare al termine)_
