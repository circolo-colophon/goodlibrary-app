# Stile di GoodLibrary

Due aspetti per la stessa app. Cambiano colori, caratteri e disposizione della Libreria; testi, funzioni e percorsi sono identici.

## Principi

1. **Le copertine sono le protagoniste.** L'interfaccia intorno è piatta e silenziosa: niente sfumature né ombre morbide. La Vetrina non ha bordi decorativi; lo Scaffale ha solo quelli in stile déco descritti in «Decorazioni dello Scaffale».
2. **Un solo elemento forte per schermata.** In Vetrina è il riquadro giallo del libro in lettura; in Scaffale sono i dorsi.
3. **I libri sembrano libri.** Angoli quasi vivi dal lato della costa e arrotondati dall'altro.
4. **Parole semplici.** I pulsanti dicono cosa succede: "L'ho finito", "Aggiungi un libro". Maiuscola solo all'inizio, mai testo tutto maiuscolo.

## Colori

### Vetrina

| Ruolo | Chiaro | Scuro |
|---|---|---|
| Fondo | `#E9EDF5` | `#12172E` |
| Superficie (campi, filtri, barra in basso) | `#FFFFFF` | `#222A4A` |
| Testo | `#1A2142` | `#EEF1F8` |
| Testo secondario | `#4A5275` | `#B4BCD8` |
| Pulsante principale, fondo / testo | `#1A2142` / `#FFFFFF` | `#EEF1F8` / `#12172E` |
| Riquadro "in lettura", fondo / testo | `#F6C445` / `#1A2142` | `#F6C445` / `#1A2142` |
| Accento (focus, errori, link attivi) | `#C23A12` | `#FF9A76` |

Segue il tema chiaro o scuro del sistema.

Questa è la tinta **limone**, quella predefinita. Le altre due cambiano fondo, testi e colore forte:

| Ruolo | Salvia, chiaro | Salvia, scuro | Corallo, chiaro | Corallo, scuro |
|---|---|---|---|---|
| Fondo | `#E5EEE6` | `#11231A` | `#F8EBE6` | `#2A1218` |
| Superficie | `#FFFFFF` | `#1F3B2B` | `#FFFFFF` | `#47232B` |
| Testo e pulsante | `#17301F` | `#ECF5EE` | `#3A1A22` | `#F9EFEC` |
| Testo secondario | `#44604D` | `#B2CCBA` | `#70474F` | `#DFBFBA` |
| Riquadro "in lettura" | `#A5D3A0` | `#A5D3A0` | `#F5A184` | `#F5A184` |
| Accento | `#B5350F` | `#FFA07C` | `#B02A12` | `#FFA07C` |

### Scaffale

| Ruolo | Valore |
|---|---|
| Fondo | `#17392F` |
| Barra in basso | `#0F2A22` |
| Mensola | `#3B6F5D` |
| Testo | `#EAF2EC` |
| Testo secondario | `#B4CDC2` |
| Accento e pulsante principale | `#F2C14E`, testo `#17392F` |
| Oro delle decorazioni | `#D9B566`, mescolato a metà col fondo nei fili più leggeri |

È sempre scuro, qualunque sia il tema del sistema.

Questa è la tinta **verde bosco**, quella predefinita. Le altre due cambiano il legno; l'oro e il giallo restano gli stessi:

| Ruolo | Blu notte | Bordeaux |
|---|---|---|
| Fondo | `#16294A` | `#45151F` |
| Barra in basso e campi | `#0E1C35` | `#300D15` |
| Mensola e bordi | `#3C5A8C` | `#8A3F4C` |
| Testo | `#EAEFF8` | `#F8ECEC` |
| Testo secondario | `#B7C6DE` | `#E2C0C0` |

L'oro e il giallo non si scambiano: l'oro è di ciò che si guarda soltanto (cornici, righe, grafici, segnalibro), il giallo di ciò che si tocca o è attivo.

### Come funzionano le tinte

