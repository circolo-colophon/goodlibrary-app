# GoodLibrary

App web installabile per pochi amici: ognuno tiene la propria libreria e guarda quelle degli altri. Si fotografano copertina, frontespizio e colophon, e l'app ricava titolo, autore, editore e anno dell'edizione. Il riconoscimento del testo avviene sul dispositivo: le foto non vengono inviate a nessuno.

In costruzione. L'app è su <https://circolo-colophon.github.io/goodlibrary-app/>.

## Dove stanno i dati

Questa repository contiene solo il codice. Libri, letture e copertine stanno in una repository privata separata, a cui l'app accede con un link d'invito o con il token di chi la usa. Qui non devono mai entrare token, inviti, foto o dati reali.

## Avvio in locale

Serve Node 22.12 o successivo (consigliato 24).

```
npm install
npx playwright install chromium webkit   # solo per i test nel browser

npm run dev        # sviluppo
npm run check      # tipi, lint e test
npm run test:e2e   # compila e prova nel browser
```

Ogni push su `main` pubblica il sito con GitHub Actions.
