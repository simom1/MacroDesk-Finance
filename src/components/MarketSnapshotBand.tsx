import { useCallback, useEffect, useState } from 'react';
import { ArrowDownRight, RefreshCw } from 'lucide-react';
import type {
  MarketSnapshotResponse,
  MetricTone,
  SnapshotTabId,
} from '../types/market';

interface MarketSnapshotBandProps {
  onFocusLink: (linkId: string) => void;
}

const SNAPSHOT_TABS: Array<{ id: SnapshotTabId; label: string; zhLabel: string }> = [
  { id: 'macro', label: 'Macro & Rates', zhLabel: '宏观利率与信用' },
  { id: 'gold', label: 'Gold Factors', zhLabel: '黄金关键因子' },
  { id: 'etf', label: 'Core ETFs', zhLabel: '核心 ETF 成交' },
];

function getDeltaColorClass(tone: MetricTone): string {
  switch (tone) {
    case 'positive':
      return 'text-emerald-700';
    case 'negative':
      return 'text-rose-700';
    default:
      return 'text-slate-500';
  }
}

function formatUpdatedClock(iso: string): string {
  try {
    const date = new Date(iso);
    return date.toLocaleTimeString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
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
      setLoading(true);
    }
    setError(null);

    try {
      const response = await fetch(force ? '/api/snapshot?refresh=1' : '/api/snapshot');
      if (!response.ok) {
        throw new Error('Market snapshot service returned an error.');
      }
      const data = (await response.json()) as MarketSnapshotResponse;
      setSnapshot(data);
    } catch {
      try {
        const fallbackUrl = `${import.meta.env.BASE_URL}snapshot.json`;
        const fallbackRes = await fetch(fallbackUrl);
        if (!fallbackRes.ok) {
          throw new Error('Static snapshot fallback not found.');
        }
        const fallbackData = (await fallbackRes.json()) as MarketSnapshotResponse;
        setSnapshot(fallbackData);
      } catch {
        setError('实时宏观与行情快照暂未拉取成功，请稍后重试。');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadSnapshot(false);
  }, [loadSnapshot]);

  const metrics = snapshot?.tabs[activeTab] ?? [];

  return (
    <section
      aria-labelledby="snapshot-heading"
      data-testid="market-snapshot-band"
      className="mt-7 overflow-hidden rounded-xl border border-slate-200/90 bg-white"
    >
      {/* Top strip header: switcher + quiet attribution & refresh */}
      <div className="flex flex-col justify-between gap-3 border-b border-slate-200/80 bg-slate-50/60 px-5 py-3.5 md:flex-row md:items-center">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h2
            id="snapshot-heading"
            className="shrink-0 whitespace-nowrap text-xs font-semibold tracking-tight text-slate-900"
          >
            每日投研快照 · Daily Snapshot
          </h2>

          <div
            role="tablist"
            aria-label="Market snapshot category"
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
                  className={`shrink-0 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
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
          <span className="font-mono tabular-nums">
            FRED · 腾讯财经
            {snapshot?.updatedAt ? ` · ${formatUpdatedClock(snapshot.updatedAt)}` : ''}
          </span>
          <button
            type="button"
            onClick={() => loadSnapshot(true)}
            disabled={loading || refreshing}
            aria-label="Refresh live market snapshot"
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:text-slate-950 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <RefreshCw
              className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>刷新</span>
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
            <div key={slot} className="space-y-2.5 p-5">
              <div className="h-3.5 w-28 animate-pulse rounded bg-slate-200/80" />
              <div className="h-7 w-24 animate-pulse rounded bg-slate-200" />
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
                className={`flex flex-col justify-between p-5 ${
                  idx >= 2 ? 'sm:border-t sm:border-slate-200/80 lg:border-t-0' : ''
                } ${idx % 2 === 1 ? 'sm:border-l sm:border-slate-200/80' : ''}`}
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-700">{item.label}</span>
                    <span className="font-mono text-slate-400">{item.code}</span>
                  </div>

                  <div className="mt-2.5 flex items-baseline gap-2.5 font-mono tabular-nums">
                    <span className="text-2xl font-semibold tracking-tight text-slate-950">
                      {item.valueDisplay}
                    </span>
                    <span className={`text-xs font-medium ${getDeltaColorClass(item.deltaTone)}`}>
                      {item.deltaDisplay}
                    </span>
                  </div>

                  <p className="mt-1.5 text-xs text-slate-500">{item.subtext}</p>
                </div>

                <div className="mt-3.5 pt-2.5 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => onFocusLink(item.relatedLinkId)}
                    className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-slate-500 transition-colors hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <ArrowDownRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>深度查看：{item.relatedLinkLabel}</span>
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
