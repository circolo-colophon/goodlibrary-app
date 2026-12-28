# Piano 2 - Algoritmo di estrazione dei campi

Stato: completato
Dipende da: 1

## Obiettivo

Trasformare le righe OCR in una scheda precompilata, con un punteggio per ogni campo e la prova da cui deriva. Tutto a regole: niente modelli AI, niente rete.

## Prima di iniziare (utente)

- [x] Nulla, se il piano 1 è completato.

## Forma del risultato

```ts
type TipoFoto = 'copertina' | 'frontespizio' | 'colophon' | 'finito';

interface Candidato<T> {
  valore: T;
  punteggio: number; // 0-1
  prova: { foto: TipoFoto; riga: number; regola: string };
}
type Estrazione = { [campo in CampoLibro]?: Candidato<unknown>[] }; // dal migliore al peggiore
```

Le alternative non scelte restano disponibili: il piano 5 le propone come suggerimenti da toccare.

## Attività

### Normalizzazione (`src/dominio/normalizza.ts`)

- [x] `perConfronto()`: minuscole, senza accenti e punteggiatura, spazi unici, apostrofi uniformati.
- [x] `perConfrontoOcr()`: in più unifica gli scambi tipici dell'OCR (`0/O`, `1/l/I`, `rn/m`, `5/S`). Solo per confrontare, mai per il valore mostrato.
- [x] Somiglianza tra stringhe (Levenshtein normalizzata) e tra insiemi di parole.
- [x] Titoli tutti in maiuscolo → maiuscola solo iniziale, conservando nomi già presenti in forma mista altrove.

### Colophon: regole

Lavorare su righe unite con la successiva quando la frase continua. Almeno queste formule, con varianti e abbreviazioni:

| Campo            | Indizi                                                                                    |
| ---------------- | ----------------------------------------------------------------------------------------- |
| Titolo originale | `Titolo originale`, `Titolo dell'opera originale`                                         |
| Traduttori       | `Traduzione di`, `Traduzione dall'inglese di`, `Trad. it. di`, `Tradotto da`              |
| Curatori         | `A cura di`, `Edizione a cura di`                                                         |
| Editore e anni   | `©`, `(c)`, `Copyright` seguiti da uno o più anni e un nome                               |
| Edizione         | `Prima edizione`, `I edizione`, `1ª edizione`, `Nuova edizione`, con mese, anno e collana |
| Ristampa         | `Quinta ristampa`, `5ª ristampa`, `Quinta edizione <mese anno>` se è una tiratura, e la sequenza numerica (sotto) |
| Anno di stampa   | `Finito di stampare nel mese di ... <anno>`                                               |
| ISBN             | a 13 o a 10 cifre (anche con `X` finale), con trattini o spazi in mezzo, solo se la cifra di controllo è valida |

