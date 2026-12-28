# Piano 4 - Sincronizzazione con GitHub

Stato: completato
Dipende da: 3

Prima di partire leggere "Per i piani successivi" nelle note di chiusura del piano 3.

## Obiettivo

Tenere allineati l'archivio locale e la repository privata `goodlibrary`, senza server e **senza mai perdere una modifica in silenzio**.

## Prima di iniziare (utente)

- [x] Verificare che `goodlibrary` sia nell'organizzazione e sia **privata**.
- [x] Creare in `goodlibrary` un primo commit dal sito (un README): su una repository vuota le API usate qui rispondono con errore.
- [x] Creare in `goodlibrary` il ramo `prova`.
- [x] Creare un token su GitHub → Settings → Developer settings → **Fine-grained tokens**:
  - Resource owner: l'organizzazione, non il proprio account;
  - Repository access: solo `goodlibrary`;
  - Permissions: **Contents → Read and write** (Metadata si aggiunge da sola), nient'altro;
  - Scadenza: 366 giorni o meno, il limite predefinito delle organizzazioni.
- [x] Inserire il token **soltanto nell'app**, mai nella chat con Claude né in un file del progetto.

## Attività

### Accesso

- [x] Schermata di collegamento con le istruzioni qui sopra e un campo per il token.
- [x] Verifica: `GET /user` per il login, lettura della repository, permesso di scrittura.
- [x] **Se la repository risulta non privata, rifiutare la sincronizzazione** con un avviso chiaro.
- [x] Token in IndexedDB, mai in URL, log, esportazioni o messaggi d'errore. Pulsante "Scollega" che lo cancella.
- [x] Messaggi distinti per: token errato o scaduto (401); repository non visibile (404: token senza accesso, oppure **in attesa di approvazione dal proprietario dell'organizzazione**); limite di richieste (403 o 429).

### Client GitHub (`src/sync/github.ts`)

- [x] `fetch` diretto, senza librerie. `cache: 'no-store'` e intestazione con la versione delle API.
- [x] Risposte validate con Zod.
- [x] Nuovi tentativi con attesa crescente solo per errori temporanei, rispettando `retry-after`.

### Ricezione

- [x] Leggere l'ultimo commit del ramo. Se è quello già noto, fermarsi: una sola richiesta.
- [x] Altrimenti leggere l'albero ricorsivo e confrontare gli SHA con quelli locali.
- [x] Scaricare solo i file cambiati, al massimo 6 richieste insieme, con avanzamento visibile al primo avvio.
- [x] Copertine scaricate solo quando servono a schermo, poi conservate.
- [x] Un file non valido non blocca gli altri: si salta e si segnala in Impostazioni.
- [x] Se GitHub segnala l'albero come troncato, fermarsi: **mai interpretare un file mancante come cancellato**.

### Invio

- [x] Un solo commit per sincronizzazione, tramite le Git Data API: blob, albero basato su quello attuale, commit, aggiornamento del ramo con `force: false`.
- [x] Se il ramo è avanzato nel frattempo, ricevere, fondere e riprovare, fino a 5 volte.
- [x] Messaggi leggibili: `aggiunge "Il faro di carta"`, `aggiorna 3 letture`.
- [x] Se l'invio si interrompe a metà, le modifiche restano segnate come da inviare.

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

- [x] Schermata dei conflitti: per ogni campo le due versioni, con autore e data. Gli altri file si sincronizzano comunque.
- [x] Funzione di fusione pura, in un file a parte, senza rete.
- [x] L'app scrive solo in `letture/<proprio login>/` e `utenti/<proprio login>.json`. È una regola dell'app: GitHub non la impone, chi ha accesso in scrittura può cambiare tutto a mano. La cronologia di git permette di rimediare.

### Pagina di prova

- [x] Modulo essenziale per aggiungere, modificare e cancellare un libro e una lettura a mano: serve a provare la sincronizzazione prima dell'interfaccia vera, che arriva nei piani 5 e 6.

### Quando sincronizzare

- [x] All'apertura, al ritorno in primo piano, al ritorno della rete, pochi secondi dopo una modifica e con un pulsante.
- [x] Una sola sincronizzazione per volta, anche con più schede aperte (Web Locks).
- [x] Indicatore sempre visibile: aggiornato, in corso, N modifiche da inviare, errore.

## Criteri di accettazione

Test automatici contro un GitHub simulato in memoria:

- [x] Due dispositivi aggiungono libri diversi insieme: alla fine entrambi li hanno tutti.
- [x] Due dispositivi modificano campi diversi dello stesso libro: restano entrambe le modifiche.
- [x] Due dispositivi modificano lo stesso campo: compare il conflitto, nulla va perso.
- [x] Rete interrotta in ogni punto dell'invio: nessuna perdita, nessun duplicato.
- [x] Sequenze casuali di operazioni su 3 dispositivi: dopo la risoluzione dei conflitti convergono allo stesso stato.
- [x] Il token non compare in log, errori, URL o esportazioni.

Con l'utente, sul ramo **`prova`**:

- [x] Un libro aggiunto dal telefono compare sul computer, e viceversa.
- [x] Una modifica fatta in modalità aereo parte da sola al ritorno della rete.
- [x] Un token sbagliato produce un messaggio comprensibile.

## Fuori ambito

Accesso con "Login con GitHub": richiederebbe un server per lo scambio delle credenziali.

## Note di chiusura

Completato il 2026-12-28. I criteri automatici sono coperti da `npm run check` e `npm run test:e2e` (Chromium e WebKit), con il GitHub simulato.

Prove dell'utente con token veri, sul ramo `prova`, tutte riuscite:

- token sbagliato: messaggio comprensibile;
- un libro dal Mac al telefono e dal telefono al Mac;
- modifica in modalità aereo, app chiusa e riaperta, invio al ritorno della rete.

_Spostata nel piano 5 per decisione dell'utente, **non verificata**:_ la prova senza rete su iPhone. I test automatici non la coprono: in WebKit la riapertura senza rete con una modifica in attesa è esclusa, perché Playwright non intercetta le richieste con il service worker attivo.

Come è fatto:

- `sync/fondi.ts` è la fusione pura; `sync/locale.ts` applica all'archivio ciò che arriva e sceglie cosa inviare; `sync/sincronizza.ts` è la sequenza ricevi, fondi, invia; `sync/servizio.ts` decide quando.
- I conflitti restano dentro la riga dell'archivio, accanto alla versione locale: finché non si decide, quell'oggetto non si invia.
- Prima di spostare il ramo si annota il commit appena creato. Se la risposta si perde, al giro dopo si controlla se era arrivato: senza, le proprie modifiche tornerebbero come fatte da un altro.
- Di un libro cancellato resta una riga invisibile, per poterlo ripristinare se salta fuori una lettura.
- Dei file scartati e di quelli scritti da un'app più recente non si invia mai la propria versione.

Prove: rete interrotta prima e dopo ognuna delle 9 richieste di un giro; 150 sequenze casuali su 3 dispositivi a ogni `npm test`, più 6.000 una tantum. Le sequenze in più hanno trovato due difetti, poi corretti: un conflitto senza nessuna scelta valida e una copertina ripristinata e ricancellata prima dell'invio.

Deviazioni:

- I file JSON si inviano dentro la richiesta dell'albero e non come blob separati: GitHub limita le scritture al minuto, e un'importazione le supererebbe. I blob servono solo per le copertine, al massimo 30 per invio; le altre partono al giro dopo.
- Il permesso di scrittura si verifica creando un blob che nessun commit usa: GitHub riporta i permessi della persona, non quelli del token.
- `generi`, `etichette` e `copie` si fondono voce per voce.
- Se le due versioni, unite, non sono valide (una fine prima dell'inizio), si sceglie su tutti i campi diversi.
- Si accettano solo fine-grained token: quelli classici aprirebbero tutte le repository dell'utente.

Per i piani successivi:

- Piano 6: togliere `#/prova-sync` e il suo collegamento in Impostazioni quando c'è l'interfaccia vera. Per leggere i dati usare `useDati`, per le copertine `ui/Copertina.tsx`.
- Piano 8: passando da `prova` a `main` l'app si ferma con un avviso, invece di scambiare i file mancanti per cancellazioni. Va deciso cosa fare dei dati di prova già presenti sui dispositivi.
- Chi importa una copia vede le letture degli altri, ma non le invia: ognuno invia le proprie.
