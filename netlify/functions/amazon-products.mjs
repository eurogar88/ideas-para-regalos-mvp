const MARKETPLACES = Object.freeze({
  ES: { domain: 'www.amazon.es', tokenRegion: 'EU', currency: 'EUR' },
  US: { domain: 'www.amazon.com', tokenRegion: 'NA', currency: 'USD' },
  GB: { domain: 'www.amazon.co.uk', tokenRegion: 'EU', currency: 'GBP' },
  DE: { domain: 'www.amazon.de', tokenRegion: 'EU', currency: 'EUR' },
  FR: { domain: 'www.amazon.fr', tokenRegion: 'EU', currency: 'EUR' },
  IT: { domain: 'www.amazon.it', tokenRegion: 'EU', currency: 'EUR' },
  CA: { domain: 'www.amazon.ca', tokenRegion: 'NA', currency: 'CAD' }
});

const TOKEN_ENDPOINTS = Object.freeze({
  NA: 'https://api.amazon.com/auth/o2/token',
  EU: 'https://api.amazon.co.uk/auth/o2/token',
  FE: 'https://api.amazon.co.jp/auth/o2/token'
});

const AMAZON_API_URL = 'https://creatorsapi.amazon/catalog/v1/searchItems';
const MAX_QUERIES = 10;
const ITEMS_PER_SEARCH = 10;
const MAX_SEARCH_PAGE = 10;
const MAX_FOLLOWUPS = 2;
const DISCOVERY_DEPARTMENTS = new Set([
  'All', 'Books', 'Electronics', 'Beauty', 'GroceryAndGourmetFood', 'HomeAndKitchen',
  'Luggage', 'MusicalInstruments', 'OfficeProducts', 'SportsAndOutdoors', 'ToysAndGames'
]);
const SEARCH_INTERVAL_MS = 1050;
const ACCESS_RETRY_MS = 3 * 60 * 1000;
const REQUEST_WINDOW_MS = 60 * 1000;
const REQUESTS_PER_WINDOW = 4;
const requestLog = new Map();
const tokenCache = new Map();
const accessPausedUntil = new Map();
let nextSearchAt = 0;

function envValue(name) {
  if (typeof Netlify !== 'undefined' && Netlify.env && typeof Netlify.env.get === 'function') {
    return Netlify.env.get(name) || '';
  }
  return '';
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff'
    }
  });
}

function tokenEndpointFor(version) {
  if (String(version).startsWith('3.1')) return TOKEN_ENDPOINTS.NA;
  if (String(version).startsWith('3.3')) return TOKEN_ENDPOINTS.FE;
  return TOKEN_ENDPOINTS.EU;
}

function partnerTagFor(country) {
  return envValue('AMAZON_PARTNER_TAG_' + country);
}

function normaliseCountry(value) {
  var country = String(value || 'ES').toUpperCase();
  return Object.prototype.hasOwnProperty.call(MARKETPLACES, country) ? country : 'ES';
}

function normaliseQueries(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, MAX_QUERIES).map(function (item) {
    if (!item || typeof item !== 'object') return null;
    var id = String(item.id || '').trim().slice(0, 120);
    var query = String(item.query || '').replace(/\s+/g, ' ').trim().slice(0, 180);
    var maxPrice = Number(item.maxPrice);
    var page = Number(item.page);
    var discovery = item.discovery === true;
    var department = DISCOVERY_DEPARTMENTS.has(item.department) ? item.department : 'All';
    if (item.child === true && department !== 'Books') department = 'ToysAndGames';
    if (!id || !query) return null;
    return {
      id: id,
      query: query,
      discovery: discovery,
      department: discovery ? department : 'All',
      newest: discovery && item.newest === true,
      page: Number.isInteger(page) && page > 0 ? Math.min(page, MAX_SEARCH_PAGE) : 1,
      maxPrice: Number.isFinite(maxPrice) && maxPrice > 0 ? Math.min(Math.round(maxPrice), 100000) : null
    };
  }).filter(Boolean);
}

