# Piano 2 - Algoritmo di estrazione dei campi

Stato: in corso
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

- [ ] `perConfronto()`: minuscole, senza accenti e punteggiatura, spazi unici, apostrofi uniformati.
- [ ] `perConfrontoOcr()`: in più unifica gli scambi tipici dell'OCR (`0/O`, `1/l/I`, `rn/m`, `5/S`). Solo per confrontare, mai per il valore mostrato.
- [ ] Somiglianza tra stringhe (Levenshtein normalizzata) e tra insiemi di parole.
- [ ] Titoli tutti in maiuscolo → maiuscola solo iniziale, conservando nomi già presenti in forma mista altrove.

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

- [ ] **Più righe ©**: distinguere opera originale, traduzione ed edizione italiana. L'anno dell'edizione italiana è quello accanto all'editore riconosciuto; il © intestato a una persona è un indizio per l'autore.
- [ ] **Il © come prima edizione** (deciso dall'utente): vale per `annoPrimaEdizione` solo se è intestato all'editore del libro. Il © di un altro editore, anche più vecchio, non conta.
- [ ] **Solo il ©, nessuna "prima edizione" nella collana** (deciso dall'utente): `annoEdizione` resta `null`. L'anno del © va soltanto in `annoPrimaEdizione`.
- [ ] **Più edizioni elencate**: conservarle tutte. `annoPrimaEdizione` è la più vecchia indicata nel libro, `annoEdizione` quella della collana che si ha in mano.
- [ ] **Tirature chiamate edizioni**: `ristampa` è il numero di tiratura come stampato, anche se l'editore lo chiama "edizione". Con `Prima edizione nella collana: 2007` e `Tredicesima edizione: maggio 2025` si ha `annoEdizione` 2007, `edizione` "Tredicesima edizione", `ristampa` 13, `annoStampa` 2025. Lo stesso vale per una sequenza numerica sotto la parola `Edizione`.
- [ ] I numeri in lettere si accettano solo se esatti: `tricesima` somiglia a `tredicesima` per oltre il 90%, ma è un errore dell'OCR da segnalare come incerto.
- [ ] **Sequenze di ristampa** (`5 6 7 8 9   2021 2022 2023`): valgono il numero più basso e l'anno più basso rimasti, qualunque sia l'ordine.
- [ ] Numeri ordinali in lettere, cifre arabe e romane, fino ad almeno 50.
- [ ] Righe da ignorare: progetto grafico, illustrazione di copertina, siti web, diritti riservati, indirizzi, stampatore.

### Editori (`src/estrazione/editori.json`)

- [ ] Elenco di almeno 80 editori italiani con varianti: `Giulio Einaudi editore`, `Einaudi`, `Einaudi Tascabili` → editore `Einaudi`, con l'eventuale collana.
- [ ] Riconoscimento approssimato su frontespizio, copertina e colophon.
- [ ] **Gruppo e marchio sono diversi**: il © può essere del gruppo mentre il libro è di un suo marchio. Vince il nome sul frontespizio.
- [ ] Il prefisso dell'ISBN può confermare l'editore, mai deciderlo da solo. Ricavare i prefissi dai campioni controllati, non a memoria.

### Frontespizio e copertina: posizione e dimensione

- [ ] Raggruppare righe vicine con altezza simile: un titolo su tre righe è un solo titolo.
- [ ] Punteggi per il **titolo**: caratteri più grandi, zona centrale o alta, presenza sia in copertina sia sul frontespizio.
- [ ] Punteggi per l'**autore**: forma di nome proprio, vicinanza al titolo, conferma nel ©, primo nome presente in un elenco di nomi italiani e stranieri comuni.
- [ ] **Editore**: fondo del frontespizio.
- [ ] Penalità per frasi promozionali: "bestseller", "premio", "romanzo", "dall'autore di", citazioni tra virgolette.
- [ ] Sottotitolo: blocco subito sotto il titolo con caratteri più piccoli.

### Fusione

- [ ] Combinare le prove delle diverse foto: due fonti concordi valgono più di una sola molto sicura.
- [ ] Priorità in caso di disaccordo: frontespizio per titolo e autore, colophon per tutto il resto, copertina solo di conferma.
- [ ] Accettare un elenco facoltativo di autori, editori e collane **già in libreria**: un nome noto riceve un punteggio più alto. L'app migliora così con l'uso.
- [ ] Accettare anche solo testo semplice, senza posizioni, per il testo incollato.
- [ ] Sotto una soglia di punteggio il campo resta vuoto: meglio vuoto che sbagliato.

### Misura

- [ ] Estendere `npm run ocr:bench` con la precisione per campo: giusto, sbagliato, vuoto.
- [ ] Contare i **campi da correggere a mano per libro**: è il numero che conta per chi usa l'app.
- [ ] Scrivere le regole guardando solo il gruppo `sviluppo`. Eseguire il gruppo `verifica` **una volta sola**, alla fine.
- [ ] Test unitari con almeno 25 colophon **inventati**, uno per ogni caso particolare elencato sopra. Nessun testo reale nella repository pubblica.

## Criteri di accettazione

Misurati sul gruppo `verifica`, riportando anche i conteggi assoluti. I campi elencati in `nonNelleFoto` dei `verita.json` non compaiono nelle foto: lasciarli vuoti è la risposta giusta, non un errore.


- [ ] Titolo, autore ed editore corretti in almeno il 70% dei libri ciascuno.
- [ ] Mediana di 2 campi o meno da correggere a mano per libro.
- [ ] Campi sbagliati (non vuoti) sotto il 15%.
- [ ] `src/estrazione/` non importa nulla da DOM, React o rete.
- [ ] Un'estrazione completa richiede meno di 200 ms, OCR escluso.

Se le soglie non sono raggiunte, non ritoccare le regole sul gruppo di verifica: presentare all'utente gli errori raggruppati per causa (OCR o regole) e decidere insieme se servono altre foto. Con pochi libri le percentuali oscillano molto: dirlo nel rapporto.

## Fuori ambito

Interfaccia di conferma, consultazione di cataloghi online.

## Note di chiusura

_(da compilare al termine)_
