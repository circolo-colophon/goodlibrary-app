import { createContext, useContext } from 'react';
import { sessione } from '../dati';
import type { Sessione } from './sessione';

/** Di chi sono le foto che si stanno guardando: di un libro nuovo, o di uno da completare. */
export const SessioneAttuale = createContext<Sessione>(sessione);
export const useSessioneAttuale = (): Sessione => useContext(SessioneAttuale);
