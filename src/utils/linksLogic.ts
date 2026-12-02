import type {
  BatchParseItem,
  BatchParseResult,
  CategoryId,
  CategoryMeta,
  DeskStats,
  FilterCriteria,
  FinanceLink,
  StoredLinkOverride,
  UrlValidationResult,
} from '../types/links';

const DISALLOWED_PROTOCOL_RE = /^(javascript|data|vbscript|file):/i;
const HAS_PROTOCOL_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//;

export function normalizeAndValidateUrl(raw: string): UrlValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, normalized: '' };
  }

  if (DISALLOWED_PROTOCOL_RE.test(trimmed)) {
    return {
      valid: false,
      normalized: '',
      error: 'Only http:// and https:// URLs are supported.',
    };
  }

  if (/\s/.test(trimmed)) {
    return {
      valid: false,
      normalized: '',
      error: 'URL cannot contain spaces. Paste a valid web address.',
    };
  }

  const candidate = HAS_PROTOCOL_RE.test(trimmed) ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        valid: false,
        normalized: '',
        error: 'Only http:// and https:// URLs are supported.',
      };
    }

    const host = parsed.hostname;
    const isLocalhost = host === 'localhost' || host === '127.0.0.1';
    if (!isLocalhost && (!host.includes('.') || host.startsWith('.') || host.endsWith('.'))) {
      return {
        valid: false,
        normalized: '',
        error: 'Enter a valid domain name (for example, example.com).',
      };
    }

    return {
      valid: true,
      normalized: parsed.toString(),
    };
  } catch {
    return {
      valid: false,
      normalized: '',
      error: 'Invalid URL format. Check the address and try again.',
    };
  }
}

export function extractHostname(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(HAS_PROTOCOL_RE.test(trimmed) ? trimmed : `https://${trimmed}`);
    return parsed.hostname.replace(/^www\./i, '');
  } catch {
    return '';
  }
}

export function formatLinkIndex(index: number): string {
  return String(index).padStart(2, '0');
}

export function filterLinks(links: FinanceLink[], criteria: FilterCriteria): FinanceLink[] {
  const query = criteria.query.trim().toLowerCase();

  return links.filter((link) => {
    if (criteria.category !== 'all' && link.category !== criteria.category) {
      return false;
    }
    if (criteria.pinnedOnly && !link.pinned) {
      return false;
    }
    if (!query) {
      return true;
    }

    const indexText = formatLinkIndex(link.index);
    const haystack = [
      indexText,
      String(link.index),
      link.title,
      link.subtitle,
      link.description,
      link.url,
      link.note ?? '',
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(query);
  });
}

export interface GroupedCategorySection {
  category: CategoryMeta;
  links: FinanceLink[];
}

export function groupLinksByCategory(
  links: FinanceLink[],
  categories: CategoryMeta[],
  selectedCategory: CategoryId | 'all' = 'all'
): GroupedCategorySection[] {
  const activeCategories =
    selectedCategory === 'all'
      ? categories
      : categories.filter((cat) => cat.id === selectedCategory);

  return activeCategories
    .map((category) => ({
      category,
      links: links
        .filter((link) => link.category === category.id)
        .sort((a, b) => a.index - b.index),
    }))
    .filter((section) => section.links.length > 0);
}

export function computeDeskStats(links: FinanceLink[]): DeskStats {
  const total = links.length;
  const linked = links.filter((item) => item.url.trim().length > 0).length;
  const pinned = links.filter((item) => Boolean(item.pinned)).length;
  return {
    total,
    linked,
    pending: total - linked,
    pinned,
  };
}

export function mergeStoredLinks(
  defaults: FinanceLink[],
  stored: unknown
): FinanceLink[] {
  if (!Array.isArray(stored)) {
    return defaults.map((item) => ({ ...item }));
  }

  const overrideMap = new Map<string, StoredLinkOverride>();
  for (const entry of stored) {
    if (
      entry &&
      typeof entry === 'object' &&
      'id' in entry &&
      typeof (entry as StoredLinkOverride).id === 'string'
    ) {
      const typed = entry as StoredLinkOverride;
      overrideMap.set(typed.id, {
        id: typed.id,
        url: typeof typed.url === 'string' ? typed.url : '',
        note: typeof typed.note === 'string' ? typed.note : undefined,
        pinned: typeof typed.pinned === 'boolean' ? typed.pinned : undefined,
      });
    }
  }

  return defaults.map((item) => {
    const override = overrideMap.get(item.id);
    if (!override) {
      return { ...item };
    }
    const validation = normalizeAndValidateUrl(override.url);
    return {
      ...item,
      url: validation.valid ? validation.normalized : item.url,
      note: override.note !== undefined ? override.note : item.note,
      pinned: override.pinned !== undefined ? override.pinned : item.pinned,
    };
  });
}

export function serializeOverrides(links: FinanceLink[]): StoredLinkOverride[] {
  return links.map((item) => ({
    id: item.id,
    url: item.url,
    note: item.note ?? '',
    pinned: Boolean(item.pinned),
  }));
}

/**
 * Parses bulk pasted URL lines into targeted link updates.
 * Supports:
 *  - Numbered lines: "1. https://example.com" or "5) example.com" or "05: https://..."
 *  - Sequential raw URL lines (mapped to links 1..11 in order when unnumbered)
 */
export function parseBatchUrlLines(
  rawText: string,
  links: FinanceLink[]
): BatchParseResult {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const updates: BatchParseItem[] = [];
  const unmatchedLines: string[] = [];
  const linkByIndex = new Map<number, FinanceLink>(links.map((l) => [l.index, l]));
  const numberedLineRe = /^(\d{1,2})\s*[.):：、\-\s]\s*(.+)$/;

  let nextSequentialIndex = 1;

  for (const line of lines) {
    const numberedMatch = line.match(numberedLineRe);
    let targetLink: FinanceLink | undefined;
    let urlCandidate = '';

    if (numberedMatch) {
      const idx = Number.parseInt(numberedMatch[1], 10);
      targetLink = linkByIndex.get(idx);
      const rest = numberedMatch[2].trim();
      const extractedHttp = rest.match(/https?:\/\/\S+/i);
      urlCandidate = extractedHttp ? extractedHttp[0] : rest;
    } else {
      const extractedHttp = line.match(/https?:\/\/\S+/i);
      urlCandidate = extractedHttp ? extractedHttp[0] : line;
      targetLink = linkByIndex.get(nextSequentialIndex);
      nextSequentialIndex += 1;
    }

    if (!targetLink) {
      unmatchedLines.push(line);
      continue;
    }

    const validation = normalizeAndValidateUrl(urlCandidate);
    updates.push({
      linkId: targetLink.id,
      index: targetLink.index,
      title: targetLink.title,
      rawUrl: urlCandidate,
      normalizedUrl: validation.normalized,
      valid: validation.valid && validation.normalized.length > 0,
      error:
        validation.error ??
        (validation.normalized.length === 0 ? 'Empty URL.' : undefined),
    });
  }

  return { updates, unmatchedLines };
}
