import type { MetricTone } from '../types/market';

export interface FredObservation {
  date: string;
  value: number;
}

export interface FredSeriesSummary {
  latest: FredObservation;
  previous: FredObservation | null;
  deltaBps: number | null;
}

export interface YahooQuoteSummary {
  symbol: string;
  price: number;
  previousClose: number | null;
  changePct: number | null;
  volume: number | null;
  estTurnover: number | null;
  currency: string;
  marketDate: string;
}

export function parseFredCsv(csvText: string): FredSeriesSummary | null {
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length < 2) return null;

  const validRows: FredObservation[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const [datePart, valuePart] = lines[i].split(',');
    if (!datePart || !valuePart || valuePart === '.') continue;
    const numeric = Number.parseFloat(valuePart);
    if (!Number.isFinite(numeric)) continue;
    validRows.push({ date: datePart.trim(), value: numeric });
  }

  if (validRows.length === 0) return null;

  const latest = validRows[validRows.length - 1];
  const previous = validRows.length >= 2 ? validRows[validRows.length - 2] : null;
  const deltaBps =
    previous !== null ? Math.round((latest.value - previous.value) * 100) : null;

  return { latest, previous, deltaBps };
}

export function computeYieldCurveSpread(
  dgs10: FredSeriesSummary | null,
  dgs2: FredSeriesSummary | null
): { spreadBps: number; deltaBps: number | null; date: string } | null {
  if (!dgs10 || !dgs2) return null;

  const spreadBps = Math.round((dgs10.latest.value - dgs2.latest.value) * 100);
  const deltaBps =
    dgs10.previous && dgs2.previous
      ? spreadBps - Math.round((dgs10.previous.value - dgs2.previous.value) * 100)
      : null;

  return {
    spreadBps,
    deltaBps,
    date: dgs10.latest.date,
  };
}

export function parseYahooChartQuote(payload: unknown): YahooQuoteSummary | null {
  if (!payload || typeof payload !== 'object') return null;

  const root = payload as {
    chart?: {
      result?: Array<{
        meta?: {
          symbol?: string;
          regularMarketPrice?: number;
          chartPreviousClose?: number;
          previousClose?: number;
          regularMarketVolume?: number;
          currency?: string;
          regularMarketTime?: number;
        };
        indicators?: {
          quote?: Array<{
            close?: Array<number | null>;
            volume?: Array<number | null>;
          }>;
        };
      }>;
    };
  };

  const result = root.chart?.result?.[0];
  const meta = result?.meta;
  if (!meta || typeof meta.regularMarketPrice !== 'number' || !Number.isFinite(meta.regularMarketPrice)) {
    return null;
  }

  const price = meta.regularMarketPrice;

  // Prefer the second-to-last valid close from the daily series if available for true 1-day delta
  const closes = (result.indicators?.quote?.[0]?.close ?? []).filter(
    (v): v is number => typeof v === 'number' && Number.isFinite(v)
  );
  let previousClose: number | null = null;
  if (closes.length >= 2) {
    previousClose = closes[closes.length - 2];
  } else if (typeof meta.previousClose === 'number' && Number.isFinite(meta.previousClose)) {
    previousClose = meta.previousClose;
  } else if (typeof meta.chartPreviousClose === 'number' && Number.isFinite(meta.chartPreviousClose)) {
    previousClose = meta.chartPreviousClose;
  }

  const changePct =
    previousClose !== null && previousClose !== 0
      ? ((price - previousClose) / previousClose) * 100
      : null;

  const rawVolume =
    typeof meta.regularMarketVolume === 'number' && Number.isFinite(meta.regularMarketVolume)
      ? meta.regularMarketVolume
      : null;

  const estTurnover =
    rawVolume !== null && rawVolume > 0 ? price * rawVolume : null;

  const marketDate =
    typeof meta.regularMarketTime === 'number' && Number.isFinite(meta.regularMarketTime)
      ? new Date(meta.regularMarketTime * 1000).toISOString().slice(0, 10)
      : new Date().toISOString().slice(0, 10);

  return {
    symbol: meta.symbol ?? '',
    price,
    previousClose,
    changePct,
    volume: rawVolume,
    estTurnover,
    currency: meta.currency ?? 'USD',
    marketDate,
  };
}

