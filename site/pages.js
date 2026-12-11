'use strict';
// HTML der Seiten. root = Weg zum Wurzelordner der Website ('', '../' oder die Basisadresse).

const config = require('./config.js');

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// [deutsch, englisch, KeyboardEvent.code, Breite in Tasten]
const ROWS = [
  [['esc', 'esc', 'Escape', 1], ...Array.from({ length: 12 }, (_, i) => [`F${i + 1}`, `F${i + 1}`, `F${i + 1}`, 1])],
  [['^', '`', 'Backquote'], ...'1234567890'.split('').map((d) => [d, d, `Digit${d}`]), ['ß', '-', 'Minus'], ['´', '=', 'Equal'], ['⌫', '⌫', 'Backspace', 2]],
  [['⇥', '⇥', 'Tab', 1.5], ...['Q', 'W', 'E', 'R', 'T'].map((k) => [k, k, `Key${k}`]), ['Z', 'Y', 'KeyY'], ...['U', 'I', 'O', 'P'].map((k) => [k, k, `Key${k}`]), ['Ü', '[', 'BracketLeft'], ['+', ']', 'BracketRight'], ['\\', '\\', 'Backslash', 1.5]],
  [['⇪', '⇪', 'CapsLock', 2], ...['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'].map((k) => [k, k, `Key${k}`]), ['Ö', ';', 'Semicolon'], ['Ä', "'", 'Quote'], ['↵', '↵', 'Enter', 2]]
];

// prefix unterscheidet die zwei Tastaturen (oben der Ausbruch, unten die Fassung zum Einfangen)
function keyboard(c, id, socketId, label, count = ROWS.length) {
  const rows = ROWS.slice(0, count).map((row) => `<div class="row">${row.map(([de, en, code, width = 1]) => {
    if (code === 'Escape') {
      return `<button type="button" class="socket" id="${socketId}" aria-label="${esc(label)}"><span class="key escKey">esc</span></button>`;
    }
    return `<span class="key w${String(width).replace('.', '_')}" data-code="${esc(code)}">${esc(c.lang === 'de' ? de : en)}</span>`;
  }).join('')}</div>`).join('');
  return `<div class="deck"><div class="keyboard" id="${id}">${rows}</div></div>`;
}

function shell(c, root, { title, body, scripts = [], other, bodyClass = '' }) {
  // Vorschaubild zum Teilen braucht die volle Adresse
  const card = config.siteUrl
    ? `\n  <meta property="og:image" content="${config.siteUrl}assets/og.png">\n  <meta name="twitter:card" content="summary_large_image">` : '';
  return `<!doctype html>
<html lang="${c.lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self'">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(c.description)}">
  <meta property="og:title" content="${esc(c.title)}">
  <meta property="og:description" content="${esc(c.description)}">${card}
  <link rel="icon" href="${root}assets/icon.png">
  <link rel="stylesheet" href="${root}assets/site.css">
</head>
<body class="${bodyClass}">
  <header class="top">
    <a class="brand" href="${root}${c.lang === 'de' ? 'de/' : ''}index.html"><img src="${root}assets/icon.png" alt="" width="30" height="30">Whipcap</a>
    ${other ? `<a href="${other}" hreflang="${c.lang === 'de' ? 'en' : 'de'}">${esc(c.otherName)}</a>` : ''}
  </header>
${body}
${scripts.map((s) => `  <script src="${root}${s}"></script>`).join('\n')}
</body>
</html>
`;
}

const footer = (c, root, config) => {
  const dir = c.lang === 'de' ? `${root}de/` : root;
  return `<footer class="foot">
    <p>${esc(c.footer)}</p>
    <nav>
      <a href="${dir}privacy.html">${esc(c.privacy)}</a>
      <a href="${dir}imprint.html">${esc(c.imprint)}</a>
      ${config.sourceUrl ? `<a href="${esc(config.sourceUrl)}">${esc(c.source)}</a>\n      <a href="${esc(config.sourceUrl)}/issues">${esc(c.report)}</a>` : ''}
    </nav>
  </footer>`;
};

function downloadButton(c, config) {
  return config.downloadUrl
    ? `<a class="download" href="${esc(config.downloadUrl)}">${esc(c.download)}</a>`
    : `<button type="button" class="download" data-unpublished>${esc(c.download)}</button><p class="unpublished" hidden>${esc(c.notYet)}</p>`;
}

const stage = (root, c, id) => `<iframe class="stageFrame" id="${id}" src="${root}stage/stage.html?lang=${c.locale}" title="Whipcap" tabindex="-1" allow="microphone; autoplay"></iframe>`;

