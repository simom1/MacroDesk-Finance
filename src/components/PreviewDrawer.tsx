import { useEffect, useState } from 'react';
import { ArrowUpRight, RefreshCw, X } from 'lucide-react';
import type { FinanceLink } from '../types/links';
import {
  extractHostname,
  formatLinkIndex,
  normalizeAndValidateUrl,
} from '../utils/linksLogic';

interface PreviewDrawerProps {
  link: FinanceLink | null;
  onClose: () => void;
}

export function PreviewDrawer({ link, onClose }: PreviewDrawerProps) {
  const [frameKey, setFrameKey] = useState(0);
  const [frameLoaded, setFrameLoaded] = useState(false);

  useEffect(() => {
    setFrameKey(0);
    setFrameLoaded(false);
  }, [link?.id]);

  useEffect(() => {
    if (!link) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [link, onClose]);

  if (!link) return null;

  const validation = normalizeAndValidateUrl(link.url);
  const safeUrl = validation.valid ? validation.normalized : '';
  const hostname = extractHostname(safeUrl);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-drawer-title"
      data-testid="preview-drawer"
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-5xl flex-col border-l border-slate-200 bg-white shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-3.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-mono text-slate-400 tabular-nums">
                {formatLinkIndex(link.index)}
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="truncate font-mono">{hostname}</span>
            </div>
            <h2
              id="preview-drawer-title"
              className="mt-0.5 truncate text-base font-semibold text-slate-900"
            >
              {link.title}
            </h2>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setFrameLoaded(false);
                setFrameKey((k) => k + 1);
              }}
              aria-label="Reload preview frame"
              className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">重新加载</span>
            </button>

            {safeUrl && (
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <span>新窗口打开原站</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview drawer"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Helpful notice bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-5 py-2 text-xs text-slate-500">
          <span>
            页内抽屉预览模式 · 如原站限制嵌入或需要登录，请点击右上角「新窗口打开原站」。
          </span>
          {!frameLoaded && (
            <span className="font-mono text-slate-400">Loading frame…</span>
          )}
        </div>

        {/* Sandboxed iframe viewport */}
        <div className="relative flex-1 bg-slate-100">
          {safeUrl ? (
            <iframe
              key={`${link.id}-${frameKey}`}
              src={safeUrl}
              title={link.title}
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              referrerPolicy="no-referrer"
              onLoad={() => setFrameLoaded(true)}
              className="h-full w-full border-0 bg-white"
            />
          ) : (
            <div className="flex h-full items-center justify-center p-8 text-sm text-slate-500">
              该站点暂未配置有效原站链接。
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
