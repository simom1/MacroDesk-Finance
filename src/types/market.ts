export type SnapshotTabId = 'macro' | 'gold' | 'etf';

export type MetricTone = 'positive' | 'negative' | 'neutral';

export interface SnapshotMetricItem {
  id: string;
  label: string;
  code: string;
  valueDisplay: string;
  deltaDisplay: string;
  deltaTone: MetricTone;
  subtext: string;
  source: 'FRED' | 'Yahoo Finance';
  relatedLinkId: string;
  relatedLinkLabel: string;
}

export interface MarketSnapshotResponse {
  updatedAt: string;
  cached: boolean;
  tabs: Record<SnapshotTabId, SnapshotMetricItem[]>;
  warnings: string[];
}
