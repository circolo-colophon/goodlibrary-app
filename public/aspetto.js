// Si carica prima della pagina, fuori dal pacchetto dell'app: così già il primo disegno ha
// l'aspetto e i colori scelti. La CSP vieta gli script scritti dentro index.html.
(() => {
  // Per ogni tinta il colore della barra del browser, con il tema chiaro e con quello scuro: è il
  // `--fondo` di variabili.css, e `ui/emblemi/contrasto.test.ts` controlla che siano uguali. La prima vale se
  // non se n'è scelta un'altra.
  const TINTE = {
    vetrina: {
      limone: ['#e9edf5', '#12172e'],
      salvia: ['#e5eee6', '#11231a'],
      corallo: ['#f8ebe6', '#2a1218'],
    },
    scaffale: {
      bosco: ['#17392f', '#17392f'],
      notte: ['#16294a', '#16294a'],
      bordeaux: ['#45151f', '#45151f'],
    },
  };
  const { dataset } = document.documentElement;

  function conservato(chiave) {
    try {
      return localStorage.getItem(chiave);
    } catch {
      return null;
    }
  }

  function conserva(chiave, valore) {
    try {
      localStorage.setItem(chiave, valore);
    } catch {
      // Senza spazio o in navigazione privata la scelta vale finché la pagina è aperta.
    }
  }

  /** Quella scelta per ogni aspetto. */
  const scelte = {};
  for (const [aspetto, tinte] of Object.entries(TINTE)) {
    const tinta = conservato(`colore-${aspetto}`);
    scelte[aspetto] = Object.hasOwn(tinte, tinta) ? tinta : Object.keys(tinte)[0];
  }

  function applica(aspetto) {
    dataset.aspetto = aspetto;
    dataset.colore = scelte[aspetto];
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta, i) => {
      meta.content = TINTE[aspetto][scelte[aspetto]][i];
    });
  }

  window.aspetto = {
    leggi: () => dataset.aspetto,
    colore: () => dataset.colore,
    scegli(aspetto) {
      applica(aspetto);
      conserva('aspetto', aspetto);
    },
    /** Per l'aspetto in uso. */
    scegliColore(colore) {
      scelte[dataset.aspetto] = colore;
      applica(dataset.aspetto);
      conserva(`colore-${dataset.aspetto}`, colore);
    },
  };
  applica(conservato('aspetto') === 'scaffale' ? 'scaffale' : 'vetrina');
})();
