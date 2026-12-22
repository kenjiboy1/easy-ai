import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, Globe, Search, X } from 'lucide-react';
import {
  LANGUAGE_SEARCH_COPY,
  UiLang,
  WORLD_LANGUAGES,
  WorldLanguage,
  filterWorldLanguages,
  findWorldLanguage,
  getLanguageFlagCode,
} from '../data/worldLanguages';

const LanguageFlag: React.FC<{ lang: WorldLanguage; size?: 'sm' | 'md' }> = ({
  lang,
  size = 'md',
}) => {
  const flagCode = getLanguageFlagCode(lang);
  const dims = size === 'sm' ? 'w-[18px] h-[13px]' : 'w-[20px] h-[15px]';
  if (!flagCode) {
    return (
      <span
        className={`${dims} inline-flex items-center justify-center rounded-[3px] bg-white/[0.06] shrink-0`}
        aria-hidden="true"
      >
        <Globe className="w-3 h-3 opacity-75" />
      </span>
    );
  }
  return (
    <span
      className={`fi fi-${flagCode} ${dims} rounded-[3px] bg-cover bg-center shrink-0 inline-block shadow-[0_0_0_1px_rgba(255,255,255,0.12)]`}
      aria-hidden="true"
    />
  );
};

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

interface WorldLanguageListProps {
  selectedLanguage: string;
  uiLang: UiLang;
  onSelect: (lang: WorldLanguage) => void;
  variant?: 'dark' | 'adaptive';
  autoFocus?: boolean;
  maxHeightClass?: string;
}

/**
 * Reusable searchable list of all world languages.
 */
