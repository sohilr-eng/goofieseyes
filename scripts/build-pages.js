/**
 * build-pages.js — writes the pages a search engine should be able to read
 * without running any scripts.
 *
 *   node scripts/build-pages.js
 *
 * From content/data it makes:
 *   services.json    → brand-films.html, monthly-videos.html, creative-direction.html
 *   motion.json      → films/<page>.html           (pieces with a "page")
 *   portfolios.json  → photographs/<slug>.html     (every album with photographs)
 *   journal.json     → journal/<slug>.html         (published posts)
 * It also fills the crate and journal lists between their build markers, and
 * writes sitemap.xml. Both publish routes run it, so a new album gets its page
 * by itself. Never edit the output by hand: change the data or this file.
 *
 * No packages. Files are only written when they change, and a page whose album,
 * film or post has gone is removed (only files carrying MARK are ever removed).
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SITE = 'https://goofieseyes.com';
const MARK = '<!-- Made by scripts/build-pages.js. Do not edit by hand. -->';
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const json = (f) => JSON.parse(read(f));

/* Album order, catalogue numbers and record markup come from the site's own
   script, so these pages can never disagree with the crate. */
const sandbox = { window: {}, document: { readyState: 'loading', addEventListener() {} } };
vm.runInNewContext(read('assets/site.js'), sandbox);
const gf = sandbox.window.gf;
const esc = gf.escape;

const made = new Set();
let changed = 0;
function write(file, text) {
  made.add(file);
  const full = path.join(ROOT, file);
  if (fs.existsSync(full) && fs.readFileSync(full, 'utf8') === text) return;
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, text);
  changed++;
}

function safeSlug(slug) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug || '')) throw new Error('Unusable page name: ' + slug);
  return slug;
}

function clip(text, max) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  return cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,;:—-]+$/, '') + '…';
}

const sentence = (t) => { t = String(t).trim(); t = t[0].toUpperCase() + t.slice(1); return /[.!?…]$/.test(t) ? t : t + '.'; };

/* Width and height from a WebP header, so photographs hold their space. */
function webpSize(file) {
  try {
    const b = Buffer.alloc(30);
    const fd = fs.openSync(path.join(ROOT, file), 'r');
    fs.readSync(fd, b, 0, 30, 0);
    fs.closeSync(fd);
    if (b.toString('latin1', 8, 12) !== 'WEBP') return null;
    const kind = b.toString('latin1', 12, 16);
    if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
    if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1]; }
  } catch (e) { /* no size is fine */ }
  return null;
}

/* ------------------------------------------------------------- pieces ---- */

const ARROW = '<svg aria-hidden="true" viewBox="0 0 24 12" width="24" height="12" fill="none"><path d="M0 6h22M17 1l5 5-5 5" stroke="currentColor" stroke-width="1"/></svg>';
const BACK = '<svg aria-hidden="true" viewBox="0 0 24 12" width="20" height="10" fill="none"><path d="M24 6H2M7 1L2 6l5 5" stroke="currentColor" stroke-width="1"/></svg>';
const PLAY = '<span class="gf-film-play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3l16 9-16 9z"/></svg></span>';

const LINKS = [
  ['/professional.html', 'Portfolio'], ['/work.html#services', 'Services'], ['/weddings.html', 'Weddings'],
  ['/index.html#crate', 'The crate'], ['/prints.html', 'Prints'], ['/journal.html', 'Journal']
];
const links = LINKS.map(([h, t]) => `<a href="${h}">${t}</a>`).join('\n      ');
const BOOK = '<a class="gf-nav-work" href="/work.html#book">Book a call</a>';

const BUSINESS = { '@type': 'ProfessionalService', '@id': SITE + '/#business', name: 'goofieseyes', url: SITE + '/' };
const AREAS = [
  { '@type': 'State', name: 'New Jersey' }, { '@type': 'State', name: 'New York' },
  { '@type': 'Country', name: 'Trinidad and Tobago' }
];
const crumbs = (...items) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + url }))
});

