# Piano 4 - Sincronizzazione con GitHub

Stato: in corso
Dipende da: 3

Prima di partire leggere "Per i piani successivi" nelle note di chiusura del piano 3.

## Obiettivo

Tenere allineati l'archivio locale e la repository privata `goodlibrary`, senza server e **senza mai perdere una modifica in silenzio**.

## Prima di iniziare (utente)

- [x] Verificare che `goodlibrary` sia nell'organizzazione e sia **privata**.
- [x] Creare in `goodlibrary` un primo commit dal sito (un README): su una repository vuota le API usate qui rispondono con errore.
- [ ] Creare in `goodlibrary` il ramo `prova`.
- [ ] Creare un token su GitHub → Settings → Developer settings → **Fine-grained tokens**:
  - Resource owner: l'organizzazione, non il proprio account;
  - Repository access: solo `goodlibrary`;
  - Permissions: **Contents → Read and write** (Metadata si aggiunge da sola), nient'altro;
  - Scadenza: 366 giorni o meno, il limite predefinito delle organizzazioni.
- [ ] Inserire il token **soltanto nell'app**, mai nella chat con Claude né in un file del progetto.

## Attività

### Accesso

- [ ] Schermata di collegamento con le istruzioni qui sopra e un campo per il token.
- [ ] Verifica: `GET /user` per il login, lettura della repository, permesso di scrittura.
- [ ] **Se la repository risulta non privata, rifiutare la sincronizzazione** con un avviso chiaro.
- [ ] Token in IndexedDB, mai in URL, log, esportazioni o messaggi d'errore. Pulsante "Scollega" che lo cancella.
- [ ] Messaggi distinti per: token errato o scaduto (401); repository non visibile (404: token senza accesso, oppure **in attesa di approvazione dal proprietario dell'organizzazione**); limite di richieste (403 o 429).

### Client GitHub (`src/sync/github.ts`)

- [ ] `fetch` diretto, senza librerie. `cache: 'no-store'` e intestazione con la versione delle API.
- [ ] Risposte validate con Zod.
- [ ] Nuovi tentativi con attesa crescente solo per errori temporanei, rispettando `retry-after`.

### Ricezione

- [ ] Leggere l'ultimo commit del ramo. Se è quello già noto, fermarsi: una sola richiesta.
- [ ] Altrimenti leggere l'albero ricorsivo e confrontare gli SHA con quelli locali.
- [ ] Scaricare solo i file cambiati, al massimo 6 richieste insieme, con avanzamento visibile al primo avvio.
- [ ] Copertine scaricate solo quando servono a schermo, poi conservate.
- [ ] Un file non valido non blocca gli altri: si salta e si segnala in Impostazioni.
- [ ] Se GitHub segnala l'albero come troncato, fermarsi: **mai interpretare un file mancante come cancellato**.

### Invio

- [ ] Un solo commit per sincronizzazione, tramite le Git Data API: blob, albero basato su quello attuale, commit, aggiornamento del ramo con `force: false`.
- [ ] Se il ramo è avanzato nel frattempo, ricevere, fondere e riprovare, fino a 5 volte.
- [ ] Messaggi leggibili: `aggiunge "Il faro di carta"`, `aggiorna 3 letture`.
- [ ] Se l'invio si interrompe a metà, le modifiche restano segnate come da inviare.

### Fusione

Confronto a tre, campo per campo, tra `base`, locale e remoto:

| Caso                                                     | Risultato                      |
| -------------------------------------------------------- | ------------------------------ |
| Cambiato da una sola parte                               | vale quella modifica           |
| Cambiato da entrambe allo stesso modo                    | nessun conflitto               |
| Cambiato da entrambe in modo diverso                     | **conflitto: decide l'utente** |
| Cancellato in remoto, intatto in locale                  | si cancella                    |
| Cancellato da una parte, modificato dall'altra           | decide l'utente                |
| Libro cancellato mentre un altro vi aggiunge una lettura | il libro viene ripristinato    |

- [ ] Schermata dei conflitti: per ogni campo le due versioni, con autore e data. Gli altri file si sincronizzano comunque.
- [ ] Funzione di fusione pura, in un file a parte, senza rete.
- [ ] L'app scrive solo in `letture/<proprio login>/` e `utenti/<proprio login>.json`. È una regola dell'app: GitHub non la impone, chi ha accesso in scrittura può cambiare tutto a mano. La cronologia di git permette di rimediare.

### Pagina di prova

- [ ] Modulo essenziale per aggiungere, modificare e cancellare un libro e una lettura a mano: serve a provare la sincronizzazione prima dell'interfaccia vera, che arriva nei piani 5 e 6.

### Quando sincronizzare

- [ ] All'apertura, al ritorno in primo piano, al ritorno della rete, pochi secondi dopo una modifica e con un pulsante.
- [ ] Una sola sincronizzazione per volta, anche con più schede aperte (Web Locks).
- [ ] Indicatore sempre visibile: aggiornato, in corso, N modifiche da inviare, errore.

## Criteri di accettazione

Test automatici contro un GitHub simulato in memoria:

- [ ] Due dispositivi aggiungono libri diversi insieme: alla fine entrambi li hanno tutti.
- [ ] Due dispositivi modificano campi diversi dello stesso libro: restano entrambe le modifiche.
- [ ] Due dispositivi modificano lo stesso campo: compare il conflitto, nulla va perso.
- [ ] Rete interrotta in ogni punto dell'invio: nessuna perdita, nessun duplicato.
- [ ] Sequenze casuali di operazioni su 3 dispositivi: dopo la risoluzione dei conflitti convergono allo stesso stato.
- [ ] Il token non compare in log, errori, URL o esportazioni.

Con l'utente, sul ramo **`prova`**:

- [ ] Un libro aggiunto dal telefono compare sul computer, e viceversa.
- [ ] Una modifica fatta in modalità aereo parte da sola al ritorno della rete.
- [ ] Un token sbagliato produce un messaggio comprensibile.

## Fuori ambito

Accesso con "Login con GitHub": richiederebbe un server per lo scambio delle credenziali.

## Note di chiusura

_(da compilare al termine)_
