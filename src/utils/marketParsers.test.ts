import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeYieldCurveSpread,
  formatBpsDelta,
  formatPctDelta,
  formatTurnover,
  getToneFromNumber,
  parseFredCsv,
  parseYahooChartQuote,
} from './marketParsers';

test('parseFredCsv ignores holiday dots and calculates latest delta in bps', () => {
  const sampleCsv = [
    'observation_date,DGS10',
    '2026-11-25,4.85',
    '2026-11-26,.',
    '2026-11-27,4.94',
    '2026-11-30,4.93',
  ].join('\n');

  const parsed = parseFredCsv(sampleCsv);
  assert.ok(parsed);
  assert.equal(parsed.latest.date, '2026-11-30');
  assert.equal(parsed.latest.value, 4.93);
  assert.equal(parsed.previous?.value, 4.94);
  assert.equal(parsed.deltaBps, -1);
});

test('computeYieldCurveSpread calculates 10Y-2Y curve spread and daily change in bps', () => {
  const dgs10 = parseFredCsv('d,v\n2026-11-27,4.94\n2026-11-30,4.93');
  const dgs2 = parseFredCsv('d,v\n2026-11-27,4.69\n2026-11-30,4.74');
  const spread = computeYieldCurveSpread(dgs10, dgs2);

  assert.ok(spread);
  assert.equal(spread.spreadBps, 19);
  assert.equal(spread.deltaBps, -6);
  assert.equal(spread.date, '2026-11-30');
});

test('parseYahooChartQuote extracts price, 1-day pct delta, and estimated turnover', () => {
  const payload = {
    chart: {
      result: [
        {
          meta: {
            symbol: '510300.SS',
            regularMarketPrice: 4.13,
            chartPreviousClose: 3.959,
            regularMarketVolume: 376960308,
            currency: 'CNY',
            regularMarketTime: 1796158800,
          },
          indicators: {
            quote: [
              {
                close: [3.95, 4.08, 4.13],
              },
            ],
          },
        },
      ],
    },
  };

  const quote = parseYahooChartQuote(payload);
  assert.ok(quote);
  assert.equal(quote.symbol, '510300.SS');
  assert.equal(quote.price, 4.13);
  assert.equal(quote.previousClose, 4.08);
  assert.ok(quote.changePct !== null && Math.abs(quote.changePct - 1.22549) < 0.01);
  assert.ok(quote.estTurnover !== null && quote.estTurnover > 1.5e9);
  assert.equal(formatTurnover(quote.estTurnover, quote.currency), '¥15.57亿');
});

test('formatters produce consistent tabular strings and tones', () => {
  assert.equal(formatBpsDelta(12), '+12 bps');
  assert.equal(formatBpsDelta(-4), '-4 bps');
  assert.equal(formatBpsDelta(0), '0 bps');
  assert.equal(formatBpsDelta(null), '—');

  assert.equal(formatPctDelta(1.768), '+1.77%');
  assert.equal(formatPctDelta(-0.452), '-0.45%');
  assert.equal(formatPctDelta(0), '0.00%');

  assert.equal(formatTurnover(30_040_000_000, 'USD'), '$30.04B');
  assert.equal(formatTurnover(482_500_000, 'USD'), '$482.5M');
  assert.equal(formatTurnover(84_200_000, 'CNY'), '¥8,420万');

  assert.equal(getToneFromNumber(2), 'positive');
  assert.equal(getToneFromNumber(2, true), 'negative');
  assert.equal(getToneFromNumber(0), 'neutral');
});
