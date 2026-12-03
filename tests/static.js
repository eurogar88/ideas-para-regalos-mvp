'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

function filesUnder(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) return filesUnder(absolute);
    return [absolute];
  });
}

const htmlFiles = filesUnder(root).filter((file) => path.basename(file) === 'index.html');
assert.equal(htmlFiles.length, 36, `expected 36 public index pages, got ${htmlFiles.length}`);

for (const file of htmlFiles) {
  const html = fs.readFileSync(file, 'utf8');
  const relative = path.relative(root, file);
  assert.match(html, /<html\s+lang="[a-z]{2}"/, `${relative} is missing a valid language`);
  assert.match(html, /\/theme\.js\?v=theme-1/, `${relative} is missing the theme runtime`);
  assert.match(html, /\/analytics\.js\?v=analytics-8/, `${relative} is missing current shared analytics`);
  assert.match(html, /styles\.css\?v=growth-ui-22/, `${relative} points to an old stylesheet`);
  assert.doesNotMatch(html, /Tu elección|Yo elegiría|Compartir el reto|Compartir reto|radar/i, `${relative} contains retired product copy`);
  const structuredData = [...html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)];
  for (const match of structuredData) {
    assert.doesNotThrow(() => JSON.parse(match[1].trim()), `${relative} has invalid JSON-LD`);
  }
}

const rootHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
for (const language of ['es', 'en', 'de', 'fr', 'it', 'x-default']) {
  assert.match(rootHtml, new RegExp(`hreflang="${language}"`), `root is missing ${language} hreflang`);
}
for (const language of ['en', 'de', 'fr', 'it']) {
  const localized = fs.readFileSync(path.join(root, language, 'index.html'), 'utf8');
  assert.match(localized, new RegExp(`rel="canonical" href="https://regalazo\\.xyz/${language}/"`));
  assert.match(localized, /hreflang="x-default"/);
}

const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
for (const [slug, occasion] of [
  ['regalos-de-navidad', 'christmas'],
  ['regalos-de-reyes', 'reyes'],
  ['regalos-para-amigo-invisible', 'secret-santa']
]) {
  const canonical = 'https://regalazo.xyz/' + slug + '/';
  const page = fs.readFileSync(path.join(root, slug, 'index.html'), 'utf8');
  assert.ok(page.includes('rel="canonical" href="' + canonical + '"'));
  assert.ok(page.includes('href="/?occasion=' + occasion + '#selector"'));
  assert.ok(sitemap.includes('<loc>' + canonical + '</loc>'));
  assert.ok(rootHtml.includes('href="/' + slug + '/"'));
}
for (const url of ['/', '/en/', '/de/', '/fr/', '/it/', '/como-funciona/']) {
  assert.match(sitemap, new RegExp(`https://regalazo\\.xyz${url.replaceAll('/', '\\/')}`), `sitemap is missing ${url}`);
}
for (const url of ['/regalos-de-cumpleanos-para-hombre/', '/regalos-de-cumpleanos-para-mujer/', '/regalos-de-cumpleanos-para-adolescente/', '/regalos-de-cumpleanos-para-companero-de-trabajo/', '/regalos-de-cumpleanos-para-alguien-que-no-conoces-mucho/']) {
  assert.match(sitemap, new RegExp(`https://regalazo\\.xyz${url.replaceAll('/', '\\/')}`), `sitemap is missing ${url}`);
}

const netlify = fs.readFileSync(path.join(root, 'netlify.toml'), 'utf8');
assert.match(netlify, /Content-Security-Policy/);
assert.match(netlify, /from = "https:\/\/ideas-para-regalos-mvp\.netlify\.app\/\*"[\s\S]*to = "https:\/\/regalazo\.xyz\/:splat"[\s\S]*status = 301/);
assert.match(netlify, /from = "\/README\.md"[\s\S]*status = 404/);
assert.match(netlify, /from = "\/docs\/\*"[\s\S]*status = 404/);
assert.match(netlify, /from = "\/docs"[\s\S]*status = 404/);
assert.match(netlify, /from = "\/tests\/\*"[\s\S]*status = 404/);
assert.match(netlify, /from = "\/tests"[\s\S]*status = 404/);
assert.match(netlify, /from = "\/\.git\/\*"[\s\S]*status = 404/);
assert.match(netlify, /from = "\/index\.html"\n  to = "\/"\n  status = 301\n  force = true/);
assert.match(netlify, /from = "\/\*\/index\.html"\n  to = "\/:splat\/"\n  status = 301\n  force = true/);

const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
assert.equal(manifest.id, '/');
assert.equal(manifest.start_url, '/?source=pwa');
assert.ok(manifest.icons.some((icon) => icon.src === '/icon.svg'));
for (const image of ['icon.svg', 'og-image.svg']) {
  assert.match(fs.readFileSync(path.join(root, image), 'utf8'), /<svg\b/);
}

const serviceWorker = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
assert.match(serviceWorker, /regalazo-shell-growth-v20/);
assert.match(serviceWorker, /event\.request\.mode === 'navigate'/);
assert.match(serviceWorker, /fetch\(event\.request\)/);
assert.match(serviceWorker, /styles\.css\?v=growth-ui-22/);
assert.match(serviceWorker, /app\.js\?v=growth-engine-26/);
assert.match(rootHtml, /app\.js\?v=growth-engine-26/);
assert.doesNotMatch(rootHtml, /src="\/gift-types\.js/);
assert.match(serviceWorker, /analytics\.js\?v=analytics-8/);

const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
assert.match(app, /value: 'any', label: 'Cualquiera'/);
assert.match(app, /data-feedback="replace"/);
assert.doesNotMatch(app, /data-feedback="(?:owned|not-fit)"/);
assert.match(app, /params\.set\('ideas'/);
assert.match(app, /function affiliateTagFor/);
assert.match(app, /rel="sponsored nofollow noopener"/);
assert.match(app, /data-action="share-gift"/);
assert.match(app, /data-action="copy-gift-link"/);
assert.doesNotMatch(app, /data-action="download-share-card"/);
assert.match(app, /weekly_discovery_product_ready/);
assert.match(app, /gift_impression/);
assert.match(app, /gift-avoid-tip/);
assert.match(app, /quiz_step_viewed/);
assert.match(app, /quiz_abandoned/);
assert.match(app, /discoveryRotationDays: 7/);

console.log(`PASS: ${htmlFiles.length} HTML pages, JSON-LD, hreflang, sitemap, CSP, cache and retired-copy checks`);