export const WorldLanguageList: React.FC<WorldLanguageListProps> = ({
  selectedLanguage,
  uiLang,
  onSelect,
  variant = 'dark',
  autoFocus = false,
  maxHeightClass = 'max-h-72',
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const selected = useMemo(() => findWorldLanguage(selectedLanguage), [selectedLanguage]);
  const copy = LANGUAGE_SEARCH_COPY[uiLang];

  const filtered = useMemo(() => filterWorldLanguages(query), [query]);
  const showDivider = query.trim().length === 0;
  const featured = useMemo(
    () => (showDivider ? filtered.filter((l) => l.featured) : []),
    [filtered, showDivider]
  );
  const rest = useMemo(
    () => (showDivider ? filtered.filter((l) => !l.featured) : filtered),
    [filtered, showDivider]
  );

  useEffect(() => {
    if (!autoFocus) return;
    const id = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(id);
  }, [autoFocus]);

  const isAdaptive = variant === 'adaptive';

  const renderRow = (option: WorldLanguage) => {
    const isSelected = option.code === selected.code;
    const showEnglishSub = option.nativeName.toLowerCase() !== option.name.toLowerCase();
    return (
      <button
        key={option.code}
        type="button"
        role="option"
        aria-selected={isSelected}
        onClick={() => onSelect(option)}
        className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs transition-colors cursor-pointer ${
          isSelected
            ? isAdaptive
              ? 'bg-[#2563EB]/10 dark:bg-[#2563EB]/18 text-[#1A1917] dark:text-[#F4F3EF]'
              : 'bg-[#2563EB]/16 text-[#F4F3EF]'
            : isAdaptive
              ? 'text-[#1A1917]/85 dark:text-[#C5C7CE] hover:bg-[#1A1917]/5 dark:hover:bg-white/[0.06] hover:text-[#1A1917] dark:hover:text-[#F4F3EF]'
              : 'text-[#C5C7CE] hover:bg-white/[0.06] hover:text-[#F4F3EF]'
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <LanguageFlag lang={option} />
          <span className="min-w-0 truncate">
            <span className="font-medium block truncate">{option.nativeName}</span>
            {showEnglishSub && (
              <span
                className={`text-[10.5px] block truncate ${
                  isAdaptive ? 'text-[#6E6A63] dark:text-[#8B8F9A]' : 'text-[#8B8F9A]'
                }`}
              >
                {option.name}
              </span>
            )}
          </span>
        </span>
        {isSelected && (
          <Check
            className={`w-3.5 h-3.5 shrink-0 ${
              isAdaptive ? 'text-[#2563EB] dark:text-[#60A5FA]' : 'text-[#60A5FA]'
            }`}
          />
        )}
      </button>
    );
  };

  return (
    <div className="flex flex-col">
      {/* Search Bar */}
      <div
        className={`relative px-2 pt-2 pb-2 border-b ${
          isAdaptive ? 'border-[#1A1917]/10 dark:border-white/[0.08]' : 'border-white/[0.08]'
        }`}
      >
        <Search
          className={`w-3.5 h-3.5 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none ${
            isAdaptive ? 'text-[#6E6A63] dark:text-[#8B8F9A]' : 'text-[#8B8F9A]'
          }`}
        />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={copy.placeholder}
          aria-label={copy.placeholder}
          className={`w-full h-8 pl-8 pr-7 rounded-lg text-xs border focus:outline-none transition-colors ${
            isAdaptive
              ? 'border-[#1A1917]/12 dark:border-white/[0.1] bg-[#FAF9F5] dark:bg-[#111317] text-[#1A1917] dark:text-[#F4F3EF] placeholder:text-[#6E6A63]/70 dark:placeholder:text-[#6B7280] focus:border-[#2563EB]'
              : 'border-white/[0.1] bg-[#111317] text-[#F4F3EF] placeholder:text-[#6B7280] focus:border-[#2563EB]'
          }`}
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className={`absolute right-3.5 top-1/2 -translate-y-1/2 p-0.5 rounded cursor-pointer ${
              isAdaptive
                ? 'text-[#6E6A63] hover:text-[#1A1917] dark:text-[#8B8F9A] dark:hover:text-[#F4F3EF]'
                : 'text-[#8B8F9A] hover:text-[#F4F3EF]'
            }`}
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Scrollable Language List */}
      <div className={`${maxHeightClass} overflow-y-auto p-1.5 space-y-0.5`}>
        {filtered.length === 0 ? (
          <p
            className={`py-6 text-center text-xs ${
              isAdaptive ? 'text-[#6E6A63] dark:text-[#8B8F9A]' : 'text-[#8B8F9A]'
            }`}
          >
            {copy.empty}
          </p>
        ) : (
          <>
            {featured.map(renderRow)}
            {showDivider && featured.length > 0 && rest.length > 0 && (
              <div
                className={`my-1.5 border-t ${
                  isAdaptive ? 'border-[#1A1917]/10 dark:border-white/[0.08]' : 'border-white/[0.08]'
                }`}
              />
            )}
            {rest.map(renderRow)}
          </>
        )}
      </div>

      {/* Subtle Count Footer */}
      <div
        className={`px-3 py-1.5 border-t text-[10.5px] font-mono-tabular flex items-center justify-between ${
          isAdaptive
            ? 'border-[#1A1917]/8 dark:border-white/[0.07] text-[#6E6A63] dark:text-[#8B8F9A]'
            : 'border-white/[0.07] text-[#8B8F9A]'
        }`}
      >
        <span>{copy.count(filtered.length, WORLD_LANGUAGES.length)}</span>
      </div>
    </div>
  );
};

interface WorldLanguageMenuProps {
  selectedLanguage: string;
  uiLang: UiLang;
  ariaLabel: string;
  onSelect: (lang: WorldLanguage) => void;
  variant?: 'dark' | 'adaptive';
  align?: 'left' | 'right';
  dropUp?: boolean;
  triggerMode?: 'compact' | 'labeled' | 'footer';
}

/**
 * Popover button + searchable dropdown for selecting any world language.
 */
export const WorldLanguageMenu: React.FC<WorldLanguageMenuProps> = ({
  selectedLanguage,
  uiLang,
  ariaLabel,
  onSelect,
  variant = 'dark',
  align = 'right',
  dropUp = false,
  triggerMode = 'compact',
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const selected = useMemo(() => findWorldLanguage(selectedLanguage), [selectedLanguage]);
  const copy = LANGUAGE_SEARCH_COPY[uiLang];
  const isAdaptive = variant === 'adaptive';

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey, true);
    };
  }, [open]);

  const triggerClass =
    triggerMode === 'footer'
      ? `inline-flex items-center gap-2 text-xs transition-colors cursor-pointer ${
          open ? 'text-[#F4F3EF]' : 'text-[#8B8F9A] hover:text-[#F4F3EF]'
        }`
      : triggerMode === 'labeled'
        ? isAdaptive
          ? `inline-flex items-center justify-between gap-2 min-w-[180px] max-w-[240px] h-9 px-3 rounded-lg border text-sm transition-colors cursor-pointer ${
              open
                ? 'border-[#2563EB] bg-white dark:bg-[#23252C] text-[#1A1917] dark:text-[#F4F3EF]'
                : 'border-[#1A1917]/12 dark:border-white/[0.12] bg-white dark:bg-[#23252C] text-[#1A1917] dark:text-[#F4F3EF] hover:border-[#1A1917]/25 dark:hover:border-white/[0.22]'
            }`
          : `inline-flex items-center justify-between gap-2 min-w-[170px] h-9 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
              open
                ? 'border-white/[0.2] bg-white/[0.08] text-[#F4F3EF]'
                : 'border-white/[0.09] bg-white/[0.03] text-[#E5E7EB] hover:bg-white/[0.06]'
            }`
        : `inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            open
              ? 'border-white/[0.18] bg-white/[0.07] text-[#F4F3EF]'
              : 'border-white/[0.08] bg-white/[0.02] text-[#9CA3AF] hover:text-[#F4F3EF] hover:border-white/[0.15] hover:bg-white/[0.05]'
          }`;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={triggerClass}
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        title={selected.name}
      >
        {triggerMode === 'footer' ? (
          <>
            <LanguageFlag lang={selected} size="sm" />
            <span className="font-medium text-[#C5C7CE]">{selected.nativeName}</span>
            <span aria-hidden="true">·</span>
            <span>{copy.change}</span>
          </>
        ) : triggerMode === 'labeled' ? (
          <>
            <span className="flex items-center gap-2 min-w-0 truncate">
              <LanguageFlag lang={selected} size="sm" />
              <span className="truncate">{selected.nativeName}</span>
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 shrink-0 opacity-70 transition-transform duration-200 ${
                open ? 'rotate-180' : ''
              }`}
            />
          </>
        ) : (
          <>
            <LanguageFlag lang={selected} size="sm" />
            <span>{selected.shortCode}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
            />
          </>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="listbox"
            aria-label={ariaLabel}
            initial={{ opacity: 0, y: dropUp ? -6 : 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: dropUp ? -4 : 4, scale: 0.97 }}
            transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
            className={`absolute ${align === 'left' ? 'left-0' : 'right-0'} ${
              dropUp ? 'bottom-full mb-2' : 'top-full mt-2'
            } w-72 sm:w-80 rounded-xl border overflow-hidden z-50 ${
              isAdaptive
                ? 'border-[#1A1917]/12 dark:border-white/[0.12] bg-white dark:bg-[#16181D] shadow-[0_18px_44px_-16px_rgba(0,0,0,0.45)]'
                : 'border-white/[0.12] bg-[#16181D] shadow-[0_22px_50px_-16px_rgba(0,0,0,0.92)]'
            }`}
          >
            <WorldLanguageList
              selectedLanguage={selectedLanguage}
              uiLang={uiLang}
              variant={variant}
              autoFocus
              onSelect={(option) => {
                onSelect(option);
                setOpen(false);
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
