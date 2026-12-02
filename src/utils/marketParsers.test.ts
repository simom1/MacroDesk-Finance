import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeYieldCurveSpread,
  formatBpsDelta,
  formatPctDelta,
  formatTurnover,
  getToneFromNumber,
  parseFredCsv,
  parseTencentQuotes,
  parseYahooChartQuote,
} from './marketParsers';

// Builds a Tencent stock-style row (`v_<symbol>="f0~f1~...";`) from selected fields.
function tencentStockRow(
  symbol: string,
  fields: Record<number, string>,
  length: number
): string {
  const all = new Array<string>(length).fill('');
  for (const [index, value] of Object.entries(fields)) {
    all[Number(index)] = value;
  }
  return `v_${symbol}="${all.join('~')}";`;
}

test('parseTencentQuotes handles A-share ETF, US ETF and futures rows', () => {
  const sample = [
    tencentStockRow(
      'sh510300',
      {
        1: '沪深300ETF华泰柏瑞',
        2: '510300',
        3: '4.146',
        4: '4.159',
        5: '4.156',
        6: '4319579',
        30: '20261202115925',
        31: '-0.013',
        32: '-0.31',
        33: '4.168',
        34: '4.128',
        35: '4.146/4319579/1791212626',
        36: '4319579',
        37: '179121',
        82: 'CNY',
      },
      88
    ),
    tencentStockRow(
      'usSPY',
      {
        1: '标普500指数ETF-SPDR',
        2: 'SPY.AM',
        3: '739.05',
        4: '732.92',
        5: '735.52',
        6: '42127626',
        30: '2026-12-01 16:00:01',
        31: '6.13',
        32: '0.84',
        33: '740.24',
        34: '733.44',
        35: 'USD',
        36: '42127626',
        37: '31094625002',
      },
      73
    ),
    'v_hf_GC="3610.28,-0.48,3611.70,3612.00,3635.00,3594.80,11:59:05,3627.70,3633.00,0,2,1,2026-12-02,纽约黄金";',
    'v_whUSDX="310~美元指数~USDX~104.7400~0~20261202120519~104.7400~104.7400~104.7800~104.6900~~~0.0000~0.00~0.00~1.00~0.92~3.16~5.09~6.58~104.7800~95.5300~2026-12-02";',
    'v_pv_none_match="1";',
  ].join('\n');

  const quotes = parseTencentQuotes(sample);
  assert.deepEqual(Object.keys(quotes).sort(), ['hf_GC', 'sh510300', 'usSPY', 'whUSDX']);

  const csi300 = quotes.sh510300;
  assert.equal(csi300.price, 4.146);
  assert.equal(csi300.previousClose, 4.159);
  assert.ok(csi300.changePct !== null && Math.abs(csi300.changePct + 0.3126) < 0.01);
  assert.equal(csi300.currency, 'CNY');
  assert.equal(csi300.marketDate, '2026-12-02');
  assert.equal(formatTurnover(csi300.estTurnover, csi300.currency), '¥17.91亿');

  const spy = quotes.usSPY;
  assert.equal(spy.price, 739.05);
  assert.equal(spy.currency, 'USD');
  assert.equal(spy.marketDate, '2026-12-01');
  assert.ok(spy.changePct !== null && Math.abs(spy.changePct - 0.837) < 0.01);
  assert.equal(formatTurnover(spy.estTurnover, spy.currency), '$31.09B');

  const gold = quotes.hf_GC;
  assert.equal(gold.price, 3610.28);
  assert.equal(gold.previousClose, 3627.7);
  assert.ok(gold.changePct !== null && Math.abs(gold.changePct + 0.48) < 0.01);
  assert.equal(gold.marketDate, '2026-12-02');
  assert.equal(gold.estTurnover, null);

  const dxy = quotes.whUSDX;
  assert.equal(dxy.price, 104.74);
  assert.equal(dxy.previousClose, 104.74);
  assert.equal(dxy.changePct, 0);
  assert.equal(dxy.marketDate, '2026-12-02');
});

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