function page(o) {
  const url = SITE + '/' + o.file;
  const ld = JSON.stringify({ '@context': 'https://schema.org', '@graph': o.graph }, null, 2).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html lang="en">
${MARK}
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>${esc(o.title)}</title>
  <meta name="description" content="${esc(o.description)}" />
  <meta name="robots" content="index, follow, max-image-preview:large, max-video-preview:-1" />
  <link rel="canonical" href="${url}" />
  <meta property="og:title" content="${esc(o.title)}" />
  <meta property="og:description" content="${esc(o.description)}" />
  <meta property="og:type" content="${o.type || 'website'}" />
  <meta property="og:url" content="${url}" />
  <meta property="og:site_name" content="goofieseyes" />
  <meta property="og:image" content="${SITE}${esc(o.image)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=Instrument+Serif:ital@0;1&family=Inter+Tight:wght@400;500&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/assets/site.css">
  <link rel="stylesheet" href="/assets/pages.css">
  <link rel="stylesheet" href="/assets/built.css">
  <link rel="icon" type="image/svg+xml" href="/assets/favicon.svg">
  <link rel="icon" type="image/png" sizes="32x32" href="/assets/favicon-32.png">
  <link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
  <script defer src="/assets/site.js"></script>
  <script defer src="/assets/built.js"></script>
  <script defer src="/_vercel/insights/script.js"></script>
  <script type="application/ld+json">
${ld}
  </script>
</head>
<body class="gf-body">
<main class="gf" id="top">
  <nav class="gf-nav">
    <a class="gf-wordmark" href="/index.html">goofieseyes</a>
    <div class="gf-nav-links gf-meta">
      ${links}
      ${BOOK}
    </div>
    <button class="gf-burger" type="button" aria-expanded="false" aria-label="Toggle navigation" aria-controls="gf-mobile-menu"><span></span><span></span><span></span></button>
  </nav>
  <div class="gf-mobile-menu" id="gf-mobile-menu">
      <a href="/index.html">Home</a>
      ${links}
      ${BOOK}
  </div>

${o.body}

  <footer class="gf-foot">
    <div class="gf-foot-mark">goofieseyes</div>
    <div class="gf-meta gf-foot-right">
      <div class="gf-foot-links">
        <a href="/index.html">Home</a>
        <a href="/portfolios.html">The crate</a>
        <a href="/professional.html">Portfolio</a>
        <a href="/prints.html">Prints</a>
        <a href="/journal.html">Journal</a>
        <a href="mailto:contact@goofieseyes.com">Email</a>
        <a href="https://www.instagram.com/goofieseyes/" rel="me noopener">Instagram</a>
        <a href="https://www.linkedin.com/company/goofieseyes" rel="me noopener">LinkedIn</a>
        <a href="/privacy.html">Privacy</a>
      </div>
      <div>Photography and motion</div>
      <div>All frames the photographer's own</div>
    </div>
  </footer>
</main>
${o.after || ''}</body>
</html>
`;
}

/* -------------------------------------------------------------- films ---- */

const pieces = json('content/data/motion.json').pieces.filter((p) => p.page);
const filmFile = (p) => 'films/' + safeSlug(p.page) + '.html';
const filmTag = (p) => [p.client, p.format, p.year].filter(Boolean).join(' · ');
const services = json('content/data/services.json').services;

function videoData(p) {
  return {
    '@type': 'VideoObject', '@id': `${SITE}/${filmFile(p)}#film`, name: p.title, description: p.blurb,
    thumbnailUrl: [SITE + p.poster], uploadDate: p.published,
    duration: `PT${Math.floor(p.seconds / 60) ? Math.floor(p.seconds / 60) + 'M' : ''}${p.seconds % 60}S`,
    contentUrl: SITE + p.sources.hd, url: `${SITE}/${filmFile(p)}`, creator: { '@id': SITE + '/#business' }
  };
}

const filmCard = (p) => `<a class="gx-card${p.orientation === 'portrait' ? ' gx-card--tall' : ''}" href="/${filmFile(p)}">
          <span class="gx-card-still"><img src="${esc(p.poster)}" alt="" loading="lazy" decoding="async">${PLAY}</span>
          <span class="gx-card-name">${esc(p.title)}</span>
          <span class="gf-meta">${esc([p.format, p.runtime].join(' · '))}</span>
        </a>`;

