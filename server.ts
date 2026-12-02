import compression from 'compression';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import type { MarketSnapshotResponse, SnapshotMetricItem } from './src/types/market';
import {
  computeYieldCurveSpread,
  formatBpsDelta,
  formatPctDelta,
  formatTurnover,
  getToneFromNumber,
  parseFredCsv,
  parseTencentQuotes,
  type FredSeriesSummary,
  type YahooQuoteSummary,
} from './src/utils/marketParsers';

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

// Strictly allowlisted quote symbols (never driven by user input). Yahoo Finance
// is not reachable from the hosting sandbox, so quotes come from Tencent
// Finance's public quote API instead (one batched request, GBK-encoded).
const TENCENT_SYMBOLS = {
  GOLD: 'hf_GC',
  DXY: 'whUSDX',
  ETF_CSI300: 'sh510300',
  ETF_GOLD_CN: 'sh518880',
  ETF_SPY: 'usSPY',
  ETF_TLT: 'usTLT',
} as const;

const TENCENT_QUOTE_URL = `https://qt.gtimg.cn/q=${Object.values(TENCENT_SYMBOLS).join(',')}`;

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

// Metrics without upstream data are hidden instead of shown as placeholders.
function compactMetrics(metrics: Array<SnapshotMetricItem | null>): SnapshotMetricItem[] {
  const available: SnapshotMetricItem[] = [];
  for (const metric of metrics) {
    if (metric !== null) available.push(metric);
  }
  return available;
}

// A metric whose upstream data is missing; call sites keep the metric's
// identity in the arguments for readability.
function missingMetric(..._metricIdentity: unknown[]): null {
  return null;
}

