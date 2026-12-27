import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';

export interface AjoSelectOption {
  value: string;
  label: string;
}

interface AjoSelectProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: AjoSelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  triggerClassName?: string;
  size?: 'sm' | 'md';
  searchable?: boolean;
}

export const AjoSelect: React.FC<AjoSelectProps> = ({
  id,
  value,
  onChange,
  options,
  placeholder = 'Select an option',
  ariaLabel,
  className = '',
  triggerClassName = '',
  size = 'sm',
  searchable,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const showSearch = searchable ?? options.length > 10;

  const selected = useMemo(
    () => options.find((opt) => opt.value === value) || null,
    [options, value],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => opt.label.toLowerCase().includes(q));
  }, [options, query]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    if (showSearch) {
      window.setTimeout(() => searchRef.current?.focus(), 40);
    }
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, showSearch]);

  const heightClass = size === 'md' ? 'min-h-[48px] text-sm px-3.5' : 'min-h-[40px] text-xs px-3';

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full ${heightClass} rounded-xl border border-[var(--c-border)] bg-[var(--c-surface-2)] text-[var(--c-text)] font-medium flex items-center justify-between gap-2 text-left transition-colors hover:border-[var(--c-lilac)]/50 focus:outline-none focus:ring-2 focus:ring-[var(--c-accent)] ${triggerClassName}`}
      >
        <span
          className={`truncate ${
            selected ? 'text-[var(--c-text)]' : 'text-[var(--c-muted)]'
          }`}
        >
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[var(--c-muted)] shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-50 mt-1.5 rounded-2xl surface-card border border-[var(--c-border)] shadow-2xl overflow-hidden">
          {showSearch && (
            <div className="p-2 border-b border-[var(--c-border)]">
              <div className="flex items-center gap-2 rounded-xl surface-muted border border-[var(--c-border)] px-2.5 h-9">
                <Search className="w-3.5 h-3.5 text-[var(--c-muted)] shrink-0" />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search..."
                  className="w-full bg-transparent text-xs text-[var(--c-text)] outline-none placeholder:text-[var(--c-muted)]"
                />
              </div>
            </div>
          )}

          <ul
            role="listbox"
            className="max-h-60 overflow-y-auto py-1.5 px-1.5 space-y-0.5"
          >
            {filtered.length === 0 ? (
              <li className="px-3 py-2.5 text-xs text-[var(--c-muted)] text-center">
                No matches
              </li>
            ) : (
              filtered.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <li key={opt.value} role="option" aria-selected={isSelected}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                      className={`w-full rounded-xl px-3 py-2.5 text-left text-xs sm:text-sm font-medium flex items-center justify-between gap-2 transition-colors ${
                        isSelected
                          ? 'bg-emerald-500/15 text-[var(--c-text)] font-semibold'
                          : 'text-[var(--c-text)] hover:bg-[var(--c-surface-2)]'
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      {isSelected && (
                        <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                      )}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
};