function player(p) {
  return `<figure class="gf-film-frame" data-gx-film data-hd="${esc(p.sources.hd)}" data-sd="${esc(p.sources.sd)}"${p.aspectRatio === '4 / 3' ? ' style="aspect-ratio: 4 / 3; --gx-shape: 4 / 3"' : ''}>
          <video preload="none" playsinline muted loop poster="${esc(p.poster)}" aria-label="${esc(p.title)}"></video>
          <button class="gf-film-cover" type="button" aria-label="Play ${esc(p.title)}, ${esc(p.runtime)}"><img src="${esc(p.poster)}" alt="" fetchpriority="high" decoding="async">${PLAY}</button>
          <div class="gf-film-bar">
            ${p.silent ? '<span></span>' : `<button class="gf-film-sound" type="button" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5l5 5m0-5l-5 5" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg><span data-sound-label>Turn sound on</span></button>`}
            <span class="gf-film-runtime">${esc(p.runtime)}</span>
          </div>
          <noscript><a href="${esc(p.sources.hd)}">Watch ${esc(p.title)}</a></noscript>
        </figure>`;
}

const ask = (title, text) => `  <section class="gf-pro-cta">
    <div class="gf-pro-cta-inner">
      <h2>${esc(title)}</h2>
      <p>${esc(text)}</p>
      <a class="gf-home-book" href="/work.html#book">Book a call</a>
    </div>
  </section>`;

pieces.forEach((p, i) => {
  const next = [1, 2, 3].map((n) => pieces[(i + n) % pieces.length]);
  const mine = services.filter((s) => (p.services || []).includes(s.slug));
  const story = (p.story || '').split(/\n\n+/).filter(Boolean).map((t) => `<p>${esc(t)}</p>`).join('\n          ');
  const tall = p.orientation === 'portrait';
  write(filmFile(p), page({
    file: filmFile(p), type: 'video.other', image: p.poster,
    title: `${p.title}: ${p.searchTitle || p.format} | goofieseyes`,
    description: clip(p.blurb, 155),
    graph: [videoData(p), BUSINESS, crumbs(['Portfolio', '/professional.html'], [p.title, '/' + filmFile(p)])],
    body: `  <article class="gx-film">
    <div class="gx-inner">
      <div class="gf-film gf-film--${tall ? 'portrait' : 'landscape'}">
        ${player(p)}
        <div class="gx-film-words">
          <p class="gf-meta">${esc(filmTag(p))}</p>
          <h1>${esc(p.title)}</h1>
          <p>${esc(p.blurb)}</p>
          ${story}
          ${mine.length ? `<p class="gx-more">${mine.map((s) => `<a class="gf-cta-tab" href="/${s.slug}.html">${esc(s.name)} ${ARROW}</a>`).join(' ')}</p>` : ''}
        </div>
      </div>
      <section class="gx-next" aria-labelledby="next-title">
        <h2 class="gf-display" id="next-title">Another one?</h2>
        <div class="gx-cards">
        ${next.map(filmCard).join('\n        ')}
        </div>
      </section>
    </div>
  </article>

${ask('Got something that should move?', "Tell me about it. You don't need an idea yet. That's my part.")}`
  }));
});

/* ----------------------------------------------------------- services ---- */

services.forEach((s) => {
  const file = safeSlug(s.slug) + '.html';
  const films = s.films.map((slug) => {
    const p = pieces.find((x) => x.slug === slug);
    if (!p) throw new Error(`${s.slug}: no film page for ${slug}`);
    return p;
  });
  const feed = s.feed ? `<div class="gf-home-feed gx-feed">
          ${[['a', 'Kevin laughing as he turns from his station'], ['b', 'Kevin leaning in to check his work'], ['c', "Kevin's hands holding a comb and scissors"]]
    .map(([k, alt]) => `<span><img src="/assets/film/kevin-${k}.jpg" width="540" height="960" loading="lazy" decoding="async" alt="${esc(alt)}"><video data-gx-clip="/assets/film/kevin-${k}.mp4" muted loop playsinline preload="none" aria-hidden="true" tabindex="-1"></video></span>`).join('\n          ')}
        </div>` : '';
  const other = services.filter((x) => x !== s);
  write(file, page({
    file, title: s.title, description: s.description, image: `/assets/film/${s.clip}.jpg`,
    graph: [
      { '@type': 'Service', '@id': `${SITE}/${file}#service`, name: s.name, serviceType: s.name, description: s.schema, url: `${SITE}/${file}`, areaServed: AREAS, provider: { '@id': SITE + '/#business' } },
      BUSINESS, crumbs(['Home', '/'], [s.name, '/' + file])
    ],
    body: `  <header class="gx-hero" style="--gx-focus: ${esc(s.phoneFocus || '50%')}">
    <img src="/assets/film/${s.clip}.jpg" alt="" width="1280" height="720" fetchpriority="high">
    <video data-gx-clip="/assets/film/${s.clip}.mp4" muted loop playsinline preload="none" aria-hidden="true" tabindex="-1"></video>
    <div class="gx-hero-copy">
      <h1><span class="gf-meta">${esc(s.kicker)}</span> ${esc(s.headline).replace(/[^.]+\./g, (x) => `<span class="gx-line">${x.trim()}</span> `).trim()}</h1>
      <p>${esc(s.lede)}</p>
      <a class="gf-home-book" href="/work.html#book">Book a call</a>
    </div>
  </header>

  <section class="gx-films" aria-labelledby="films-title">
    <div class="gx-inner">
      <h2 class="gf-display" id="films-title">${esc(s.filmsTitle)}</h2>
      ${s.filmsNote ? `<p class="gx-note">${esc(s.filmsNote)}</p>` : ''}
      <div class="gx-show${feed ? ' gx-show--feed' : ''}${films.length === 1 && !feed ? ' gx-show--one' : ''}">
        ${feed}
        <div class="gx-cards">
        ${films.map(filmCard).join('\n        ')}
        </div>
      </div>
    </div>
  </section>

  <section class="gx-get" aria-labelledby="get-title">
    <div class="gx-inner">
      <h2 class="gf-display" id="get-title">${esc(s.getTitle)}</h2>
      <dl class="gx-list">
        ${s.get.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('\n        ')}
      </dl>
      <h2 class="gf-display gx-ask-h">You might be wondering.</h2>
      <div class="gx-qs">
        ${s.questions.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n        ')}
      </div>
      <p class="gx-also">Or: ${other.map((x) => `<a href="/${x.slug}.html">${esc(x.name.toLowerCase())}</a>`).join(', ')}, <a href="/weddings.html">weddings</a>.</p>
    </div>
  </section>

${ask('Tell me about your business.', "20 minutes. You don't need an idea yet. That's my part.")}`
  }));
});

