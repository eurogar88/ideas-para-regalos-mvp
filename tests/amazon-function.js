'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

async function main() {
  const originalFetch = globalThis.fetch;
  const originalNetlify = globalThis.Netlify;
  const calls = [];
  let canSearch = true;
  let search = () => ({ items: [item('B000UNIT01', 19.99)] });

  function item(asin, price, tag = 'unit-21') {
    return {
      asin,
      detailPageURL: 'https://www.amazon.es/dp/' + asin + '?tag=' + tag,
      images: { primary: { medium: { url: 'https://m.media-amazon.com/images/I/unit.jpg', width: 600, height: 600 } } },
      itemInfo: { title: { displayValue: 'Producto unitario de prueba' } },
      offersV2: { listings: [{ price: { money: { amount: price, currency: 'EUR', displayAmount: price === 19.99 ? '19,99 €' : price + ' €' } } }] }
    };
  }
  const env = {
    AMAZON_CREATORS_CLIENT_ID: 'unit-client',
    AMAZON_CREATORS_CLIENT_SECRET: 'unit-secret',
    AMAZON_CREATORS_VERSION: '3.2',
    AMAZON_PARTNER_TAG_ES: 'unit-21'
  };

  globalThis.Netlify = { env: { get(name) { return env[name] || ''; } } };
  globalThis.fetch = async function (url, options) {
    calls.push({ url: String(url), options });
    if (String(url).includes('/auth/o2/token')) {
      return new Response(JSON.stringify({ access_token: 'unit-token', expires_in: 3600 }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (!canSearch) {
      return Response.json({ errors: [{ code: 'AssociateNotEligible' }] }, { status: 403 });
    }
    return Response.json({ searchResult: search(JSON.parse(options.body)) });
  };

  try {
    const module = await import(pathToFileURL(path.join(__dirname, '..', 'netlify', 'functions', 'amazon-products.mjs')).href);
    const getResponse = await module.default(new Request('https://regalazo.xyz/api/amazon-products', { method: 'GET' }), { ip: 'unit-get' });
    assert.equal(getResponse.status, 405);

    const response = await module.default(new Request('https://regalazo.xyz/api/amazon-products', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ country: 'ES', queries: [{ id: 'gift-1', query: 'cafetera portátil regalo', maxPrice: 40 }] })
    }), { ip: 'unit-products' });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.products.length, 1);
    assert.equal(body.products[0].asin, 'B000UNIT01');
    assert.equal(body.products[0].detailPageURL, 'https://www.amazon.es/dp/B000UNIT01?tag=unit-21');
    assert.equal(body.products[0].imageUrl, 'https://m.media-amazon.com/images/I/unit.jpg');
    assert.equal(body.products[0].priceDisplay, '19,99 €');
    assert.equal(calls.length, 2, 'expected one token call and one product call');
    assert.match(calls[0].url, /api\.amazon\.co\.uk\/auth\/o2\/token$/);
    assert.match(calls[1].url, /creatorsapi\.amazon\/catalog\/v1\/searchItems$/);
    const requestPayload = JSON.parse(calls[1].options.body);
    assert.equal(requestPayload.partnerTag, 'unit-21');
    assert.equal(requestPayload.marketplace, 'www.amazon.es');
    assert.equal(requestPayload.maxPrice, 4000);

    search = function ({ keywords, itemPage }) {
      if (keywords === 'cafetera portátil') {
        return { totalResultCount: 19, items: [item('B000UNIT01', 9), item('B000OVER01', 15.01), item('B000LINK01', 7, 'wrong-tag'), item('B000NEXT01', 14)] };
      }
      if (itemPage === 1) return { totalResultCount: 20, items: [item('B000NEXT01', 13)] };
      return { totalResultCount: 20, items: [item('B000NEXT02', 12)] };
    };
    const rotated = await module.default(new Request('https://regalazo.xyz/api/amazon-products', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        country: 'ES',
        excludeAsins: ['b000unit01'],
        queries: [
          { id: 'gift-1', query: 'cafetera portátil', maxPrice: 15 },
          { id: 'gift-2', query: 'taza térmica', maxPrice: 15 }
        ]
      })
    }), { ip: 'unit-rotation' });
    assert.equal(rotated.status, 200);
    const rotation = await rotated.json();
    assert.deepEqual(rotation.products.map((product) => product.asin), ['B000NEXT01', 'B000NEXT02']);
    assert.deepEqual(rotation.pages, [{ requestId: 'gift-1', nextPage: 2 }, { requestId: 'gift-2', nextPage: 1 }]);
    assert.deepEqual(calls.slice(2).map((call) => JSON.parse(call.options.body).itemPage), [1, 1, 2]);
    assert.ok(calls.slice(2).every((call) => JSON.parse(call.options.body).itemCount === 10));

    const withType = (asin, id, label) => ({
      ...item(asin, 10),
      browseNodeInfo: { browseNodes: [{ id: '1', displayName: 'Raíz', isRoot: true }, { id, contextFreeName: label, isRoot: false }] }
    });
    search = () => ({ items: [
      withType('B000TYPE01', '900020', 'Tipo ya mostrado'),
      withType('B000TYPE02', '900021', 'Prismas de observación'),
      withType('B000TYPE03', '900021', 'Prismas de observación'),
      withType('B000TYPE04', '900030', 'Dominós ilustrados')
    ] });
    const startDiscovery = calls.length;
    const discovered = await module.default(new Request('https://regalazo.xyz/api/amazon-products', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        country: 'ES',
        excludeGiftTypes: ['900020'],
        queries: [
          { id: 'profile-tech-original', query: 'regalo tecnología original', maxPrice: 40, discovery: true, department: 'All', newest: true },
          { id: 'profile-gaming-kit', query: 'regalo juegos infantil', maxPrice: 15, discovery: true, department: 'Electronics', child: true }
        ]
      })
    }), { ip: 'unit-discovery' });
    assert.equal(discovered.status, 200);
    const discoveries = (await discovered.json()).products;
    assert.deepEqual(discoveries.map(product => [product.asin, product.giftType]), [
      ['B000TYPE02', { id: '900021', label: 'Prismas de observación' }],
      ['B000TYPE04', { id: '900030', label: 'Dominós ilustrados' }]
    ]);
    const [adultSearch, childSearch] = calls.slice(startDiscovery).map(call => JSON.parse(call.options.body));
    assert.equal(adultSearch.searchIndex, 'All');
    assert.equal(adultSearch.sortBy, 'NewestArrivals');
    assert.ok(adultSearch.resources.includes('browseNodeInfo.browseNodes'));
    assert.equal(childSearch.searchIndex, 'ToysAndGames');
    assert.equal(childSearch.maxPrice, 1500);

    search = () => ({ items: [item('B000UNIT01', 5)], totalResultCount: 1 });
    const exhausted = await module.default(new Request('https://regalazo.xyz/api/amazon-products', {
      method: 'POST',
      body: JSON.stringify({ country: 'ES', queries: [{ id: 'gift-1', query: 'un detalle', maxPrice: 10 }], excludeAsins: ['B000UNIT01'] })
    }), { ip: 'unit-exhaustion' });
    assert.equal(exhausted.status, 200);
    const empty = await exhausted.json();
    assert.deepEqual(empty.products, []);
    assert.equal(empty.fallback, 'search');

    canSearch = false;
    const countBeforeDenial = calls.length;
    const unavailable = await module.default(new Request('https://regalazo.xyz/api/amazon-products', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        country: 'ES',
        queries: [
          { id: 'gift-1', query: 'cafetera portátil', maxPrice: 40 },
          { id: 'gift-2', query: 'taza térmica', maxPrice: 40 }
        ]
      })
    }), { ip: 'unit-ineligible' });
    assert.equal(unavailable.status, 503);
    assert.deepEqual(await unavailable.json(), { ok: false, error: 'amazon_api_ineligible', fallback: 'search', products: [] });
    assert.equal(calls.length, countBeforeDenial + 1, 'an access denial should stop subsequent product lookups');

    const retryLookup = () => module.default(new Request('https://regalazo.xyz/api/amazon-products', {
      method: 'POST',
      body: JSON.stringify({ country: 'ES', queries: [{ id: 'gift-1', query: 'un detalle', maxPrice: 10 }] })
    }), { ip: 'unit-recover' });
    assert.equal((await retryLookup()).status, 503);
    assert.equal(calls.length, countBeforeDenial + 1, 'the temporary denial backoff avoids repeated Amazon calls');
    const now = Date.now;
    try {
      Date.now = () => now() + 181000;
      canSearch = true;
      assert.equal((await retryLookup()).status, 200, 'the gateway retries after the backoff');
    } finally {
      Date.now = now;
    }

    console.log('PASS: catalog paging, distinct ASINs and new gift types, age, price cap, affiliate URLs and denial recovery');
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.Netlify = originalNetlify;
  }
}

main().catch(function (error) {
  console.error(error);
  process.exitCode = 1;
});