function normaliseAsin(value) {
  const asin = typeof value === 'string' ? value.trim().toUpperCase() : '';
  return /^[A-Z0-9]{10}$/.test(asin) ? asin : '';
}

function giftTypeFrom(item) {
  const nodes = item.browseNodeInfo && item.browseNodeInfo.browseNodes;
  if (!Array.isArray(nodes)) return null;
  for (const node of nodes) {
    if (!node || node.isRoot !== false) continue;
    const id = String(node.id || '');
    const label = String(node.contextFreeName || node.displayName || '').trim();
    if (/^\d{1,20}$/.test(id) && label && label.length < 100) return { id, label };
  }
  return null;
}

function isAllowedAmazonUrl(value, domain, partnerTag) {
  try {
    var parsed = new URL(value);
    return parsed.protocol === 'https:' && (parsed.hostname === domain || parsed.hostname === domain.replace(/^www\./, '')) && parsed.searchParams.get('tag') === partnerTag;
  } catch (error) {
    return false;
  }
}

function safeAmazonImageUrl(value) {
  if (!value) return '';
  try {
    var parsed = new URL(String(value));
    var allowedHosts = ['m.media-amazon.com', 'images-na.ssl-images-amazon.com', 'images-eu.ssl-images-amazon.com', 'images-fe.ssl-images-amazon.com', 'images.amazon.com'];
    return parsed.protocol === 'https:' && allowedHosts.indexOf(parsed.hostname) !== -1 ? parsed.toString() : '';
  } catch (error) {
    return '';
  }
}

function firstValue(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return firstValue(value[0]);
  if (typeof value === 'object') {
    if (value.displayValue !== undefined) return firstValue(value.displayValue);
    if (value.displayAmount !== undefined) return firstValue(value.displayAmount);
    if (value.amount !== undefined) return firstValue(value.amount);
    if (value.url !== undefined) return firstValue(value.url);
  }
  return '';
}

function normaliseItem(item, lookup, marketplace, partnerTag) {
  var asin = normaliseAsin(item && item.asin);
  if (!asin || !isAllowedAmazonUrl(item.detailPageURL, marketplace.domain, partnerTag)) return null;
  var title = firstValue(item.itemInfo && item.itemInfo.title);
  var image = item.images && item.images.primary && (item.images.primary.large || item.images.primary.medium || item.images.primary.small);
  var listings = item.offersV2 && item.offersV2.listings;
  var money = Array.isArray(listings) && listings.map(function (listing) {
    var price = listing && listing.price;
    return price && (price.money || price);
  }).find(function (candidate) {
    if (!candidate || (candidate.currency && candidate.currency !== marketplace.currency)) return false;
    var amount = Number(candidate.amount);
    return Number.isFinite(amount) && amount > 0 && (!lookup.maxPrice || amount <= lookup.maxPrice);
  });
  if (!title || !money) return null;
  var priceAmount = Number(money.amount);
  var priceDisplay = firstValue(money.displayAmount);
  return {
    requestId: lookup.id,
    asin: asin,
    giftType: lookup.discovery ? giftTypeFrom(item) : undefined,
    title: title.slice(0, 240),
    detailPageURL: item.detailPageURL,
    imageUrl: image && image.url ? safeAmazonImageUrl(image.url) : '',
    imageWidth: image && Number.isFinite(Number(image.width)) ? Number(image.width) : null,
    imageHeight: image && Number.isFinite(Number(image.height)) ? Number(image.height) : null,
    price: priceAmount,
    priceDisplay: priceDisplay || (String(priceAmount) + ' ' + marketplace.currency),
    currency: money.currency || marketplace.currency,
    refreshedAt: new Date().toISOString()
  };
}

