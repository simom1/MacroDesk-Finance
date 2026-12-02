import { useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Link2,
  Lock,
  PanelRightOpen,
  Pencil,
  Pin,
} from 'lucide-react';
import type { FinanceLink } from '../types/links';
import { extractHostname, formatLinkIndex } from '../utils/linksLogic';

interface LinkCardProps {
  link: FinanceLink;
  featured?: boolean;
  highlighted?: boolean;
  onEdit: (link: FinanceLink) => void;
  onTogglePin: (linkId: string) => void;
  onPreview: (link: FinanceLink) => void;
}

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
      className={`group relative flex scroll-mt-24 flex-col justify-between rounded-xl border bg-white p-5 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-slate-400 hover:shadow-[0_10px_28px_-14px_rgba(15,23,42,0.16)] ${
        featured ? 'md:col-span-2' : ''
      } ${
        highlighted
          ? 'border-blue-500 ring-2 ring-blue-100'
          : 'border-slate-200/90'
      }`}
    >
      <div>
        {/* Top quiet unboxed metadata & utility icons */}
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2 text-xs text-slate-500">
            <span className="font-mono font-medium text-slate-400 tabular-nums">
              {indexLabel}
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            {hasUrl ? (
              <span className="truncate font-mono text-slate-600">
                {hostname}
              </span>
            ) : (
              <span className="truncate text-slate-400">待绑定原站链接</span>
            )}
          </div>

          <div className="relative z-10 flex shrink-0 items-center gap-0.5">
            {canPreview && (
              <button
                type="button"
                onClick={() => onPreview(link)}
                aria-label={`页内预览 ${link.title}`}
                title="页内抽屉预览"
                className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors duration-150 hover:bg-slate-100 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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
                className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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
              className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                link.pinned
                  ? 'text-blue-700 hover:bg-blue-50'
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
              className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Title & subtitle */}
        <h3 className="text-[16px] font-semibold leading-snug text-slate-900">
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
        <p className="mt-0.5 text-xs text-slate-500">{link.subtitle}</p>

        {/* Description */}
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          {link.description}
        </p>

        {/* Optional user note or password indicator (clean unboxed text) */}
        {(link.requiresPassword || (link.note && link.note.trim().length > 0)) && (
          <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            {link.requiresPassword && (
              <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                需原站密码
              </span>
            )}
            {link.requiresPassword && link.note && link.note.trim().length > 0 && (
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
            )}
            {link.note && link.note.trim().length > 0 && (
              <span className="truncate text-slate-600">{link.note}</span>
            )}
          </div>
        )}
      </div>

      {/* Bottom primary affordance row */}
      <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5">
        {hasUrl ? (
          <>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-blue-700 transition-colors duration-150 group-hover:text-blue-900">
              <span>访问原站</span>
              <span aria-hidden="true" className="font-normal text-blue-300">
                /
              </span>
              <span>Open</span>
              <ArrowUpRight
                className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                aria-hidden="true"
              />
            </span>
            {canPreview ? (
              <button
                type="button"
                onClick={() => onPreview(link)}
                className="relative z-10 whitespace-nowrap text-xs font-medium text-slate-400 transition-colors hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                {copied ? '已复制链接' : '页内预览'}
              </button>
            ) : (
              <span className="text-xs text-slate-400">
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
              <span aria-hidden="true" className="font-normal text-slate-300">
                /
              </span>
              <span>Set URL</span>
            </button>
            <span className="text-xs text-slate-400">点击粘贴网址</span>
          </>
        )}
      </div>
    </article>
  );
}