function home(c, root, config, release, other) {
  const data = JSON.stringify({
    words: c.words, unknown: c.unknown, listening: c.listening, micBlocked: c.micBlocked, clap: c.clap,
    soundOn: c.soundOn, soundOff: c.soundOff, own: c.own, ownStop: c.ownStop, hero: c.hero, chase: c.chase,
    folder: c.folder, attempt: c.attempt, wanted: c.wanted.title, hunt: c.hunt,
    crack: c.lang === 'de' ? 'KNALL!' : 'CRACK!'
  }).replace(/</g, '\\u003c');

  const catchButton = config.downloadUrl
    ? `<a class="download" id="catchButton" href="${esc(config.downloadUrl)}">${esc(c.catchButton)}</a>`
    : `<button type="button" class="download" id="catchButton" data-unpublished>${esc(c.catchButton)}</button><p class="unpublished" hidden>${esc(c.notYet)}</p>`;

  const body = `  <main id="world">
    <svg id="cable" aria-hidden="true"><path class="sheath"></path><path class="wire"></path></svg>

    <section class="escape">
      <div class="inner">
        <h1><span>${esc(c.headline[0])}</span> <span>${esc(c.headline[1])}</span></h1>
        <div class="pitch">
          <p class="intro">${esc(c.intro)}</p>
          <div class="get">
            ${downloadButton(c, config)}
            <p class="note">${esc(c.downloadNote)}</p>
          </div>
        </div>
      </div>
      <div class="scene">
        <div class="inner"><p class="escHint">${esc(c.escHint)}</p></div>
        ${keyboard(c, 'keyboard', 'socket', c.socketLabel)}
      </div>
    </section>

    <section class="play">
      <div class="inner">
        <h2 id="playTitle">${esc(c.playTitle)}</h2>
        <p class="lead">${esc(c.playText)}</p>
      </div>
      <div class="stage" id="playStage">
        ${stage(root, c, 'playFrame')}
        <form class="composer" id="chat" autocomplete="off">
          <label class="sr" for="word">${esc(c.inputLabel)}</label>
          <input id="word" type="text" maxlength="60" placeholder="${esc(c.placeholder)}">
          <button type="submit">${esc(c.send)}</button>
        </form>
        <button type="button" class="spot mascotSpot" id="petSpot" aria-label="${esc(c.pet)}"></button>
        <button type="button" class="spot stickSpot" id="whipSpot" aria-label="${esc(c.whip)}"></button>
        <canvas id="ownWhip" hidden aria-hidden="true"></canvas>
      </div>
      <div class="inner">
        <div class="controls">
          <button type="button" id="doWhip">${esc(c.whip)}</button>
          <button type="button" id="doCookie">${esc(c.cookie)}</button>
          <button type="button" id="doClap">${esc(c.clap)}</button>
          <button type="button" id="doSound" aria-pressed="false">${esc(c.soundOn)}</button>
          <button type="button" id="doOwn" class="mouseOnly" aria-pressed="false">${esc(c.own)}</button>
        </div>
        <p class="hint" id="playHint" role="status">${esc(c.wordsHint)}</p>
        <p class="note">${esc(c.clapNote)}</p>
        <p class="note ownHint" hidden id="ownHint">${esc(c.ownHint)}</p>
      </div>
    </section>

    <section class="dark">
      <div class="inner">
        <h2>${esc(c.hunt.title)}</h2>
        <p class="lead">${esc(c.hunt.text)}</p>
        <canvas id="hunt" role="img" aria-label="${esc(c.hunt.label)}"></canvas>
        <div class="huntBar">
          <p id="huntStatus" role="status"></p>
          <button type="button" id="huntGiveUp">${esc(c.hunt.giveUp)}</button>
          <button type="button" id="huntAgain" hidden>${esc(c.hunt.again)}</button>
        </div>
      </div>
    </section>

    <section class="wall">
      <div class="poster">
        <span class="pin" aria-hidden="true">F5</span><span class="pin right" aria-hidden="true">F9</span>
        <h2>${esc(c.wanted.title)}</h2>
        <p class="who">${esc(c.wanted.who)}</p>
        <div class="profile">
          <canvas width="260" height="250" data-mug="wanted" role="img" aria-label="${esc(c.wanted.who)}"></canvas>
          <dl>${c.wanted.facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
        </div>
        <h3>${esc(c.wanted.carries)}</h3>
        <dl class="access">
          ${c.access.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('\n          ')}
        </dl>
        <h3>${esc(c.wanted.weak)}</h3>
        <ul>${c.limits.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
      </div>
    </section>

    <section class="seen">
      <div class="inner">
        <h2>${esc(c.stateTitle)}</h2>
        <p class="lead">${esc(c.stateText)}</p>
        <div class="seenGrid">
          <div class="states" role="group">
            ${Object.entries(c.states).map(([k, v], i) => `<button type="button" data-state="${k}" aria-pressed="${i === 0}">${esc(v)}</button>`).join('\n            ')}
          </div>
          <div class="bag">
            ${stage(root, c, 'stateFrame')}
            <pre aria-live="polite"><code id="json"></code></pre>
          </div>
        </div>
      </div>
    </section>

    <section class="record">
      <div class="inner">
        <h2>${esc(c.bloopersTitle)}</h2>
        <p class="lead">${esc(c.bloopersText)}</p>
        <div class="reel">
          ${c.bloopers.map(([k, v], i) => `<figure><canvas width="280" height="270" data-mug="${i}" role="img" aria-label="${esc(k)}"></canvas><figcaption><strong>${esc(k)}</strong> ${esc(v)}</figcaption></figure>`).join('\n          ')}
          <figure class="paperwork"><pre><code>Uncaught Exception:
Error: Cannot find module
'./claude-status.js'</code></pre><figcaption><strong>${esc(c.crashTitle)}</strong> ${esc(c.crash)}</figcaption></figure>
        </div>
      </div>
    </section>

    <section class="catch">
      <div class="inner">
        <h2>${esc(c.catchTitle)}</h2>
        <p class="lead">${esc(c.catchText)}</p>
        <ol class="steps">
          ${c.steps.map(([k, v]) => `<li><strong>${esc(k)}</strong><span>${esc(v)}</span></li>`).join('\n          ')}
        </ol>
        <div class="warning">
          <h3>${esc(c.warningTitle)}</h3>
          <p>${esc(c.warningText)}</p>
          ${release.sha256 && config.downloadUrl ? `<p class="note">${esc(c.checksum)}</p><code class="sum">${release.sha256}</code>` : ''}
        </div>
        <div class="get">${catchButton}</div>
      </div>
      <div class="scene last">
        ${keyboard(c, 'keyboard2', 'socket2', c.socket2Label, 2)}
      </div>
    </section>
  </main>
  <canvas id="chase" aria-hidden="true"></canvas>
  ${footer(c, root, config)}
  <script type="application/json" id="strings">${data}</script>`;

  return shell(c, root, {
    title: c.title, body, other,
    scripts: ['stage/draw.js', 'stage/whip.js', 'stage/sfx.js', 'assets/chase.js', 'assets/page.js', 'assets/own-whip.js', 'assets/mugshots.js', 'assets/letters.js', 'assets/hunt.js']
  });
}

