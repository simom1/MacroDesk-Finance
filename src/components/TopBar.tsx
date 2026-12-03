import { Compass, SlidersHorizontal } from 'lucide-react';
import type { CategoryId, CategoryMeta } from '../types/links';

interface TopBarProps {
  categories: CategoryMeta[];
  categoryCounts: Record<CategoryId, number>;
  onNavigateCategory: (categoryId: CategoryId) => void;
  onOpenBatchConfig: () => void;
}

const DOT_COLOR: Record<CategoryId, string> = {
  macro: 'bg-blue-500',
  'etf-gold': 'bg-amber-500',
  'industry-tools': 'bg-emerald-500',
  'knowledge-base': 'bg-indigo-500',
};

export function TopBar({
  categories,
  categoryCounts,
  onNavigateCategory,
  onOpenBatchConfig,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/85 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <a
          href="#top"
          className="group flex shrink-0 items-center gap-2.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 rounded-md"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-white shadow-xs transition-colors group-hover:bg-blue-700">
            <Compass className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="text-[15px] font-bold tracking-tight text-slate-950">
            MacroDesk
          </span>
          <span className="hidden rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-slate-500 sm:inline-block">
            投研终端
          </span>
        </a>

        {/* Section navigation */}
        <nav
          aria-label="板块导航"
          className="hidden items-center gap-1 md:flex"
        >
          {categories.map((cat) => (
            <a
              key={cat.id}
              href={`#section-${cat.id}`}
              onClick={(e) => {
                e.preventDefault();
                onNavigateCategory(cat.id);
              }}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors duration-150 hover:bg-slate-100/80 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${DOT_COLOR[cat.id]}`}
                aria-hidden="true"
              />
              <span>{cat.zhTitle}</span>
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                {categoryCounts[cat.id]}
              </span>
            </a>
          ))}
        </nav>

        {/* Primary action */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpenBatchConfig}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs transition-colors duration-150 hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>管理链接</span>
          </button>
        </div>
      </div>
    </header>
  );
}
