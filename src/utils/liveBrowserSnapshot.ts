import type { MarketSnapshotResponse } from '../types/market';
import {
  parseEastmoneyTreasuryYield,
  parseTencentQuotes,
  type EastmoneyTreasurySeries,
  type YahooQuoteSummary,
} from './marketParsers';
import {
  buildSnapshotFromSources,
  EASTMONEY_TREASURY_URL,
  mergeMetricLists,
  TENCENT_QUOTE_URL,
} from './snapshotBuilder';

const BROWSER_FETCH_TIMEOUT_MS = 8000;

async function fetchLiveTencentQuotes(): Promise<Record<string, YahooQuoteSummary> | null> {
  try {
    const response = await fetch(`${TENCENT_QUOTE_URL}&_=${Date.now()}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(BROWSER_FETCH_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const buffer = await response.arrayBuffer();
    let text: string;
    try {
      text = new TextDecoder('gbk').decode(buffer);
    } catch {
      text = new TextDecoder().decode(buffer);
    }
    const parsed = parseTencentQuotes(text);
    return Object.keys(parsed).length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

async function fetchLiveEastmoneyYields(): Promise<EastmoneyTreasurySeries | null> {
  try {
    const response = await fetch(`${EASTMONEY_TREASURY_URL}&_=${Date.now()}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(BROWSER_FETCH_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const json: unknown = await response.json();
    const parsed = parseEastmoneyTreasuryYield(json);
    return parsed.dgs10 || parsed.dgs2 ? parsed : null;
  } catch {
    return null;
  }
}

async function fetchStaticSnapshotBaseline(baseUrl: string): Promise<MarketSnapshotResponse | null> {
  try {
    const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
    const response = await fetch(`${normalizedBase}snapshot.json?t=${Date.now()}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(BROWSER_FETCH_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    return (await response.json()) as MarketSnapshotResponse;
  } catch {
    return null;
  }
}

/**
 * Fetches market snapshot with live browser-direct fallbacks so static deployments
 * (such as GitHub Pages) still get real-time Tencent Finance quotes and fresh
 * Eastmoney US Treasury yields on initial load and every manual refresh.
 */
export async function fetchMarketSnapshot(
  forceRefresh: boolean,
  baseUrl: string
): Promise<MarketSnapshotResponse> {
  // 1. Try local/self-hosted Express backend first when available
  try {
    const apiUrl = forceRefresh ? '/api/snapshot?refresh=1' : '/api/snapshot';
    const response = await fetch(apiUrl, {
      cache: 'no-store',
      signal: AbortSignal.timeout(3500),
    });
    const contentType = response.headers.get('content-type') ?? '';
    if (response.ok && contentType.includes('application/json')) {
      const serverData = (await response.json()) as MarketSnapshotResponse;
      if (serverData?.tabs) {
        return {
          ...serverData,
          syncMode: serverData.syncMode ?? 'live-server',
        };
      }
    }
  } catch {
    // Expected on static hosts like GitHub Pages; proceed to browser-direct live fetch.
  }

  // 2. Static host mode: load snapshot.json baseline + live CORS feeds in parallel
  const [baseline, liveQuotes, liveYields] = await Promise.all([
    fetchStaticSnapshotBaseline(baseUrl),
    fetchLiveTencentQuotes(),
    fetchLiveEastmoneyYields(),
  ]);

  if (!baseline && !liveQuotes && !liveYields) {
    throw new Error('All market snapshot sources failed.');
  }

  const liveSnapshot = buildSnapshotFromSources({
    dgs10: liveYields?.dgs10
      ? { series: liveYields.dgs10, source: '东方财富' }
      : null,
    dgs2: liveYields?.dgs2
      ? { series: liveYields.dgs2, source: '东方财富' }
      : null,
    dfii10: null,
    hyOas: null,
    quotes: liveQuotes ?? {},
    syncMode: liveQuotes || liveYields ? 'live-browser' : 'static-snapshot',
  });

  if (!baseline) {
    return liveSnapshot;
  }

  const hasLiveUpdates = Boolean(liveQuotes || liveYields);

  return {
    updatedAt: hasLiveUpdates ? new Date().toISOString() : baseline.updatedAt,
    cached: false,
    syncMode: hasLiveUpdates ? 'live-browser' : 'static-snapshot',
    tabs: {
      macro: mergeMetricLists(baseline.tabs.macro ?? [], liveSnapshot.tabs.macro),
      gold: mergeMetricLists(baseline.tabs.gold ?? [], liveSnapshot.tabs.gold),
      etf: mergeMetricLists(baseline.tabs.etf ?? [], liveSnapshot.tabs.etf),
    },
    warnings: hasLiveUpdates ? [] : baseline.warnings ?? [],
  };
}
