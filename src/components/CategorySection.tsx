import type { CategoryMeta, FinanceLink } from '../types/links';
import { CategoryIcon } from './CategoryIcon';
import { LinkCard } from './LinkCard';

interface CategorySectionProps {
  category: CategoryMeta;
  links: FinanceLink[];
  highlightedLinkId: string | null;
  onEditLink: (link: FinanceLink) => void;
  onTogglePin: (linkId: string) => void;
  onPreviewLink: (link: FinanceLink) => void;
}

export function CategorySection({
  category,
  links,
  highlightedLinkId,
  onEditLink,
  onTogglePin,
  onPreviewLink,
}: CategorySectionProps) {
  const linkedCount = links.filter((item) => item.url.trim().length > 0).length;

  return (
    <section
      id={`section-${category.id}`}
      aria-labelledby={`heading-${category.id}`}
      className="scroll-mt-20"
    >
      <div className="mb-4 flex flex-col justify-between gap-2.5 border-b border-slate-200/80 pb-3.5 sm:flex-row sm:items-end">
        <div className="flex items-start gap-3">
          <div
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${category.iconBg}`}
          >
            <CategoryIcon category={category.id} className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <h2
                id={`heading-${category.id}`}
                className="text-base font-bold tracking-tight text-slate-950 sm:text-lg"
              >
                {category.zhTitle}
              </h2>
              <span className="font-mono text-xs font-medium text-slate-400">
                {category.title}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">{category.description}</p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1 font-mono text-[11px] text-slate-500 tabular-nums">
          <span className="font-semibold text-slate-800">{linkedCount}</span>
          <span>/</span>
          <span>{links.length} 已就绪</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {links.map((link) => (
          <LinkCard
            key={link.id}
            link={link}
            featured={links.length === 1}
            highlighted={highlightedLinkId === link.id}
            onEdit={onEditLink}
            onTogglePin={onTogglePin}
            onPreview={onPreviewLink}
          />
        ))}
      </div>
    </section>
  );
}
