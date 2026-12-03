import { useEffect, useMemo, useRef, useState } from 'react';
import { Pin, Search, Sparkles, X } from 'lucide-react';
import { CATEGORIES, DEFAULT_LINKS } from './data/defaultLinks';
import { BatchConfigModal } from './components/BatchConfigModal';
import { CategoryIcon } from './components/CategoryIcon';
import { CategorySection } from './components/CategorySection';
import { EditLinkModal } from './components/EditLinkModal';
import { LinkCard } from './components/LinkCard';
import { MarketSnapshotBand } from './components/MarketSnapshotBand';
import { PreviewDrawer } from './components/PreviewDrawer';
import { TopBar } from './components/TopBar';
import type { CategoryId, FinanceLink } from './types/links';
import {
  computeDeskStats,
  filterLinks,
  groupLinksByCategory,
  mergeStoredLinks,
  serializeOverrides,
} from './utils/linksLogic';

const STORAGE_KEY = 'macrodesk_links_v2';

function loadInitialLinks(): FinanceLink[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_LINKS.map((item) => ({ ...item }));
    const parsed: unknown = JSON.parse(raw);
    return mergeStoredLinks(DEFAULT_LINKS, parsed);
  } catch {
    return DEFAULT_LINKS.map((item) => ({ ...item }));
  }
}

