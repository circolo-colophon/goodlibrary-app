# Stile di GoodLibrary

Due aspetti per la stessa app. Cambiano colori, caratteri e disposizione della Libreria; testi, funzioni e percorsi sono identici.

## Principi

1. **Le copertine sono le protagoniste.** L'interfaccia intorno è piatta e silenziosa: niente sfumature, ombre morbide, bordi decorativi.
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

### Scaffale

| Ruolo | Valore |
|---|---|
| Fondo | `#17392F` |
| Barra in basso | `#0F2A22` |
| Mensola | `#3B6F5D` |
| Testo | `#EAF2EC` |
| Testo secondario | `#B4CDC2` |
| Accento e pulsante principale | `#F2C14E`, testo `#17392F` |

È sempre scuro, qualunque sia il tema del sistema.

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
| Scaffale | Barlow Condensed 600 e 700 | Barlow 400, 500 e 600 |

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
- Scaffale: pulsanti con raggio 4 px, dorsi con raggio 2 px.
- Elementi da toccare: almeno 44 px di altezza.
- Griglia della Vetrina: 2 colonne su telefono, poi quante ne stanno con almeno 136 px ciascuna. Spazio di 18-26 px in orizzontale e 24-32 in verticale.
- Dorsi: larghi 32-74 px, alti 178-206 px, 2 px tra uno e l'altro. Titolo in verticale dall'alto in basso (`writing-mode: vertical-rl` con `text-orientation: sideways`, altrimenti gli apostrofi si staccano).
- Il dorso scelto si solleva di 18 px.

## Segnalibro

Indica un libro letto: nastro di 20 x 34 px in alto a destra, con un segno di spunta. Bianco con spunta blu; sulle copertine chiare si inverte, altrimenti sparisce. Ha sempre un'alternativa testuale ("Letto").

## Navigazione

- Telefono: barra in basso con Libreria, Aggiungi, Amici, Diario. Statistiche si apre dal Diario, Impostazioni dall'ingranaggio in alto.
- Da 900 px: in Vetrina a sinistra, in Scaffale in alto. Tutte le voci visibili.
- Rispettare le aree sicure di iPhone (`env(safe-area-inset-*)`).

## Movimento

Solo in risposta a un gesto: il dorso che si solleva, il cambio di aspetto, il segnalibro che scende quando si tocca "L'ho finito". Tra 150 e 250 ms. Con "riduci movimento" attivo, tutto è immediato.