async function fetchToken(clientId, clientSecret, version, signal) {
  var endpoint = tokenEndpointFor(version);
  var cacheKey = clientId + '|' + endpoint;
  var cached = tokenCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now() + 60000) return cached.accessToken;
  var response = await fetch(endpoint, {
    method: 'POST',
    signal: signal,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      grant_type: 'client_credentials',
      client_id: clientId,
      client_secret: clientSecret,
      scope: 'creatorsapi::default'
    })
  });
  var payload = await response.json().catch(function () { return {}; });
  if (!response.ok || !payload.access_token) {
    var tokenErrorCode = apiErrorCode(payload, 'token_unavailable');
    var tokenError = new Error(tokenErrorCode);
    tokenError.status = response.status;
    tokenError.code = tokenErrorCode;
    throw tokenError;
  }
  tokenCache.set(cacheKey, {
    accessToken: payload.access_token,
    expiresAt: Date.now() + Math.max(300, Number(payload.expires_in || 3600) - 120) * 1000
  });
  return payload.access_token;
}

function apiErrorCode(payload, fallback) {
  var errors = payload && Array.isArray(payload.errors) ? payload.errors : [];
  var first = errors[0] || {};
  return String(first.code || first.reason || fallback || 'amazon_api_error').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60) || 'amazon_api_error';
}

async function waitForSearchSlot(signal) {
  signal.throwIfAborted();
  var now = Date.now();
  var delay = Math.max(0, nextSearchAt - now);
  if (delay > 2 * SEARCH_INTERVAL_MS) {
    var busy = new Error('amazon_search_busy');
    busy.status = 429;
    throw busy;
  }
  nextSearchAt = now + delay + SEARCH_INTERVAL_MS;
  if (delay) await new Promise(function (resolve) { setTimeout(resolve, delay); });
  signal.throwIfAborted();
}

function followingPage(page, rawCount, totalCount) {
  if (!rawCount || page >= MAX_SEARCH_PAGE) return 1;
  var total = Number(totalCount);
  if (Number.isFinite(total) && total > 0) return total > page * ITEMS_PER_SEARCH ? page + 1 : 1;
  return rawCount >= ITEMS_PER_SEARCH ? page + 1 : 1;
}

async function searchItems(token, lookup, country, partnerTag, page, signal) {
  var marketplace = MARKETPLACES[country];
  var payload = {
    keywords: lookup.query,
    searchIndex: lookup.department,
    partnerTag: partnerTag,
    marketplace: marketplace.domain,
    itemCount: ITEMS_PER_SEARCH,
    itemPage: page,
    condition: 'New',
    availability: 'Available',
    sortBy: lookup.newest ? 'NewestArrivals' : 'Relevance',
    resources: [
      'images.primary.medium',
      'itemInfo.title',
      'offersV2.listings.price',
      'offersV2.listings.availability'
    ]
  };
  if (lookup.discovery) payload.resources.push('browseNodeInfo.browseNodes');
  if (lookup.maxPrice) payload.maxPrice = lookup.maxPrice * 100;
  await waitForSearchSlot(signal);
  var response = await fetch(AMAZON_API_URL, {
    method: 'POST',
    signal: signal,
    headers: {
      authorization: 'Bearer ' + token,
      'content-type': 'application/json',
      'x-marketplace': marketplace.domain
    },
    body: JSON.stringify(payload)
  });
  var result = await response.json().catch(function () { return {}; });
  if (!response.ok) {
    var apiFailureCode = apiErrorCode(result, 'amazon_api_error_' + response.status);
    var apiFailure = new Error(apiFailureCode);
    apiFailure.status = response.status;
    apiFailure.code = apiFailureCode;
    throw apiFailure;
  }
  var searchResult = result.searchResult || {};
  var items = Array.isArray(searchResult.items) ? searchResult.items : [];
  return {
    nextPage: followingPage(page, items.length, searchResult.totalResultCount),
    products: items.map(function (item) { return normaliseItem(item, lookup, marketplace, partnerTag); }).filter(Boolean)
  };
}

function allowRequest(ip) {
  var now = Date.now();
  var history = requestLog.get(ip) || [];
  var recent = history.filter(function (timestamp) { return now - timestamp < REQUEST_WINDOW_MS; });
  if (recent.length >= REQUESTS_PER_WINDOW) {
    requestLog.set(ip, recent);
    return false;
  }
  recent.push(now);
  requestLog.set(ip, recent);
  if (requestLog.size > 1000) {
    requestLog.forEach(function (timestamps, key) {
      if (!timestamps.some(function (timestamp) { return now - timestamp < REQUEST_WINDOW_MS; })) requestLog.delete(key);
    });
  }
  return true;
}