async function fetchLiveSnapshot(): Promise<MarketSnapshotResponse> {
  const [
    dgs10,
    dgs2,
    dfii10,
    hyOas,
    tencentText,
  ] = await Promise.all([
    fetchFredSeries(FRED_SERIES.DGS10),
    fetchFredSeries(FRED_SERIES.DGS2),
    fetchFredSeries(FRED_SERIES.DFII10),
    fetchFredSeries(FRED_SERIES.HY_OAS),
    fetchGbkText(TENCENT_QUOTE_URL, QUOTE_HEADERS),
  ]);

  const tencent = tencentText ? parseTencentQuotes(tencentText) : {};
  const gold = tencent[TENCENT_SYMBOLS.GOLD] ?? null;
  const dxy = tencent[TENCENT_SYMBOLS.DXY] ?? null;
  const csi300Etf = tencent[TENCENT_SYMBOLS.ETF_CSI300] ?? null;
  const cnGoldEtf = tencent[TENCENT_SYMBOLS.ETF_GOLD_CN] ?? null;
  const spyEtf = tencent[TENCENT_SYMBOLS.ETF_SPY] ?? null;
  const tltEtf = tencent[TENCENT_SYMBOLS.ETF_TLT] ?? null;

  const warnings: string[] = [];
  if (!dgs10 || !dgs2 || !dfii10 || !hyOas) {
    warnings.push('部分 FRED 宏观利率数据暂未响应，已仅展示可用指标。');
  }
  if (!gold || !dxy || !csi300Etf || !cnGoldEtf || !spyEtf || !tltEtf) {
    warnings.push('部分实时行情暂未响应，已仅展示可用指标。');
  }

  const spread = computeYieldCurveSpread(dgs10, dgs2);

  const macroTab = compactMetrics([
    dgs10
      ? {
          id: 'us10y',
          label: '美债 10Y 收益率',
          code: 'DGS10',
          valueDisplay: `${dgs10.latest.value.toFixed(2)}%`,
          deltaDisplay: formatBpsDelta(dgs10.deltaBps),
          deltaTone: getToneFromNumber(dgs10.deltaBps, true),
          subtext: `截至 ${dgs10.latest.date} · 全球资产定价锚`,
          source: 'FRED',
          relatedLinkId: 'irates',
          relatedLinkLabel: 'iRates 利率看板',
        }
      : missingMetric('us10y', '美债 10Y 收益率', 'DGS10', 'FRED', 'irates', 'iRates 利率看板'),

    dgs2
      ? {
          id: 'us2y',
          label: '美债 2Y 收益率',
          code: 'DGS2',
          valueDisplay: `${dgs2.latest.value.toFixed(2)}%`,
          deltaDisplay: formatBpsDelta(dgs2.deltaBps),
          deltaTone: getToneFromNumber(dgs2.deltaBps, true),
          subtext: `截至 ${dgs2.latest.date} · 政策利率预期`,
          source: 'FRED',
          relatedLinkId: 'irates',
          relatedLinkLabel: 'iRates 利率看板',
        }
      : missingMetric('us2y', '美债 2Y 收益率', 'DGS2', 'FRED', 'irates', 'iRates 利率看板'),

    spread
      ? {
          id: 'us10y2y',
          label: '10Y–2Y 期限利差',
          code: 'T10Y2Y',
          valueDisplay: `${spread.spreadBps > 0 ? '+' : ''}${spread.spreadBps} bps`,
          deltaDisplay: formatBpsDelta(spread.deltaBps),
          deltaTone: getToneFromNumber(spread.deltaBps),
          subtext: `截至 ${spread.date} · 曲线陡峭度`,
          source: 'FRED',
          relatedLinkId: 'michael-kiley',
          relatedLinkLabel: 'Michael T. Kiley',
        }
      : missingMetric('us10y2y', '10Y–2Y 期限利差', 'T10Y2Y', 'FRED', 'michael-kiley', 'Michael T. Kiley'),

    hyOas
      ? {
          id: 'hy-oas',
          label: '美国高收益信用利差',
          code: 'HY OAS',
          valueDisplay: `${Math.round(hyOas.latest.value * 100)} bps`,
          deltaDisplay: formatBpsDelta(hyOas.deltaBps),
          deltaTone: getToneFromNumber(hyOas.deltaBps, true),
          subtext: `截至 ${hyOas.latest.date} · 信用风险溢价`,
          source: 'FRED',
          relatedLinkId: 'us-credit-market',
          relatedLinkLabel: '美国信用市场看板',
        }
      : missingMetric('hy-oas', '美国高收益信用利差', 'HY OAS', 'FRED', 'us-credit-market', '美国信用市场看板'),
  ]);

  const goldTab = compactMetrics([
    gold
      ? {
          id: 'comex-gold',
          label: 'COMEX 黄金主力',
          code: 'GC=F',
          valueDisplay: `$${gold.price.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`,
          deltaDisplay: formatPctDelta(gold.changePct),
          deltaTone: getToneFromNumber(gold.changePct),
          subtext: `${gold.marketDate} · 国际金价基准 (USD/oz)`,
          source: '腾讯财经',
          relatedLinkId: 'gold-historical-factors',
          relatedLinkLabel: '金价历史因子全景回溯',
        }
      : missingMetric('comex-gold', 'COMEX 黄金主力', 'GC=F', '腾讯财经', 'gold-historical-factors', '金价历史因子全景回溯'),

    dfii10
      ? {
          id: 'tips10y',
          label: '10Y TIPS 实际利率',
          code: 'DFII10',
          valueDisplay: `${dfii10.latest.value.toFixed(2)}%`,
          deltaDisplay: formatBpsDelta(dfii10.deltaBps),
          deltaTone: getToneFromNumber(dfii10.deltaBps, true),
          subtext: `截至 ${dfii10.latest.date} · 传统金价负相关锚`,
          source: 'FRED',
          relatedLinkId: 'gold-historical-factors',
          relatedLinkLabel: '金价历史因子全景回溯',
        }
      : missingMetric('tips10y', '10Y TIPS 实际利率', 'DFII10', 'FRED', 'gold-historical-factors', '金价历史因子全景回溯'),

    dxy
      ? {
          id: 'dxy',
          label: '美元指数',
          code: 'DXY',
          valueDisplay: dxy.price.toFixed(2),
          deltaDisplay: formatPctDelta(dxy.changePct),
          deltaTone: getToneFromNumber(dxy.changePct, true),
          subtext: `${dxy.marketDate} · 美元流动性强弱`,
          source: '腾讯财经',
          relatedLinkId: 'gold-historical-factors',
          relatedLinkLabel: '金价历史因子全景回溯',
        }
      : missingMetric('dxy', '美元指数', 'DXY', '腾讯财经', 'gold-historical-factors', '金价历史因子全景回溯'),

    cnGoldEtf
      ? {
          id: 'cn-gold-etf',
          label: '华安黄金 ETF',
          code: '518880.SS',
          valueDisplay: `¥${cnGoldEtf.price.toFixed(3)}`,
          deltaDisplay: formatPctDelta(cnGoldEtf.changePct),
          deltaTone: getToneFromNumber(cnGoldEtf.changePct),
          subtext: `估成交 ${formatTurnover(cnGoldEtf.estTurnover, cnGoldEtf.currency)} · 境内黄金资金`,
          source: '腾讯财经',
          relatedLinkId: 'etf-turnover',
          relatedLinkLabel: 'ETF 成交额追踪',
        }
      : missingMetric('cn-gold-etf', '华安黄金 ETF', '518880.SS', '腾讯财经', 'etf-turnover', 'ETF 成交额追踪'),
  ]);

  const etfTab = compactMetrics([
    csi300Etf
      ? {
          id: 'etf-510300',
          label: '沪深 300 ETF',
          code: '510300.SS',
          valueDisplay: `¥${csi300Etf.price.toFixed(3)}`,
          deltaDisplay: formatPctDelta(csi300Etf.changePct),
          deltaTone: getToneFromNumber(csi300Etf.changePct),
          subtext: `估成交 ${formatTurnover(csi300Etf.estTurnover, csi300Etf.currency)} · A 股宽基风向标`,
          source: '腾讯财经',
          relatedLinkId: 'etf-turnover',
          relatedLinkLabel: 'ETF 成交额追踪',
        }
      : missingMetric('etf-510300', '沪深 300 ETF', '510300.SS', '腾讯财经', 'etf-turnover', 'ETF 成交额追踪'),

    cnGoldEtf
      ? {
          id: 'etf-518880',
          label: '华安黄金 ETF',
          code: '518880.SS',
          valueDisplay: `¥${cnGoldEtf.price.toFixed(3)}`,
          deltaDisplay: formatPctDelta(cnGoldEtf.changePct),
          deltaTone: getToneFromNumber(cnGoldEtf.changePct),
          subtext: `估成交 ${formatTurnover(cnGoldEtf.estTurnover, cnGoldEtf.currency)} · 贵金属配置热度`,
          source: '腾讯财经',
          relatedLinkId: 'eastmoney-etf-intraday',
          relatedLinkLabel: '东财策略 ETF 盘中观测',
        }
      : missingMetric('etf-518880', '华安黄金 ETF', '518880.SS', '腾讯财经', 'eastmoney-etf-intraday', '东财策略 ETF 盘中观测'),

    spyEtf
      ? {
          id: 'etf-spy',
          label: 'SPDR 标普 500 ETF',
          code: 'SPY',
          valueDisplay: `$${spyEtf.price.toFixed(2)}`,
          deltaDisplay: formatPctDelta(spyEtf.changePct),
          deltaTone: getToneFromNumber(spyEtf.changePct),
          subtext: `估成交 ${formatTurnover(spyEtf.estTurnover, spyEtf.currency)} · 美股风险偏好`,
          source: '腾讯财经',
          relatedLinkId: 'global-technical-patterns',
          relatedLinkLabel: '全球技术形态',
        }
      : missingMetric('etf-spy', 'SPDR 标普 500 ETF', 'SPY', '腾讯财经', 'global-technical-patterns', '全球技术形态'),

    tltEtf
      ? {
          id: 'etf-tlt',
          label: '20Y+ 美债 ETF',
          code: 'TLT',
          valueDisplay: `$${tltEtf.price.toFixed(2)}`,
          deltaDisplay: formatPctDelta(tltEtf.changePct),
          deltaTone: getToneFromNumber(tltEtf.changePct),
          subtext: `估成交 ${formatTurnover(tltEtf.estTurnover, tltEtf.currency)} · 长端久期定价`,
          source: '腾讯财经',
          relatedLinkId: 'irates',
          relatedLinkLabel: 'iRates 利率看板',
        }
      : missingMetric('etf-tlt', '20Y+ 美债 ETF', 'TLT', '腾讯财经', 'irates', 'iRates 利率看板'),
  ]);

  return {
    updatedAt: new Date().toISOString(),
    cached: false,
    tabs: {
      macro: macroTab,
      gold: goldTab,
      etf: etfTab,
    },
    warnings,
  };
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
