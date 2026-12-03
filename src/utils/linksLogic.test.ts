import test from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES, DEFAULT_LINKS } from '../data/defaultLinks';
import {
  computeDeskStats,
  extractHostname,
  filterLinks,
  formatLinkIndex,
  groupLinksByCategory,
  mergeStoredLinks,
  normalizeAndValidateUrl,
  parseBatchUrlLines,
} from './linksLogic';

test('default dataset has 4 sections and all 13 verified user URLs without 宏观监测图谱', () => {
  assert.equal(CATEGORIES.length, 4);
  assert.equal(DEFAULT_LINKS.length, 13);

  const expectedUrls: Record<number, string> = {
    1: 'https://irates.today/',
    2: 'https://michaeltkiley.github.io/',
    3: 'https://6027f669.pinme.dev/',
    4: 'https://etf-turnover-tracker-58568.app.workbuddy.host/?sharecode=R543LIUA5R&shareId=ee6fe434482e41f4abb3fdd8da0c80da',
    5: 'https://jinke.app.workbuddy.host/?sharecode=BS2PY5RXH6',
    6: 'https://gold-cycle-panorama.app.workbuddy.host/?sharecode=HTW7X2H22G',
    7: 'https://bencainiaoyizhi.github.io/texas-datacenters/',
    8: 'https://alohastudent.com/',
    9: 'https://q4fjucv6rwtju.ok.kimi.link/',
    10: 'https://ima.qq.com/wiki/?shareId=1ceada4a09a1646291b9cd8cef8f882d28d5191e0134f07b5da6eb5b6bcfcf00',
    11: 'https://finhub365.xyz/zh',
    12: 'https://dc.wntenergy.ca',
    13: 'https://ai-tracker-ht.online/',
  };

  for (const link of DEFAULT_LINKS) {
    assert.equal(link.url, expectedUrls[link.index]);
    assert.notEqual(link.title, '宏观监测图谱');
  }

  const kbLinks = DEFAULT_LINKS.filter((l) => l.category === 'knowledge-base');
  assert.equal(kbLinks.length, 1);
  assert.equal(kbLinks[0].title, 'LeoWang 投研资料库（ima）');
});

test('normalizeAndValidateUrl handles valid, bare domain, empty, and dangerous URLs', () => {
  assert.deepEqual(normalizeAndValidateUrl(''), { valid: true, normalized: '' });

  const bare = normalizeAndValidateUrl('irates.today/curve');
  assert.equal(bare.valid, true);
  assert.equal(bare.normalized, 'https://irates.today/curve');

  const full = normalizeAndValidateUrl(
    'https://etf-turnover-tracker-58568.app.workbuddy.host/?sharecode=R543LIUA5R&shareId=ee6fe434482e41f4abb3fdd8da0c80da'
  );
  assert.equal(full.valid, true);

  const xss = normalizeAndValidateUrl('javascript:alert(1)');
  assert.equal(xss.valid, false);
  assert.ok(xss.error);

  const spaced = normalizeAndValidateUrl('not a valid url');
  assert.equal(spaced.valid, false);
  assert.ok(spaced.error);

  const noTld = normalizeAndValidateUrl('justword');
  assert.equal(noTld.valid, false);
  assert.ok(noTld.error);
});

test('extractHostname strips www and extracts subdomains cleanly', () => {
  assert.equal(extractHostname('https://irates.today/'), 'irates.today');
  assert.equal(extractHostname('https://www.alohastudent.com/'), 'alohastudent.com');
  assert.equal(
    extractHostname('https://ima.qq.com/wiki/?shareId=1ceada4a09a1646291b9cd8cef8f882d28d5191e0134f07b5da6eb5b6bcfcf00'),
    'ima.qq.com'
  );
  assert.equal(extractHostname(''), '');
});

test('filterLinks supports category, search query, and pinnedOnly filters', () => {
  const withPin = DEFAULT_LINKS.map((item) =>
    item.id === 'irates' ? { ...item, pinned: true } : item
  );

  const etfOnly = filterLinks(withPin, { category: 'etf-gold', query: '', pinnedOnly: false });
  assert.equal(etfOnly.length, 3);
  assert.deepEqual(
    etfOnly.map((l) => l.index),
    [4, 5, 6]
  );

  const searchIma = filterLinks(withPin, { category: 'all', query: 'ima', pinnedOnly: false });
  assert.equal(searchIma.length, 1);
  assert.equal(searchIma[0].id, 'leowang-ima-kb');

  const searchZero = filterLinks(withPin, { category: 'all', query: 'zzzz-none', pinnedOnly: false });
  assert.equal(searchZero.length, 0);

  const pinned = filterLinks(withPin, { category: 'all', query: '', pinnedOnly: true });
  assert.equal(pinned.length, 1);
  assert.equal(pinned[0].id, 'irates');
});

test('groupLinksByCategory orders sections and items accurately', () => {
  const grouped = groupLinksByCategory(DEFAULT_LINKS, CATEGORIES, 'all');
  assert.equal(grouped.length, 4);
  assert.deepEqual(
    grouped.map((g) => g.links.length),
    [3, 3, 6, 1]
  );
  assert.equal(formatLinkIndex(grouped[0].links[0].index), '01');
  assert.equal(formatLinkIndex(grouped[2].links[5].index), '13');
  assert.equal(formatLinkIndex(grouped[3].links[0].index), '10');
});

test('parseBatchUrlLines parses numbered and sequential inputs', () => {
  const numbered = parseBatchUrlLines(
    '1. https://irates.today/\n5) jinke.app.workbuddy.host/?sharecode=BS2PY5RXH6\n99. https://unknown.example.com',
    DEFAULT_LINKS
  );
  assert.equal(numbered.updates.length, 2);
  assert.equal(numbered.updates[0].linkId, 'irates');
  assert.equal(numbered.updates[0].valid, true);
  assert.equal(numbered.updates[1].linkId, 'eastmoney-etf-intraday');
  assert.equal(numbered.updates[1].normalizedUrl, 'https://jinke.app.workbuddy.host/?sharecode=BS2PY5RXH6');
  assert.equal(numbered.unmatchedLines.length, 1);

  const sequential = parseBatchUrlLines(
    'https://a.example.com\ninvalid url here',
    DEFAULT_LINKS
  );
  assert.equal(sequential.updates.length, 2);
  assert.equal(sequential.updates[0].index, 1);
  assert.equal(sequential.updates[0].valid, true);
  assert.equal(sequential.updates[1].index, 2);
  assert.equal(sequential.updates[1].valid, false);
});

test('mergeStoredLinks preserves defaults, applies valid overrides, and rejects unsafe stored URLs', () => {
  const merged = mergeStoredLinks(DEFAULT_LINKS, [
    { id: 'eastmoney-etf-intraday', url: 'https://jinke.app.workbuddy.host/?sharecode=BS2PY5RXH6', note: '盘中观察', pinned: true },
    { id: 'us-credit-market', url: 'javascript:evil()' },
  ]);

  const eastmoney = merged.find((l) => l.id === 'eastmoney-etf-intraday');
  const credit = merged.find((l) => l.id === 'us-credit-market');
  assert.equal(eastmoney?.note, '盘中观察');
  assert.equal(eastmoney?.pinned, true);
  assert.equal(credit?.url, 'https://6027f669.pinme.dev/');

  const stats = computeDeskStats(merged);
  assert.equal(stats.total, 13);
  assert.equal(stats.linked, 13);
  assert.equal(stats.pending, 0);
  assert.equal(stats.pinned, 1);
});
