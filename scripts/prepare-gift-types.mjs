// Generates the local search taxonomy from publicly licensed category names.
import { writeFile } from 'node:fs/promises';
import { gunzipSync, gzipSync } from 'node:zlib';

const version = '2026-08';
const release = 'https://github.com/Shopify/product-taxonomy/releases/download/v' + version + '/';
const languages = ['es', 'en', 'de', 'fr', 'it'];
const branches = {
  creative: /^(?:ae-2-(?:1|4|6)|co-1-[2367]|tg-5-(?:2|7|9))(?:-|$)/,
  music: /^(?:ae-2-[78]|el-2-[123]|me-3|tg-5-13)(?:-|$)/,
  tech: /^(?:co-(?:1|2|3)|el-(?:2|6|7-(?:1|6|7|8|14|15)|17-[12]|18))(?:-|$)/,
  gaming: /^(?:tg|el-18)(?:-|$)/,
  books: /^(?:me-1|os-1|hg-3-12)(?:-|$)/,
  sport: /^(?:sg|tg-5-23)(?:-|$)/,
  travel: /^lb(?:-|$)/,
  home: /^hg(?:-|$)/,
  food: /^(?:fb|hg-11)(?:-|$)/,
  beauty: /^hb(?:-|$)/
};
const excluded = /\b(?:replacement parts?|repair kits?|spare parts?|components|industrial|surveillance|detectors?|ammunition|guns?|firearms?|rifles?|riflescopes?|weapons?|crossbows?|knives|hunting|tobacco|vaping|cannabis|alcoholic|beer|wine|spirits|medical|medicine|supplements?|diagnostic|clinical|sexual|erotic|adult toys|gambling|casino|poker|blackjack|roulette|slot machines?|model rockets?|motorized)\b/i;
const homePaths = / > (?:Decor|Kitchen & Dining|Lighting|Plants|Gardening|Household Supplies > Household Storage & Organization)(?: > |$)/;
const foodPaths = / > (?:Coffee|Hot Chocolate|Tea & Infusions|Candy & Chocolate|Candied & Chocolate Covered Fruit|Food Gift Baskets|Snack Foods|Nuts & Seeds|Seasonings & Spices|Bakeware|Kitchen Tools & Utensils|Kitchen Utensils)(?: > |$)/;
const beautyPaths = / > (?:Bath & Body|Bath & Shower|Hair Care|Cosmetics|Perfume & Cologne|Fragrances|Skin Care|Nail Care)(?: > |$)/;
const smallTypes = /\b(?:cards?|stickers?|stencils?|albums?|e-books?|books?|bookmarks?|bookends?|journals?|pens?|pencils?|crayons?|brushes|paints?|markers?|covers?|cases?|holders?|stands?|straps?|clips?|strings?|picks?|coasters?|towels?|organizers?|pouches|trays?|puzzles?|dice|figurines|yo-yos?|puppets?|bubbles|tins|tea|chocolate|coffee|socks|molds|soap|balm|bath bombs?|cookie cutters?|travel bottles?|luggage tags?)\b/i;
const largeTypes = /\b(?:tents?|treadmills?|furniture|large appliances|computers?|telescopes?|binoculars?|cameras?|exercise machines?|pianos?|surfboards?|bicycles?|suitcases?|ovens?|sewing machines?|drones?)\b/i;
const childTypes = /^Toys & Games > (?:Toys|Puzzles|Games) > /;
const socialTypes = /\b(?:games?|puzzles?|baking|cooking|craft kits?|dining|chocolate|tea|party)\b/i;
const genericTypes = /^(?:Accessories|Parts|Other|Miscellaneous|Uncategorized)$/i;
const technicalTypes = /\b(?:replacement|spare|repair|wiring|linings?|liners?|sensors?|developing|developer|safety pins)\b/i;

async function download(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error('HTTP ' + response.status + ' for ' + url);
  return Buffer.from(await response.arrayBuffer());
}

