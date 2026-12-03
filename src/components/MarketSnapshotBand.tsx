import { useCallback, useEffect, useState } from 'react';
import { ArrowDownRight, Radio, RefreshCw } from 'lucide-react';
import type {
  MarketSnapshotResponse,
  MetricTone,
  SnapshotTabId,
} from '../types/market';
import { fetchMarketSnapshot } from '../utils/liveBrowserSnapshot';

interface MarketSnapshotBandProps {
  onFocusLink: (linkId: string) => void;
}

const AUTO_REFRESH_INTERVAL_MS = 2 * 60 * 1000;

const SNAPSHOT_TABS: Array<{ id: SnapshotTabId; label: string; zhLabel: string }> = [
  { id: 'macro', label: 'Macro & Rates', zhLabel: '宏观利率与信用' },
  { id: 'gold', label: 'Gold Factors', zhLabel: '黄金关键因子' },
  { id: 'etf', label: 'Core ETFs', zhLabel: '核心 ETF 成交' },
];

function getDeltaBadgeClass(tone: MetricTone): string {
  switch (tone) {
    case 'positive':
      return 'border-emerald-200/80 bg-emerald-50/90 text-emerald-700';
    case 'negative':
      return 'border-rose-200/80 bg-rose-50/90 text-rose-700';
    default:
      return 'border-slate-200 bg-slate-100/80 text-slate-600';
  }
}

function formatUpdatedClock(iso: string): string {
  try {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  } catch {
    return '';
  }
}

export function MarketSnapshotBand({ onFocusLink }: MarketSnapshotBandProps) {
  const [activeTab, setActiveTab] = useState<SnapshotTabId>('macro');
  const [snapshot, setSnapshot] = useState<MarketSnapshotResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSnapshot = useCallback(async (force = false) => {
    if (force) {
      setRefreshing(true);
    } else {
      setLoading((prev) => prev && !snapshot);
    }
    setError(null);

    try {
      const data = await fetchMarketSnapshot(force, import.meta.env.BASE_URL ?? '/');
      setSnapshot(data);
    } catch {
      setError('实时宏观与行情快照暂未拉取成功，请稍后重试。');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [snapshot]);

  useEffect(() => {
    loadSnapshot(false);
    // Only run initial fetch on mount; subsequent fetches come from timer or manual click.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadSnapshot(false);
      }
    }, AUTO_REFRESH_INTERVAL_MS);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        loadSnapshot(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [loadSnapshot]);

  const metrics = snapshot?.tabs[activeTab] ?? [];
  const isLive =
    snapshot?.syncMode === 'live-browser' || snapshot?.syncMode === 'live-server';

  return (
    <section
      aria-labelledby="snapshot-heading"
      data-testid="market-snapshot-band"
      className="mt-6 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
    >
      {/* Top strip header: switcher + live sync status & refresh */}
      <div className="flex flex-col justify-between gap-3 border-b border-slate-200/80 bg-slate-50/70 px-4 py-3 sm:px-5 md:flex-row md:items-center">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
          <div className="flex items-center gap-2">
            <h2
              id="snapshot-heading"
              className="shrink-0 whitespace-nowrap text-xs font-semibold tracking-tight text-slate-900"
            >
              实时市场快照
            </h2>
            {snapshot && (
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                  isLive
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-amber-200 bg-amber-50 text-amber-700'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isLive ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                  }`}
                  aria-hidden="true"
                />
                {isLive ? '实时直连' : '静态快照'}
              </span>
            )}
          </div>

          <div
            role="tablist"
            aria-label="市场快照分类"
            className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-0.5"
          >
            {SNAPSHOT_TABS.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`shrink-0 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    selected
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.zhLabel}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 text-xs text-slate-500 md:justify-end">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
            <Radio className="h-3 w-3 text-slate-400" aria-hidden="true" />
            <span>东方财富 · FRED · 腾讯财经</span>
            {snapshot?.updatedAt && (
              <span className="text-slate-400">· {formatUpdatedClock(snapshot.updatedAt)}</span>
            )}
          </span>
          <button
            type="button"
            onClick={() => loadSnapshot(true)}
            disabled={loading || refreshing}
            aria-label="刷新实时市场快照"
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <RefreshCw
              className={`h-3 w-3 ${refreshing ? 'animate-spin text-blue-600' : ''}`}
              aria-hidden="true"
            />
            <span>{refreshing ? '同步中' : '刷新'}</span>
          </button>
        </div>
      </div>

      {/* Body: Loading Skeleton / Error / 4-column hairline KPI grid */}
      {loading && !snapshot ? (
        <div
          aria-busy="true"
          className="grid grid-cols-1 divide-y divide-slate-200/80 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x"
        >
          {[0, 1, 2, 3].map((slot) => (
            <div key={slot} className="space-y-3 p-5">
              <div className="h-3.5 w-28 animate-pulse rounded bg-slate-200/80" />
              <div className="h-7 w-28 animate-pulse rounded bg-slate-200" />
              <div className="h-3 w-40 animate-pulse rounded bg-slate-100" />
            </div>
          ))}
        </div>
      ) : error && !snapshot ? (
        <div className="flex flex-col items-start justify-between gap-3 px-5 py-6 sm:flex-row sm:items-center">
          <p className="text-sm text-slate-600">{error}</p>
          <button
            type="button"
            onClick={() => loadSnapshot(true)}
            className="shrink-0 whitespace-nowrap rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            重新拉取
          </button>
        </div>
      ) : (
        <>
          <div
            role="tabpanel"
            data-testid={`snapshot-panel-${activeTab}`}
            className="grid grid-cols-1 divide-y divide-slate-200/80 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x"
          >
            {metrics.map((item, idx) => (
              <div
                key={item.id}
                className={`group flex flex-col justify-between p-4 sm:p-5 transition-colors hover:bg-slate-50/70 ${
                  idx >= 2 ? 'sm:border-t sm:border-slate-200/80 lg:border-t-0' : ''
                } ${idx % 2 === 1 ? 'sm:border-l sm:border-slate-200/80' : ''}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-700">{item.label}</span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-500">
                      {item.code}
                    </span>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-baseline gap-2 font-mono tabular-nums">
                    <span className="text-2xl font-bold tracking-tight text-slate-950">
                      {item.valueDisplay}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${getDeltaBadgeClass(
                        item.deltaTone
                      )}`}
                    >
                      {item.deltaDisplay}
                    </span>
                  </div>

                  <div className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500">
                    <span className="rounded border border-slate-200/80 bg-slate-50 px-1 py-0.2 text-[10px] font-medium text-slate-500">
                      {item.source}
                    </span>
                    <span className="truncate">{item.subtext}</span>
                  </div>
                </div>

                <div className="mt-3.5 border-t border-slate-100 pt-2.5">
                  <button
                    type="button"
                    onClick={() => onFocusLink(item.relatedLinkId)}
                    className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-slate-500 transition-colors hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <ArrowDownRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>关联看板：{item.relatedLinkLabel}</span>
                  </button>
                </div>
              </div>
            ))}

            {metrics.length === 0 && (
              <div className="col-span-full px-5 py-6 text-sm text-slate-500">
                该分类暂无可用的数据，请稍后刷新重试。
              </div>
            )}
          </div>

          {snapshot?.warnings && snapshot.warnings.length > 0 && (
            <div className="border-t border-amber-100 bg-amber-50/60 px-5 py-2 text-xs text-amber-800">
              {snapshot.warnings[0]}
            </div>
          )}
        </>
      )}
    </section>
  );
}
