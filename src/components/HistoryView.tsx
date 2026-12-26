import { useMemo, useState } from 'react';
import { ArrowUpRight, Check, Copy, Mic, Search, Trash2 } from 'lucide-react';
import { STYLE_OPTIONS, type DictationEntry, type DictationStyle } from '../types';
import { formatDuration, formatRelativeTime } from '../lib/storage';

interface HistoryViewProps {
  entries: DictationEntry[];
  onCopyEntry: (text: string, id: string) => void;
  copiedId: string | null;
  onLoadEntry: (entry: DictationEntry) => void;
  onDeleteEntry: (id: string) => void;
  onClearHistory: () => void;
  onGoToDictate: () => void;
}

export function HistoryView({
  entries,
  onCopyEntry,
  copiedId,
  onLoadEntry,
  onDeleteEntry,
  onClearHistory,
  onGoToDictate,
}: HistoryViewProps) {
  const [query, setQuery] = useState('');
  const [styleFilter, setStyleFilter] = useState<'all' | DictationStyle>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((entry) => {
      if (styleFilter !== 'all' && entry.style !== styleFilter) return false;
      if (!q) return true;
      return (
        entry.organizedText.toLowerCase().includes(q) ||
        entry.rawText.toLowerCase().includes(q) ||
        entry.providerName.toLowerCase().includes(q)
      );
    });
  }, [entries, query, styleFilter]);

  if (entries.length === 0) {
    return (
      <section className="rounded-3xl border border-[var(--kow-border)] bg-[var(--kow-surface)] p-12 text-center space-y-4">
        <div className="mx-auto w-11 h-11 rounded-full bg-[var(--kow-surface-muted)] flex items-center justify-center text-[var(--kow-primary)]">
          <Mic className="w-5 h-5" />
        </div>
        <div className="space-y-1 max-w-sm mx-auto">
          <h1 className="text-lg font-semibold text-[var(--kow-text)]">
            No history yet
          </h1>
        </div>
        <button
          type="button"
          onClick={onGoToDictate}
          className="px-5 py-2 rounded-full text-sm font-semibold bg-[var(--kow-primary)] hover:bg-[var(--kow-primary-hover)] text-[var(--kow-on-primary)] transition-colors"
        >
          Start Dictating
        </button>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--kow-text)]">
            History
          </h1>
          <p className="text-xs text-[var(--kow-secondary)] mt-0.5 tabular-nums">
            {entries.length} {entries.length === 1 ? 'note' : 'notes'}
          </p>
        </div>

        <button
          type="button"
          onClick={onClearHistory}
          className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline self-start sm:self-auto whitespace-nowrap"
        >
          Clear all history
        </button>
      </div>

      {/* Search & style filter bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-[var(--kow-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search transcripts..."
            className="w-full h-9 pl-9 pr-3 rounded-xl border border-[var(--kow-border)] bg-[var(--kow-surface)] text-sm text-[var(--kow-text)] placeholder:text-[var(--kow-secondary)]/65 focus:outline-none focus:border-[var(--kow-primary)]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--kow-surface-muted)]">
          <button
            type="button"
            onClick={() => setStyleFilter('all')}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              styleFilter === 'all'
                ? 'bg-[var(--kow-surface)] text-[var(--kow-text)] shadow-xs'
                : 'text-[var(--kow-secondary)] hover:text-[var(--kow-text)]'
            }`}
          >
            All
          </button>
          {STYLE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setStyleFilter(opt.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                styleFilter === opt.id
                  ? 'bg-[var(--kow-surface)] text-[var(--kow-text)] shadow-xs'
                  : 'text-[var(--kow-secondary)] hover:text-[var(--kow-text)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Flat hairline-divided list */}
      <section className="rounded-2xl border border-[var(--kow-border)] bg-[var(--kow-surface)] divide-y divide-[var(--kow-border)] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--kow-secondary)]">
            No saved notes match your filter.
          </div>
        ) : (
          filtered.map((entry) => {
            const styleLabel = STYLE_OPTIONS.find((s) => s.id === entry.style)?.label ?? entry.style;
            const isCopied = copiedId === entry.id;
            return (
              <article
                key={entry.id}
                className="p-4 sm:p-5 hover:bg-[var(--kow-surface-muted)]/60 transition-colors flex flex-col gap-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--kow-secondary)] tabular-nums">
                    <span>{formatRelativeTime(entry.createdAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-[var(--kow-text)]">{styleLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{entry.providerName}</span>
                    {entry.durationSec > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{formatDuration(entry.durationSec)}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{entry.wordCount} {entry.wordCount === 1 ? 'word' : 'words'}</span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onCopyEntry(entry.organizedText, entry.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-[var(--kow-text)] hover:bg-[var(--kow-surface-muted)] transition-colors whitespace-nowrap"
                    >
                      {isCopied ? <Check className="w-3.5 h-3.5 text-[var(--kow-primary)]" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{isCopied ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onLoadEntry(entry)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-[var(--kow-primary)] hover:bg-[var(--kow-primary-soft)] transition-colors whitespace-nowrap"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      <span>Open</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(entry.id)}
                      className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-[var(--kow-secondary)] hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                      aria-label="Delete entry"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-sm leading-relaxed text-[var(--kow-text)] whitespace-pre-wrap break-words line-clamp-4">
                  {entry.organizedText}
                </p>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
