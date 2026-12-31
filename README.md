# GoodLibrary

Un'app per tenere traccia dei propri libri insieme a pochi amici. Si fotografano la copertina e le pagine con i dati dell'edizione, l'app legge il testo sul dispositivo e propone titolo, autore, editore e anno. Chi la usa controlla e salva.

<p align="center">
  <img src="docs/schermate/insieme.webp" width="920" alt="GoodLibrary su un computer e su un telefono. Sul computer c'è l'aspetto Scaffale: fondo verde scuro con motivi déco dorati, i dorsi colorati dei libri letti su due mensole e, a sinistra, la copertina del libro scelto. Sul telefono c'è l'aspetto Vetrina: fondo chiaro, un riquadro giallo con il libro in lettura e, sotto, le prime copertine.">
</p>

<p align="center"><em>Libri, autori, editori e persone delle immagini sono inventati.</em></p>

L'app è su <https://circolo-colophon.github.io/goodlibrary-app/>. Per usarla [serve un invito](#si-entra-solo-con-un-invito).

**Indice**

- [Che cos'è e per chi](#che-cosè-e-per-chi)
- [Che cosa sa fare](#che-cosa-sa-fare)
- [Come funziona, dalla foto alla scheda](#come-funziona-dalla-foto-alla-scheda)
- [Dove stanno i dati e chi li vede](#dove-stanno-i-dati-e-chi-li-vede)
- [Si entra solo con un invito](#si-entra-solo-con-un-invito)
- [Installarla](#installarla)
- [Perché è gratuita](#perché-è-gratuita)
- [Per chi programma](#per-chi-programma)
- [Componenti di altri e licenze](#componenti-di-altri-e-licenze)
- [In English](#in-english)

## Che cos'è e per chi

GoodLibrary è fatta per un circolo di tre o quattro amici che leggono libri in italiano. Ognuno ha la sua libreria, con letture, voti e recensioni, e può guardare quelle degli amici.

È un sito che si può installare su telefono e computer e usare come le altre app. Si apre anche senza rete. In Impostazioni c'è un pulsante «Installa», oppure i passi per il proprio dispositivo ([dove si può](#installarla)).

È in uso, ma non è ancora alla versione 1.0: mancano alcune prove, tra cui la lettura delle foto su un iPhone vero.

## Che cosa sa fare

### Due aspetti

**Vetrina** mostra le copertine e segue il tema chiaro o scuro del dispositivo. **Scaffale**, in stile déco, è sempre scuro e mette i libri sulle mensole, con il dorso del colore della copertina. Si passa dall'uno all'altro quando si vuole.

<p align="center">
  <img src="docs/schermate/vetrina-computer.webp" width="800" alt="La Libreria in Vetrina su computer. In alto, in un riquadro giallo, il libro in lettura con i pulsanti «L'ho finito», «Aggiungi una citazione» e «Apri la scheda»; sotto, i filtri per stato e una griglia di copertine, con un segnalibro su quelle dei libri letti.">
</p>
<p align="center">
  <img src="docs/schermate/scaffale-computer.webp" width="800" alt="La Libreria in Scaffale su computer. I dorsi colorati dei libri letti stanno su due mensole con un fregio dorato; quello scelto sporge un poco, e la sua copertina è in grande a sinistra, in una cornice déco.">
</p>
<p align="center">
  <img src="docs/schermate/vetrina-telefono.webp" width="250" hspace="8" alt="La Libreria in Vetrina su telefono: filtri per stato e copertine su due colonne, con titolo e autore.">
  <img src="docs/schermate/scaffale-telefono.webp" width="250" hspace="8" alt="La Libreria in Scaffale su telefono: in alto il libro scelto nella sua cornice, sotto una mensola con sette dorsi colorati.">
</p>

### Libri e letture

- Un libro può essere in lettura, da leggere, letto, abbandonato o nella lista dei desideri.
- Ogni lettura ha le sue date, un voto da mezza stella a cinque, una recensione ed etichette libere. Una rilettura si aggiunge senza toccare la prima.
- Una recensione che svela la trama si può segnare: agli altri compare coperta.
- La ricerca guarda titolo, autore, genere e altri dati, e tollera un errore di battitura. I filtri restringono l'elenco, per esempio per voto o genere.
- Se due schede sembrano lo stesso libro, l'app lo segnala e può unirle. Due edizioni diverse restano due libri.

<p align="center">
  <img src="docs/schermate/libro.webp" width="800" alt="La scheda di un libro inventato, «L'ultima estate del guardiafili», su computer: a sinistra la copertina, a destra la lettura con date e voto, l'etichetta «da rileggere», la recensione, l'amico che ha la stessa edizione e i dati del libro.">
</p>

### Citazioni

- Si fotografa la pagina, anche a metà lettura, e si toccano la prima e l'ultima riga della frase. L'app spiana la pagina curva, legge il testo sul dispositivo e riunisce le parole spezzate a fine riga. Il numero di pagina lo propone, se lo trova.
- Sopra il testo restano le righe della foto, per confrontarle. Dove la lettura è poco sicura l'app lo dice, e non corregge nulla da sola. Se la pagina non si legge propone di rifare la foto.
- Si può sempre scrivere o incollare, senza foto.
- È stata provata su 4 pagine di libri mai usati per metterla a punto. In tre, circa 4.900 caratteri, quelli sbagliati erano 3. Nella quarta, molto curva e con un pezzo della pagina accanto, era sbagliato un carattere su otto: conviene inquadrare una pagina sola.
- Ogni citazione sta nella scheda del suo libro. Dal Diario si aprono tutte insieme, con una ricerca nel testo.

<p align="center">
  <img src="docs/schermate/citazione-righe.webp" width="250" hspace="8" alt="La pagina inventata di un romanzo, fotografata: la prima riga della frase è evidenziata, e in alto c'è scritto di toccare l'ultima.">
  <img src="docs/schermate/citazione-testo.webp" width="250" hspace="8" alt="Il controllo del testo: in alto le due righe scelte, ritagliate dalla foto; sotto, il testo letto da correggere e il numero di pagina proposto.">
</p>

### Amici ed emblemi

- La pagina Amici mostra che cosa gli amici iniziano, finiscono e recensiscono. «Chi ce l'ha?» cerca un libro nelle loro librerie.
- Con «Anch'io» si copia nella propria libreria il libro di un amico, senza rifare le foto.
- Ognuno ha un emblema accanto al nome. I simboli vengono da opere letterarie, come la balena di «Moby Dick», e si combinano con un colore e uno sfondo.

<p align="center">
  <img src="docs/schermate/amici.webp" width="250" hspace="8" alt="La pagina Amici: una richiesta di amicizia da accettare o rifiutare, la ricerca «Chi ce l'ha?» e l'elenco degli amici, ognuno con il suo emblema tondo: un mulino, un gufo, una lente.">
  <img src="docs/schermate/attivita.webp" width="250" hspace="8" alt="Le ultime attività degli amici: libri iniziati e finiti, con voti in stelle, recensioni brevi e il pulsante «Anch'io».">
  <img src="docs/schermate/emblema.webp" width="250" hspace="8" alt="La scelta dell'emblema in Scaffale: in alto il medaglione con la balena, sotto le schede Emblema, Colore e Sfondo e una griglia di simboli con l'opera da cui vengono.">
</p>

### Diario, statistiche e anno in libri

- Il Diario elenca le letture finite, mese per mese. Le Statistiche contano libri e pagine e danno il voto medio, per ogni anno.
- Chi vuole fissa quanti libri leggere nell'anno, e nelle Statistiche vede a che punto è. È facoltativo, senza avvisi né promemoria, e nell'app lo vede solo chi l'ha scritto.
- «Il tuo anno in libri» compone un'immagine con le copertine dell'anno, da scaricare o condividere. Dentro non ci sono il nome di chi la crea né le recensioni.

<p align="center">
  <img src="docs/schermate/diario.webp" width="250" hspace="8" alt="Il Diario in Scaffale: le letture di novembre 2026, con copertina, data, voto e l'inizio della recensione.">
  <img src="docs/schermate/statistiche.webp" width="250" hspace="8" alt="Le Statistiche del 2026: 15 libri letti, 3.751 pagine, voto medio 4,1, l'obiettivo dell'anno con la scritta «15 di 18 libri» e una barra sottile, e un grafico a barre dei libri letti ogni mese.">
  <img src="docs/schermate/anno.webp" width="250" hspace="8" alt="«Il tuo anno in libri»: l'immagine da condividere, con la scritta «Il mio 2026 in libri», una copertina grande e quattordici più piccole in una cornice déco.">
</p>

## Come funziona, dalla foto alla scheda

1. **Si fotografa.** Bastano la copertina o, per avere tutti i dati, anche il frontespizio (la pagina con il titolo) e il colophon (quella con le scritte piccole: editore, anni, ISBN). Nessuna foto è obbligatoria.
2. **Il telefono legge.** Un motore di riconoscimento del testo lavora dentro il browser, mentre si prepara la foto successiva. **Le foto non vengono inviate a nessuno.** Il motore si scarica la prima volta, poco più di 20 MB, e poi funziona anche senza rete.
3. **L'app propone.** Alcune regole cercano nel testo titolo, autore, editore, anno, collana, traduttore e altri dati. Accanto a ogni proposta c'è il pezzo di foto da cui viene.
4. **Si controlla e si salva.** L'app non salva mai da sola ciò che ha letto. La foto della copertina viene raddrizzata e ritagliata sui bordi; le altre non si conservano.

<p align="center">
  <img src="docs/schermate/foto.webp" width="250" hspace="8" alt="Il passo delle foto: la copertina e il frontespizio di un libro inventato, già letti, e i pulsanti per scattare la prossima o continuare.">
  <img src="docs/schermate/controllo.webp" width="250" hspace="8" alt="Il controllo dei dati: accanto ai campi titolo, autore, editore, anno e collana ci sono i ritagli delle pagine da cui l'app li ha letti, e in basso il pulsante «Salva in libreria».">
</p>

**Quanto sbaglia.** Su 7 libri tenuti da parte per la verifica, titolo, autore ed editore erano giusti in tutti. Contando ogni campo, 76 valori erano giusti, 5 sbagliati e 2 mancavano. È una prova piccola: per questo il controllo resta sempre a chi usa l'app.

**Quanto ci mette.** Su un telefono Android la lettura di una foto ha richiesto in genere 3,1 secondi, e al massimo 6,4 (18 foto di 5 libri).

L'ISBN è facoltativo: molti libri vecchi non lo hanno, quindi l'app riconosce un libro soprattutto da titolo, autore ed edizione.

## Dove stanno i dati e chi li vede

Questa repository contiene solo il codice dell'app. Libri, letture, citazioni, copertine e profili stanno sul dispositivo di chi li scrive e in una repository GitHub separata, non pubblica, che è l'archivio del circolo. Non c'è un server nostro: il browser parla direttamente con GitHub.

| Che cosa                                | Chi lo vede nell'app                     |
| --------------------------------------- | ---------------------------------------- |
| Libri, voti, date, recensioni e citazioni | Gli amici, e chi gestisce il circolo   |
| Nome ed emblema                         | Tutti gli iscritti                       |
| Foto del frontespizio, del colophon e delle pagine | Nessuno: non lasciano il dispositivo |
| Il segno «da completare» su un libro    | Solo chi l'ha aggiunto                   |
| L'obiettivo di lettura dell'anno        | Solo chi l'ha fissato                    |

Un'amicizia vale solo se entrambi hanno detto di sì. Chi gestisce il circolo vede la libreria di tutti, e chi entra lo legge prima di farlo.

**I limiti, detti chiaramente:**

- **L'app nasconde, non cifra.** I dati nell'archivio sono leggibili da chi ne ha la chiave, e chi entra con un invito usa la stessa chiave degli altri. Una persona esperta del circolo potrebbe leggere anche ciò che l'app non le mostra, modificarlo o cancellarlo. È adatta a persone che si fidano l'una dell'altra.
- **Cancellare non toglie ogni traccia.** L'archivio conserva la cronologia: ciò che si cancella sparisce dall'app, ma una persona esperta potrebbe ritrovarlo.
- **I dati stanno su GitHub**, e valgono le sue condizioni.
- **Su iPhone conviene [installare l'app](#installarla).** Safari può cancellare i dati dei siti non aperti per una settimana, comprese le modifiche non ancora inviate.

Contro gli errori ci sono due protezioni. Ognuno può scaricare una copia della propria libreria e ripristinarla. E se tre o più dei suoi libri stanno per sparire da un dispositivo, l'app si ferma e chiede prima di toglierli.

## Si entra solo con un invito

Non c'è una registrazione. Chi gestisce il circolo prepara un link per ogni persona, che lo apre ed entra, senza bisogno di un account GitHub. Senza invito l'indirizzo dell'app si apre lo stesso, ma non mostra i dati di nessuno.

Il link contiene la chiave del circolo, quindi va mandato in una chat a due e cancellato dopo essere entrati. Per aggiungere un altro dispositivo l'app ne crea uno nuovo, anche come codice QR.

Il codice è pubblico, ma questo circolo non accetta iscrizioni da fuori.

## Installarla

Non è obbligatorio: l'app funziona anche nel browser. In Impostazioni, sotto «Installa l'app», c'è ciò che serve per il proprio dispositivo.

| Dove                                    | Come                                | I libri                                       |
| --------------------------------------- | ----------------------------------- | --------------------------------------------- |
| Chrome ed Edge, su Android e computer   | Un pulsante, o il menu del browser  | Sono già nell'app                             |
| Firefox, su Android e Windows           | Dal menu o dalla barra              | Sono già nell'app                             |
| Safari, su iPhone e iPad                | «Aggiungi alla schermata Home»      | Si rientra con il proprio invito              |
| Safari, su Mac (da macOS Sonoma)        | «Aggiungi al Dock»                  | Si rientra con il proprio invito              |
| Firefox, su Mac e Linux                 | Non si può: serve un altro browser  | Nell'altro browser si rientra con l'invito    |

Con Safari l'app installata ha un archivio separato. Se ci sono modifiche non ancora inviate, GoodLibrary lo dice prima di passare.

## Perché è gratuita

Non ci sono servizi a pagamento, abbonamenti, pubblicità o strumenti che seguono chi la usa. È possibile perché quasi tutto avviene sul dispositivo:

- il sito è fatto di soli file, pubblicati con GitHub Pages;
- i dati stanno in una repository GitHub, nel piano gratuito;
- la lettura delle foto usa il processore del telefono o del computer, non un servizio esterno;
- essendo un sito, non passa da un negozio di app.

## Per chi programma

### Tecnologie

- **Interfaccia:** React 19 e TypeScript in modalità `strict`, compilati con Vite. `vite-plugin-pwa` si occupa dell'installazione e dell'uso senza rete.
- **Archivio locale:** IndexedDB con Dexie. Zod controlla tutto ciò che arriva dalla rete, dall'archivio e dalla lettura delle foto.
- **Sincronizzazione:** un client per l'API di GitHub e una fusione a tre vie, campo per campo. Se la stessa cosa è cambiata su due dispositivi, decide chi usa l'app.
- **Lettura delle foto:** PaddleOCR.js con i modelli PP-OCRv5, in un worker. Motore e modelli sono serviti dal sito stesso.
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
Plans/           piani di lavoro, con decisioni, misure e problemi aperti
```

Le regole del progetto sono in [CLAUDE.md](CLAUDE.md), quelle sull'aspetto in [Plans/stile.md](Plans/stile.md).

### Avvio in locale

Serve Node 22.12 o successivo (consigliato 24).

```
npm install
npm run dev
```

L'app si apre senza accesso, con una libreria vuota sul proprio computer. In sviluppo cerca un ramo di prova, mai quello con i dati veri.

### Test

```
npx playwright install chromium webkit   # solo la prima volta

npm run check       # tipi, lint e oltre 1.400 test unitari
npm run test:e2e    # compila l'app e la prova in Chromium e WebKit
```

I test usano solo libri, persone e colophon inventati, e un GitHub simulato in memoria.

`npm run schermate` rifà le immagini di questa pagina: compila l'app, la riempie con una libreria inventata, le fa leggere tre foto finte con il motore vero e salva tutto in `docs/schermate/`. Le copertine sono disegnate dal codice e usano i caratteri di macOS: su altri sistemi cambiano un po'.

### Pubblicazione

Ogni push su `main` avvia una GitHub Action, che esegue `npm run check`, compila il sito, controlla che punti ai dati giusti e lo pubblica su GitHub Pages. I test nel browser non fanno parte della pubblicazione: vanno eseguiti prima, in locale.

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

GoodLibrary is a web app for a small circle of friends to keep track of the books they own and read. You photograph the cover, title page and copyright page of a book; the app reads the text on your device, suggests title, author, publisher and year, and you check them before saving. Photos are never uploaded for text recognition. The only picture that is stored is the cropped cover.

It is an installable, offline-capable site built with React and TypeScript, with no server of its own: data is kept in the browser and synced to a separate, non-public GitHub repository. Access is by invitation only. Libraries are visible to friends and to the person who runs the circle, but they are hidden by the app, not encrypted: a technically skilled member could read or change them.

The interface and documentation are in Italian. All books, authors, publishers and people in the screenshots are invented.
