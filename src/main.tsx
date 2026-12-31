import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { chiediPersistenza } from './archivio/persistenza';
import { App } from './ui/App';
import { citazione, servizio, sessione } from './ui/dati';
import { segnaInstallata } from './ui/installa/ricordo';
import { ascoltaInviti } from './ui/inviti/codice';
import { ascoltaInstallazione } from './ui/inviti/dispositivo';
import { ascoltaCopertine } from './ui/libreria/crescita';
import './ui/stile/caratteri.css';
import './ui/stile/variabili.css';
import './ui/stile/base.css';
import './ui/stile/deco.css';

const radice = document.getElementById('radice');
if (!radice) throw new Error('Manca l’elemento #radice in index.html');

// Prima di tutto il resto: un invito non deve restare nell'indirizzo.
ascoltaInviti();
ascoltaInstallazione(segnaInstallata);
ascoltaCopertine();

// Dove tornare lo sa la libreria: il browser ci proverebbe prima che l'elenco sia disegnato.
history.scrollRestoration = 'manual';
void chiediPersistenza();
servizio.avvia();
// Al tocco su «Aggiungi» si deve già sapere se c'è un libro a metà: dopo, il telefono non apre più la
// fotocamera.
void sessione.guarda();
// E accanto al libro, se c'è una citazione da riprendere. La lettura non riparte finché non la si apre.
void citazione.carica();

createRoot(radice).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
