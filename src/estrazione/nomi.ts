import { perConfronto, tuttoMaiuscolo } from '../dominio/normalizza';

/** Nomi di battesimo frequenti tra autori, traduttori e curatori, italiani e stranieri. */
const NOMI = new Set(
  `achille ada adele adelaide adriana adriano agata agnese agostino aldo alba alberta alberto
  aldous alessandra alessandro alessia alessio alexander alexandra alexandre alfonso alfred alfredo
  alice allen ambrogio amedeo amelia amos ana anais anatole anatolij andre andrea andreas andrej
  andrew angela angelica angelo anita ann anna annalisa anne annie antoine anton antonella
  antonia antonietta antonio antony arianna aristide armando arnaldo arnold arthur arturo astrid
  attilio augusto aurelio barbara beatrice benedetta benedetto benito benjamin bernard bernardo
  bertolt bianca boris bram bret brian brigitte bruno camilla camillo carl carla carlo carlos
  carmen carmine carol carola caroline caterina cecilia cesare charles charlotte chiara chinua
  christa christian christine cinzia clara claude claudia claudio clive colin concetta cormac
  corrado cristiana cristiano cristina dacia damiano dan daniel daniela daniele danilo dante dario
  david davide debora denis diana diego dino domenico don donald donatella donato donna doris
  dorothy douglas edgar edith edmondo edoardo eduard eduardo edward elena eleonora elia elias
  elio elisa elisabetta elizabeth ella elsa emanuela emanuele emil emile emilia emilio emily emma
  enrica enrico enzo eric erica erich ermanno ernest ernesto ernst erri ettore eugene eugenia
  eugenio eva evelyn ezio ezra fabio fabrizio fausto federica federico fedor felice ferdinando
  fernanda fernando filippo flannery flavia flavio franca francesca francesco franco francois
  frank franz fred frederic friedrich fulvio gabriel gabriela gabriele gabriella gaetano gaia
  geoffrey george georges georg gerald gerard gertrude giacomo giambattista giampaolo giampiero
  giancarlo gianfranco gianluca gianni gianrico gilbert gilda gino gioconda giorgia giorgio
  giovanna giovanni giulia giuliana giuliano giulio giuseppe giuseppina glauco goffredo grazia
  graham gregory guglielmo guido gunter gustav gustave guy hannah hans harold haruki harper
  heinrich helen helena helmut henri henrik henry herbert herman hermann honore horacio howard
  hugo iain ian ignazio igor ilaria ilse ingeborg ippolito irene iris irvin irvine irving isaac
  isabel isabella isaiah italo ivan ivo jack jacopo jacques jakob james jamaica jan jane javier jean
  jeanette jennifer jenny jerome jerry jim joan joe joel johann john jon jonathan jorge jorn jose
  josef joseph joyce juan jules julia julian julie julien julio kate katherine kazuo ken kenzaburo
  kurt lalla lars laura laurence lauretta lawrence lea leo leon leonardo leone leonid lev lewis
  licia lidia liliana lina lisa livia livio lorenza lorenzo louis louise luca lucia luciana luciano
  lucio ludovica ludovico ludwig luigi luis luisa luther maddalena magda malcolm manuel manuela
  marcel marcella marcello marco margaret margherita marguerite maria marianna mariano marie
  marilena marina mario mariolina marisa mark marko marta martha martin martina mary massimiliano
  massimo matteo matthew mattia maura maurice maurizio mauro max melania melissa michael michail
  michel michela michele miguel mikhail milan milena miriam mirella mo monica muriel nadia nadine
  natalia nathan nathaniel neil nelida nicholas nick nicola nicoletta nicolo nikolaj nikolai nina
  norman octavio oliver olga oreste oriana orhan osamu oscar osvaldo osip ottavio pablo pamela
  paola paolo pascal pasquale patricia patrick patrizia paul paula peter petra philip philippe pia
  pier piera pierluigi pierre piero pierpaolo pietro pino primo prosper rachel raffaele raffaella
  rainer ralph raymond rebecca renata renato renzo riccardo richard rita robert roberta roberto
  rocco roger roland romain romano rosa rosanna rosella rosetta rossana ruggero rudyard ruth ryszard
  sabina sabrina sally salman salvatore samuel sandra sandro sara sarah saul sebastiano serena
  sergej sergio silvana silvano silvia silvio simona simone simonetta sofia sonia stanislaw stefan
  stefania stefano stephen steve steven susan susanna sylvia tacito tahar tania ted teresa terry
  theodor thomas tiziana tiziano tom tommaso toni tonino truman tullio ugo ultimo umberto ursula
  valentina valentino valeria valerio vanna vasco vasilij vera veronica victor vikram viktor vincent
  vincenzo viola violette virginia virginie vittoria vittorio vitaliano vladimir walter wilhelm
  william winfried wislawa wolfgang yasmina yasunari yukio zadie zygmunt`.split(/\s+/),
);

/** Autori noti con un solo nome. */
const SOLITARI = new Set(
  `apuleio aristofane aristotele catullo cicerone colette confucio epicuro epitteto erodoto eschilo
  esiodo esopo euripide fedro giovenale livio lucrezio luciano marziale moliere omero orazio ovidio
  petrarca petronio pindaro platone plauto plutarco saffo sallustio seneca senofonte sofocle
  stendhal svetonio tacito terenzio trilussa tucidide virgilio voltaire`.split(/\s+/),
);

