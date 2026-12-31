import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { parseFilingsInput } from '../../core/schema/index.ts';
import type { DatasetPresetId } from '../../hooks/useCompanyStory.ts';

export interface InputLabDrawerProps {
  readonly isOpen: boolean;
  readonly activePresetId: DatasetPresetId;
  readonly currentRawInput: string;
  readonly onClose: () => void;
  readonly onSelectPreset: (id: Exclude<DatasetPresetId, 'custom'>) => void;
  readonly onApplyCustomJson: (jsonText: string) => void;
}

const PRESET_BUTTONS: readonly {
  readonly id: Exclude<DatasetPresetId, 'custom'>;
  readonly label: string;
  readonly hint: string;
}[] = [
  { id: 'bundled', label: 'Bundled', hint: 'Sample company (19 rows)' },
  { id: 'empty', label: 'Empty', hint: 'Empty string ""' },
  { id: 'malformed', label: 'Wrong / malformed', hint: 'Broken JSON syntax' },
  { id: 'wrongSchema', label: 'Wrong schema', hint: 'Unexpected keys' },
  { id: 'veryLong', label: 'Very long', hint: '2,500+ chars & 150 rows' },
];

export function InputLabDrawer({
  isOpen,
  activePresetId,
  currentRawInput,
  onClose,
  onSelectPreset,
  onApplyCustomJson,
}: InputLabDrawerProps) {
  const [draft, setDraft] = useState(currentRawInput);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDraft(currentRawInput);
      setUploadError(null);
    }
  }, [isOpen, currentRawInput]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [isOpen, onClose]);

  const livePreview = useMemo(() => parseFilingsInput(draft), [draft]);

  if (!isOpen) {
    return null;
  }

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = event.target.files?.[0];
    if (file === undefined) {
      return;
    }
    if (!file.name.toLowerCase().endsWith('.json') && file.type !== 'application/json') {
      setUploadError('Please select a .json file.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setDraft(content);
      onApplyCustomJson(content);
    };
    reader.onerror = () => {
      setUploadError('Could not read the selected file.');
    };
    reader.readAsText(file);
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end justify-end sm:items-stretch"
      role="dialog"
      aria-modal="true"
      aria-labelledby="input-lab-title"
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close Input Lab drawer"
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/35 backdrop-blur-[1px] cursor-pointer"
      />

      {/* Side sheet on desktop, bottom sheet on mobile */}
      <div className="relative z-10 flex max-h-[90vh] w-full flex-col rounded-t-[var(--fs-radius-lg)] border-t border-[var(--fs-border-strong)] bg-[var(--fs-bg-surface)] shadow-2xl sm:max-h-screen sm:max-w-lg sm:rounded-none sm:border-l sm:border-t-0">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--fs-border)] px-5 py-4">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--fs-ink-subtle)]">
              Input Lab
            </p>
            <h2 id="input-lab-title" className="text-base font-semibold text-[var(--fs-navy)]">
              Test Any Company Filings JSON
            </h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close Input Lab"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-[var(--fs-radius-sm)] border border-[var(--fs-border)] text-sm font-medium text-[var(--fs-ink-muted)] hover:bg-[var(--fs-bg-subtle)] cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* One-click presets */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--fs-ink-subtle)]">
              One-click presets
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {PRESET_BUTTONS.map((preset) => {
                const active = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      onSelectPreset(preset.id);
                      onClose();
                    }}
                    className={`min-h-[44px] rounded-[var(--fs-radius-sm)] border px-3 py-2 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--fs-navy)] bg-[var(--fs-navy)] text-white'
                        : 'border-[var(--fs-border-strong)] bg-[var(--fs-bg-canvas)] text-[var(--fs-ink)] hover:bg-[var(--fs-bg-subtle)]'
                    }`}
                  >
                    <span className="block text-xs font-semibold">{preset.label}</span>
                    <span
                      className={`block text-[10px] ${
                        active ? 'text-slate-200' : 'text-[var(--fs-ink-subtle)]'
                      }`}
                    >
                      {preset.hint}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* File upload */}
          <div>
            <label
              htmlFor="input-lab-file"
              className="block text-xs font-semibold uppercase tracking-wide text-[var(--fs-ink-subtle)]"
            >
              Upload .json file
            </label>
            <input
              id="input-lab-file"
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="mt-2 block w-full min-h-[44px] rounded-[var(--fs-radius-sm)] border border-[var(--fs-border-strong)] bg-[var(--fs-bg-canvas)] px-3 py-2 text-xs text-[var(--fs-ink)] file:mr-3 file:rounded file:border-0 file:bg-[var(--fs-navy)] file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[var(--fs-navy-hover)]"
            />
            {uploadError !== null && (
              <p className="mt-1 text-xs font-medium text-[var(--fs-critical)]">{uploadError}</p>
            )}
          </div>

          {/* Paste raw JSON with live validation */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="input-lab-textarea"
                className="text-xs font-semibold uppercase tracking-wide text-[var(--fs-ink-subtle)]"
              >
                Paste raw JSON
              </label>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                  livePreview.status === 'ok'
                    ? 'border-[var(--fs-positive-border)] bg-[var(--fs-positive-bg)] text-[var(--fs-positive)]'
                    : livePreview.status === 'empty'
                      ? 'border-[var(--fs-border-strong)] bg-[var(--fs-bg-subtle)] text-[var(--fs-ink-muted)]'
                      : 'border-[var(--fs-critical-border)] bg-[var(--fs-critical-bg)] text-[var(--fs-critical)]'
                }`}
              >
                {livePreview.status === 'ok'
                  ? `Valid · ${livePreview.data.filings.length} rows`
                  : livePreview.status === 'empty'
                    ? 'Empty'
                    : `Invalid (${livePreview.errors.length})`}
              </span>
            </div>
            <textarea
              id="input-lab-textarea"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={9}
              spellCheck={false}
              placeholder='{ "company": "...", "filings": [ ... ] }'
              className="mt-2 w-full rounded-[var(--fs-radius-sm)] border border-[var(--fs-border-strong)] bg-[var(--fs-bg-canvas)] p-3 font-mono text-xs text-[var(--fs-ink)] focus:border-[var(--fs-focus-ring)]"
            />
            {livePreview.status === 'invalid' && (
              <p className="safe-wrap mt-1.5 text-xs text-[var(--fs-critical)]">
                {livePreview.message}{' '}
                {livePreview.errors[0] ? `(${livePreview.errors[0].path}: ${livePreview.errors[0].message})` : ''}
              </p>
            )}
          </div>
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-end gap-2 border-t border-[var(--fs-border)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-[var(--fs-radius-sm)] border border-[var(--fs-border-strong)] bg-[var(--fs-bg-surface)] px-4 text-xs font-medium text-[var(--fs-ink)] hover:bg-[var(--fs-bg-subtle)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onApplyCustomJson(draft);
              onClose();
            }}
            className="min-h-[44px] rounded-[var(--fs-radius-sm)] bg-[var(--fs-navy)] px-4 text-xs font-semibold text-white hover:bg-[var(--fs-navy-hover)] cursor-pointer"
          >
            Apply JSON
          </button>
        </div>
      </div>
    </div>
  );
}
