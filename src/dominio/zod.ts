import * as z from 'zod';

// Zod compila i validatori con `new Function`, che la nostra CSP vieta. Va spento prima del primo
// uso: per questo gli altri file importano `z` da qui e mai direttamente da 'zod'.
z.config({ jitless: true });

export { z };