const PARTICELLE = new Set(
  "da dal dalla dalle dall de dei del della delle degli der des di du la le lo van von y e d' dell'"
    .split(' ')
    .concat(['ten', 'den', 'dos', 'el', 'al', 'ibn', 'ben', 'zu', 'af'])
    .concat(['i', 'do', 'das', 'ter', 'te', 'zum', 'zur', 'vom', 'av']),
);

/** Restano minuscole anche in un nome scritto tutto in maiuscolo. `DE` e `DA` sono ambigue. */
const STRANIERE = /^(?:van|von|der|den|ten|ter|te|zu|zum|zur|vom|af|av|y|i|dos|do|das)$/i;

/** Parole che non stanno in un nome di persona: chiudono la porta a titoli, marchi e formule. */
const NON_NOMI = new Set(
  `agenzia altre altri anni anno arte associazione autore autori bestseller biblioteca casa classica
  classici classico collana copertina copia copie cultura cura diritti edizione edizioni editore
  editori editoriale editrice epilogo estate fondazione giorno giorni grandi grafica group gruppo
  guida illustrazioni il in introduzione isbn italia italiana letteratura letterature
  letture lettere libreria libri libro memoria mondo moderni narrativa narratori nota note notte novelle
  nuova nuove nuovi nuovo opera opere paese parte pocket poesie prefazione premio press prima
  printed proprieta racconti racconto riservati ristampa romanzi romanzo saggi saggio
  saggistica scuola scritti serie societa srl spa stampa stampato storia storie tascabili teatro
  tempo testi testo titolo traduzione tragedia tutti tutte un una universale universita university uomo
  vita volume books literary agency trust heirs eredi copyright inc ltd company verlag www`.split(
    /\s+/,
  ),
);

export interface Persona {
  nome: string;
  /** 1 se il primo nome è tra quelli comuni, meno se ne ha solo la forma. */
  sicurezza: number;
}

const maiuscola = (parola: string) =>
  parola
    .toLowerCase()
    .replace(/(^|[-'.])(\p{L})/gu, (_, prima: string, l: string) => prima + l.toUpperCase());

/** `ANNA VERDI` → `Anna Verdi`, se il testo ha la forma di un nome di persona. */
export function leggiPersona(testo: string): Persona | null {
  const pulito = testo
    .replace(/^[\s"«»•*–—-]+|[\s"«»•*,;:–—-]+$/g, '')
    .replace(/(\p{L}{3,})\.$/u, '$1')
    .replace(/\.(?=\p{L}{2})/gu, '. ');
  if (!pulito || /[\d"«»()[\]/:;,!?@©<>|]/.test(pulito)) return null;
  const parole = pulito.split(/\s+/);
  const chiavi = parole.map(perConfronto);
  const caps = tuttoMaiuscolo(pulito);
  const forma = parole.map((parola, i) => {
    const particella = i > 0 && PARTICELLE.has(parola.toLowerCase());
    if (particella) return caps ? (parola.length > 2 ? maiuscola(parola) : parola) : parola;
    return tuttoMaiuscolo(parola) && !/^\p{Lu}\.?$/u.test(parola) ? maiuscola(parola) : parola;
  });
  const nome = forma
    .map((p, i) => {
      if (!caps || i === 0) return p;
      if (STRANIERE.test(p)) return p.toLowerCase();
      return /^(DE|DI|DA)$/i.test(p) ? maiuscola(p) : p;
    })
    .join(' ');
  const primo = chiavi[0] ?? '';
  if (parole.length === 1) {
    return SOLITARI.has(primo) && /^\p{Lu}/u.test(pulito) ? { nome, sicurezza: 0.8 } : null;
  }
  if (parole.length > 5) return null;
  if (chiavi.some((c, i) => NON_NOMI.has(c) && !(i > 0 && PARTICELLE.has(c)))) return null;
  const valida = parole.every(
    (p, i) =>
      /^(\p{Lu}\.-?)+$/u.test(p) ||
      /^(?:\p{L}{1,3}')?\p{Lu}[\p{L}\p{M}'-]*\.?$/u.test(p) ||
      (i > 0 && i < parole.length - 1 && PARTICELLE.has(p.toLowerCase())),
  );
  // La `i` catalana lega i due cognomi: prima ci sono già nome e cognome. Altrove è un articolo.
  const legame = parole.indexOf('i');
  if (legame >= 0 && legame < 2) return null;
  const ultima = parole.at(-1) ?? '';
  if (!valida || /^\p{L}\.?$/u.test(ultima)) return null;
  // Un articolo all'inizio è un titolo: `La Morte`. `Le Clézio` da solo non capita.
  if (/^(il|lo|la|i|gli|le|l|un|una|the|di|da|del|della|a|e|o|per|con|su|non|che)$/.test(primo)) {
    return null;
  }
  if (/^l'/i.test(pulito)) return null;
  const iniziale = /^(\p{Lu}\.-?)+$/u.test(parole[0] ?? '');
  const noto = NOMI.has(primo) || primo.split(' ').some((p) => p.length > 2 && NOMI.has(p));
  return { nome, sicurezza: noto ? 1 : iniziale ? 0.8 : 0.5 };
}

/** `Anna Verdi e Carlo Neri`, `A. VERDI, C. NERI` → elenco di persone; vuoto se non lo è. */
export function leggiPersone(testo: string): Persona[] {
  const parti = testo
    .replace(/^\s*(di|da)\s+/i, '')
    .split(/\s*[,&/]\s*|\s+(?:e|ed|E|ED|and|und|et)\s+/)
    .filter((p) => p.trim());
  const persone = parti.map(leggiPersona);
  return persone.every((p) => p !== null) ? persone : [];
}
