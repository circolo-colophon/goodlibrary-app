import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { chiediPersistenza } from './archivio/persistenza';
import { App } from './ui/App';
import { servizio } from './ui/dati';
import './ui/stile/caratteri.css';
import './ui/stile/variabili.css';
import './ui/stile/base.css';

const radice = document.getElementById('radice');
if (!radice) throw new Error('Manca l’elemento #radice in index.html');

// Dove tornare lo sa la libreria: il browser ci proverebbe prima che l'elenco sia disegnato.
history.scrollRestoration = 'manual';
void chiediPersistenza();
servizio.avvia();

createRoot(radice).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
