export type SnapshotTabId = 'macro' | 'gold' | 'etf';

export type MetricTone = 'positive' | 'negative' | 'neutral';

export type MetricSource = 'FRED' | '腾讯财经' | '东方财富';

export type SnapshotSyncMode = 'live-server' | 'live-browser' | 'static-snapshot';

export interface SnapshotMetricItem {
  id: string;
  label: string;
  code: string;
  valueDisplay: string;
  deltaDisplay: string;
  deltaTone: MetricTone;
  subtext: string;
  source: MetricSource;
  relatedLinkId: string;
  relatedLinkLabel: string;
}

export interface MarketSnapshotResponse {
  updatedAt: string;
  cached: boolean;
  syncMode?: SnapshotSyncMode;
  tabs: Record<SnapshotTabId, SnapshotMetricItem[]>;
  warnings: string[];
}