function privacy(c, root, config, other) {
  const body = `  <main class="text inner">
    <h1>${esc(c.privacyTitle)}</h1>
    ${c.privacySections.map(([k, v]) => `<h2>${esc(k)}</h2><p>${esc(v)}</p>`).join('\n    ')}
  </main>
  ${footer(c, root, config)}`;
  return shell(c, root, { title: `${c.privacyTitle} | Whipcap`, body, other, bodyClass: 'plain' });
}

function imprint(c, root, config, other) {
  const values = [config.imprint.name, config.imprint.place, config.imprint.contact];
  const body = `  <main class="text inner">
    <h1>${esc(c.imprintTitle)}</h1>
    <dl class="access">
      ${c.imprintFields.map((f, i) => `<div><dt>${esc(f)}</dt><dd>${values[i] ? esc(values[i]) : `<mark>${esc(c.imprintMissing)}</mark>`}</dd></div>`).join('\n      ')}
    </dl>
  </main>
  ${footer(c, root, config)}`;
  return shell(c, root, { title: `${c.imprintTitle} | Whipcap`, body, other, bodyClass: 'plain' });
}

function notFound(en, de, root) {
  const body = `  <main class="lost">
    <canvas id="runner" width="640" height="200" aria-hidden="true"></canvas>
    <h1>${esc(en.notFoundTitle)}</h1>
    <p>${esc(en.notFoundText)} / ${esc(de.notFoundText)}</p>
    <p><a class="download" href="${root}index.html">${esc(en.home)}</a></p>
  </main>`;
  return shell(en, root, { title: en.notFoundTitle, body, bodyClass: 'plain', scripts: ['stage/draw.js', 'assets/lost.js'] });
}

module.exports = { home, privacy, imprint, notFound };