/* ------------------------------------------------------------- albums ---- */

const albums = gf.albums(json('content/data/portfolios.json').portfolios).filter((a) => a.frames);
const RAW = /^(?:img|dsc|dscf|dscn|_mg|_dsc|pxl|gopr)[-_ ]?\d+(?:-\d+)*$/i;
const albumFile = (a) => 'photographs/' + safeSlug(a.slug) + '.html';

albums.forEach((a, i) => {
  const next = albums[(i + 1) % albums.length];
  const file = albumFile(a);
  const alt = (ph, n) => {
    const real = [ph.alt, ph.title].map((t) => String(t || '').trim()).find((t) => t && !RAW.test(t));
    return real || `${a.title}, photograph ${n + 1} of ${a.frames}`;
  };
  const place = a.region && a.region !== 'Portrait' && !(a.title + ' ' + a.note).includes(a.region) ? ', ' + a.region : '';
  const photos = a.photos.map((ph, n) => {
    const src = '/content/photos/' + ph.filename;
    const size = webpSize(src);
    return `<button class="gf-photo" type="button" data-index="${n}" aria-label="View ${esc(alt(ph, n))}"><img src="${esc(src)}" alt="${esc(alt(ph, n))}"${size ? ` width="${size[0]}" height="${size[1]}"` : ''} ${n < 3 ? '' : 'loading="lazy" '}decoding="async"></button>`;
  });
  write(file, page({
    file, image: a.cover, title: `${a.title}${place} photographs | goofieseyes`,
    description: clip(a.note ? `${sentence(a.note)} ${a.frames} photographs by goofieseyes.`
      : `The ${a.title} album: ${a.frames} photographs${place ? ' from ' + a.region : ''} by goofieseyes.`, 158),
    graph: [
      { '@type': 'ImageGallery', name: a.title, url: `${SITE}/${file}`, description: a.note || undefined, primaryImageOfPage: SITE + a.cover, creator: { '@id': SITE + '/#business' } },
      BUSINESS, crumbs(['The crate', '/portfolios.html'], [a.title, '/' + file])
    ],
    body: `  <section class="gf-page">
    <div class="gf-page-inner">
      <a class="gf-back" href="/portfolios.html">${BACK} Back to the crate</a>
      <div class="gf-page-head">
        <div>
          <p class="gf-meta">${esc([a.catalogue, a.region].filter(Boolean).join(' · '))}</p>
          <h1>${esc(a.title)}</h1>
          ${a.note ? `<p class="gf-lede gx-album-note">${esc(sentence(a.note))}</p>` : ''}
        </div>
        <p class="gf-count"><b>${a.frames}</b> frames</p>
      </div>
      <div class="gf-photo-grid" id="photo-grid">
        ${photos.join('\n        ')}
      </div>
      <div class="gf-pager">
        <a class="gf-cta-tab" href="/portfolios.html">Back to the crate</a>
        <a class="gf-cta-tab" href="${esc(next.href)}">Next: ${esc(next.title)} ${ARROW}</a>
      </div>
    </div>
  </section>`,
    after: `<div class="gf-lightbox" id="lightbox" role="dialog" aria-modal="true" aria-label="Photograph">
  <button class="gf-lb-close" id="lb-close" type="button" aria-label="Close">&#10005;</button>
  <button class="gf-lb-prev" id="lb-prev" type="button" aria-label="Previous">&#8249;</button>
  <button class="gf-lb-next" id="lb-next" type="button" aria-label="Next">&#8250;</button>
  <img id="lb-img" alt="">
  <span class="gf-lb-count" id="lb-count"></span>
</div>
`
  }));
});

