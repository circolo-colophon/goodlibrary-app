// Mette o toglie la copia automatica su questo Mac.
//
//   npm run copia:installa    installa, o aggiorna dopo aver cambiato `copia.mjs`
//   npm run copia:togli       toglie tutto ciò che è stato installato; le copie restano
//
// Lo script si copia fuori dalla Scrivania, dove macOS non lascia entrare i programmi automatici: se
// cambia qui, va installato di nuovo.
import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ETICHETTA = 'io.github.circolo-colophon.goodlibrary.copia';
const UN_ORA = 3600;

const CARTELLA = join(homedir(), 'Library', 'Application Support', 'GoodLibrary');
const ATTIVITA = join(homedir(), 'Library', 'LaunchAgents', `${ETICHETTA}.plist`);
const DOMINIO = `gui/${process.getuid?.()}`;

/**
 * launchd non conosce i percorsi di Homebrew. Se `node` manca o si rompe la copia non può avvisare da
 * sola: lo fa questo, che usa solo ciò che c'è su ogni Mac.
 */
export const AVVIO = `#!/bin/sh
# Copia settimanale di GoodLibrary. Installato da "npm run copia:installa", si toglie con
# "npm run copia:togli" dalla cartella del progetto.
umask 077
cd "$(dirname "$0")" || exit 1
PATH="\${PERCORSI:-/opt/homebrew/bin:/usr/local/bin}:/usr/bin:/bin"
export PATH
node copia.mjs --automatica
esito=$?
if [ "$esito" -ne 0 ] && [ "$esito" -ne 3 ]; then
  oggi=$(date +%F)
  if [ "$(cat guasto.txt 2>/dev/null)" != "$oggi" ]; then
    \${NOTIFICA:-/usr/bin/osascript} -e 'display notification "Il programma che fa le copie non parte. Dalla cartella del progetto: npm run copia" with title "GoodLibrary: copia non riuscita" sound name "Basso"' &&
      echo "$oggi" > guasto.txt
  fi
fi
exit "$esito"
`;

const xml = (testo) =>
  testo.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

export const attivita = (cartella) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${ETICHETTA}</string>
  <key>ProgramArguments</key><array><string>${xml(join(cartella, 'copia-goodlibrary'))}</string></array>
  <key>RunAtLoad</key><true/>
  <key>StartInterval</key><integer>${UN_ORA}</integer>
  <key>ProcessType</key><string>Background</string>
  <key>Umask</key><integer>63</integer>
  <key>StandardOutPath</key><string>${xml(join(cartella, 'registro.txt'))}</string>
  <key>StandardErrorPath</key><string>${xml(join(cartella, 'registro.txt'))}</string>
</dict>
</plist>
`;

function ferma() {
  try {
    execFileSync('launchctl', ['bootout', `${DOMINIO}/${ETICHETTA}`], { stdio: 'ignore' });
  } catch {
    // non era attiva
  }
}

export function preparaFile(cartella) {
  mkdirSync(cartella, { recursive: true, mode: 0o700 });
  chmodSync(cartella, 0o700);
  copyFileSync(fileURLToPath(new URL('./copia.mjs', import.meta.url)), join(cartella, 'copia.mjs'));
  writeFileSync(join(cartella, 'copia-goodlibrary'), AVVIO);
  chmodSync(join(cartella, 'copia.mjs'), 0o600);
  chmodSync(join(cartella, 'copia-goodlibrary'), 0o700);
}

function installa() {
  preparaFile(CARTELLA);
  mkdirSync(join(homedir(), 'Library', 'LaunchAgents'), { recursive: true });
  writeFileSync(ATTIVITA, attivita(CARTELLA), { mode: 0o644 });
  ferma();
  execFileSync('launchctl', ['bootstrap', DOMINIO, ATTIVITA], { stdio: 'inherit' });
  console.log('Copia automatica attiva. Per toglierla: npm run copia:togli');
}

function togli() {
  ferma();
  rmSync(ATTIVITA, { force: true });
  if (existsSync(CARTELLA)) rmSync(CARTELLA, { recursive: true });
  console.log('Copia automatica tolta. Le copie già fatte restano dove sono.');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.platform !== 'darwin') throw new Error('Funziona solo su un Mac.');
  if (process.argv[2] === '--togli') togli();
  else installa();
}