- Si scelgono in Impostazioni, sotto l'aspetto. Ogni aspetto ricorda la sua. Valgono per il dispositivo, non per la persona.
- `public/aspetto.js` scrive `data-colore` prima del primo disegno. Il fondo di ogni tinta è anche lì, per la barra del browser: `contrasto.test.ts` controlla che sia lo stesso di `variabili.css`.
- I contrasti sono controllati su tutte: 4,5 per i testi, con gli stessi test di prima.
- Un disegno `.svg` non legge le variabili della pagina: può contenere solo l'oro, che non cambia. Ciò che ha il colore del fondo si disegna in CSS.

### Cartoncini

Per i libri senza immagine. Il colore si sceglie dall'`id`, quindi è lo stesso per tutti.

| Fondo | Testo |
|---|---|
| `#1F3A5F` | `#FFFFFF` |
| `#B5452F` | `#FFFFFF` |
| `#2F6B57` | `#FFFFFF` |
| `#5B3A66` | `#FFFFFF` |
| `#A9CBE8` | `#1A2142` |
| `#F3C6B8` | `#1A2142` |
| `#F6C445` | `#1A2142` |

Titolo in alto a sinistra, autore in basso, nel carattere dei titoli dell'aspetto attivo. Il corpo si riduce finché la parola più lunga sta in larghezza: mai parole spezzate senza trattino.

## Caratteri

| | Titoli | Testo |
|---|---|---|
| Vetrina | Bricolage Grotesque 700 e 800, spaziatura -0,035em sui titoli grandi | Instrument Sans 400 e 600 |
| Scaffale | Josefin Sans 600 per pagine e sezioni, Barlow Condensed 600 e 700 per i libri | Barlow 400, 500 e 600 |

In Scaffale il titolo di un libro è sempre in Barlow Condensed, anche quando è il titolo della pagina: Josefin Sans è larga, e i titoli lunghi non ci starebbero. I suoi titoli vanno a capo tra le parole, senza trattini. Si scarica solo in Scaffale.

| Uso | Computer | Telefono |
|---|---|---|
| Titolo della pagina | 52 px | 40 px |
| Titolo del libro in evidenza | 46 px | 31 px |
| Testo | 15-16 px | 15-16 px |
| Il più piccolo ammesso | 14 px | 13 px |

I campi di testo hanno sempre almeno 16 px: sotto, Safari su iPhone ingrandisce la pagina.

## Forme e misure

- Copertina: raggio `3px 8px 8px 3px`.
- Vetrina: pulsanti e filtri a pillola, riquadro in evidenza con raggio 28 px (24 su telefono).
- Scaffale: pulsanti a targa, con gli angoli scavati; filtri e campi con raggio 4 px, dorsi con raggio 2 px.
- Elementi da toccare: almeno 44 px di altezza.
- Generi: pulsanti piccoli ma alti 44 px. Sul telefono stanno su una riga che scorre fino al bordo dello schermo, dal computer in più righe. Quello scelto prende i colori del pulsante principale e non cambia misura: nulla si sposta.
- Griglia della Vetrina: 2 colonne su telefono, poi quante ne stanno con almeno 136 px ciascuna. Spazio di 18-26 px in orizzontale e 24-32 in verticale.
- Dorsi: alti 178-206 px, 2 px tra uno e l'altro. Se si sanno le pagine sono larghi da 32 px (fino a 80 pagine) a 92 px (da 980 in su), in proporzione; altrimenti da 32 a 74 px, secondo l'`id`. Titolo in verticale dall'alto in basso (`writing-mode: vertical-rl` con `text-orientation: sideways`, altrimenti gli apostrofi si staccano).
- Il libro scelto resta sulla mensola, alzato di 18 px, e la sua copertina è in cornice.

## Decorazioni dello Scaffale

Stile déco, con pochi segni che si ripetono. I disegni sono file `.svg` in `src/ui/stile/deco/`, le regole in `src/ui/stile/deco.css`.

| Dove | Che cosa |
|---|---|
| Cima della pagina | Squame appena visibili, che sfumano nel fondo |
| Titolo della pagina | Tre righe d'oro, una più corta dell'altra |
| Titolo di una mensola | Una riga che finisce in un piccolo sole |
| Mensola | Archi e due staffe |
| Menu | Una barra con un rombo tra le voci; in basso, sul telefono, un segno giallo sulla voce attiva |
| Tra le sezioni delle pagine lunghe | Una riga sottile con un rombo, disegnato in CSS perché è pieno del colore del fondo |
| Copertina del libro scelto e della sua scheda, finestre | Cornice a gradini |
| Riquadri | Un filo d'oro leggero |
| Libreria vuota | Un sole su una mensola |
| «Il tuo anno in libri» | Cornice a gradini con un sole in basso |

