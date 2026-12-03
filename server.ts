import compression from 'compression';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import type { MarketSnapshotResponse } from './src/types/market';
import {
  parseEastmoneyTreasuryYield,
  parseFredCsv,
  parseTencentQuotes,
  type EastmoneyTreasurySeries,
  type FredSeriesSummary,
} from './src/utils/marketParsers';
import {
  buildSnapshotFromSources,
  EASTMONEY_TREASURY_URL,
  pickNewerSeries,
  TENCENT_QUOTE_URL,
  TENCENT_SYMBOLS,
} from './src/utils/snapshotBuilder';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number.parseInt(process.env.PORT ?? '3000', 10);
const CACHE_TTL_MS = 5 * 60 * 1000;
const MIN_MANUAL_REFRESH_MS = 15 * 1000;
const FETCH_TIMEOUT_MS = 8000;

// Strictly allowlisted upstream series & symbols (never driven by user input)
const FRED_SERIES = {
  DGS10: 'https://fred.stlouisfed.org/graph/fredgraph.csv?id=DGS10',
  DGS2: 'https://fred.stlouisfed.org/graph/fredgraph.csv?id=DGS2',
  DFII10: 'https://fred.stlouisfed.org/graph/fredgraph.csv?id=DFII10',
  HY_OAS: 'https://fred.stlouisfed.org/graph/fredgraph.csv?id=BAMLH0A0HYM2',
} as const;

const QUOTE_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (compatible; MacroDeskBot/1.0)',
  Accept: '*/*',
  Referer: 'https://gu.qq.com/',
};

let cachedSnapshot: { data: MarketSnapshotResponse; fetchedAt: number } | null = null;
let inflightFetch: Promise<MarketSnapshotResponse> | null = null;

async function fetchFredSeries(url: string): Promise<FredSeriesSummary | null> {
  try {
    const response = await fetch(url, {
      headers: { Accept: 'text/csv,text/plain;q=0.9' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const text = await response.text();
    return parseFredCsv(text);
  } catch {
    return null;
  }
}

async function fetchEastmoneyTreasury(): Promise<EastmoneyTreasurySeries> {
  try {
    const response = await fetch(`${EASTMONEY_TREASURY_URL}&_=${Date.now()}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) return { dgs10: null, dgs2: null };
    const json: unknown = await response.json();
    return parseEastmoneyTreasuryYield(json);
  } catch {
    return { dgs10: null, dgs2: null };
  }
}

// The Tencent quote API answers in GBK, not UTF-8.
async function fetchGbkText(url: string, headers: Record<string, string>): Promise<string | null> {
  try {
    const response = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const buffer = await response.arrayBuffer();
    try {
      return new TextDecoder('gbk').decode(buffer);
    } catch {
      return new TextDecoder().decode(buffer);
    }
  } catch {
    return null;
  }
}

async function fetchLiveSnapshot(): Promise<MarketSnapshotResponse> {
  const [
    fredDgs10,
    fredDgs2,
    dfii10,
    hyOas,
    eastmoneyTreasury,
    tencentText,
  ] = await Promise.all([
    fetchFredSeries(FRED_SERIES.DGS10),
    fetchFredSeries(FRED_SERIES.DGS2),
    fetchFredSeries(FRED_SERIES.DFII10),
    fetchFredSeries(FRED_SERIES.HY_OAS),
    fetchEastmoneyTreasury(),
    fetchGbkText(`${TENCENT_QUOTE_URL}&_=${Date.now()}`, QUOTE_HEADERS),
  ]);

  const dgs10 = pickNewerSeries(fredDgs10, eastmoneyTreasury.dgs10);
  const dgs2 = pickNewerSeries(fredDgs2, eastmoneyTreasury.dgs2);
  const quotes = tencentText ? parseTencentQuotes(tencentText) : {};

  const warnings: string[] = [];
  if (!dgs10 || !dgs2 || !dfii10 || !hyOas) {
    warnings.push('部分宏观利率数据暂未响应，已仅展示可用指标。');
  }
  const hasAllQuotes = Object.values(TENCENT_SYMBOLS).every((sym) => Boolean(quotes[sym]));
  if (!hasAllQuotes) {
    warnings.push('部分实时行情暂未响应，已仅展示可用指标。');
  }

  return buildSnapshotFromSources({
    dgs10,
    dgs2,
    dfii10,
    hyOas,
    quotes,
    syncMode: 'live-server',
    warnings,
  });
}

export async function getSnapshot(forceRefresh: boolean): Promise<MarketSnapshotResponse> {
  const now = Date.now();
  if (cachedSnapshot) {
    const age = now - cachedSnapshot.fetchedAt;
    if (!forceRefresh && age < CACHE_TTL_MS) {
      return { ...cachedSnapshot.data, cached: true };
    }
    if (forceRefresh && age < MIN_MANUAL_REFRESH_MS) {
      return { ...cachedSnapshot.data, cached: true };
    }
  }

  if (!inflightFetch) {
    inflightFetch = fetchLiveSnapshot()
      .then((data) => {
        cachedSnapshot = { data, fetchedAt: Date.now() };
        return data;
      })
      .finally(() => {
        inflightFetch = null;
      });
  }

  return inflightFetch;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  // Compress text responses (JS/CSS/HTML/JSON) before sending them.
  app.use(compression());

  app.get('/api/snapshot', async (req, res) => {
    try {
      const forceRefresh = req.query.refresh === '1';
      const snapshot = await getSnapshot(forceRefresh);
      res.setHeader('Cache-Control', 'no-store');
      res.json(snapshot);
    } catch {
      res.status(502).json({
        error: 'Unable to fetch live market snapshot right now. Please try again shortly.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        index: false,
        // Hashed bundle files never change, so browsers may cache them long-term.
        setHeaders(res, filePath) {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      }),
    );
    // The entry page is always re-fetched so a new release is picked up.
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MacroDesk server listening on http://0.0.0.0:${PORT}`);
  });
}

if (process.env.MACRODESK_NO_SERVER !== '1') {
  startServer();
}
