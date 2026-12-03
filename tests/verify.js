'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const catalogSource = fs.readFileSync(path.join(root, 'catalog.js'), 'utf8');
const giftTypesSource = fs.readFileSync(path.join(root, 'gift-types.js'), 'utf8');
const amazonFunctionSource = fs.readFileSync(path.join(root, 'netlify', 'functions', 'amazon-products.mjs'), 'utf8');
const languageStart = source.indexOf('var LANGUAGE_COPY =');
const analyticsStart = source.indexOf('var ANALYTICS_CONFIG =');
const getQuestionStart = source.indexOf('function getQuestion(id)');
const applyLanguageStart = source.indexOf('function applyLanguage()');
const engineStart = source.indexOf('function budgetFor(value)');
const buildReasonStart = source.indexOf('function buildReason(gift, answers)');
const shareStart = source.indexOf('function buildShareUrl()');
const shareEnd = source.indexOf('function recommendationById(giftId)', shareStart);
const shareReadStart = source.indexOf('function isValidSharedValue(questionId, value)', shareEnd);
const replacementStart = source.indexOf('function findReplacementGift(giftId)');
const replacementEnd = source.indexOf('function showToast(message)', replacementStart);

assert.ok(languageStart > 0 && analyticsStart > languageStart && getQuestionStart > analyticsStart);
assert.ok(applyLanguageStart > getQuestionStart && engineStart > applyLanguageStart);
assert.ok(buildReasonStart > engineStart && shareStart > buildReasonStart && shareEnd > shareStart);
assert.ok(shareReadStart > shareEnd && replacementStart > shareReadStart && replacementEnd > replacementStart);

function makeStorage() {
  const values = new Map();
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
    clear() { values.clear(); }
  };
}

const storage = makeStorage();
const context = {
  console,
  URL,
  URLSearchParams,
  Math,
  Number,
  Date,
  Object,
  Array,
  String,
  Boolean,
  JSON,
  RegExp,
  localStorage: storage,
  navigator: { languages: ['es-ES'], language: 'es-ES' },
  document: { documentElement: { lang: 'es' } },
  window: {
    location: { origin: 'https://regalazo.xyz', pathname: '/', search: '' },
    RegalazoAnalytics: {},
    RegalazoAnalyticsCore: null
  }
};
context.globalThis = context;

const setup = [
  source.slice(0, languageStart),
  source.slice(languageStart, analyticsStart),
  'var LANGUAGE_STORAGE_KEY = "regalazo-language-v1";\n' +
    'var state = { step: 0, variant: 0, lastRecommendationIds: [], dismissedBaseIds: [], language: "es", recommendationMode: "fit", analyticsStarted: false, answers: { interests: [] } };\n' +
    'var currentRecommendations = [];\nvar sharedRecommendations = null;\n',
  source.slice(source.indexOf('function escapeHtml(value)'), getQuestionStart),
  source.slice(getQuestionStart, applyLanguageStart),
  source.slice(engineStart, buildReasonStart),
  source.slice(shareStart, shareEnd),
  source.slice(shareReadStart, replacementStart),
  source.slice(replacementStart, replacementEnd),
  'globalThis.__api = { GIFT_CATALOG, GIFT_RECIPES, state, currentRecommendations, rankGifts, rememberRecommendations, eligibleCatalogFor, giftClusterKey, buildShareUrl, buildAmazonUrl, readSharedAnswers, readSharedRecommendations, readSharedVariant, baseIdForRecommendationId, isGiftAgeCompatible, isGiftContextCompatible, findReplacementGift, compositionCount, budgetFor, seasonalShortcutOccasions, readOccasionShortcut, recommendationBatch };'
].join('\n');

vm.runInNewContext(catalogSource, context, { filename: 'catalog.js' });
vm.runInNewContext(giftTypesSource, context, { filename: 'gift-types.js' });
vm.runInNewContext(setup, context, { filename: 'app.js' });
const api = context.__api;

