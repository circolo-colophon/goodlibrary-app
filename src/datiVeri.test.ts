import { afterEach, describe, expect, it, vi } from 'vitest';
import pubblica from '../.github/workflows/pubblica.yml?raw';
import pacchetto from '../package.json';
import configurazione from '../vite.config';
import { CONFIG } from './config';

// Il ramo con i dati veri lo usa solo il sito pubblicato. Che nei file compilati ci sia davvero il
// ramo delle prove lo controlla `e2e/trasloco.spec.ts`.

const VARIABILE = 'DATI_VERI';
afterEach(() => vi.unstubAllEnvs());

const usaDatiVeri = async (command: 'build' | 'serve', mode: string) => {
  const { define } = await configurazione({ command, mode });
  // Le pagine di prova ci sono ovunque, tranne dove ci sono i dati veri.
  expect(define?.__PAGINE_DI_PROVA__).toBe(define?.__DATI_VERI__ === 'true' ? 'false' : 'true');
  return define?.__DATI_VERI__;
};

describe('chi usa i dati veri', () => {
  it('nessuno, senza la variabile del sito pubblicato', async () => {
    for (const valore of ['', 'true', '1', 'no']) {
      vi.stubEnv(VARIABILE, valore);
      expect(await usaDatiVeri('build', 'production')).toBe('false');
    }
  });

  it('con la variabile, solo la compilazione del sito', async () => {
    vi.stubEnv(VARIABILE, 'sito-pubblicato');
    expect(await usaDatiVeri('build', 'production')).toBe('true');
    expect(await usaDatiVeri('build', 'prova')).toBe('false');
    expect(await usaDatiVeri('build', 'development')).toBe('false');
    expect(await usaDatiVeri('serve', 'development')).toBe('false');
    expect(await usaDatiVeri('serve', 'production')).toBe('false');
  });

  it('la variabile la imposta solo la compilazione di pubblica.yml', () => {
    expect(pubblica.split(VARIABILE)).toHaveLength(2);
    const passo = pubblica.split('- run: ').find((parte) => parte.includes(VARIABILE));
    expect(passo).toMatch(/^npm run build\n/);
    expect(passo).toContain(`${VARIABILE}: sito-pubblicato\n`);
    expect(JSON.stringify(pacchetto.scripts)).not.toContain(VARIABILE);
  });

  it('prima di pubblicare si controlla il ramo nei file compilati', () => {
    const passi = [
      '- run: npm run build\n',
      '- run: node scripts/controllaRamo.mjs dist main\n',
      '- uses: actions/upload-pages-artifact@',
    ].map((passo) => pubblica.indexOf(passo));
    expect(passi).not.toContain(-1);
    expect(passi).toEqual([...passi].sort((a, b) => a - b));
    expect(pubblica).toContain('needs: compila');
    expect(pubblica).not.toMatch(/continue-on-error|always\(\)/);
  });

  it('le azioni sono fissate a un commit, e solo chi pubblica può scrivere', () => {
    const azioni = [...pubblica.matchAll(/uses: (\S+)(.*)/g)];
    expect(azioni).toHaveLength(4);
    for (const [, azione, versione] of azioni) {
      expect(azione).toMatch(/^actions\/[a-z-]+@[0-9a-f]{40}$/);
      expect(versione).toMatch(/^ # v\d+\.\d+\.\d+$/);
    }
    expect(pubblica).toMatch(/^permissions: \{\}$/m);
    const [compila = '', scrive = ''] = pubblica.split(/^ {2}pubblica:$/m);
    expect(compila).not.toContain(': write');
    expect([...scrive.matchAll(/(\S+): write/g)].map((trovato) => trovato[1])).toEqual([
      'pages',
      'id-token',
    ]);
  });

  it('i test usano il ramo delle prove', () => {
    expect(CONFIG.ramoDati).toBe('test');
  });
});
