import { expect, it } from 'vitest';
import { modoDi, riconosci, SEPARATI } from './dispositivo';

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

it('sa come si installa da ogni programma, e dove non conviene', () => {
  const SAFARI = 'Version/18.5 Mobile/15E148 Safari/604.1';
  const computer = (sistema: string, resto: string) =>
    modoDi(`Mozilla/5.0 (${sistema}) ${resto}`, 0);
  const WINDOWS = 'Windows NT 10.0; Win64; x64';
  const CHROMIUM = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';
  expect(modoDi(`${IPHONE} ${SAFARI}`, 5)).toBe('iphone');
  // Un iPad si presenta come un Mac.
  expect(modoDi(MAC, 5)).toBe('iphone');
  expect(modoDi(MAC, 0)).toBe('mac');
  expect(modoDi(`${IPHONE} CriOS/140.0 Mobile/15E148 Safari/604.1`, 5)).toBe('passa-a-safari');
  expect(modoDi(`${IPHONE} FxiOS/140.0 Mobile/15E148 Safari/605.1`, 5)).toBe('passa-a-safari');
  expect(modoDi(`${IPHONE} Mobile/15E148`, 5)).toBe('passa-a-safari');
  expect(modoDi(`${ANDROID}) ${CHROME}`, 5)).toBe('android');
  expect(modoDi(`${ANDROID}; wv) ${CHROME}`, 5)).toBe('passa-a-chrome');
  expect(modoDi('Mozilla/5.0 (Android 15; Mobile; rv:143.0) Firefox/143.0', 5)).toBe(
    'firefox-android',
  );
  expect(computer(`${WINDOWS}; rv:143.0`, 'Gecko/20100101 Firefox/143.0')).toBe('firefox-windows');
  for (const sistema of ['Macintosh; Intel Mac OS X 10.15', 'X11; Linux x86_64']) {
    expect(computer(`${sistema}; rv:143.0`, 'Gecko/20100101 Firefox/143.0')).toBe('passa-a-chrome');
  }
  expect(computer(WINDOWS, `${CHROMIUM} Edg/140.0`)).toBe('edge');
  expect(computer(WINDOWS, CHROMIUM)).toBe('chrome');
  // Un portatile Windows può avere lo schermo che si tocca.
  expect(modoDi(`Mozilla/5.0 (${WINDOWS}) ${CHROMIUM}`, 10)).toBe('chrome');
  expect(computer('Macintosh; Intel Mac OS X 10_15_7', CHROMIUM)).toBe('chrome');
});

it('dice dove l’app installata parte vuota', () => {
  expect(SEPARATI).toEqual(['iphone', 'mac', 'passa-a-safari', 'passa-a-chrome']);
});
