# Piano 5 - Aggiunta di un libro dalle foto

Stato: da fare
Dipende da: 2, 3

Prima di partire leggere "Per i piani successivi" nelle note di chiusura del piano 3.

## Obiettivo

Aggiungere un libro in meno di un minuto, con il telefono in una mano e il libro nell'altra.

## Prima di iniziare (utente)

- [ ] Tenere pronti 5 libri **non** usati nei piani 1 e 2, per la prova finale.

## Attività

### Foto

- [ ] Quattro riquadri: copertina, frontespizio, colophon, "Finito di stampare" (facoltativo). Tutti facoltativi, in qualsiasi ordine, con un disegno che mostra quale pagina cercare.
- [ ] Su telefono: scelta tra fotocamera e galleria. Su computer: file, trascinamento, incolla dagli appunti.
- [ ] Anteprima con ruota, ritaglia e rifai.
- [ ] Avviso, non blocco, se la foto è sfocata o troppo scura.
- [ ] L'OCR parte appena una foto è pronta, mentre si scatta la successiva. Avanzamento visibile e annullabile.
- [ ] Immagini elaborate una alla volta e memoria liberata subito: iOS chiude le pagine che ne usano troppa.

### Testo incollato

- [ ] Casella "Incolla il testo del colophon", che usa lo stesso algoritmo.
- [ ] Istruzioni brevi: su iPhone tocco nel campo → "Scansiona testo"; su Android copia da Google Lens; su Mac copia da Anteprima. Verificare le istruzioni sui dispositivi reali prima di scriverle.

### Conferma

- [ ] Scheda precompilata. In evidenza titolo, autori, editore, anno; gli altri campi sotto "Altri dettagli".
- [ ] Tre stati visibili, non solo tramite il colore: sicuro, da controllare, vuoto.
- [ ] Toccando un campo compaiono le **alternative** trovate e il ritaglio della foto da cui viene il dato.
- [ ] Funzione "Prendi dal testo": elenco delle righe lette, un tocco assegna la riga al campo.
- [ ] Completamento automatico di autori, editori, collane e traduttori già in libreria.
- [ ] Titolo obbligatorio, tutto il resto no.
- [ ] Ritaglio della copertina con angoli trascinabili. Si salva solo quella: **le foto di frontespizio e colophon si eliminano dopo la conferma**.
- [ ] Nella stessa schermata, in modo facoltativo: stato della lettura e voto.

### Robustezza

- [ ] Inserimento del tutto manuale, senza foto.
- [ ] Bozza salvata a ogni passo: chiudendo l'app si riprende da dove si era.
- [ ] Controllo semplice dei doppioni (stesso titolo e autore normalizzati), con avviso. La versione completa è nel piano 7.
- [ ] Se l'OCR fallisce, si passa alla scheda vuota con le foto accanto.

### Imparare dagli errori

- [ ] Salvare **solo in locale** le differenze tra valore proposto e confermato.
- [ ] In Impostazioni, "Esporta errori di lettura": un file che l'utente può mettere in `samples/` per migliorare le regole.

## Criteri di accettazione

- [ ] Test e2e del percorso completo con un motore OCR finto, in Chromium e WebKit, a 375 px e 1280 px di larghezza.
- [ ] Test: chiusura e riapertura a metà, bozza ripristinata.
- [ ] Usabile da tastiera, con etichette lette dagli screen reader e testo ingrandito al 200%.
- [ ] Utente, 5 libri nuovi con il telefono: tempo per libro sotto il minuto (mediana), numero di correzioni annotato nelle note di chiusura.
- [ ] Tutto il percorso funziona in modalità aereo, a parte la sincronizzazione.
- [ ] Dopo il salvataggio, nell'archivio locale non restano foto di frontespizio e colophon.

## Fuori ambito

Elenco dei libri, statistiche, lettura del codice a barre.

## Note di chiusura

_(da compilare al termine)_