- Sono sfondi e bordi, oppure elementi `aria-hidden`: non si toccano e non si leggono.
- Non coprono testi o pulsanti, e non spostano nulla mentre la pagina si carica.
- Niente maschere, filtri o trasparenze calcolate: lo scorrimento deve restare fluido.
- Dove una decorazione disturba si toglie: nessuna cornice sulle copertine piccole o su uno schermo basso, nessun separatore subito sotto il titolo della pagina, nessuna targa su filtri e pulsanti con la sola icona.

## Emblemi del profilo

Un medaglione tondo accanto al nome di una persona: un simbolo, o le iniziali, con una tinta e un motivo di sfondo. Il nome resta sempre scritto accanto; per chi ascolta il medaglione non c'è. I 24 simboli sono in `src/ui/emblemi/disegni.tsx`, i motivi in `motivi.ts`, i colori in `variabili.css`.

| | Vetrina | Scaffale |
|---|---|---|
| Segno (simbolo e iniziali) | `#FFFFFF` | `#F0D38F` |
| Bordo | Nessuno; con il tema scuro un filo del testo secondario | Due fili d'oro con 48 tacche |
| Notte | `#1F3A5F` | `#1F3A5F` |
| Vino | `#B5452F` | `#7D2B25` |
| Bosco | `#2F6B57` | `#0F2A22` |
| Prugna | `#5B3A66` | `#4A2F57` |
| Cuoio | `#8A4B1F` | `#8A4B1F` |
| Mare | `#1D5C63` | `#1D5C63` |
| Inchiostro | `#1A2142` | `#23262E` |
| Oliva | `#4A5324` | `#4A5324` |

- Motivi: raggi, squame, stelle, greca, o tinta unita. Sono la tinta schiarita: del 10% i raggi, del 17% gli altri, che sono più sottili.
- Sotto le iniziali il motivo si interrompe: un testo sta sempre sulla tinta unita.
- Contrasto: almeno 4,5 per le iniziali e 3 per i simboli, su ogni tinta e ogni motivo, e 3 tra il medaglione e la pagina. Lo controlla `contrasto.test.ts`, che legge i colori da `variabili.css`.
- Simboli: cornice di 64 x 64, solo linee di 1,7 con le punte tonde e poche parti piene; niente testo, niente sfumature. Devono riconoscersi a 32 px.

| Misura | Che cosa cambia |
|---|---|
| Da 64 px | Tutto |
| Da 40 a 63 px | Senza tacche, simbolo un po' più grande e tratto più spesso |
| Sotto 40 px | Solo tinta, un filo e simbolo: niente motivo né secondo filo |

Per guardarli tutti insieme c'è `#/prova-emblemi`, che non esiste nel sito pubblicato.

## La tua pagina

È quella che un amico vede aprendo un nome: emblema, libri che rappresentano la persona, ex libris, libreria. La propria si apre dagli Amici, dalla scheda in cima, ed è identica: in più c'è solo un riquadro `--superficie` che dice di essere visibile solo a chi la possiede, con quattro pulsanti (emblema, nome, cinque libri, ex libris), due per riga sul telefono e quattro sul computer.

- I libri in cima sono al massimo cinque, in cinque posti sempre uguali: con meno libri le copertine non si allargano. Stanno di fronte, appoggiati a un ripiano alto 12 px: in Scaffale la mensola con il filo d'oro, in Vetrina una barra `--evidenza` con gli angoli tondi.
- Senza libri scelti e senza ex libris non c'è nulla: nessuna mensola vuota, nessun invito a riempirla.
- Da 900 px l'ex libris sta accanto alla mensola, largo 10rem; sul telefono sotto, largo 11rem.
- I libri si riordinano con le frecce, non trascinandoli: funziona allo stesso modo con dito, tastiera e lettore di schermo. Ai due capi la freccia resta, spenta, così il fuoco non si perde.

### Ex libris

