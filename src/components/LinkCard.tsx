import { useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Globe,
  Link2,
  Lock,
  PanelRightOpen,
  Pencil,
  Pin,
} from 'lucide-react';
import type { CategoryId, FinanceLink } from '../types/links';
import { extractHostname, formatLinkIndex } from '../utils/linksLogic';

interface LinkCardProps {
  link: FinanceLink;
  featured?: boolean;
  highlighted?: boolean;
  onEdit: (link: FinanceLink) => void;
  onTogglePin: (linkId: string) => void;
  onPreview: (link: FinanceLink) => void;
}

const CATEGORY_HOVER_ACCENT: Record<CategoryId, string> = {
  macro: 'hover:border-blue-300/90',
  'etf-gold': 'hover:border-amber-300/90',
  'industry-tools': 'hover:border-emerald-300/90',
  'knowledge-base': 'hover:border-indigo-300/90',
};

const CATEGORY_TOP_BAR: Record<CategoryId, string> = {
  macro: 'group-hover:bg-blue-500',
  'etf-gold': 'group-hover:bg-amber-500',
  'industry-tools': 'group-hover:bg-emerald-500',
  'knowledge-base': 'group-hover:bg-indigo-500',
};

export function LinkCard({
  link,
  featured = false,
  highlighted = false,
  onEdit,
  onTogglePin,
  onPreview,
}: LinkCardProps) {
  const [copied, setCopied] = useState(false);

  const hasUrl = link.url.trim().length > 0;
  const hostname = extractHostname(link.url);
  const indexLabel = formatLinkIndex(link.index);
  const canPreview = hasUrl && Boolean(link.embedAllowed);

  const handleCopy = async () => {
    if (!hasUrl) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard API unavailable in restricted contexts; fail quietly.
    }
  };

  return (
    <article
      id={`card-${link.id}`}
      data-testid={`link-card-${link.id}`}
      className={`group relative flex scroll-mt-24 flex-col justify-between overflow-hidden rounded-2xl border bg-white p-5 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:shadow-[0_12px_30px_-14px_rgba(15,23,42,0.16)] ${
        CATEGORY_HOVER_ACCENT[link.category]
      } ${featured ? 'md:col-span-2 lg:col-span-3' : ''} ${
        highlighted
          ? 'border-blue-500 ring-2 ring-blue-100'
          : link.pinned
          ? 'border-blue-200/90 bg-gradient-to-b from-blue-50/25 to-white'
          : 'border-slate-200/90'
      }`}
    >
      {/* Subtle top accent stripe on hover */}
      <span
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-[2.5px] transition-colors duration-200 ${
          highlighted
            ? 'bg-blue-600'
            : link.pinned
            ? 'bg-blue-500/75'
            : `bg-transparent ${CATEGORY_TOP_BAR[link.category]}`
        }`}
      />

      <div className={featured ? 'lg:flex lg:items-start lg:justify-between lg:gap-8' : ''}>
        <div className="min-w-0 flex-1">
          {/* Top metadata & utility icons */}
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2 text-xs">
              <span className="inline-flex h-5 items-center rounded-md bg-slate-100 px-1.5 font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                {indexLabel}
              </span>
              {hasUrl ? (
                <span className="inline-flex min-w-0 items-center gap-1 truncate font-mono text-[11px] text-slate-500">
                  <Globe className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                  <span className="truncate">{hostname}</span>
                </span>
              ) : (
                <span className="truncate text-xs text-slate-400">待绑定原站链接</span>
              )}
            </div>

            <div className="relative z-10 flex shrink-0 items-center gap-0.5">
              {canPreview && (
                <button
                  type="button"
                  onClick={() => onPreview(link)}
                  aria-label={`页内预览 ${link.title}`}
                  title="页内抽屉预览"
                  className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors duration-150 hover:bg-slate-100 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <PanelRightOpen className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
              {hasUrl && (
                <button
                  type="button"
                  onClick={handleCopy}
                  aria-label={copied ? `已复制 ${link.title} 链接` : `复制 ${link.title} 链接`}
                  title="复制原站链接"
                  className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => onTogglePin(link.id)}
                aria-label={link.pinned ? `取消置顶 ${link.title}` : `置顶 ${link.title}`}
                aria-pressed={Boolean(link.pinned)}
                title={link.pinned ? '取消置顶' : '置顶常用'}
                className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  link.pinned
                    ? 'bg-blue-50 text-blue-700 hover:bg-blue-100/80'
                    : 'text-slate-400 hover:bg-slate-100 hover:text-slate-800'
                }`}
              >
                <Pin
                  className={`h-3.5 w-3.5 ${link.pinned ? 'fill-current' : ''}`}
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                onClick={() => onEdit(link)}
                aria-label={`编辑 ${link.title} 原站链接`}
                title="配置或修改链接"
                className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Title & subtitle */}
          <h3 className="text-[16px] font-semibold leading-snug text-slate-950">
            {hasUrl ? (
              <a
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="transition-colors duration-150 after:absolute after:inset-0 after:content-[''] group-hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                {link.title}
              </a>
            ) : (
              <span>{link.title}</span>
            )}
          </h3>
          <p className="mt-0.5 text-xs font-medium text-slate-400">{link.subtitle}</p>

          {/* Description */}
          <p className="mt-2.5 text-[13.5px] leading-relaxed text-slate-600">
            {link.description}
          </p>

          {/* Capability chips & user note */}
          {(link.requiresPassword || link.pinned || (link.note && link.note.trim().length > 0)) && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
              {link.pinned && (
                <span className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50/80 px-1.5 py-0.5 font-medium text-blue-700">
                  已置顶
                </span>
              )}
              {link.requiresPassword && (
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-medium text-amber-800">
                  <Lock className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                  需原站密码
                </span>
              )}
              {link.note && link.note.trim().length > 0 && (
                <span className="inline-flex max-w-full items-center truncate rounded-md border border-slate-200/80 bg-slate-50 px-2 py-0.5 text-slate-600">
                  {link.note}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom primary affordance row */}
      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
        {hasUrl ? (
          <>
            <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-blue-700 transition-colors duration-150 group-hover:text-blue-900">
              <span>访问原站</span>
              <ArrowUpRight
                className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                aria-hidden="true"
              />
            </span>
            {canPreview ? (
              <button
                type="button"
                onClick={() => onPreview(link)}
                className="relative z-10 inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-200/90 bg-slate-50/80 px-2 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-blue-200 hover:bg-blue-50/60 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <PanelRightOpen className="h-3 w-3" aria-hidden="true" />
                <span>{copied ? '已复制链接' : '页内预览'}</span>
              </button>
            ) : (
              <span className="text-[11px] font-medium text-slate-400">
                {copied ? '已复制链接' : '新窗口直达'}
              </span>
            )}
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => onEdit(link)}
              aria-label={`绑定 ${link.title} 原站链接`}
              className="relative z-10 inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-slate-700 transition-colors duration-150 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>绑定原站链接</span>
            </button>
            <span className="text-xs text-slate-400">点击配置网址</span>
          </>
        )}
      </div>
    </article>
  );
}