assert.ok(api.GIFT_CATALOG.length >= 360, `expected at least 360 base ideas, got ${api.GIFT_CATALOG.length}`);
assert.ok(api.GIFT_RECIPES.length >= 19, `expected at least 19 editorial angles, got ${api.GIFT_RECIPES.length}`);
assert.ok(api.compositionCount() >= 5000, `expected at least 5000 compatible compositions, got ${api.compositionCount()}`);
assert.ok(new Set(api.GIFT_CATALOG.map((gift) => gift.id)).size >= 360, 'catalog ids must be unique');
assert.ok(new Set(api.GIFT_CATALOG.map((gift) => gift.amazonQuery)).size >= 300, 'catalog needs at least 300 distinct product searches');
assert.match(source, /Ver similares/, 'result cards need a similar-products search fallback');
assert.match(source, /primaryLinkType = exactProduct \? 'product' : 'search'/, 'product and fallback search links must have distinct attribution');
assert.match(source, /data-gift-link-type="similar"/, 'result cards need similar-search attribution');
assert.match(amazonFunctionSource, /AMAZON_CREATORS_CLIENT_SECRET/, 'Amazon secret must stay server-side');
assert.match(amazonFunctionSource, /offersV2\.listings\.price/, 'Amazon function must request live offer prices');
assert.match(amazonFunctionSource, /safeAmazonImageUrl/, 'Amazon image URLs must be allowlisted');
assert.match(api.buildAmazonUrl({ amazonQuery: 'test product' }, { budget: '20to40', country: 'ES' }), /tag=lamamihacker-21/);
assert.doesNotMatch(api.buildAmazonUrl({ amazonQuery: 'test product' }, { budget: '20to40', country: 'US' }), /tag=/, 'unverified marketplaces must not reuse the Spanish tag');

function answers(overrides = {}) {
  return Object.assign({
    relation: 'friend',
    gender: 'any',
    age: 'adult',
    occasion: 'birthday',
    budget: '20to40',
    interests: ['any'],
    style: 'any',
    country: 'ES'
  }, overrides);
}

function resetProfile() {
  storage.clear();
  api.state.lastRecommendationIds = [];
  api.state.lastRecommendationQueries = [];
  api.state.dismissedBaseIds = [];
  api.state.recommendationMode = 'fit';
  api.state.holidayRefresh = false;
  api.state.discoveryRefresh = false;
}

function baseIds(gifts) {
  return gifts.map((gift) => api.baseIdForRecommendationId(gift.id));
}

for (const budget of ['under20', '20to40', '40to75', '75to150', 'over150']) {
  resetProfile();
  const result = api.rankGifts(answers({ budget }), 101);
  assert.equal(result.length, 10, `budget ${budget} should return 10 ideas`);
  assert.equal(new Set(baseIds(result)).size, 10, `budget ${budget} contains duplicate base ideas`);
  assert.ok(new Set(result.map((gift) => api.giftClusterKey(gift))).size >= 8, `budget ${budget} contains too many equivalent ideas`);
}

for (const age of ['child', 'teen', 'young-adult', 'adult', 'midlife', '50plus', 'unknown']) {
  resetProfile();
  const result = api.rankGifts(answers({ age, relation: age === 'child' ? 'child' : 'friend' }), 202);
  assert.equal(result.length, 10, `age ${age} should return 10 ideas`);
  if (age !== 'unknown') {
    assert.ok(result.every((gift) => api.isGiftAgeCompatible(gift, { age })), `age ${age} leaked an incompatible idea`);
  }
}

const profile = answers({ relation: 'partner', age: 'adult', interests: ['food', 'travel'], style: 'original', budget: '75to150' });
resetProfile();
const seenAcrossRefreshes = new Set();
for (let round = 0; round < 12; round += 1) {
  const result = api.rankGifts(profile, 300 + round);
  assert.equal(result.length, 10, `refresh ${round} should return 10 ideas`);
  const ids = baseIds(result);
  assert.equal(new Set(ids).size, 10, `refresh ${round} contains duplicate base ideas`);
  assert.ok(new Set(result.map((gift) => api.giftClusterKey(gift))).size >= 8, `refresh ${round} contains too many equivalent ideas`);
  ids.forEach((id) => seenAcrossRefreshes.add(id));
  api.state.lastRecommendationIds = result.map((gift) => gift.id);
  api.rememberRecommendations(profile, result);
}
assert.ok(seenAcrossRefreshes.size >= 70, `refreshes produced too little variety: ${seenAcrossRefreshes.size}`);

resetProfile();
const compositionProfile = answers({ relation: 'friend', age: 'adult', interests: ['food'], style: 'any', budget: '20to40' });
const compositions = new Set();
for (let round = 0; round < 42; round += 1) {
  const result = api.rankGifts(compositionProfile, 500 + round);
  result.forEach((gift) => compositions.add(gift.id));
  api.state.lastRecommendationIds = result.map((gift) => gift.id);
  api.rememberRecommendations(compositionProfile, result);
}
assert.ok(compositions.size >= 360, `42 rounds should expose at least 360 compositions: ${compositions.size}`);

