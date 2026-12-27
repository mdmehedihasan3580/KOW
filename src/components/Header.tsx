import { Check, Copy, Moon, Sun } from 'lucide-react';
import { KowLogo } from './KowLogo';

export type AppTab = 'dictate' | 'history' | 'settings';

interface HeaderProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  hasCopyableText: boolean;
  copiedLatest: boolean;
  copyLabel?: string;
  onCopyLatest: () => void;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string }> = [
  { id: 'dictate', label: 'Dictate' },
  { id: 'history', label: 'History' },
  { id: 'settings', label: 'Settings' },
];

export function Header({
  activeTab,
  onSelectTab,
  theme,
  onToggleTheme,
  hasCopyableText,
  copiedLatest,
  copyLabel,
  onCopyLatest,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-[var(--kow-border)] bg-[var(--kow-surface)]/95 backdrop-blur-sm">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Exact KOW SVG wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('dictate')}
          className="inline-flex items-center shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--kow-primary)] rounded"
          aria-label="KOW home"
        >
          <KowLogo height={22} />
        </button>

        {/* Zone 2: Clean text navigation */}
        <nav className="flex items-center gap-5 sm:gap-7" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--kow-primary)] rounded ${
                  active
                    ? 'text-[var(--kow-primary)]'
                    : 'text-[var(--kow-secondary)] hover:text-[var(--kow-text)]'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                {item.label}
                {active && (
                  <span
                    className="absolute left-0 right-0 -bottom-[17px] h-[2px] bg-[var(--kow-primary)]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Theme toggle + primary copy action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-[var(--kow-secondary)] hover:bg-[var(--kow-surface-muted)] hover:text-[var(--kow-text)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--kow-primary)]"
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onCopyLatest}
            disabled={!hasCopyableText}
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-[var(--kow-primary)] hover:bg-[var(--kow-primary-hover)] text-[var(--kow-on-primary)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--kow-primary)]"
          >
            {copiedLatest ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedLatest ? 'Copied' : (copyLabel || 'Copy Output')}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