/* ------------------------------------------------------------ journal ---- */

const posts = json('content/data/journal.json').posts.filter((p) => p.status === 'published');
const postFile = (p) => 'journal/' + safeSlug(p.slug) + '.html';
const longDate = (v) => v ? new Date(v + 'T00:00:00Z').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }) : '';
const first = (p) => (p.body || '').split(/\n+/).find((t) => t.trim()) || '';
/* Blank lines separate paragraphs (or single ones, in a post that has no blank
   lines), a leading > makes a quote. Escaped first. */
const bodyHTML = (text) => (text || '').split(/\n\s*\n/.test((text || '').trim()) ? /\n\s*\n/ : /\n+/).map((b) => b.trim()).filter(Boolean).map((b) =>
  b[0] === '>' ? `<blockquote>${esc(b.replace(/^>\s?/gm, '').trim())}</blockquote>` : `<p>${esc(b).replace(/\n/g, '<br>')}</p>`).join('\n        ');

posts.forEach((p) => {
  const file = postFile(p);
  const cover = p.coverImage ? '/content/photos/' + p.coverImage : null;
  const size = cover && webpSize(cover);
  write(file, page({
    file, type: 'article', image: cover || '/assets/og-image.jpg',
    title: `${p.title} | goofieseyes journal`, description: clip(first(p), 155),
    graph: [
      { '@type': 'BlogPosting', headline: p.title, datePublished: p.date || undefined, image: cover ? SITE + cover : undefined, url: `${SITE}/${file}`, author: { '@id': SITE + '/#business' }, publisher: { '@id': SITE + '/#business' } },
      BUSINESS, crumbs(['Journal', '/journal.html'], [p.title, '/' + file])
    ],
    body: `  <section class="gf-page">
    <div class="gf-page-inner">
      <article class="gf-post">
        <a class="gf-back" href="/journal.html">${BACK} Back to the journal</a>
        <p class="gf-meta gx-soft">${esc([longDate(p.date), ...(p.tags || [])].filter(Boolean).join(' · '))}</p>
        <h1>${esc(p.title)}</h1>
        ${cover ? `<img src="${esc(cover)}" alt="${esc(p.title)}"${size ? ` width="${size[0]}" height="${size[1]}"` : ''} decoding="async">` : ''}
        <div class="gf-post-body">
        ${bodyHTML(p.body)}
        </div>
      </article>
    </div>
  </section>`
  }));
});