resetProfile();
const shareAnswers = answers({ relation: 'partner', gender: 'any', age: 'adult', interests: ['food', 'travel'], style: 'original', budget: '75to150' });
api.state.answers = shareAnswers;
api.state.variant = 987654;
const original = api.rankGifts(shareAnswers, api.state.variant);
api.currentRecommendations.splice(0, api.currentRecommendations.length, ...original);
const shareUrl = api.buildShareUrl();
context.window.location.search = new URL(shareUrl).search;
const parsedAnswers = api.readSharedAnswers();
assert.ok(parsedAnswers, 'older shared URLs should restore the saved profile');
for (const key of ['relation', 'gender', 'age', 'occasion', 'budget', 'style', 'country']) {
  assert.equal(parsedAnswers[key], shareAnswers[key], `shared answer ${key} did not round-trip`);
}
assert.deepEqual(Array.from(parsedAnswers.interests), shareAnswers.interests, 'shared interests did not round-trip');
const shared = api.readSharedRecommendations(parsedAnswers, api.readSharedVariant());
assert.ok(shared && shared.length === 10, 'shared URL did not reconstruct ten ideas');
assert.deepEqual(shared.map((gift) => gift.id), original.map((gift) => gift.id), 'shared URL changed the recommendation list');

context.window.location.search = '?r=1&relation=partner&gender=any&age=child&occasion=birthday&budget=20to40&style=any&country=ES&interests=any&ideas=' + encodeURIComponent(original.map((gift) => gift.id).join(','));
assert.equal(api.readSharedAnswers(), null, 'invalid partner/child shared profile was accepted');

resetProfile();
api.state.answers = answers({ relation: 'friend', age: 'adult', interests: ['food'], style: 'any', budget: '20to40' });
const replacementOriginal = api.rankGifts(api.state.answers, 987);
api.currentRecommendations.splice(0, api.currentRecommendations.length, ...replacementOriginal);
api.state.lastRecommendationIds = replacementOriginal.map((gift) => gift.id);
api.state.dismissedBaseIds = [api.baseIdForRecommendationId(replacementOriginal[0].id)];
const replacement = api.findReplacementGift(replacementOriginal[0].id);
assert.ok(replacement, 'a dismissed idea should have an individual replacement');
assert.ok(!replacementOriginal.some((gift) => api.baseIdForRecommendationId(gift.id) === api.baseIdForRecommendationId(replacement.id)), 'replacement should not duplicate a visible card');

assert.deepEqual(Array.from(api.seasonalShortcutOccasions(new Date(2028, 11, 3))), ['christmas', 'reyes', 'secret-santa']);
assert.deepEqual(Array.from(api.seasonalShortcutOccasions(new Date(2029, 0, 6))), ['reyes']);
assert.equal(api.seasonalShortcutOccasions(new Date(2029, 0, 7)).length, 0);
assert.equal(api.readOccasionShortcut('?occasion=reyes'), 'reyes');
assert.equal(api.readOccasionShortcut('?occasion=some-other-value'), '');
assert.equal(api.rankGifts(answers(), 44).some((gift) => gift.seasonalOnly), false);

for (const holiday of [
  answers({ occasion: 'christmas', relation: 'parent', age: '50plus', budget: 'under20' }),
  answers({ occasion: 'reyes', relation: 'child', age: 'child', budget: 'upto10', interests: ['gaming'] }),
  answers({ occasion: 'secret-santa', relation: 'coworker', age: 'unknown', budget: 'upto15' })
]) {
  resetProfile();
  const first = api.rankGifts(holiday, 445);
  api.rememberRecommendations(holiday, first);
  api.state.lastRecommendationIds = first.map((gift) => gift.id);
  api.state.lastRecommendationQueries = first.map((gift) => gift.amazonQuery.toLowerCase());
  api.state.holidayRefresh = true;
  const second = api.rankGifts(holiday, 446);
  const cap = api.budgetFor(holiday.budget).max;
  assert.equal(first.length, 10, holiday.occasion);
  assert.equal(second.length, 10, holiday.occasion);
  assert.equal(second.some((gift) => baseIds(first).includes(gift.baseId)), false, holiday.occasion + ' repeated a gift on refresh');
  for (const gift of [...first, ...second]) {
    assert.ok(gift.price <= cap, holiday.occasion + ' exceeded its cap');
    assert.ok(api.isGiftAgeCompatible(gift, holiday), holiday.occasion + ' age filter');
    assert.doesNotMatch(gift.amazonQuery, /regalo regalo|cumpleaños|bien elegido/i);
    const url = new URL(api.buildAmazonUrl(gift, holiday));
    assert.equal(url.pathname, '/s');
    assert.equal(url.searchParams.get('tag'), 'lamamihacker-21');
    assert.equal(url.searchParams.get('high-price'), String(cap));
  }
  assert.equal(new Set([...first, ...second].map((gift) => gift.amazonQuery.toLowerCase())).size, 20, holiday.occasion + ' reused a search');
}