Tre disegni in una cornice di 300 x 420, in `src/ui/personale/ExLibris.tsx`. Sono fatti per la stampa: gli inchiostri sono fissi, uguali in ogni aspetto e tinta, e per questo scritti a mano lì.

| Disegno | Fondo | Inchiostri |
|---|---|---|
| La nicchia (iniziale) | `#F4ECD9` | `#1A2142`, nicchia `#7D1D3F` con filo `#D9B566`, sei libri colorati |
| L'alba | `#1A2142` | `#D9B566`, segno `#F0D38F`, nome `#F7E9C4` |
| Il timbro | `#FBF8F0` | solo `#7D1D3F` |

- Il segno è il simbolo dell'emblema, senza tinta né sfondo, o le iniziali. Il testo è sempre in Josefin Sans 600.
- Il nome si rimpicciolisce per stare in 226; quando scenderebbe sotto il 62% va su due righe. Nel timbro segue il cerchio, in 144 gradi al massimo.
- Tutto sta negli attributi dell'SVG, mai nel CSS: il file per la stampa (2400 x 3360, PNG) nasce dallo stesso disegno.
- Cambiando un disegno si guardano tutti insieme in `#/prova-emblemi`: 24 simboli, iniziali e nomi difficili.

## Obiettivo dell'anno

Solo in Statistiche, sotto i tre numeri. È discreto: nessun avviso, nessun segno altrove, nessun colore che cambia secondo come va.

- «Fissa un obiettivo per il 2027» è un pulsante secondario, uguale a «Il tuo 2026 in libri»: stessa altezza, affiancati se c'è posto, altrimenti uno sotto l'altro, sempre a 10 px. Mai a capo a 360 px.
- «Cambia» e «Togli l'obiettivo» restano scritte piccole, da 14 px e alte 44 da toccare.
- Dal 15 al 31 dicembre il pulsante propone solo l'anno dopo. Fissato quello, sparisce, e al suo posto c'è una riga «Obiettivo per il 2027: 24 libri» con «Apri il 2027», piccola come «Cambia»: resta finché non si cambia anno o pagina. L'anno dopo compare nell'elenco degli anni. Le Statistiche si aprono sempre sull'anno in corso.
- Di un anno non ancora cominciato c'è solo la riga «Obiettivo per il 2027: 24 libri» con «Cambia»: niente barra, niente zeri.
- Con l'obiettivo c'è una riga di testo normale con «Cambia» a destra e, sotto, una barra alta 6 px. La parte piena ha il colore degli altri grafici, d'oro in Scaffale; il resto è `--bordo`. Oltre l'obiettivo la barra resta piena.
- La frase dice sempre tutto: la barra è `aria-hidden`.
- Le parole dicono a che punto si è, e basta: mai ritardi, ritmi da tenere o confronti.
- Un anno senza libri ha una frase al posto dei tre numeri e dei grafici, mai una fila di zeri.

## Citazioni

- Il testo sta in un blocco con una linea sottile a sinistra, in `--testo-tenue`, e tiene gli a capo di chi l'ha scritto. Sotto, più piccola, la pagina. Niente virgolette aggiunte e niente corsivo.
- «Aggiungi una citazione» è un pulsante secondario, accanto al libro in lettura e nella scheda. Senza citazioni non c'è altro: nessuna sezione vuota, nessuno zero.
- Sulla foto di una pagina le righe scelte hanno il colore `--tocco`, uguale in tutti gli aspetti perché la carta è sempre chiara.
- Il testo da controllare ha sopra le righe della foto da cui viene, larghe quanto lo schermo.
- La pagina accanto resta nella foto, sotto `--velo`. I bordi sono due linee `--tocco` da 3px con tre prese tonde ciascuna, 48px da toccare: in alto e in basso inclinano la linea, quella di mezzo la sposta. Compaiono da soli solo se l'app non è sicura; se no si aprono con «Sposta i bordi», un pulsante secondario.
- Se la foto è poco leggibile, prima del testo c'è una scelta: «Rifai la foto», primario, e «Continua lo stesso», secondario. Le righe della foto restano sopra. Non si mostra a chi ha già corretto il testo.
- Una citazione eliminata lascia al suo posto «Annulla».

## Segnalibro

