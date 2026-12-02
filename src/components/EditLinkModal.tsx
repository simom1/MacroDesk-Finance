import { useEffect, useRef, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import type { FinanceLink } from '../types/links';
import { formatLinkIndex, normalizeAndValidateUrl } from '../utils/linksLogic';

interface EditLinkModalProps {
  link: FinanceLink | null;
  defaultUrl: string;
  onClose: () => void;
  onSave: (linkId: string, url: string, note: string) => void;
}

export function EditLinkModal({
  link,
  defaultUrl,
  onClose,
  onSave,
}: EditLinkModalProps) {
  const [urlInput, setUrlInput] = useState(link?.url ?? '');
  const [noteInput, setNoteInput] = useState(link?.note ?? '');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (link) {
      setUrlInput(link.url);
      setNoteInput(link.note ?? '');
      setError(null);
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 20);
    }
  }, [link]);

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

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const validation = normalizeAndValidateUrl(urlInput);
    if (!validation.valid) {
      setError(validation.error ?? 'Please enter a valid URL.');
      return;
    }
    onSave(link.id, validation.normalized, noteInput.trim());
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-link-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-xs text-slate-400 tabular-nums">
              {formatLinkIndex(link.index)} · {link.subtitle}
            </p>
            <h2
              id="edit-link-modal-title"
              className="mt-1 text-lg font-semibold text-slate-900"
            >
              {link.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit link dialog"
            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="edit-link-url"
                className="text-xs font-semibold text-slate-700"
              >
                原站链接 / Original URL
              </label>
              {defaultUrl && urlInput.trim() !== defaultUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setUrlInput(defaultUrl);
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  恢复默认原链接
                </button>
              )}
            </div>
            <input
              ref={inputRef}
              id="edit-link-url"
              type="url"
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
                if (error) setError(null);
              }}
              placeholder={link.urlHint}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'edit-link-url-error' : undefined}
              className={`w-full rounded-lg border px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                error
                  ? 'border-red-400 focus:border-red-500 focus:ring-red-100'
                  : 'border-slate-300 focus:border-blue-600 focus:ring-blue-100'
              }`}
            />
            {error && (
              <p
                id="edit-link-url-error"
                role="alert"
                className="mt-1.5 text-xs font-medium text-red-600"
              >
                {error}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="edit-link-note"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              备注或密码提示 / Optional Note
            </label>
            <input
              id="edit-link-note"
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder={
                link.requiresPassword
                  ? '例如：使用原站访问密码，盘中重点盯盘'
                  : '添加个人使用说明或关注指标（仅保存在本地浏览器）'
              }
              maxLength={120}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="whitespace-nowrap rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
