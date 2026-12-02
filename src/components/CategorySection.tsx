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
      <div className="mb-5 flex flex-col justify-between gap-3 border-b border-slate-200/80 pb-4 sm:flex-row sm:items-end">
        <div className="flex items-start gap-3.5">
          <div
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${category.iconBg}`}
          >
            <CategoryIcon category={category.id} className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h2
                id={`heading-${category.id}`}
                className="text-lg font-semibold tracking-tight text-slate-900"
              >
                {category.title}
              </h2>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="text-sm font-medium text-slate-500">
                {category.zhTitle}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-500">{category.description}</p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 font-mono text-xs text-slate-500 tabular-nums">
          <span>
            {links.length} {links.length === 1 ? 'link' : 'links'}
          </span>
          <span aria-hidden="true" className="text-slate-300">
            /
          </span>
          <span>
            {linkedCount} linked
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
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