/* ------------------------------- the crate and journal lists, in place ---- */

function fill(file, name, html) {
  const a = `<!-- build:${name} -->`, b = `<!-- /build:${name} -->`;
  const text = read(file);
  const i = text.indexOf(a), j = text.indexOf(b);
  if (i < 0 || j < i) throw new Error(`${file} has lost its ${name} markers`);
  write(file, text.slice(0, i + a.length) + '\n' + html + '\n' + text.slice(j));
}
fill('portfolios.html', 'crate', albums.map(gf.recordHTML).join('\n'));
fill('portfolios.html', 'total', `<b>${albums.length}</b>`);
fill('portfolios.html', 'data', '<script type="application/ld+json">\n' + JSON.stringify({
  '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'The crate', url: SITE + '/portfolios.html',
  description: 'Every photo album by goofieseyes, filed like a record crate.',
  hasPart: albums.map((a) => ({ '@type': 'ImageGallery', name: a.title, url: SITE + a.href }))
}, null, 2).replace(/</g, '\\u003c') + '\n</script>');
fill('journal.html', 'posts', posts.length ? posts.map((p) => `<a class="gf-journal-card" href="/${postFile(p)}">
        <div class="gf-meta gx-soft">${esc(longDate(p.date))}${p.tags && p.tags.length ? '<br>' + esc(p.tags[0]) : ''}</div>
        <div><h2>${esc(p.title)}</h2><p>${esc(clip(first(p), 220))}</p></div>
      </a>`).join('\n      ') : '<p class="gf-state">No entries yet.</p>');

/* ------------------------------------------------------------ sitemap ---- */

const now = new Date();   /* local day, the same clock git's dates use */
const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
const git = (...args) => { try { return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (e) { return ''; } };
/* The day a page last changed: today if it is changed and not committed yet. */
const changedOn = (...files) => git('status', '--porcelain', '--', ...files) ? today : (git('log', '-1', '--format=%cs', '--', ...files) || today);
const day = (v) => { const d = new Date(v); return isNaN(d) ? null : d.toISOString().slice(0, 10); };

const urls = [
  ['/', changedOn('index.html')],
  ...services.map((s) => [`/${s.slug}.html`, changedOn(s.slug + '.html')]),
  ['/weddings.html', changedOn('weddings.html')], ['/work', changedOn('work.html')],
  ['/professional.html', changedOn('professional.html')],
  ...pieces.map((p) => ['/' + filmFile(p), changedOn(filmFile(p))]),
  ...['portfolios.html', 'portfolio.html', 'prints.html', 'journal.html', 'privacy.html'].map((f) => ['/' + f, changedOn(f)]),
  ...albums.map((a) => ['/' + albumFile(a), a.photos.map((p) => day(p.uploadedAt)).filter(Boolean).sort().pop() || changedOn(albumFile(a))]),
  ...posts.map((p) => ['/' + postFile(p), changedOn(postFile(p))])
];
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<!-- Made by scripts/build-pages.js -->
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([u, d]) => `  <url><loc>${SITE}${u}</loc><lastmod>${d}</lastmod></url>`).join('\n')}
</urlset>
`);

/* -------------------------------------- pages whose source has gone ---- */

let removed = 0;
for (const dir of ['films', 'photographs', 'journal']) {
  const full = path.join(ROOT, dir);
  if (!fs.existsSync(full)) continue;
  for (const name of fs.readdirSync(full)) {
    const file = dir + '/' + name;
    if (!name.endsWith('.html') || made.has(file) || !read(file).includes(MARK)) continue;
    fs.unlinkSync(path.join(ROOT, file));
    removed++;
  }
}
console.log(`[build-pages] ${services.length} services, ${pieces.length} films, ${albums.length} albums, ${posts.length} posts; ${changed} files changed, ${removed} removed.`);
