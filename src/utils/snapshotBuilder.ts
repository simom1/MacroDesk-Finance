import type {
  MarketSnapshotResponse,
  MetricSource,
  SnapshotMetricItem,
  SnapshotSyncMode,
} from '../types/market';
import {
  computeYieldCurveSpread,
  formatBpsDelta,
  formatPctDelta,
  formatTurnover,
  getToneFromNumber,
  type FredSeriesSummary,
  type YahooQuoteSummary,
} from './marketParsers';

export const TENCENT_SYMBOLS = {
  GOLD: 'hf_GC',
  DXY: 'whUSDX',
  ETF_CSI300: 'sh510300',
  ETF_GOLD_CN: 'sh518880',
  ETF_SPY: 'usSPY',
  ETF_TLT: 'usTLT',
} as const;

export const TENCENT_QUOTE_URL = `https://qt.gtimg.cn/q=${Object.values(TENCENT_SYMBOLS).join(',')}`;

export const EASTMONEY_TREASURY_URL =
  'https://datacenter-web.eastmoney.com/api/data/v1/get?reportName=RPTA_WEB_TREASURYYIELD&columns=SOLAR_DATE,EMG00001306,EMG00001310,EMG01339436&pageSize=10&sortColumns=SOLAR_DATE&sortTypes=-1';

export interface SourcedSeries {
  series: FredSeriesSummary;
  source: MetricSource;
}

export function pickNewerSeries(
  fred: FredSeriesSummary | null,
  eastmoney: FredSeriesSummary | null
): SourcedSeries | null {
  if (fred && eastmoney) {
    if (eastmoney.latest.date > fred.latest.date) {
      return { series: eastmoney, source: '东方财富' };
    }
    return { series: fred, source: 'FRED' };
  }
  if (fred) return { series: fred, source: 'FRED' };
  if (eastmoney) return { series: eastmoney, source: '东方财富' };
  return null;
}

export interface SnapshotBuildInputs {
  dgs10: SourcedSeries | null;
  dgs2: SourcedSeries | null;
  dfii10: FredSeriesSummary | null;
  hyOas: FredSeriesSummary | null;
  quotes: Record<string, YahooQuoteSummary>;
  syncMode: SnapshotSyncMode;
  warnings?: string[];
  updatedAt?: string;
}

function compactMetrics(items: Array<SnapshotMetricItem | null>): SnapshotMetricItem[] {
  return items.filter((item): item is SnapshotMetricItem => item !== null);
}

export function buildSnapshotFromSources(inputs: SnapshotBuildInputs): MarketSnapshotResponse {
  const { dgs10, dgs2, dfii10, hyOas, quotes, syncMode, warnings = [], updatedAt } = inputs;

  const gold = quotes[TENCENT_SYMBOLS.GOLD] ?? null;
  const dxy = quotes[TENCENT_SYMBOLS.DXY] ?? null;
  const csi300Etf = quotes[TENCENT_SYMBOLS.ETF_CSI300] ?? null;
  const cnGoldEtf = quotes[TENCENT_SYMBOLS.ETF_GOLD_CN] ?? null;
  const spyEtf = quotes[TENCENT_SYMBOLS.ETF_SPY] ?? null;
  const tltEtf = quotes[TENCENT_SYMBOLS.ETF_TLT] ?? null;

  const spread = computeYieldCurveSpread(dgs10?.series ?? null, dgs2?.series ?? null);
  const spreadSource: MetricSource =
    dgs10?.source === '东方财富' && dgs2?.source === '东方财富' ? '东方财富' : 'FRED';

  const macroTab = compactMetrics([
    dgs10
      ? {
          id: 'us10y',
          label: '美债 10Y 收益率',
          code: 'DGS10',
          valueDisplay: `${dgs10.series.latest.value.toFixed(2)}%`,
          deltaDisplay: formatBpsDelta(dgs10.series.deltaBps),
          deltaTone: getToneFromNumber(dgs10.series.deltaBps, true),
          subtext: `截至 ${dgs10.series.latest.date} · 全球资产定价锚`,
          source: dgs10.source,
          relatedLinkId: 'irates',
          relatedLinkLabel: 'iRates 利率看板',
        }
      : null,
    dgs2
      ? {
          id: 'us2y',
          label: '美债 2Y 收益率',
          code: 'DGS2',
          valueDisplay: `${dgs2.series.latest.value.toFixed(2)}%`,
          deltaDisplay: formatBpsDelta(dgs2.series.deltaBps),
          deltaTone: getToneFromNumber(dgs2.series.deltaBps, true),
          subtext: `截至 ${dgs2.series.latest.date} · 政策利率预期`,
          source: dgs2.source,
          relatedLinkId: 'irates',
          relatedLinkLabel: 'iRates 利率看板',
        }
      : null,
    spread
      ? {
          id: 'us10y2y',
          label: '10Y–2Y 期限利差',
          code: 'T10Y2Y',
          valueDisplay: `${spread.spreadBps > 0 ? '+' : ''}${spread.spreadBps} bps`,
          deltaDisplay: formatBpsDelta(spread.deltaBps),
          deltaTone: getToneFromNumber(spread.deltaBps),
          subtext: `截至 ${spread.date} · 曲线陡峭度`,
          source: spreadSource,
          relatedLinkId: 'michael-kiley',
          relatedLinkLabel: 'Michael T. Kiley',
        }
      : null,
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
      : null,
  ]);

  const goldTab = compactMetrics([
    gold
      ? {
          id: 'comex-gold',
          label: 'COMEX 黄金主力',
          code: 'GC=F',
          valueDisplay: `$${gold.price.toLocaleString('en-US', {
            minimumFractionDigits: 1,
            maximumFractionDigits: 1,
          })}`,
          deltaDisplay: formatPctDelta(gold.changePct),
          deltaTone: getToneFromNumber(gold.changePct),
          subtext: `${gold.marketDate} · 国际金价基准 (USD/oz)`,
          source: '腾讯财经',
          relatedLinkId: 'gold-historical-factors',
          relatedLinkLabel: '金价历史因子全景回溯',
        }
      : null,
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
      : null,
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
      : null,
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
      : null,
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
      : null,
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
      : null,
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
      : null,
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
      : null,
  ]);

  return {
    updatedAt: updatedAt ?? new Date().toISOString(),
    cached: false,
    syncMode,
    tabs: {
      macro: macroTab,
      gold: goldTab,
      etf: etfTab,
    },
    warnings,
  };
}

/**
 * Merges live metrics onto a baseline snapshot by metric `id` while preserving
 * canonical order (new metrics replace older ones with the same id).
 */
export function mergeMetricLists(
  baseline: SnapshotMetricItem[],
  live: SnapshotMetricItem[]
): SnapshotMetricItem[] {
  if (live.length === 0) return baseline;
  const liveMap = new Map<string, SnapshotMetricItem>(live.map((m) => [m.id, m]));
  const merged = baseline.map((item) => liveMap.get(item.id) ?? item);

  const existingIds = new Set(baseline.map((item) => item.id));
  for (const item of live) {
    if (!existingIds.has(item.id)) {
      merged.push(item);
    }
  }
  return merged;
}