const externalTypes = context.window.RegalazoGiftTypes.types;
const typesById = new Map(externalTypes.map(type => ['type-' + type.id, type]));
const retailProfiles = [
  answers({ occasion: 'christmas', relation: 'parent', age: '50plus', budget: 'under20', interests: ['travel'] }),
  answers({ occasion: 'reyes', relation: 'child', age: 'child', budget: 'upto10', interests: ['creative'] }),
  answers({ occasion: 'secret-santa', relation: 'coworker', age: 'unknown', budget: 'upto15', interests: ['food'] }),
  answers({ interests: ['beauty'], budget: 'under20' })
];
assert.equal(typesById.size, externalTypes.length, 'the independent types need distinct IDs');
assert.ok(typesById.size > 1000);
assert.ok(externalTypes.every(type => type.names.length === 5 && type.names.every(Boolean)));

for (const profile of retailProfiles) {
  resetProfile();
  const label = profile.occasion + '/' + profile.interests[0];
  const previouslyShown = new Set();
  for (let round = 0; round < 2; round += 1) {
    const batch = api.recommendationBatch(profile, 554 + round);
    const types = batch.filter(gift => gift.discoveryKind === 'taxonomy');
    const broad = batch.filter(gift => gift.discoveryKind === 'profile');
    const cap = api.budgetFor(profile.budget).max;
    assert.equal(batch.length, 10, label);
    assert.equal(types.length, 3, label);
    assert.equal(broad.length, 1, label);
    assert.equal(new Set(batch.map(gift => gift.amazonQuery.toLowerCase())).size, 10, label);
    assert.ok(types.every(gift => !previouslyShown.has(gift.id)), label + ' repeated a discovery');
    assert.ok(broad.every(gift => !previouslyShown.has(gift.id)), label + ' repeated the broad search');
    for (const gift of types) {
      const type = typesById.get(gift.id);
      assert.ok(type.interests.some(interest => profile.interests.includes(interest)), label + ' drifted from their interest');
      if (cap <= 15) assert.ok(type.compact, label + ' used a large gift family');
      if (profile.age === 'child') assert.ok(type.forChildren && gift.discoveryChild, label + ' used an adult gift family');
    }
    for (const gift of batch) {
      const url = new URL(api.buildAmazonUrl(gift, profile));
      assert.equal(url.pathname, '/s');
      assert.equal(url.searchParams.get('tag'), 'lamamihacker-21');
      assert.equal(url.searchParams.get('high-price'), String(cap));
      assert.equal(url.searchParams.get('k'), gift.amazonQuery);
      if (gift.discovery) assert.equal(gift.price, undefined, 'discovery should not fabricate a price');
      previouslyShown.add(gift.id);
    }
    api.state.lastRecommendationIds = batch.map(gift => gift.id);
    api.state.lastRecommendationQueries = batch.map(gift => gift.amazonQuery.toLowerCase());
    api.rememberRecommendations(profile, batch);
    api.state.discoveryRefresh = true;
  }
}

resetProfile();
const mixedProfile = retailProfiles[1];
api.state.answers = mixedProfile;
api.state.variant = 300;
const mixedBatch = api.recommendationBatch(mixedProfile, api.state.variant);
api.currentRecommendations.splice(0, api.currentRecommendations.length, ...mixedBatch);
context.window.location.search = new URL(api.buildShareUrl()).search;
const reshared = api.readSharedRecommendations(api.readSharedAnswers(), api.readSharedVariant());
assert.deepEqual(reshared.map(gift => gift.amazonQuery), mixedBatch.map(gift => gift.amazonQuery), 'shared discovery searches did not round-trip');

resetProfile();
context.window.RegalazoGiftTypes = null;
const withoutTaxonomy = api.recommendationBatch(mixedProfile, 102);
assert.equal(withoutTaxonomy.length, 10, 'the quiz must work if the taxonomy asset fails to load');
assert.ok(withoutTaxonomy.some(gift => gift.discoveryKind === 'profile'));

console.log(`PASS: ${api.GIFT_CATALOG.length} editorial ideas, ${externalTypes.length} independent types, and age, budget, rotation, fallback and share checks`);
