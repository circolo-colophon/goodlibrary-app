import { expect, it } from 'vitest';
import { riconosci } from './dispositivo';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9';
const CHROME = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36';
const MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.5 Safari/605.1.15';

it('riconosce da dove si è aperta l’app', () => {
  const da = (agente: string, tocchi = 5, installata = false) =>
    riconosci({ agente, tocchi, installata });
  expect(da(`${IPHONE} Version/18.5 Mobile/15E148 Safari/604.1`)).toBe('iphone');
  expect(da(`${IPHONE} CriOS/140.0 Mobile/15E148 Safari/604.1`)).toBe('iphone');
  expect(da(MAC, 5)).toBe('iphone');
  expect(da(MAC, 0)).toBe('altro');
  expect(da(`${IPHONE} Mobile/15E148`)).toBe('interno-iphone');
  expect(da(`${IPHONE} Mobile/15E148 Instagram 390.0 Safari/604.1`)).toBe('interno-iphone');
  expect(da(`${IPHONE} Mobile/15E148`, 5, true)).toBe('installata');
  expect(da(`${ANDROID}) ${CHROME}`)).toBe('android');
  expect(da(`${ANDROID}; wv) ${CHROME}`)).toBe('interno-android');
  expect(da(`${ANDROID}) ${CHROME} [FBAN/FB4A]`)).toBe('interno-android');
  expect(da(`${ANDROID}) ${CHROME}`, 5, true)).toBe('installata');
  expect(da(`Mozilla/5.0 (X11; Linux x86_64) ${CHROME}`, 0)).toBe('altro');
});
