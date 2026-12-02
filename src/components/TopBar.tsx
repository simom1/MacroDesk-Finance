import type { CategoryId, CategoryMeta } from '../types/links';

interface TopBarProps {
  categories: CategoryMeta[];
  onNavigateCategory: (categoryId: CategoryId) => void;
  onOpenBatchConfig: () => void;
}

export function TopBar({
  categories,
  onNavigateCategory,
  onOpenBatchConfig,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-element brand wordmark */}
        <a
          href="#top"
          className="shrink-0 whitespace-nowrap text-base font-bold tracking-tight text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
        >
          MacroDesk
        </a>

        {/* Zone 2: 4 concise single-line section links */}
        <nav
          aria-label="Section navigation"
          className="hidden items-center gap-6 md:flex"
        >
          {categories.map((cat) => (
            <a
              key={cat.id}
              href={`#section-${cat.id}`}
              onClick={() => onNavigateCategory(cat.id)}
              className="shrink-0 whitespace-nowrap text-sm font-medium text-slate-600 underline-offset-4 transition-colors duration-150 hover:text-slate-950 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              {cat.shortTitle}
            </a>
          ))}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex shrink-0 items-center">
          <button
            type="button"
            onClick={onOpenBatchConfig}
            className="shrink-0 whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors duration-150 hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            Configure URLs
          </button>
        </div>
      </div>
    </header>
  );
}
