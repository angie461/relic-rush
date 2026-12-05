// Copies the game's web files into ./www, which Capacitor packages into the app.
import { cpSync, rmSync, mkdirSync } from 'node:fs';
rmSync('www', { recursive: true, force: true });
mkdirSync('www', { recursive: true });
for (const p of ['index.html', 'manifest.webmanifest', 'icon.svg', 'css', 'js', 'vendor']) {
  cpSync(p, `www/${p}`, { recursive: true });
}
console.log('Built web files into ./www');
