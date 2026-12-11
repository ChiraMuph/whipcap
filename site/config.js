'use strict';
// Adressen kommen auf GitHub von selbst (GITHUB_REPOSITORY = "name/projekt"); lokal bleibt es eine Vorschau.
const [owner, repo] = (process.env.GITHUB_REPOSITORY || '').split('/');
const source = repo ? `https://github.com/${owner}/${repo}` : '';
// ein Projekt namens "name.github.io" liegt an der Wurzel, jedes andere in einem Unterordner
const base = !repo || repo.toLowerCase() === `${owner.toLowerCase()}.github.io` ? '/' : `/${repo}/`;

module.exports = {
  sourceUrl: source,
  siteUrl: repo ? `https://${owner.toLowerCase()}.github.io${base}` : '',
  downloadUrl: source ? `${source}/releases/latest/download/Whipcap-Setup.exe` : '',
  base, // Pfad der Website auf dem Server, nur fuer die 404-Seite
  // Vor dem Veroeffentlichen ausfuellen. Diese Angaben stehen oeffentlich im Impressum.
  imprint: { name: 'Samuel Hüttner', place: 'Pichl bei Wels, Österreich', contact: 'whipcap@outlook.com' }
};