function accessDenied(error) {
  return error && (error.status === 401 || error.status === 403 || error.code === 'AssociateNotEligible' || error.code === 'AccessDeniedException');
}

function unavailable(error, status) {
  return json({ ok: false, error: error, fallback: 'search', products: [] }, status);
}

export default async function handler(request, context) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204 });
  if (request.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, 405);
  if (!allowRequest((context && context.ip) || 'anonymous')) return unavailable('rate_limited', 429);

  var clientId = envValue('AMAZON_CREATORS_CLIENT_ID');
  var clientSecret = envValue('AMAZON_CREATORS_CLIENT_SECRET');
  var version = envValue('AMAZON_CREATORS_VERSION') || '3.2';
  if (!clientId || !clientSecret) return unavailable('amazon_not_configured', 503);

  var body = await request.json().catch(function () { return null; });
  var country = normaliseCountry(body && body.country);
  var partnerTag = partnerTagFor(country);
  var queries = normaliseQueries(body && body.queries);
  if (!partnerTag) return unavailable('marketplace_not_configured', 503);
  if (!queries.length) return json({ ok: false, error: 'invalid_queries' }, 400);
  if ((accessPausedUntil.get(country) || 0) > Date.now()) return unavailable('amazon_api_ineligible', 503);

  var exclusions = Array.isArray(body.excludeAsins) ? body.excludeAsins : [];
  var seen = new Set(exclusions.slice(-120).map(normaliseAsin).filter(Boolean));
  var typeExclusions = Array.isArray(body.excludeGiftTypes) ? body.excludeGiftTypes : [];
  var seenTypes = new Set(typeExclusions.slice(-80).filter(function (id) { return typeof id === 'string' && /^\d{1,20}$/.test(id); }));
  var isUnseen = function (item) { return !seen.has(item.asin) && (!item.giftType || !seenTypes.has(item.giftType.id)); };
  var products = [];
  var pages = [];
  var failures = 0;
  var followups = MAX_FOLLOWUPS;
  var signal = AbortSignal.any([request.signal, AbortSignal.timeout(14000)]);
  try {
    var token = await fetchToken(clientId, clientSecret, version, signal);
    for (var lookup of queries) {
      if (signal.aborted) break;
      try {
        var matches = await searchItems(token, lookup, country, partnerTag, lookup.page, signal);
        var product = matches.products.find(isUnseen);
        if (!product && matches.nextPage !== lookup.page && followups > 0) {
          followups -= 1;
          matches = await searchItems(token, lookup, country, partnerTag, matches.nextPage, signal);
          product = matches.products.find(isUnseen);
        }
        pages.push({ requestId: lookup.id, nextPage: matches.nextPage });
        if (product) {
          seen.add(product.asin);
          if (product.giftType) seenTypes.add(product.giftType.id);
          products.push(product);
        }
      } catch (error) {
        failures += 1;
        if (accessDenied(error) || (error && error.status === 429) || signal.aborted) throw error;
      }
    }
  } catch (error) {
    if (accessDenied(error)) {
      accessPausedUntil.set(country, Date.now() + ACCESS_RETRY_MS);
      tokenCache.delete(clientId + '|' + tokenEndpointFor(version));
      if (!pages.length) return unavailable('amazon_api_ineligible', 503);
    } else if (!pages.length && error && error.status === 429) {
      return unavailable('amazon_rate_limited', 429);
    }
  }
  if (!pages.length) return unavailable('amazon_api_unavailable', 502);
  return json({
    ok: true,
    source: 'amazon-creators-api',
    country: country,
    products: products,
    pages: pages,
    failedQueries: failures,
    fallback: products.length < queries.length ? 'search' : undefined,
    refreshedAt: new Date().toISOString()
  });
}

export const config = {
  path: '/api/amazon-products',
  method: ['POST', 'OPTIONS']
};
