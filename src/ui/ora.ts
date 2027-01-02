const ora = new Intl.DateTimeFormat('it-IT', { timeStyle: 'short' });

/** `15:43`. Arrotonda al minuto dopo: a quell'ora la cosa è già possibile. */
export const oraDi = (quando: string | number): string =>
  ora.format(Math.ceil(new Date(quando).getTime() / 60_000) * 60_000);
