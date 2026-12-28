import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { chiediPersistenza } from './archivio/persistenza';
import { App } from './ui/App';
import './ui/stile.css';

const radice = document.getElementById('radice');
if (!radice) throw new Error('Manca l’elemento #radice in index.html');

void chiediPersistenza();

createRoot(radice).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