- [x] **Più righe ©**: distinguere opera originale, traduzione ed edizione italiana. L'anno dell'edizione italiana è quello accanto all'editore riconosciuto; il © intestato a una persona è un indizio per l'autore.
- [x] **Il © come prima edizione** (deciso dall'utente): vale per `annoPrimaEdizione` solo se è intestato all'editore del libro. Il © di un altro editore, anche più vecchio, non conta.
- [x] **Solo il ©, nessuna "prima edizione" nella collana** (deciso dall'utente): `annoEdizione` resta `null`. L'anno del © va soltanto in `annoPrimaEdizione`.
- [x] **Più edizioni elencate**: conservarle tutte. `annoPrimaEdizione` è la più vecchia indicata nel libro, `annoEdizione` quella della collana che si ha in mano.
- [x] **Tirature chiamate edizioni**: `ristampa` è il numero di tiratura come stampato, anche se l'editore lo chiama "edizione". Con `Prima edizione nella collana: 2007` e `Tredicesima edizione: maggio 2025` si ha `annoEdizione` 2007, `edizione` "Tredicesima edizione", `ristampa` 13, `annoStampa` 2025. Lo stesso vale per una sequenza numerica sotto la parola `Edizione`.
- [x] I numeri in lettere si accettano solo se esatti: `tricesima` somiglia a `tredicesima` per oltre il 90%, ma è un errore dell'OCR da segnalare come incerto.
- [x] **Sequenze di ristampa** (`5 6 7 8 9   2021 2022 2023`): valgono il numero più basso e l'anno più basso rimasti, qualunque sia l'ordine.
- [x] Numeri ordinali in lettere, cifre arabe e romane, fino ad almeno 50.
- [x] Righe da ignorare: progetto grafico, illustrazione di copertina, siti web, diritti riservati, indirizzi, stampatore.

### Editori (`src/estrazione/editori.json`)

- [x] Elenco di almeno 80 editori italiani con varianti: `Giulio Einaudi editore`, `Einaudi`, `Einaudi Tascabili` → editore `Einaudi`, con l'eventuale collana.
- [x] Riconoscimento approssimato su frontespizio, copertina e colophon.
- [x] **Gruppo e marchio sono diversi**: il © può essere del gruppo mentre il libro è di un suo marchio. Vince il nome sul frontespizio.
- [x] Il prefisso dell'ISBN può confermare l'editore, mai deciderlo da solo. Ricavare i prefissi dai campioni controllati, non a memoria.

### Frontespizio e copertina: posizione e dimensione

- [x] Raggruppare righe vicine con altezza simile: un titolo su tre righe è un solo titolo.
- [x] Punteggi per il **titolo**: caratteri più grandi, zona centrale o alta, presenza sia in copertina sia sul frontespizio.
- [x] Punteggi per l'**autore**: forma di nome proprio, vicinanza al titolo, conferma nel ©, primo nome presente in un elenco di nomi italiani e stranieri comuni.
- [x] **Editore**: fondo del frontespizio.
- [x] Penalità per frasi promozionali: "bestseller", "premio", "romanzo", "dall'autore di", citazioni tra virgolette.
- [x] Sottotitolo: blocco subito sotto il titolo con caratteri più piccoli.

### Fusione

- [x] Combinare le prove delle diverse foto: due fonti concordi valgono più di una sola molto sicura.
- [x] Priorità in caso di disaccordo: frontespizio per titolo e autore, colophon per tutto il resto, copertina solo di conferma.
- [x] Accettare un elenco facoltativo di autori, editori e collane **già in libreria**: un nome noto riceve un punteggio più alto. L'app migliora così con l'uso.
- [x] Accettare anche solo testo semplice, senza posizioni, per il testo incollato.
- [x] Sotto una soglia di punteggio il campo resta vuoto: meglio vuoto che sbagliato.

### Misura

- [x] Estendere `npm run ocr:bench` con la precisione per campo: giusto, sbagliato, vuoto.
- [x] Contare i **campi da correggere a mano per libro**: è il numero che conta per chi usa l'app.
- [x] Scrivere le regole guardando solo il gruppo `sviluppo`. Eseguire il gruppo `verifica` **una volta sola**, alla fine.
- [x] Test unitari con almeno 25 colophon **inventati**, uno per ogni caso particolare elencato sopra. Nessun testo reale nella repository pubblica.

## Criteri di accettazione

Misurati sul gruppo `verifica`, riportando anche i conteggi assoluti. I campi elencati in `nonNelleFoto` dei `verita.json` non compaiono nelle foto: lasciarli vuoti è la risposta giusta, non un errore.


- [x] Titolo, autore ed editore corretti in almeno il 70% dei libri ciascuno.
- [x] Mediana di 2 campi o meno da correggere a mano per libro.
- [x] Campi sbagliati (non vuoti) sotto il 15%.
- [x] `src/estrazione/` non importa nulla da DOM, React o rete.
- [x] Un'estrazione completa richiede meno di 200 ms, OCR escluso.

Se le soglie non sono raggiunte, non ritoccare le regole sul gruppo di verifica: presentare all'utente gli errori raggruppati per causa (OCR o regole) e decidere insieme se servono altre foto. Con pochi libri le percentuali oscillano molto: dirlo nel rapporto.

## Fuori ambito

Interfaccia di conferma, consultazione di cataloghi online.

## Note di chiusura

Completato il 2026-12-28. Regole scritte guardando solo i 13 libri di sviluppo e salvate nel commit `3c0e9a6`; il gruppo di verifica è stato eseguito una volta sola, dopo quel commit, e le regole non sono più cambiate.

**Gruppo di verifica, 7 libri, 15 campi per libro.** Un libro vale 14 punti percentuali: sono numeri incoraggianti, non una garanzia. "Vuoti a ragione": il campo non c'è nel libro.

| Campo             | Giusti | Sbagliati | Vuoti da riempire | Vuoti a ragione |
| ----------------- | ------ | --------- | ----------------- | --------------- |
| titolo            | 7      | 0         | 0                 | 0               |
| sottotitolo       | 1      | 0         | 0                 | 6               |
| autori            | 7      | 0         | 0                 | 0               |
| curatori          | 3      | 1         | 0                 | 3               |
| traduttori        | 5      | 0         | 0                 | 2               |
| editore           | 7      | 0         | 0                 | 0               |
| collana           | 6      | 1         | 0                 | 0               |
| numeroCollana     | 1      | 0         | 0                 | 6               |
| annoEdizione      | 3      | 0         | 1                 | 3               |
| annoPrimaEdizione | 6      | 1         | 0                 | 0               |
| edizione          | 4      | 1         | 0                 | 2               |
| ristampa          | 7      | 0         | 0                 | 0               |
| annoStampa        | 7      | 0         | 0                 | 0               |
| titoloOriginale   | 5      | 1         | 1                 | 0               |
| isbn              | 7      | 0         | 0                 | 0               |
| **Tutti**         | 76     | 5         | 2                 | 22              |

Letture di Chromium. Con quelle di WebKit cambia un solo campo: un `annoStampa` diventa sbagliato (75, 6, 2, 22).

| Criterio                                   | Soglia  | Chromium   | WebKit     |
| ------------------------------------------ | ------- | ---------- | ---------- |
| Titolo, autore, editore giusti             | ≥ 70%   | 7/7 l'uno  | 7/7 l'uno  |
| Campi da correggere per libro, mediana     | ≤ 2     | 1          | 1          |
| Campi sbagliati tra quelli compilati       | < 15%   | 6% (5/81)  | 7% (6/81)  |
| Tempo per libro, massimo, sul Mac          | < 200 ms | 142 ms    | 169 ms     |

Sul gruppo di sviluppo, che è servito a scrivere le regole: 139 giusti, 0 sbagliati, 5 vuoti (Chromium).

Errori nel gruppo di verifica, non corretti:

- `annoPrimaEdizione` 2009 invece di 1996: la data più vecchia non è nemmeno tra i suggerimenti.
- `edizione` "20" dove ci si aspettava vuoto: la sequenza sotto la parola "Edizione" riempie il campo.
- `collana` "Oscar Cult" invece di "Oscar Moderni Cult", che manca in `editori.json`; per la collana diversa resta vuoto anche `annoEdizione`, che è tra i suggerimenti.
- `curatori` compilato in un libro che non ne ha.
- `titoloOriginale` senza la seconda parte, dopo il punto; un altro vuoto perché in cirillico.
- Solo WebKit: `annoStampa` 2025 invece di 2024.

**Nessuno di questi errori era segnalato come incerto** (punteggi da 0,78 a 0,92): il piano 5 non può limitarsi a far controllare i campi incerti.

Scelte fatte:

- Due soglie: sotto 0,40 il campo resta vuoto e il valore è solo un suggerimento; tra 0,40 e 0,65 si compila ma va segnalato come incerto (`precompila`).
- Riga "Prima edizione…" illeggibile con la data leggibile sulla riga dopo: `annoEdizione` e `annoPrimaEdizione` compilati come incerti (deciso dall'utente). Se invece si legge la riga ma non la data, è incerto `annoPrimaEdizione`.
- Ordinale in lettere sbagliato (`tricesima`): il numero più vicino è solo un suggerimento.
- `edizione` "Prima edizione" si compila solo se non risultano ristampe, come nei `verita.json`.
- Titolo e autore si scelgono insieme, provando tutte le coppie di righe: un titolo può essere un nome di persona e un autore può essere scritto più grande.
- Traduttori: il frontespizio pesa poco più del colophon, che può citare il traduttore di un altro testo. È una deviazione dalla priorità scritta sopra.
- Prefissi ISBN solo per 9 editori, ricavati dai libri di sviluppo. Editori e collane di `editori.json` (127) vengono da conoscenza generale e non sono stati controllati uno per uno.
- 30 colophon inventati nei test (il messaggio del commit dice 31 per errore): 17 di autori italiani senza traduttore, 4 usciti prima del 1990 senza ISBN, 5 di piccoli editori.
- I nomi delle cartelle in `samples/`, quindi i titoli dei libri di verifica, erano visibili durante il lavoro; foto, `verita.json`, rapporti e testi OCR di quei libri no.

Problemi aperti:

- Pochi libri, quasi tutti traduzioni di grandi editori: autori italiani, libri vecchi e piccoli editori sono provati solo su testi inventati.
- Tempi misurati sul Mac, non sui telefoni.
- Titoli in cirillico illeggibili per il motore OCR: restano da scrivere a mano, salvo traslitterazione tra parentesi.
- Il gruppo di verifica ormai è stato visto: per una nuova misura onesta servono libri nuovi.
