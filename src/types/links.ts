export type CategoryId = 'macro' | 'etf-gold' | 'industry-tools' | 'knowledge-base';

export interface CategoryMeta {
  id: CategoryId;
  title: string;
  shortTitle: string;
  zhTitle: string;
  description: string;
  accentText: string;
  iconBg: string;
}

export interface FinanceLink {
  id: string;
  index: number;
  category: CategoryId;
  title: string;
  subtitle: string;
  description: string;
  url: string;
  requiresPassword?: boolean;
  embedAllowed?: boolean;
  urlHint: string;
  note?: string;
  pinned?: boolean;
  defaultVerified?: boolean;
}

export interface StoredLinkOverride {
  id: string;
  url: string;
  note?: string;
  pinned?: boolean;
}

export interface FilterCriteria {
  category: CategoryId | 'all';
  query: string;
  pinnedOnly: boolean;
}

export interface UrlValidationResult {
  valid: boolean;
  normalized: string;
  error?: string;
}

export interface BatchParseItem {
  linkId: string;
  index: number;
  title: string;
  rawUrl: string;
  normalizedUrl: string;
  valid: boolean;
  error?: string;
}

export interface BatchParseResult {
  updates: BatchParseItem[];
  unmatchedLines: string[];
}

export interface DeskStats {
  total: number;
  linked: number;
  pending: number;
  pinned: number;
}
