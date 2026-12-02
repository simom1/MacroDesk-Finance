import { useEffect, useMemo, useState } from 'react';
import { Download, RotateCcw, Upload, X } from 'lucide-react';
import type { CategoryMeta, FinanceLink } from '../types/links';
import {
  formatLinkIndex,
  normalizeAndValidateUrl,
  parseBatchUrlLines,
} from '../utils/linksLogic';

interface BatchConfigModalProps {
  open: boolean;
  links: FinanceLink[];
  categories: CategoryMeta[];
  onClose: () => void;
  onSaveAll: (urlUpdates: Record<string, string>) => void;
  onImportJson: (rawJson: string) => { ok: boolean; message: string };
  onExportJson: () => string;
  onResetDefaults: () => void;
}

type ModalTab = 'all' | 'paste';

export function BatchConfigModal({
  open,
  links,
  categories,
  onClose,
  onSaveAll,
  onImportJson,
  onExportJson,
  onResetDefaults,
}: BatchConfigModalProps) {
  const [activeTab, setActiveTab] = useState<ModalTab>('all');
  const [draftUrls, setDraftUrls] = useState<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pasteText, setPasteText] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      const initial: Record<string, string> = {};
      for (const link of links) {
        initial[link.id] = link.url;
      }
      setDraftUrls(initial);
      setFieldErrors({});
      setPasteText('');
      setStatusMessage(null);
      setActiveTab('all');
    }
  }, [open, links]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const parsedBatch = useMemo(
    () => parseBatchUrlLines(pasteText, links),
    [pasteText, links]
  );

  if (!open) return null;

  const handleSaveForm = (event: React.FormEvent) => {
    event.preventDefault();
    const errors: Record<string, string> = {};
    const normalizedUpdates: Record<string, string> = {};

    for (const link of links) {
      const raw = draftUrls[link.id] ?? '';
      const result = normalizeAndValidateUrl(raw);
      if (!result.valid) {
        errors[link.id] = result.error ?? 'Invalid URL.';
      } else {
        normalizedUpdates[link.id] = result.normalized;
      }
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    onSaveAll(normalizedUpdates);
    onClose();
  };

  const handleApplyPaste = () => {
    const validUpdates = parsedBatch.updates.filter((item) => item.valid);
    if (validUpdates.length === 0) {
      setStatusMessage('No valid URLs detected in the pasted text.');
      return;
    }
    const nextDraft = { ...draftUrls };
    for (const item of validUpdates) {
      nextDraft[item.linkId] = item.normalizedUrl;
    }
    setDraftUrls(nextDraft);
    setFieldErrors({});
    setActiveTab('all');
    setStatusMessage(`Applied ${validUpdates.length} URL(s) to the list. Click Save All to confirm.`);
  };

  const handleDownloadJson = () => {
    const content = onExportJson();
    const blob = new Blob([content], { type: 'application/json' });
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = 'macrodesk-links.json';
    anchor.click();
    URL.revokeObjectURL(objectUrl);
    setStatusMessage('Exported configuration as macrodesk-links.json.');
  };

  const handleFileImport = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const result = onImportJson(text);
      setStatusMessage(result.message);
      if (result.ok) {
        onClose();
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="batch-config-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h2
              id="batch-config-title"
              className="text-base font-semibold text-slate-900"
            >
              Configure Original URLs · 批量管理原站链接
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Changes are saved locally in your browser. Export JSON anytime for backup.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close configure URLs dialog"
            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Sub-toolbar with mode switch + backup actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-6 py-3">
          <div
            role="tablist"
            aria-label="Configuration mode"
            className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'all'}
              onClick={() => setActiveTab('all')}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All {links.length} Links
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'paste'}
              onClick={() => setActiveTab('paste')}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === 'paste'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Quick Paste
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export JSON
            </button>
            <label className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50">
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Import JSON
              <input
                type="file"
                accept="application/json"
                onChange={handleFileImport}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                onResetDefaults();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Defaults
            </button>
          </div>
        </div>

        {statusMessage && (
          <div className="border-b border-blue-100 bg-blue-50/70 px-6 py-2 text-xs text-blue-900">
            {statusMessage}
          </div>
        )}

        {/* Body */}
        {activeTab === 'all' ? (
          <form onSubmit={handleSaveForm} className="flex min-h-0 flex-1 flex-col" noValidate>
            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
              {categories.map((cat) => {
                const catLinks = links
                  .filter((l) => l.category === cat.id)
                  .sort((a, b) => a.index - b.index);
                if (catLinks.length === 0) return null;

                return (
                  <div key={cat.id}>
                    <h3 className="mb-2 text-xs font-semibold text-slate-500">
                      {cat.title} · {cat.zhTitle}
                    </h3>
                    <div className="space-y-2">
                      {catLinks.map((item) => {
                        const fieldErr = fieldErrors[item.id];
                        return (
                          <div
                            key={item.id}
                            className="grid grid-cols-1 gap-1 sm:grid-cols-12 sm:items-center sm:gap-3"
                          >
                            <label
                              htmlFor={`batch-url-${item.id}`}
                              className="flex items-center gap-2 text-xs font-medium text-slate-800 sm:col-span-5"
                            >
                              <span className="font-mono text-slate-400 tabular-nums">
                                {formatLinkIndex(item.index)}
                              </span>
                              <span className="truncate">{item.title}</span>
                            </label>
                            <div className="sm:col-span-7">
                              <input
                                id={`batch-url-${item.id}`}
                                type="url"
                                value={draftUrls[item.id] ?? ''}
                                onChange={(e) => {
                                  setDraftUrls((prev) => ({
                                    ...prev,
                                    [item.id]: e.target.value,
                                  }));
                                  if (fieldErr) {
                                    setFieldErrors((prev) => {
                                      const copy = { ...prev };
                                      delete copy[item.id];
                                      return copy;
                                    });
                                  }
                                }}
                                placeholder={item.urlHint}
                                className={`w-full rounded-lg border px-3 py-1.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                                  fieldErr
                                    ? 'border-red-400 focus:border-red-500 focus:ring-red-100'
                                    : 'border-slate-200 focus:border-blue-600 focus:ring-blue-100'
                                }`}
                              />
                              {fieldErr && (
                                <p className="mt-1 text-xs text-red-600">{fieldErr}</p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-white px-6 py-4">
              <button
                type="button"
                onClick={onClose}
                className="whitespace-nowrap rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800"
              >
                Save All URLs
              </button>
            </div>
          </form>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
              <div>
                <label
                  htmlFor="quick-paste-textarea"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Paste numbered lines (e.g. `1. https://...`) or sequential URLs (one per line)
                </label>
                <textarea
                  id="quick-paste-textarea"
                  rows={7}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder={`1. https://irates.today/\n2. https://michaeltkiley.github.io/\n...`}
                  className="w-full rounded-lg border border-slate-300 p-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </div>

              {parsedBatch.updates.length > 0 && (
                <div className="space-y-2 border-t border-slate-100 pt-3">
                  <p className="text-xs font-semibold text-slate-700">
                    Matched Preview ({parsedBatch.updates.filter((u) => u.valid).length} valid)
                  </p>
                  <ul className="space-y-1.5 text-xs">
                    {parsedBatch.updates.map((item) => (
                      <li
                        key={`${item.linkId}-${item.rawUrl}`}
                        className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-1.5"
                      >
                        <span className="font-medium text-slate-800">
                          <span className="mr-1.5 font-mono text-slate-400 tabular-nums">
                            {formatLinkIndex(item.index)}
                          </span>
                          {item.title}
                        </span>
                        {item.valid ? (
                          <span className="truncate font-mono text-emerald-700">
                            {item.normalizedUrl}
                          </span>
                        ) : (
                          <span className="text-red-600">{item.error}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-white px-6 py-4">
              <button
                type="button"
                onClick={onClose}
                className="whitespace-nowrap rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApplyPaste}
                className="whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800"
              >
                Apply to List
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