Indica un libro letto: nastro di 20 x 34 px in alto a destra, con un segno di spunta. In Vetrina è bianco con spunta blu, e sulle copertine chiare si inverte, altrimenti sparisce. In Scaffale è d'oro con spunta e contorno scuri, solo sulla copertina grande. Ha sempre un'alternativa testuale ("Letto").

## Navigazione

- Ciò che riguarda la persona e i suoi libri sta nelle pagine; ciò che riguarda l'app sta in Impostazioni. Prima di aggiungere qualcosa lì ci si chiede se non abbia un posto più vicino a dove serve.
- Telefono: barra in basso con Libreria, Aggiungi, Amici, Diario. Impostazioni si apre dall'ingranaggio in alto.
- Letture, Statistiche e Citazioni sono le tre schede del Diario: scritte in fila, quella aperta con una riga di 3 px sotto, in `--voce-attiva`. Ognuna è una pagina con il suo indirizzo. «Citazioni» c'è solo se ce n'è almeno una; sul computer «Statistiche» non c'è, perché sta nel menu. Con una scheda sola non se ne mostra nessuna.
- In cima agli Amici c'è la propria scheda: emblema da 64 px, nome, «La tua pagina» e quanti libri. Ha un bordo di 2 px, che gli amici non hanno, e viene prima anche delle richieste.
- Impostazioni ha quattro gruppi: «Aspetto e colori», «I tuoi dispositivi», «La tua libreria», «Chi vede che cosa». Chi gestisce ne ha un quinto, «Per chi gestisce». Le parti di un gruppo hanno un titolo di terzo livello. Ciò che va sistemato subito (un errore, una scelta, l'invito da incollare) sta prima di tutti, e «Cancella la mia libreria» è sempre l'ultima cosa del suo gruppo.
- Da 900 px: in Vetrina a sinistra, in Scaffale in alto. Tutte le voci visibili.
- Rispettare le aree sicure di iPhone (`env(safe-area-inset-*)`).

## Movimento

Solo in risposta a un gesto. I movimenti piccoli durano tra 150 e 250 ms: il cambio di aspetto, il segnalibro che scende quando si tocca "L'ho finito". Tre sono più ampi:

| Quando | Che cosa succede | Durata |
|---|---|---|
| Scaffale, si tocca un dorso | «Si posa»: il dorso si alza di 18 px e resta al suo posto, quello di prima si riabbassa. Nella cornice, ferma, la copertina nuova appare salendo di 18 px mentre la vecchia svanisce | 380 ms, `cubic-bezier(.2, .75, .25, 1)`; la vecchia 220 ms, `ease-out` |
| Vetrina, si tocca una copertina | Cresce fino al suo posto nella scheda; tornando indietro rientra dov'era | 340 ms |
| Si cambia voce nel menu | La pagina nuova entra di lato per 28 px, e il segno si sposta | 280 e 320 ms |

- Si animano solo `transform` e `opacity`. Niente librerie.
- La pagina nuova si può toccare subito: a muoversi è lei stessa, o una copia che non si tocca.
- Toccando libri in fretta nessuno aspetta: ogni cambio parte da ciò che si vede in quel momento, e resta l'ultimo toccato.
- Se la copertina nuova non è ancora caricata, nella cornice resta quella di prima, al massimo per 250 ms. Poi compare il suo colore.
- Con "riduci movimento" attivo, o se il browser non sa farlo, tutto è immediato.
- I calcoli di fondo pesanti aspettano che non si muova più nulla (`quiete` in `ui/movimento.ts`).
- Fluidità: si misura con `npm run fluidita`.

Fa eccezione lo sfondo di Libreria, Amici, pagine degli amici, Letture e Statistiche, che si muove da solo con gli effetti di stagione: neve dall'8 dicembre al 6 gennaio, petali dal 21 marzo al 20 aprile, lucciole a giugno e foglie dal 1° ottobre al 2 novembre, sotto a tutto tranne il fondo e le squame, con i colori di `[data-stagione]` in `variabili.css`, e si spengono in Impostazioni o con "riduci movimento".

In Scaffale, segnando un libro come letto, accanto al titolo si apre un piccolo sole: 450 ms in tutto, poi sparisce. Non occupa posto, e con "riduci movimento" non c'è.
