// Si carica prima della pagina, fuori dal pacchetto dell'app: così già il primo disegno ha
// l'aspetto scelto. La CSP vieta gli script scritti dentro index.html.
(() => {
  const CHIAVE = 'aspetto';
  const COLORI = { vetrina: ['#e9edf5', '#12172e'], scaffale: ['#17392f', '#17392f'] };

  function applica(aspetto) {
    document.documentElement.dataset.aspetto = aspetto;
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta, i) => {
      meta.content = COLORI[aspetto][i];
    });
  }

  function leggi() {
    try {
      return localStorage.getItem(CHIAVE) === 'scaffale' ? 'scaffale' : 'vetrina';
    } catch {
      return 'vetrina';
    }
  }

  window.aspetto = {
    leggi: () => document.documentElement.dataset.aspetto,
    scegli(aspetto) {
      applica(aspetto);
      try {
        localStorage.setItem(CHIAVE, aspetto);
      } catch {
        // Senza spazio o in navigazione privata la scelta vale finché la pagina è aperta.
      }
    },
  };
  applica(leggi());
})();