function readCategoryPaths(body) {
  return new Map(body.split(/\r?\n/).flatMap(line => {
    const row = line.match(/^gid:\/\/shopify\/TaxonomyCategory\/([a-z0-9-]+)\s*:\s*(.+)$/);
    return row ? [[row[1], row[2].split(' > ')]] : [];
  }));
}

function interestsFor(id, path) {
  return Object.entries(branches).filter(([interest, branch]) => {
    if (!branch.test(id)) return false;
    if (interest === 'home') return homePaths.test(path);
    if (interest === 'food') return foodPaths.test(path);
    if (interest === 'beauty') return beautyPaths.test(path);
    return true;
  }).map(([interest]) => interest);
}

const files = await Promise.all(languages.map(async language => {
  const compressed = await download(release + 'categories.' + language + '.txt.gz');
  return readCategoryPaths(gunzipSync(compressed).toString('utf8'));
}));
const english = files[languages.indexOf('en')];
if (english.size < 1000 || files.some(file => file.size < 1000)) throw new Error('Incomplete taxonomy release');
const candidates = [];
for (const [id, pieces] of english) {
  if (pieces.length < (id.startsWith('lb-') ? 2 : 3) || pieces.length > 6) continue;
  const name = pieces.at(-1);
  const path = pieces.join(' > ');
  if (excluded.test(pieces.slice(1).join(' > ')) || genericTypes.test(name) || technicalTypes.test(name)) continue;
  const interests = interestsFor(id, path);
  if (!interests.length) continue;
  const names = files.map(file => file.get(id)?.at(-1) || name);
  const forChildren = childTypes.test(path) || (interests.includes('books') && /^Media > Books/.test(path));
  const bulky = largeTypes.test(name) && !/\b(?:cases?|covers?|holders?|straps?|clips?)\b/i.test(name);
  const compact = !bulky && (smallTypes.test(name) || (id.startsWith('fb-') && !/Baskets/.test(name)));
  candidates.push({ id, interests, names, forChildren, compact, bulky, social: socialTypes.test(name), depth: pieces.length });
}
// Spread the budget for each interest across its category families.
const chosen = new Map();
for (const interest of Object.keys(branches)) {
  const families = new Map();
  for (const type of candidates.filter(type => type.interests.includes(interest))) {
    const family = type.id.split('-').slice(0, 3).join('-');
    if (!families.has(family)) families.set(family, []);
    families.get(family).push(type);
  }
  const queues = Array.from(families.values());
  queues.forEach(queue => queue.sort((a, b) => Number(b.compact) - Number(a.compact) || a.depth - b.depth || a.id.localeCompare(b.id)));
  let count = 0;
  for (let rank = 0; count < 150 && queues.some(queue => queue[rank]); rank += 1) {
    for (const queue of queues) {
      if (!queue[rank] || count >= 150) continue;
      const { depth, ...type } = queue[rank];
      chosen.set(type.id, type);
      count += 1;
    }
  }
}
const types = Array.from(chosen.values());
const license = (await download('https://raw.githubusercontent.com/Shopify/product-taxonomy/v' + version + '/LICENSE')).toString('utf8').trim();
if (!license.startsWith('Copyright (c) Shopify') || license.includes('*/')) throw new Error('Unexpected taxonomy license');
const header = '// Generated by scripts/prepare-gift-types.mjs from Shopify Standard Product Taxonomy ' + version + '.\n' +
  '/*\n' + license + '\n*/\n';
const output = header + 'window.RegalazoGiftTypes = {\n  languages: ' + JSON.stringify(languages) +
  ',\n  types: [\n' + types.map(type => '    ' + JSON.stringify(type)).join(',\n') + '\n  ]\n};\n';
if (types.length < 391 || gzipSync(output).length > 120000) throw new Error('Taxonomy outside expected size: ' + types.length);
await writeFile(new URL('../gift-types.js', import.meta.url), output);
const counts = Object.fromEntries(Object.keys(branches).map(interest => [
  interest, types.filter(type => type.interests.includes(interest)).length
]));
console.log(JSON.stringify({ types: types.length, kilobytesGzip: Math.round(gzipSync(output).length / 1024), counts }));