export function toFiniteNumber(value: string | undefined | null): number | null {
  if (value === undefined || value === null || value.trim() === '') return null;
  const numeric = Number.parseFloat(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function pctChange(price: number, previousClose: number | null): number | null {
  return previousClose !== null && previousClose !== 0
    ? ((price - previousClose) / previousClose) * 100
    : null;
}

/** Normalises `YYYYMMDDHHMMSS` or `YYYY-MM-DD HH:mm:ss` to `YYYY-MM-DD`. */
function normalizeMarketDate(raw: string | undefined): string {
  const compact = raw?.trim() ?? '';
  if (/^\d{14}$/.test(compact)) {
    return `${compact.slice(0, 4)}-${compact.slice(4, 6)}-${compact.slice(6, 8)}`;
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(compact)) {
    return compact.slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

const TENCENT_ROW_PATTERN = /^v_([A-Za-z0-9_]+)="([^"]*)";?$/gm;

/**
 * Parses a response from qt.gtimg.cn (Tencent Finance quotes) into a
 * symbol -> quote map. Two row layouts are handled:
 *  - stock / ETF rows, `~` separated (A-share ETFs and US-listed ETFs)
 *  - `hf_` futures rows, `,` separated (e.g. COMEX gold)
 *  - `wh` global index rows, `~` separated (e.g. US Dollar Index)
 */
export function parseTencentQuotes(text: string): Record<string, YahooQuoteSummary> {
  const quotes: Record<string, YahooQuoteSummary> = {};
  for (const match of text.matchAll(TENCENT_ROW_PATTERN)) {
    const symbol = match[1];
    const raw = match[2];

    if (symbol.startsWith('hf_')) {
      const f = raw.split(',');
      const price = toFiniteNumber(f[0]);
      if (price === null) continue;
      // Futures change is quoted against the previous settlement price.
      const previousClose = toFiniteNumber(f[7]);
      quotes[symbol] = {
        symbol,
        price,
        previousClose,
        changePct: pctChange(price, previousClose) ?? toFiniteNumber(f[1]),
        volume: null,
        estTurnover: null,
        currency: 'USD',
        marketDate: normalizeMarketDate(f[12]),
      };
      continue;
    }

    if (symbol.startsWith('wh')) {
      // Global index rows (e.g. whUSDX = US Dollar Index):
      // f[3] = latest price, f[6] = previous close, f[12] = change, f[13] = changePct, f[22] = marketDate.
      const f = raw.split('~');
      const price = toFiniteNumber(f[3]);
      if (price === null) continue;
      const change = toFiniteNumber(f[12]);
      const previousClose =
        toFiniteNumber(f[6]) ?? (change === null ? null : price - change);
      quotes[symbol] = {
        symbol,
        price,
        previousClose,
        changePct: pctChange(price, previousClose) ?? toFiniteNumber(f[13]),
        volume: null,
        estTurnover: null,
        currency: 'USD',
        marketDate: normalizeMarketDate(f[22]),
      };
      continue;
    }

    const f = raw.split('~');
    const price = toFiniteNumber(f[3]);
    if (price === null) continue;
    const previousClose = toFiniteNumber(f[4]);
    const isAShare = /^(sh|sz)/i.test(symbol);
    const currency = isAShare ? 'CNY' : /^[A-Z]{3}$/.test(f[35] ?? '') ? f[35] : 'CNY';

    // A-share rows carry "price/volume/amount" (amount in CNY); US rows carry
    // the traded amount directly and quote volume in shares.
    const tradedAmount = isAShare
      ? toFiniteNumber(f[35]?.split('/')[2])
      : toFiniteNumber(f[37]);
    const rawVolume = toFiniteNumber(f[6]);
    const volume = rawVolume === null ? null : isAShare ? rawVolume * 100 : rawVolume;

    quotes[symbol] = {
      symbol,
      price,
      previousClose,
      changePct: pctChange(price, previousClose) ?? toFiniteNumber(f[32]),
      volume,
      estTurnover: tradedAmount !== null && tradedAmount > 0 ? tradedAmount : null,
      currency,
      marketDate: normalizeMarketDate(f[30]),
    };
  }
  return quotes;
}

export function formatBpsDelta(bps: number | null): string {
  if (bps === null || !Number.isFinite(bps)) return '—';
  if (bps === 0) return '0 bps';
  return `${bps > 0 ? '+' : ''}${bps} bps`;
}

export function formatPctDelta(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) return '—';
  const rounded = Number(pct.toFixed(2));
  if (rounded === 0) return '0.00%';
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(2)}%`;
}

export function getToneFromNumber(val: number | null, invert = false): MetricTone {
  if (val === null || !Number.isFinite(val) || Math.abs(val) < 1e-6) {
    return 'neutral';
  }
  const effective = invert ? -val : val;
  return effective > 0 ? 'positive' : 'negative';
}

export function formatTurnover(amount: number | null, currency: string): string {
  if (amount === null || !Number.isFinite(amount) || amount <= 0) {
    return '—';
  }

  if (currency === 'CNY') {
    if (amount >= 1e8) {
      return `¥${(amount / 1e8).toFixed(2)}亿`;
    }
    if (amount >= 1e4) {
      return `¥${Math.round(amount / 1e4).toLocaleString('en-US')}万`;
    }
    return `¥${Math.round(amount).toLocaleString('en-US')}`;
  }

  if (amount >= 1e9) {
    return `$${(amount / 1e9).toFixed(2)}B`;
  }
  if (amount >= 1e6) {
    return `$${(amount / 1e6).toFixed(1)}M`;
  }
  return `$${Math.round(amount).toLocaleString('en-US')}`;
}

export interface EastmoneyTreasurySeries {
  dgs10: FredSeriesSummary | null;
  dgs2: FredSeriesSummary | null;
}

/**
 * Parses Eastmoney's `RPTA_WEB_TREASURYYIELD` JSON payload (sorted descending
 * by SOLAR_DATE) into US 10Y (`EMG00001310`) and US 2Y (`EMG00001306`) series.
 */
export function parseEastmoneyTreasuryYield(payload: unknown): EastmoneyTreasurySeries {
  if (!payload || typeof payload !== 'object') {
    return { dgs10: null, dgs2: null };
  }

  const root = payload as {
    success?: boolean;
    result?: {
      data?: Array<{
        SOLAR_DATE?: string;
        EMG00001306?: number | null;
        EMG00001310?: number | null;
      }>;
    };
  };

  if (!root.success || !Array.isArray(root.result?.data)) {
    return { dgs10: null, dgs2: null };
  }

  const rows10: FredObservation[] = [];
  const rows2: FredObservation[] = [];

  for (const row of root.result.data) {
    const rawDate = typeof row.SOLAR_DATE === 'string' ? row.SOLAR_DATE.slice(0, 10) : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) continue;

    if (typeof row.EMG00001310 === 'number' && Number.isFinite(row.EMG00001310)) {
      rows10.push({ date: rawDate, value: row.EMG00001310 });
    }
    if (typeof row.EMG00001306 === 'number' && Number.isFinite(row.EMG00001306)) {
      rows2.push({ date: rawDate, value: row.EMG00001306 });
    }
  }

  rows10.sort((a, b) => a.date.localeCompare(b.date));
  rows2.sort((a, b) => a.date.localeCompare(b.date));

  const summarize = (rows: FredObservation[]): FredSeriesSummary | null => {
    if (rows.length === 0) return null;
    const latest = rows[rows.length - 1];
    const previous = rows.length >= 2 ? rows[rows.length - 2] : null;
    const deltaBps =
      previous !== null ? Math.round((latest.value - previous.value) * 100) : null;
    return { latest, previous, deltaBps };
  };

  return {
    dgs10: summarize(rows10),
    dgs2: summarize(rows2),
  };
}
