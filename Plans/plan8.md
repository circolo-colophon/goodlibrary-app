# Piano 8 - Rifinitura e consegna agli amici

Stato: da fare
Dipende da: 7

## Obiettivo

Passare dal ramo `prova` ai dati veri e mettere gli amici in condizione di fare tutto da soli.

## Prima di iniziare (utente)

- [ ] Decidere chi invitare. Gli amici entrano con un link (piano 6b): non serve un account GitHub né aggiungerli all'organizzazione.
- [ ] Elencare i dispositivi di tutti (iPhone, Android, Mac, Linux) e i browser usati.

## Attività

### Primo avvio

Il percorso guidato per iPhone, Android e browser interni c'è già: è l'ingresso con l'invito del piano 6b. Resta da rivedere alla luce delle prove con persone vere.

- [ ] Se l'app gira in Safari su iPhone senza essere installata, avviso che i dati locali potrebbero essere cancellati dopo un periodo di inattività.
- [ ] Rileggere le istruzioni per la chiave del circolo (Amici → Invita una persona) sulle pagine attuali di GitHub.

### Scadenza delle chiavi

La chiave del circolo ha già scadenza, avviso e rinnovo (piano 6b). Resta il token personale di chi ne usa uno, cioè chi amministra.

- [x] Chiedere la scadenza al collegamento, perché il browser non può leggerla da GitHub, e avvisare 30 giorni prima, come per la chiave del circolo. «Cambia token» lo sostituisce senza scollegarsi. A token scaduto si continua a lavorare in locale e nulla va perso.

### Sicurezza

- [ ] Rileggere tutto il codice cercando: token esposti, HTML non sicuro, percorsi costruiti da dati non validati, dipendenze con vulnerabilità note (`npm audit`).
- [ ] Verificare che la CSP sia attiva sul sito pubblicato e che non partano richieste verso domini diversi da `api.github.com` e dal nostro.
- [ ] Controllare **tutta la cronologia** di `goodlibrary-app`: nessuna foto, token o dato personale.
- [ ] Azioni di GitHub fissate a un commit preciso e con permessi minimi.

### Prestazioni e compatibilità

- [ ] Motore OCR caricato solo entrando in "Aggiungi" e conservato per l'uso offline.
- [ ] Prima apertura, OCR escluso, sotto i 300 kB compressi.
- [ ] Prova su tutti i dispositivi dell'elenco.

### Copie di sicurezza

Salvare una copia, ripristinarla e cancellare tutta la propria libreria si fa già in Impostazioni, «La tua libreria».

- [ ] Istruzioni per una copia periodica: esportazione `.zip` dall'app oppure `git clone` di `goodlibrary`.
- [ ] Prova di ripristino completa da una copia su un ramo nuovo.
- [ ] Istruzioni per recuperare una scheda cancellata o rovinata dalla cronologia di git.

### Passaggio ai dati veri

- [ ] Controllare la dimensione del ramo `main` e che contenga solo il README.
- [ ] Chiedere all'utente se portare i dati di `prova` in `main` o ripartire da zero. **Procedere solo dopo la risposta.**
- [ ] Cambiare il ramo dei dati da `prova` a `main` in `src/config.ts`. Su ogni dispositivo già in uso, al cambio di ramo svuotare l'archivio locale e riscaricarlo, dopo aver verificato che non ci siano modifiche da inviare.
- [ ] Versione 1.0.0 e pubblicazione.

### Guida

- [ ] `GUIDA.md` nella repository del codice, per chi non è tecnico, di una o due pagine: installare, collegarsi, aggiungere un libro, fotografare bene il colophon, cosa vedono gli amici, chi gestisce il circolo e gli altri, cosa fare se qualcosa non va. Schermate solo con libri inventati.

## Criteri di accettazione

- [ ] Un amico, con la sola guida e senza aiuto, installa l'app, si collega e aggiunge un libro.
- [ ] Ripristino da copia di sicurezza riuscito.
- [ ] Nessuna vulnerabilità alta o critica nelle dipendenze di produzione.
- [ ] Nessuna carta di credito o servizio a pagamento in tutto il percorso, per nessuno.
- [ ] Una settimana di uso reale senza perdita di dati.

## Idee per dopo la 1.0

Non realizzarle ora; ognuna richiede un piano a parte.

- Importare la libreria esistente dall'esportazione CSV di Goodreads.
- Confrontare la scheda con cataloghi gratuiti come OPAC SBN o Open Library. Da verificare prima se accettano richieste da un browser: senza un server nostro, un catalogo che le blocca è inutilizzabile.
- Obiettivo di lettura annuale e riepilogo di fine anno.
- Etichette e scaffali personali, prestiti tra amici.

## Note di chiusura

_(da compilare al termine)_
