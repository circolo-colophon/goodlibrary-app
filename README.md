# GoodLibrary

Un'app per tenere traccia dei libri che si hanno e che si leggono, insieme a pochi amici. Si fotografa un libro, l'app legge titolo, autore, editore e anno sul dispositivo, e chi la usa controlla e salva.

<p align="center">
  <img src="docs/schermate/insieme.webp" width="920" alt="GoodLibrary su un computer e su un telefono. Sul computer c'è l'aspetto Scaffale: fondo verde scuro con motivi déco dorati, i dorsi colorati dei libri letti su due mensole e, a sinistra, la copertina del libro scelto. Sul telefono c'è l'aspetto Vetrina: fondo chiaro e un riquadro giallo con il libro in lettura.">
</p>

<p align="center"><em>Libri, autori, editori e persone delle immagini sono inventati.</em></p>

L'app è su <https://circolo-colophon.github.io/goodlibrary-app/>. Per usarla [serve un invito](#si-entra-solo-con-un-invito).

**Indice**

- [Che cos'è e per chi](#che-cosè-e-per-chi)
- [Che cosa sa fare](#che-cosa-sa-fare)
- [Chi vede che cosa](#chi-vede-che-cosa)
- [Si entra solo con un invito](#si-entra-solo-con-un-invito)
- [Dal link all'icona, sul telefono](#dal-link-allicona-sul-telefono)
  - [Su Android](#su-android)
  - [Su iPhone](#su-iphone)
- [Installarla altrove](#installarla-altrove)
- [Perché è gratuita](#perché-è-gratuita)
- [Per chi programma](#per-chi-programma)
- [Componenti di altri e licenze](#componenti-di-altri-e-licenze)
- [In English](#in-english)

## Che cos'è e per chi

GoodLibrary è fatta per un circolo di tre o quattro amici che leggono in italiano. Ognuno ha la sua libreria, con letture, voti e recensioni, e guarda quelle degli amici.

È un sito che si usa come un'app, su telefono e computer. Funziona anche senza rete: le modifiche partono quando la connessione torna. Non ci sono pubblicità, classifiche né suggerimenti di acquisto.

## Che cosa sa fare

### Aggiungere un libro con le foto

1. **Si fotografa.** Basta la copertina. Per avere tutti i dati servono anche il frontespizio, cioè la pagina con il titolo, e il colophon, quella con le scritte piccole.
2. **Il telefono legge.** Il testo si riconosce dentro il browser: **le foto non vengono inviate a nessuno per leggerle.**
3. **L'app propone.** Accanto a ogni dato c'è il pezzo di foto da cui viene.
4. **Si controlla e si salva.** Ogni campo si può correggere, e ciò che l'app ha letto non si salva mai da solo.

La copertina viene raddrizzata e ritagliata sui bordi; le altre foto si eliminano. Poi, con pochi tocchi, si dice dove va il libro, quante pagine ha e di che genere è. I generi sono 18, e se ne possono scrivere di propri.

Se il libro c'è già, o ce l'ha un amico, l'app lo dice. Si può anche fare a meno delle foto e scrivere tutto a mano.

<p align="center">
  <img src="docs/schermate/foto.webp" width="250" hspace="8" alt="Il passo delle foto: la copertina e il frontespizio di un libro inventato, già letti, e i pulsanti per scattare la prossima o continuare.">
  <img src="docs/schermate/controllo.webp" width="250" hspace="8" alt="Il controllo dei dati: accanto ai campi titolo, autore, editore, anno e collana ci sono i ritagli delle pagine da cui l'app li ha letti, e in basso il pulsante «Salva in libreria».">
  <img src="docs/schermate/salvato.webp" width="250" hspace="8" alt="Dopo il salvataggio: la domanda «Dove lo metto?» con la risposta «Da leggere», la casella «Quante pagine ha?» e la riga dei generi, con «Romanzo» scelto.">
</p>

### Arrivare da Goodreads

Chi usava Goodreads può portare qui i suoi libri. Il file si scarica da un computer, sul sito di Goodreads: «My Books», poi «Import and export», poi «Export Library». Nell'app si sceglie in Impostazioni → «Importa da Goodreads», e **si legge solo sul dispositivo**.

Prima di salvare si vede l'elenco: i libri da aggiungere, quelli che somigliano a uno che c'è già, e quelli che ci sono. Arrivano stati, voti, date, recensioni e scaffali personali. Non arrivano le copertine, le note private e le letture precedenti all'ultima.

### Guardare la propria libreria

L'app ha due aspetti, e si passa dall'uno all'altro con un tocco.

- **Vetrina** mostra le copertine e segue il tema chiaro o scuro del dispositivo.
- **Scaffale**, in stile déco, mette i libri sulle mensole. Ogni dorso prende il colore dalla copertina, ed è più spesso se il libro ha più pagine. Il libro toccato si alza, e la sua copertina compare in cornice.

<p align="center">
  <img src="docs/schermate/vetrina-computer.webp" width="800" alt="La Libreria in Vetrina su computer. In alto, in un riquadro giallo, il libro in lettura con i pulsanti «L'ho finito», «Aggiungi una citazione» e «Apri la scheda»; sotto, i filtri per stato e una griglia di copertine, con un segnalibro su quelle dei libri letti.">
</p>
<p align="center">
  <img src="docs/schermate/scaffale-computer.webp" width="800" alt="La Libreria in Scaffale su computer. I dorsi colorati dei libri letti, di spessore diverso, stanno su due mensole con un fregio dorato; quello scelto è un poco più in alto, e la sua copertina è in grande a sinistra, in una cornice déco.">
</p>

Ogni aspetto ha tre tinte: Limone, Salvia e Corallo per Vetrina; Verde bosco, Blu notte e Bordeaux per Scaffale. I movimenti sono brevi, e spariscono se sul dispositivo è attivo «Riduci movimento». In certi periodi dell'anno dietro Libreria, Amici e Diario passano neve, petali, lucciole o foglie, che si spengono in Impostazioni.

<p align="center">
  <img src="docs/schermate/tinte.webp" width="540" alt="Due telefoni affiancati. A sinistra la Vetrina nella tinta Salvia, verde chiaro, con il libro in lettura; a destra lo Scaffale nella tinta Blu notte, con la copertina scelta in cornice e una mensola di dorsi colorati.">
</p>

La ricerca guarda titolo, autore, genere e altri dati, e tollera un errore di battitura. I filtri restringono l'elenco, per esempio per voto o genere. Se due schede sembrano lo stesso libro l'app può unirle; due edizioni diverse restano due libri.

### Letture, voti e recensioni

Un libro può essere in lettura, da leggere, letto, abbandonato o nella lista dei desideri. Ogni lettura ha le sue date, un voto da mezza stella a cinque, una recensione ed etichette libere. Una rilettura si aggiunge senza toccare la prima. Una recensione che svela la trama si può segnare: agli altri compare coperta.

<p align="center">
  <img src="docs/schermate/libro.webp" width="800" alt="La scheda di un libro inventato, «L'ultima estate del guardiafili», su computer: a sinistra la copertina, a destra la lettura con date e voto, l'etichetta «da rileggere», la recensione, l'amico che ha la stessa edizione e i dati del libro.">
</p>

### Citazioni

Si fotografa la pagina e si toccano la prima e l'ultima riga della frase. L'app spiana la pagina curva, legge il testo e propone il numero di pagina. Se si vede anche la pagina accanto, legge solo quella inquadrata.

Sopra il testo restano le righe della foto, per confrontarle. Dove la lettura è poco sicura l'app lo segnala, ma non corregge nulla da sola. Una citazione si può anche scrivere o incollare.

<p align="center">
  <img src="docs/schermate/citazione-righe.webp" width="250" hspace="8" alt="La pagina inventata di un romanzo, fotografata: la prima riga della frase è evidenziata, e in alto c'è scritto di toccare l'ultima.">
  <img src="docs/schermate/citazione-testo.webp" width="250" hspace="8" alt="Il controllo del testo: in alto le due righe scelte, ritagliate dalla foto; sotto, il testo letto da correggere e il numero di pagina proposto.">
</p>

### Gli amici

- La pagina Amici mostra che cosa gli amici iniziano, finiscono e recensiscono.
- «Chi ce l'ha?» cerca un libro nelle loro librerie.
- «Anch'io» copia nella propria libreria il libro di un amico, senza rifare le foto.

<p align="center">
  <img src="docs/schermate/amici.webp" width="250" hspace="8" alt="La pagina Amici: in cima la propria scheda, con l'emblema della balena, il nome Clelia e la scritta «La tua pagina»; sotto, una richiesta di amicizia da accettare o rifiutare, la ricerca «Chi ce l'ha?» e l'inizio dell'elenco degli amici, con Leandro e il suo emblema, un mulino.">
  <img src="docs/schermate/attivita.webp" width="250" hspace="8" alt="Le ultime attività degli amici: libri iniziati e finiti, con voti in stelle, recensioni brevi e il pulsante «Anch'io».">
</p>

### La propria pagina, l'emblema e l'ex libris

Accanto al nome ognuno ha un **emblema**: uno di 24 simboli che vengono dai libri, come la balena di «Moby Dick», con un colore e uno sfondo.

Chi apre il nome di un amico trova la sua **pagina**; la propria è la prima scheda tra gli Amici. In cima ci sono i libri che lo rappresentano, al massimo cinque, se ha voluto sceglierli.

Dall'emblema e dal nome nasce un **ex libris**, l'etichetta da incollare dentro un libro per dire di chi è. I disegni sono tre. Si scarica come immagine da stampare, e compare nella pagina solo se lo si decide.

<p align="center">
  <img src="docs/schermate/pagina.webp" width="800" alt="La pagina di un'amica in Scaffale su computer: l'emblema con il gufo, i cinque libri che la rappresentano su una mensola dorata e, accanto, il suo ex libris con una nicchia color vino tra sei libri. Sotto comincia la sua libreria.">
</p>
<p align="center">
  <img src="docs/schermate/emblema.webp" width="250" hspace="8" alt="La scelta dell'emblema in Scaffale: in alto il medaglione con la balena, sotto le schede Emblema, Colore e Sfondo e una griglia di simboli con l'opera da cui vengono.">
  <img src="docs/schermate/exlibris.webp" width="250" hspace="8" alt="La scelta dell'ex libris: tre disegni con la balena e il nome Clelia, cioè la nicchia, l'alba e il timbro; sotto, la casella «Mostralo nella tua pagina» e il pulsante «Scarica».">
</p>

### Diario, statistiche e anno in libri

- Il **Diario** elenca le letture finite, mese per mese. Da lì si aprono anche tutte le citazioni.
- Le **Statistiche** contano, per ogni anno, libri, pagine e voto medio, e dicono autori, editori e generi più letti.
- L'**obiettivo dell'anno** dice quanti libri si vorrebbero leggere e a che punto si è. È facoltativo, senza promemoria.
- **«Il tuo anno in libri»** compone un'immagine con le copertine dell'anno, da scaricare o condividere. Non contiene nomi di persone né recensioni.

<p align="center">
  <img src="docs/schermate/diario.webp" width="250" hspace="8" alt="Il Diario in Scaffale: in alto le schede Letture, aperta, e Statistiche; sotto, le letture di novembre 2026, con copertina, data, voto e l'inizio della recensione.">
  <img src="docs/schermate/statistiche.webp" width="250" hspace="8" alt="Le Statistiche del 2026, seconda scheda del Diario: 15 libri letti, 3.751 pagine, voto medio 4,1, l'obiettivo dell'anno con la scritta «15 di 18 libri» e una barra sottile, il pulsante «Il tuo 2026 in libri» e un grafico a barre dei libri letti ogni mese.">
  <img src="docs/schermate/anno.webp" width="250" hspace="8" alt="«Il tuo anno in libri»: l'immagine da condividere, con la scritta «Il mio 2026 in libri», una copertina grande e quattordici più piccole in una cornice déco.">
</p>

## Chi vede che cosa

I dati stanno sul dispositivo di chi li scrive e in una repository GitHub separata, non pubblica, che è l'archivio del circolo. Questa repository contiene solo il codice. Non c'è un server nostro: il browser parla direttamente con GitHub.

| Che cosa | Chi lo vede nell'app |
| --- | --- |
| Libri, voti, date, recensioni e citazioni | Gli amici, e chi gestisce il circolo |
| I libri che rappresentano una persona | Gli amici, e chi gestisce il circolo |
| L'ex libris | Gli amici e chi gestisce, solo se lo si mostra |
| Nome ed emblema | Tutti gli iscritti |
| Il segno «da completare» e l'obiettivo dell'anno | Solo chi li ha messi |
| Foto delle pagine interne | Nessuno: non lasciano il dispositivo |

Un'amicizia vale solo se entrambi hanno detto di sì. Chi gestisce il circolo vede la libreria di tutti, e chi entra lo legge prima di farlo.

**I limiti, detti chiaramente:**

- **L'app nasconde, non cifra.** Chi entra con un invito usa la stessa chiave degli altri. Una persona esperta del circolo potrebbe leggere anche ciò che l'app non le mostra, modificarlo o cancellarlo. È adatta a persone che si fidano l'una dell'altra.
- **Cancellare non toglie ogni traccia.** L'archivio conserva la cronologia: una persona esperta potrebbe ritrovare ciò che è stato cancellato.
- **I dati stanno su GitHub**, e valgono le sue condizioni.
- **La lettura delle foto sbaglia, a volte.** Per questo si controlla sempre prima di salvare.
- **Safari può cancellare i dati** dei siti non aperti per una settimana, comprese le modifiche non ancora inviate. Su iPhone conviene [installare l'app](#su-iphone).

Ognuno può scaricare una copia della propria libreria e ripristinarla. E se tre o più dei suoi libri stanno per sparire da un dispositivo, l'app si ferma e chiede.

## Si entra solo con un invito

Non c'è una registrazione, e non serve un account GitHub. Chi gestisce il circolo prepara un link per ogni persona. Senza invito l'indirizzo si apre lo stesso, ma non mostra i dati di nessuno.

Chi ha ricevuto il link trova qui sotto [tutti i passi, per Android e per iPhone](#dal-link-allicona-sul-telefono).

Il link contiene la chiave del circolo: va mandato in una chat a due e cancellato dopo essere entrati. Per un altro dispositivo l'app ne crea uno nuovo, anche come codice QR.

Il codice è pubblico, ma questo circolo non accetta iscrizioni da fuori.

## Dal link all'icona, sul telefono

Hai ricevuto un link d'invito? Questi sono i passi fino all'icona di GoodLibrary tra le tue app. Servono pochi minuti e la connessione. Non si passa da Play Store o App Store.

Prima di cominciare:

- **Il link è solo tuo.** Chi lo apre può entrare al posto tuo: non inoltrarlo.
- **Non cancellare il messaggio** finché non sei nell'app.

I passi sono diversi: vai a [Android](#su-android) o a [iPhone](#su-iphone).

### Su Android

1. **Tocca il link** nel messaggio. Si apre una pagina che ti saluta per nome. Se invece leggi «Passa a Chrome», tocca **Copia il link**, apri Chrome e incollalo nella barra degli indirizzi.
2. **Leggi e tocca «Entra».** La pagina dice anche chi può vedere i tuoi libri.
3. **Tocca «Installa»**, poi conferma nella finestra di Chrome.
4. **Cerca l'icona GoodLibrary** tra le app del telefono. Può volerci qualche istante. D'ora in poi apri l'app da lì: sei già dentro.
5. **Cancella il messaggio** con il link.

<p align="center">
  <img src="docs/schermate/invito-android.webp" width="250" hspace="8" alt="Il link aperto su Android: il saluto «Ciao Clelia», poche righe su che cosa fa l'app, la frase che dice che Tancredi, che gestisce il circolo, vede la libreria di tutti, e il pulsante «Entra».">
  <img src="docs/schermate/installa-android.webp" width="250" hspace="8" alt="Dopo l'ingresso: il titolo «Fatto, eccoti dentro», il pulsante «Installa» e, sotto, «Continua senza installare».">
</p>

**Se qualcosa non torna:**

- **Il pulsante «Installa» non c'è.** In Chrome apri il menu, i tre puntini accanto alla barra degli indirizzi. Scegli **Installa e crea scorciatoia**, poi **Installa**. La voce può anche chiamarsi **Aggiungi a schermata Home**.
- **Hai toccato «Continua senza installare».** Puoi farlo quando vuoi: nell'app apri Impostazioni, l'ingranaggio in alto, e cerca «Installa l'app».
- **L'icona è tra le app, ma non sulla schermata principale.** Tienila premuta e trascinala lì.

### Su iPhone

Su iPhone l'ordine conta: **prima l'icona, poi l'ingresso**. L'app sulla schermata Home non vede ciò che si fa in Safari, e per questo l'invito si incolla alla fine.

1. **Tocca il link** nel messaggio. Deve aprirsi in Safari. Se leggi «Passa a Safari», o se si apre un altro browser, copia il link, apri Safari e incollalo nella barra degli indirizzi.
2. **Tocca «Copia il codice».** È il tuo invito: serve al passo 6.
3. **Tocca Condividi**, il quadrato con la freccia in su. Se non lo vedi, è dentro il pulsante con i tre puntini.
4. **Scorri l'elenco e scegli «Aggiungi alla schermata Home».** Se c'è l'interruttore «Apri come app web», lascialo acceso. Poi tocca **Aggiungi**: compare l'icona.
5. **Esci da Safari e apri GoodLibrary dalla sua icona.** Si apre la pagina «Incolla il tuo invito».
6. **Incolla il codice**: tieni premuto nella casella e scegli **Incolla**. Tocca **Continua**, poi **Entra**.
7. **Cancella il messaggio** con il link. D'ora in poi apri l'app dalla sua icona, non da Safari.

<p align="center">
  <img src="docs/schermate/invito-iphone.webp" width="250" hspace="8" alt="Il link aperto in Safari su iPhone: il saluto «Ciao Clelia», la frase su chi gestisce il circolo e quattro passi numerati, con il pulsante «Copia il codice» nel primo.">
  <img src="docs/schermate/incolla-iphone.webp" width="250" hspace="8" alt="L'app aperta dalla sua icona la prima volta: il titolo «Incolla il tuo invito», una casella vuota e il pulsante «Continua».">
</p>

**Se qualcosa non torna:**

- **«Aggiungi alla schermata Home» non c'è.** In fondo allo stesso elenco tocca **Modifica azioni** e aggiungila.
- **Il codice non si incolla più.** Torna al messaggio, copialo tutto e incolla quello: l'app trova da sola l'invito.
- **«Questo invito non è valido o non è completo».** Forse ne è stato copiato solo un pezzo: riprova con tutto il messaggio. Se non basta, chiedi un link nuovo a chi ti ha invitato.

## Installarla altrove

Non è obbligatorio: l'app funziona anche nel browser. Si installa anche sul computer, e sul telefono con altri browser. In Impostazioni, sotto «Installa l'app», ci sono un pulsante o i passi per il proprio dispositivo.

| Dove                                    | Come                                | I libri                                       |
| --------------------------------------- | ----------------------------------- | --------------------------------------------- |
| Chrome ed Edge, su Android e computer   | Un pulsante, o il menu del browser  | Sono già nell'app                             |
| Firefox, su Android e Windows           | Dal menu o dalla barra              | Sono già nell'app                             |
| Safari, su iPhone e iPad                | «Aggiungi alla schermata Home»      | Si rientra con il proprio invito              |
| Safari, su Mac (da macOS Sonoma)        | «Aggiungi al Dock»                  | Si rientra con il proprio invito              |
| Firefox, su Mac e Linux                 | Non si può: serve un altro browser  | Nell'altro browser si rientra con l'invito    |

Con Safari l'app installata ha un archivio separato. Se ci sono modifiche non ancora inviate, GoodLibrary lo dice prima di passare.

## Perché è gratuita

Non ci sono abbonamenti, pubblicità o strumenti che seguono chi la usa. È possibile perché quasi tutto avviene sul dispositivo:

- il sito è fatto di soli file, pubblicati con GitHub Pages;
- i dati stanno in una repository GitHub, nel piano gratuito;
- le foto le legge il processore del telefono o del computer;
- essendo un sito, non passa da un negozio di app.

## Per chi programma

### Tecnologie

- **Interfaccia:** React 19 e TypeScript in modalità `strict`, compilati con Vite. `vite-plugin-pwa` si occupa dell'installazione e dell'uso senza rete.
- **Archivio locale:** IndexedDB con Dexie. Zod controlla tutto ciò che arriva dalla rete, dall'archivio e dalla lettura delle foto.
- **Sincronizzazione:** un client per l'API di GitHub e una fusione a tre vie, campo per campo. Se la stessa cosa è cambiata su due dispositivi, di solito decide chi usa l'app.
- **Lettura delle foto:** PaddleOCR.js con i modelli PP-OCRv5, in un worker. Motore e modelli li serve il sito stesso: si scaricano la prima volta, poco più di 20 MB, e poi funzionano senza rete. Su un telefono Android una foto ha richiesto in genere 3,1 secondi, e al massimo 6,4 (18 foto di 5 libri).
- **Riconoscere un libro:** contano titolo, autore ed edizione. L'ISBN è facoltativo, perché molti libri vecchi non lo hanno.
- **Qualità:** Vitest, Playwright con Chromium e WebKit, Biome.

### Struttura

```
src/
  dominio/       tipi, schemi, confronto e ricerca: codice puro, senza React né rete
  estrazione/    dalle righe lette ai campi del libro: codice puro
  ocr/           motore di lettura e preparazione delle immagini
  archivio/      IndexedDB, copie, e il filtro su ciò che è degli altri
  sync/          client GitHub, fusione, inviti
  ui/            pagine e componenti
e2e/             test nel browser, con un GitHub simulato
scripts/         strumenti da riga di comando, tra cui le schermate di questa pagina
public/          icone, licenze e file serviti così come sono
docs/schermate/  le immagini di questa pagina
Plans/           piani di lavoro, con le decisioni prese
```

Le regole del progetto sono in [CLAUDE.md](CLAUDE.md), quelle sull'aspetto in [Plans/stile.md](Plans/stile.md).

### Avvio in locale

Serve Node 22.12 o successivo.

```
npm install
npm run dev
```

L'app si apre senza accesso, con una libreria vuota sul proprio computer. In sviluppo cerca un ramo di prova, mai quello con i dati veri.

### Test

```
npx playwright install chromium webkit   # solo la prima volta

npm run check       # tipi, lint e oltre 1.900 test unitari
npm run test:e2e    # compila l'app e la prova in Chromium e WebKit
npm run fluidita    # misura i movimenti con 500 libri e il processore rallentato
npm run schermate   # rifà le immagini di questa pagina
```

I test usano solo libri, persone e pagine inventati, e un GitHub simulato in memoria. Anche le schermate nascono da una libreria inventata. Le copertine usano i caratteri di macOS: su altri sistemi cambiano un po'.

### Pubblicazione

Ogni push su `main` avvia una GitHub Action, che esegue `npm run check`, compila il sito, controlla che punti ai dati giusti e lo pubblica. I test nel browser vanno eseguiti prima, in locale.

## Componenti di altri e licenze

| Componente                                                                      | A che cosa serve                          | Licenza    |
| ------------------------------------------------------------------------------- | ----------------------------------------- | ---------- |
| [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR), PaddleOCR.js e i modelli | Leggere il testo nelle foto               | Apache&nbsp;2.0 |
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime)                     | Eseguire i modelli nel browser            | MIT        |
| [OpenCV.js](https://github.com/TechStark/opencv-js)                              | Elaborare le immagini durante la lettura  | Apache&nbsp;2.0 |
| [Clipper](https://www.npmjs.com/package/clipper-lib)                             | Calcolare i contorni delle righe di testo | BSL-1.0    |
| [js-yaml](https://github.com/nodeca/js-yaml)                                     | Leggere la configurazione dei modelli     | MIT        |
| [React](https://github.com/facebook/react)                                       | Interfaccia                               | MIT        |
| [Dexie](https://github.com/dexie/Dexie.js)                                       | Archivio sul dispositivo                  | Apache&nbsp;2.0 |
| [Zod](https://github.com/colinhacks/zod)                                         | Controllo dei dati                        | MIT        |
| [fflate](https://github.com/101arrowz/fflate)                                    | Copie in formato .zip                     | MIT        |
| [uqr](https://github.com/unjs/uqr)                                               | Codici QR                                 | MIT        |
| Bricolage Grotesque, Instrument Sans, Barlow, Barlow Condensed, Josefin Sans     | Caratteri, da [Fontsource](https://fontsource.org) | OFL-1.1 |

I modelli di PaddleOCR sono usati senza modifiche; la loro licenza è in [public/licenze/modelli-ocr.txt](public/licenze/modelli-ocr.txt). GoodLibrary non è un prodotto degli autori di questi progetti, che non la sostengono.

## In English

GoodLibrary is a web app for a small circle of friends to keep track of the books they own and read. You photograph a book; the app reads the text on your device and suggests title, author, publisher and year, and you check them before saving. Photos are never uploaded for text recognition. The only picture that is stored in the shared archive is the cropped cover.

It also keeps ratings, reviews, quotations captured from a photographed page, a yearly goal and statistics. Books can be browsed as covers or as coloured spines on a shelf. Each person has an emblem, a page with up to five favourite books, and a printable bookplate.

It is an installable, offline-capable site built with React and TypeScript, with no server of its own: data is kept in the browser and synced to a separate, non-public GitHub repository. Access is by invitation only. Libraries are visible to friends and to the person who runs the circle, but they are hidden by the app, not encrypted: a technically skilled member could read or change them.

The interface and documentation are in Italian. All books, authors, publishers and people in the screenshots are invented.
