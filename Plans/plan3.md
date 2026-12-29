# Piano 3 - Modello dati e archivio locale

Stato: completato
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
  "annoPrimaEdizione": 1987, // la più vecchia indicata nel libro
  "edizione": "Prima edizione", // testo libero, come stampato
  "ristampa": 5, // numero di tiratura come stampato, anche se l'editore lo chiama "edizione"
  "annoStampa": 2021,
  "titoloOriginale": null,
  "pagine": null,
  "isbn": null, // facoltativo, mai usato come chiave
  "altro": "Copertina rigida", // testo libero
  "generi": ["Romanzo"], // facoltativo, compilato a mano
  "operaId": null, // collega edizioni diverse della stessa opera
  "copertina": true, // esiste copertine/<id>.jpg
  "copertinaDa": "anna", // chi ha messo l'immagine; null nei libri di prima (piano 6)
  "copertinaDritta": true, // false: è la foto intera; null: non si sa (piano 6)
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
  "spoiler": false, // la recensione svela la trama (piano 6)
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

Due tirature della stessa edizione non sono edizioni diverse: `edizione`, `ristampa` e `annoStampa` descrivono la copia, non distinguono un'edizione da un'altra.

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

- [x] Schemi Zod e tipi derivati. Obbligatorio solo `titolo`: libri anonimi, vecchi o senza anno devono poter entrare.
- [x] Intervalli plausibili: anni tra 1450 e l'anno prossimo, voti a passi di 0,5, `fine` non precedente a `inizio` tenendo conto delle date parziali.
- [x] `id` del libro: cognome, titolo e anno ridotti a minuscole e trattini, più 6 caratteri casuali. **Non cambia mai**, nemmeno se si corregge il titolo.
- [x] Un `id` letto da rete o da file va validato con un'espressione regolare stretta: finisce in un percorso.
- [x] Scrittura JSON deterministica: ordine dei campi fisso, 2 spazi, a capo finale. Lo stesso dato produce sempre gli stessi byte.
- [x] Campi sconosciuti conservati in lettura e riscritti: una versione vecchia dell'app non deve cancellare i dati di una più nuova.
- [x] Funzioni di migrazione dello schema, anche se per ora esiste solo la versione 1. Uno schema più recente di quello noto si apre in sola lettura.

### Archivio (`src/archivio/`)

- [x] Tabelle Dexie: `libri`, `letture`, `utenti`, `copertine` (Blob), `bozze`, `meta`.
- [x] Per ogni oggetto sincronizzabile anche `base` (ultima versione vista su GitHub, con il suo SHA) e `modificato` (sì/no). Servono al piano 4 per fondere le modifiche: prevederli ora evita una migrazione.
- [x] Le cancellazioni restano segnate localmente finché non sono sincronizzate.
- [x] Un libro con letture di altre persone non si può cancellare.
- [x] Interfaccia `Archivio` indipendente da Dexie, con una versione in memoria per i test.

### Copertine

- [x] Miniatura JPEG con lato lungo di 600 px, obiettivo sotto i 100 kB.
- [x] Ricodifica tramite canvas, che elimina i metadati EXIF: **le foto dei telefoni contengono la posizione GPS**.

### Esportazione

- [x] Esportare e importare tutto come `.zip` con la stessa struttura della repository. È anche la copia di sicurezza.

## Criteri di accettazione

- [x] Test: ogni oggetto scritto e riletto è identico byte per byte.
- [x] Test: campi sconosciuti conservati, `id` malevoli (`../`, barre, maiuscole) rifiutati, date parziali confrontate correttamente.
- [x] Test: esportazione, archivio svuotato, importazione, stesso contenuto.
- [x] Una miniatura ricavata da una foto con GPS non contiene EXIF.
- [x] 2.000 libri finti: elenco caricato in meno di 500 ms sul computer.
- [x] I dati restano dopo la chiusura e riapertura del browser, in Chromium e WebKit.

## Fuori ambito

Rete, interfaccia definitiva, ricerca di doppioni.

## Note di chiusura

Completato il 2026-12-28. Tutti i criteri sono coperti da test automatici: `npm run check` e `npm run test:e2e` (Chromium e WebKit). 2.000 libri caricati in circa 50 ms, apertura dell'archivio compresa.

Schemi: su richiesta dell'utente aggiunti `generi` (libro), `etichette` (lettura) e `copie` (utente), facoltativi e compilati a mano.

Scelte fatte:

- Le regole stanno in `Archivio`, sopra un'interfaccia `Deposito` con due versioni: Dexie e memoria.
- Un libro non si può cancellare nemmeno se un'altra persona lo ha tra le sue `copie`. Cancellandolo spariscono anche le proprie letture, la propria copia e la copertina: l'interfaccia dovrà chiedere conferma.
- L'importazione aggiunge ciò che manca e non sovrascrive mai: i file diversi vengono elencati. Accetta anche lo .zip scaricato da GitHub.
- Login sempre minuscoli, perché finiscono in un percorso. `numeroCollana` è testo (`12 bis`, `XIV`).
- Dai JPEG si tolgono i metadati anche dopo il canvas: WebKit aggiunge un proprio blocco EXIF. Il controllo si ripete a ogni salvataggio nell'archivio.
- I test nel browser usano una pagina a parte (`e2e/banco.html`), compilata in `dist-prova/` e mai pubblicata.
- Dipendenze nuove: `dexie`, `zod`, `fflate` (per gli .zip).

Deviazione: le copertine sono conservate come byte e non come Blob, per evitare i noti problemi di Safari con i Blob in IndexedDB. L'archivio riceve e restituisce comunque Blob.

Per i piani successivi:

- Piano 4: `copie`, `etichette` e `generi` sono elenchi. Fondendoli come campi interi, due aggiunte da dispositivi diversi darebbero un conflitto inutile: conviene fonderli voce per voce.
- Piano 4: dopo un'importazione risultano "da inviare" anche letture e utenti di altre persone. L'invio deve saltarli.
- Piano 5: una lettura richiede il login, che si conosce solo dopo il collegamento a GitHub (piano 4). Il libro può invece restare senza `creatoDa`.
- L'archivio non è ancora collegato all'interfaccia, e i pulsanti per esportare e importare mancano: nessun piano li assegna in modo esplicito. Il posto naturale è Impostazioni, al più tardi nel piano 8.