export default function App() {
  const [links, setLinks] = useState<FinanceLink[]>(loadInitialLinks);
  const [selectedCategory, setSelectedCategory] = useState<CategoryId | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [editingLink, setEditingLink] = useState<FinanceLink | null>(null);
  const [previewingLink, setPreviewingLink] = useState<FinanceLink | null>(null);
  const [highlightedLinkId, setHighlightedLinkId] = useState<string | null>(null);
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(serializeOverrides(links))
      );
    } catch {
      // Ignore storage quota / private-mode write errors gracefully.
    }
  }, [links]);

  // Keyboard shortcuts: '/' or Cmd/Ctrl+K focuses search; Esc clears search when focused
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (editingLink || previewingLink || batchModalOpen) return;
      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;

      if ((event.key === 'k' || event.key === 'K') && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (event.key === '/' && !isTyping) {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editingLink, previewingLink, batchModalOpen]);

  const stats = useMemo(() => computeDeskStats(links), [links]);

  const pinnedLinks = useMemo(
    () => links.filter((item) => Boolean(item.pinned)).sort((a, b) => a.index - b.index),
    [links]
  );

  const filteredLinks = useMemo(
    () =>
      filterLinks(links, {
        category: selectedCategory,
        query: searchQuery,
        pinnedOnly,
      }),
    [links, selectedCategory, searchQuery, pinnedOnly]
  );

  const groupedSections = useMemo(
    () => groupLinksByCategory(filteredLinks, CATEGORIES, selectedCategory),
    [filteredLinks, selectedCategory]
  );

  const categoryCounts = useMemo(() => {
    const map: Record<CategoryId, number> = {
      macro: 0,
      'etf-gold': 0,
      'industry-tools': 0,
      'knowledge-base': 0,
    };
    for (const item of links) {
      map[item.category] += 1;
    }
    return map;
  }, [links]);

  const handleNavigateCategory = (categoryId: CategoryId) => {
    setSelectedCategory('all');
    setPinnedOnly(false);
    setSearchQuery('');
    window.setTimeout(() => {
      const target = document.getElementById(`section-${categoryId}`);
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  };

  const handleFocusLink = (linkId: string) => {
    setSelectedCategory('all');
    setPinnedOnly(false);
    setSearchQuery('');
    setHighlightedLinkId(linkId);
    window.setTimeout(() => {
      const target = document.getElementById(`card-${linkId}`);
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 40);
    window.setTimeout(() => {
      setHighlightedLinkId((current) => (current === linkId ? null : current));
    }, 2400);
  };

  const handleTogglePin = (linkId: string) => {
    setLinks((prev) =>
      prev.map((item) =>
        item.id === linkId ? { ...item, pinned: !item.pinned } : item
      )
    );
  };

  const handleSaveSingleLink = (linkId: string, url: string, note: string) => {
    setLinks((prev) =>
      prev.map((item) =>
        item.id === linkId ? { ...item, url, note } : item
      )
    );
  };

  const handleSaveBatchUrls = (urlUpdates: Record<string, string>) => {
    setLinks((prev) =>
      prev.map((item) =>
        item.id in urlUpdates ? { ...item, url: urlUpdates[item.id] } : item
      )
    );
  };

  const handleExportJson = () =>
    JSON.stringify(serializeOverrides(links), null, 2);

  const handleImportJson = (rawJson: string): { ok: boolean; message: string } => {
    try {
      const parsed: unknown = JSON.parse(rawJson);
      if (!Array.isArray(parsed)) {
        return { ok: false, message: 'JSON 格式无效：需要包含链接条目的数组。' };
      }
      setLinks(mergeStoredLinks(DEFAULT_LINKS, parsed));
      return { ok: true, message: '已成功导入链接配置。' };
    } catch {
      return { ok: false, message: '无法解析 JSON 文件，请检查内容后重试。' };
    }
  };

  const handleResetDefaults = () => {
    setLinks(DEFAULT_LINKS.map((item) => ({ ...item })));
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
  };

  const clearAllFilters = () => {
    setSelectedCategory('all');
    setSearchQuery('');
    setPinnedOnly(false);
  };

  const defaultUrlForEditing = editingLink
    ? DEFAULT_LINKS.find((item) => item.id === editingLink.id)?.url ?? ''
    : '';

  const showPinnedShelf =
    pinnedLinks.length > 0 &&
    selectedCategory === 'all' &&
    !pinnedOnly &&
    searchQuery.trim() === '';

  return (
    <div id="top" className="min-h-screen bg-[#f6f8fb] text-slate-900">
      {/* Subtle editorial header ambient tint */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-14 h-80 bg-[radial-gradient(1100px_320px_at_50%_-80px,rgba(37,99,235,0.075),transparent)]"
      />

      <TopBar
        categories={CATEGORIES}
        categoryCounts={categoryCounts}
        onNavigateCategory={handleNavigateCategory}
        onOpenBatchConfig={() => setBatchModalOpen(true)}
      />

      <main className="relative mx-auto max-w-6xl px-4 pb-20 pt-7 sm:px-6 lg:px-8">
        {/* Editorial Hero Header + Quiet Tabular Summary */}
        <section className="pb-6">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-blue-200/80 bg-blue-50/80 px-2.5 py-0.5 text-[11px] font-medium text-blue-700">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                <span>Macro · ETF & Gold · AI Infra · Research</span>
              </div>
              <h1 className="text-balance text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
                投研原站导航台
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600 sm:text-[15px]">
                一站式直达宏观利率、ETF 与黄金、AI 产业链与数据中心基建及投研知识库。支持实时行情直连、页内抽屉预览与常用置顶。
              </p>
            </div>

            <div
              data-testid="desk-summary"
              className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2 font-mono text-xs text-slate-500 shadow-2xs tabular-nums"
            >
              <span>
                <strong className="font-semibold text-slate-900">{stats.total}</strong> 站点
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>
                <strong className="font-semibold text-slate-900">{CATEGORIES.length}</strong> 板块
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>
                <strong className="font-semibold text-blue-700">{stats.linked}</strong>/{stats.total} 已配置
              </span>
              {stats.pinned > 0 && (
                <>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span>
                    <strong className="font-semibold text-slate-900">{stats.pinned}</strong> 置顶
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Upper Layer: Live Daily Market Snapshot */}
          <MarketSnapshotBand onFocusLink={handleFocusLink} />

          {/* Workspace Filter & Search Bar */}
          <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-slate-200/85 bg-white/90 p-3 shadow-2xs lg:flex-row lg:items-center lg:justify-between">
            {/* Interactive Category Segmented Controls */}
            <div
              role="group"
              aria-label="按板块筛选"
              className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:pb-0"
            >
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('all');
                  setPinnedOnly(false);
                }}
                aria-pressed={selectedCategory === 'all' && !pinnedOnly}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  selectedCategory === 'all' && !pinnedOnly
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'border border-slate-200/90 bg-slate-50/70 text-slate-600 hover:border-slate-300 hover:bg-white hover:text-slate-900'
                }`}
              >
                <span>全部</span>
                <span className="font-mono opacity-75 tabular-nums">{stats.total}</span>
              </button>

              {CATEGORIES.map((cat) => {
                const isActive = selectedCategory === cat.id && !pinnedOnly;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat.id);
                      setPinnedOnly(false);
                    }}
                    aria-pressed={isActive}
                    className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      isActive
                        ? 'bg-slate-900 text-white shadow-2xs'
                        : 'border border-slate-200/90 bg-slate-50/70 text-slate-600 hover:border-slate-300 hover:bg-white hover:text-slate-900'
                    }`}
                  >
                    <CategoryIcon category={cat.id} className="h-3.5 w-3.5" />
                    <span>{cat.zhTitle}</span>
                    <span className="font-mono opacity-70 tabular-nums">
                      {categoryCounts[cat.id]}
                    </span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setPinnedOnly((prev) => !prev)}
                aria-pressed={pinnedOnly}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  pinnedOnly
                    ? 'bg-blue-700 text-white shadow-2xs'
                    : 'border border-slate-200/90 bg-slate-50/70 text-slate-600 hover:border-slate-300 hover:bg-white hover:text-slate-900'
                }`}
              >
                <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                <span>常用置顶</span>
                <span className="font-mono opacity-75 tabular-nums">{stats.pinned}</span>
              </button>
            </div>

            {/* Live Client-Side Search */}
            <div className="relative w-full shrink-0 lg:w-64">
              <label htmlFor="desk-search" className="sr-only">
                搜索投研原站
              </label>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                id="desk-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setSearchQuery('');
                    e.currentTarget.blur();
                  }
                }}
                placeholder="筛选名称、域名或备注..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-1.5 pl-9 pr-12 text-xs text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="清空搜索"
                  className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : (
                <kbd
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-400"
                >
                  /
                </kbd>
              )}
            </div>
          </div>
        </section>

        {/* Pinned Quick-Launch Shelf when pinned items exist */}
        {showPinnedShelf && (
          <section
            aria-label="常用置顶"
            className="mb-10 rounded-2xl border border-blue-200/70 bg-blue-50/35 p-4 sm:p-5"
          >
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Pin className="h-3.5 w-3.5 text-blue-700 fill-current" aria-hidden="true" />
                <h2 className="text-sm font-bold text-slate-900">常用置顶 · Quick Access</h2>
              </div>
              <span className="font-mono text-[11px] text-blue-700 tabular-nums">
                {pinnedLinks.length} pinned
              </span>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {pinnedLinks.map((link) => (
                <LinkCard
                  key={`pinned-${link.id}`}
                  link={link}
                  highlighted={highlightedLinkId === link.id}
                  onEdit={(item) => setEditingLink(item)}
                  onTogglePin={handleTogglePin}
                  onPreview={(item) => setPreviewingLink(item)}
                />
              ))}
            </div>
          </section>
        )}

        {/* Categorized Sections or Clean Empty State */}
        {groupedSections.length > 0 ? (
          <div className="space-y-10" data-testid="sections-container">
            {groupedSections.map((section) => (
              <CategorySection
                key={section.category.id}
                category={section.category}
                links={section.links}
                highlightedLinkId={highlightedLinkId}
                onEditLink={(item) => setEditingLink(item)}
                onTogglePin={handleTogglePin}
                onPreviewLink={(item) => setPreviewingLink(item)}
              />
            ))}
          </div>
        ) : (
          <section
            data-testid="empty-state"
            className="rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center"
          >
            <p className="text-base font-semibold text-slate-900">
              {pinnedOnly && stats.pinned === 0
                ? '暂无置顶看板'
                : '未找到匹配的看板'}
            </p>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
              {pinnedOnly && stats.pinned === 0
                ? '点击任意卡片右上角的图钉图标，即可将高频使用的宏观、AI 或 ETF 看板置顶在此处。'
                : `尝试更换关键词，或清空当前筛选条件查看全部 ${stats.total} 个原站入口。`}
            </p>
            <button
              type="button"
              onClick={clearAllFilters}
              className="mt-5 whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              清空筛选条件
            </button>
          </section>
        )}
      </main>

      <footer className="border-t border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-2 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <span>MacroDesk · 个人投研原站直达目录（按 `/` 快速搜索）</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setBatchModalOpen(true)}
              className="font-medium text-slate-600 underline-offset-4 hover:text-slate-900 hover:underline"
            >
              管理 / 导出链接配置
            </button>
          </div>
        </div>
      </footer>

      <EditLinkModal
        key={editingLink?.id ?? 'closed'}
        link={editingLink}
        defaultUrl={defaultUrlForEditing}
        onClose={() => setEditingLink(null)}
        onSave={handleSaveSingleLink}
      />

      <PreviewDrawer
        link={previewingLink}
        onClose={() => setPreviewingLink(null)}
      />

      <BatchConfigModal
        open={batchModalOpen}
        links={links}
        categories={CATEGORIES}
        onClose={() => setBatchModalOpen(false)}
        onSaveAll={handleSaveBatchUrls}
        onImportJson={handleImportJson}
        onExportJson={handleExportJson}
        onResetDefaults={handleResetDefaults}
      />
    </div>
  );
}
