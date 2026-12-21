import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpCircle,
  Check,
  ChevronRight,
  ChevronUp,
  FolderKanban,
  Globe,
  HelpCircle,
  Layers,
  Lock,
  LogIn,
  LogOut,
  MonitorSmartphone,
  Moon,
  PanelLeftClose,
  Pencil,
  Plug,
  Plus,
  Search,
  Settings,
  Star,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { Conversation, Project, UsageStats, UserAccount, UserPreferences } from '../types/chat';
import { getAccountTokenLimit, getRoleLabel, isOwnerAccount, PLAN_CATALOG } from '../utils/storage';
import { EasyMark } from './EasyMark';

export type SettingsTabId =
  | 'account'
  | 'billing'
  | 'user-base'
  | 'appearance'
  | 'your-easyai'
  | 'capabilities'
  | 'notifications'
  | 'privacy'
  | 'wellbeing'
  | 'plugins'
  | 'code'
  | 'desktop';

interface SidebarProps {
  conversations: Conversation[];
  projects: Project[];
  activeConversationId: string | null;
  account: UserAccount | null;
  usage: UsageStats;
  preferences: UserPreferences;
  isOpen: boolean;
  onCloseMobile: () => void;
  onToggleCollapse: () => void;
  onGoHome: () => void;
  onNewChat: (projectId?: string) => void;
  onSelectConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  onRenameConversation: (id: string, title: string) => void;
  onToggleStar: (id: string) => void;
  onOpenProjects: () => void;
  onOpenArtifactsLibrary: () => void;
  onOpenPlugins: () => void;
  onOpenSettings: (tab?: SettingsTabId) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onLogout: () => void;
  onOpenHelp: () => void;
  onOpenDownloads: () => void;
  onChangeLanguage: (lang: UserPreferences['language']) => void;
  onToggleTheme: () => void;
}

const LANGUAGES: UserPreferences['language'][] = [
  'English',
  'Nederlands',
  'Español',
  'Français',
  'Deutsch',
];

function getDateBucket(timestamp: number): 'Today' | 'Yesterday' | 'Previous 7 days' | 'Earlier' {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const oneDay = 86400000;
  if (timestamp >= startOfToday) return 'Today';
  if (timestamp >= startOfToday - oneDay) return 'Yesterday';
  if (timestamp >= startOfToday - oneDay * 7) return 'Previous 7 days';
  return 'Earlier';
}

export const Sidebar: React.FC<SidebarProps> = ({
  conversations,
  projects,
  activeConversationId,
  account,
  usage,
  preferences,
  isOpen,
  onCloseMobile,
  onToggleCollapse,
  onGoHome,
  onNewChat,
  onSelectConversation,
  onDeleteConversation,
  onRenameConversation,
  onToggleStar,
  onOpenProjects,
  onOpenArtifactsLibrary,
  onOpenPlugins,
  onOpenSettings,
  onOpenAuth,
  onLogout,
  onOpenHelp,
  onOpenDownloads,
  onChangeLanguage,
  onToggleTheme,
}) => {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [languageMenuOpen, setLanguageMenuOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }, [searchOpen]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        accountMenuOpen &&
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setAccountMenuOpen(false);
        setLanguageMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [accountMenuOpen]);

  const projectMap = useMemo(() => {
    const map = new Map<string, Project>();
    for (const p of projects) map.set(p.id, p);
    return map;
  }, [projects]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt);
    if (!q) return sorted;
    return sorted.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  }, [conversations, query]);

  const starred = useMemo(() => filtered.filter((c) => c.starred), [filtered]);
  const unstarred = useMemo(() => filtered.filter((c) => !c.starred), [filtered]);

  const grouped = useMemo(() => {
    const buckets: Record<string, Conversation[]> = {
      Today: [],
      Yesterday: [],
      'Previous 7 days': [],
      Earlier: [],
    };
    for (const c of unstarred) {
      buckets[getDateBucket(c.updatedAt)].push(c);
    }
    return buckets;
  }, [unstarred]);

  const currentPlan = PLAN_CATALOG[account?.plan ?? 'free'];
  const effectiveTokenLimit = getAccountTokenLimit(account);
  const roleLabel = getRoleLabel(account?.role);
  const isUnlimitedStaff =
    isOwnerAccount(account) ||
    ((account?.role === 'admin' || account?.role === 'co_founder') &&
      typeof account?.customTokenLimit !== 'number');
  const isOverLimit = !isUnlimitedStaff && usage.totalTokens >= effectiveTokenLimit;
  const tokenPct =
    effectiveTokenLimit > 0
      ? Math.min(100, Math.round((usage.totalTokens / effectiveTokenLimit) * 100))
      : usage.totalTokens > 0
        ? 100
        : 0;

  const commitRename = (id: string) => {
    const trimmed = draftTitle.trim();
    if (trimmed) {
      onRenameConversation(id, trimmed);
    }
    setEditingId(null);
  };

  const renderConvRow = (conv: Conversation) => {
    const isActive = conv.id === activeConversationId;
    const isEditing = editingId === conv.id;
    const project = conv.projectId ? projectMap.get(conv.projectId) : undefined;

    return (
      <div
        key={conv.id}
        className={`group relative flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-sm transition-colors ${
          isActive
            ? 'bg-[#E8E4DA] dark:bg-[#26282E] text-[#1A1917] dark:text-[#F4F3EF] font-medium'
            : 'text-[#4A4741] dark:text-[#C5C7CE] hover:bg-[#EAE6DC]/70 dark:hover:bg-[#202227]'
        }`}
      >
        {isEditing ? (
          <div className="flex items-center gap-1 w-full">
            <input
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitRename(conv.id);
                if (e.key === 'Escape') setEditingId(null);
              }}
              className="flex-1 min-w-0 bg-white dark:bg-[#16171B] px-2 py-0.5 rounded border border-[#1A1917]/20 dark:border-[#FFFFFF]/20 text-xs focus:outline-none"
              autoFocus
            />
            <button
              type="button"
              onClick={() => commitRename(conv.id)}
              aria-label="Save title"
              className="p-1 text-[#15803D] dark:text-[#4ADE80] cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setEditingId(null)}
              aria-label="Cancel rename"
              className="p-1 text-[#6E6A63] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                onSelectConversation(conv.id);
                onCloseMobile();
              }}
              className="flex-1 min-w-0 text-left cursor-pointer"
            >
              <p className="truncate text-[13.5px] leading-snug">{conv.title}</p>
              {project && (
                <p className="truncate text-[11px] text-[#6E6A63] dark:text-[#8B8F9A]">
                  {project.name}
                </p>
              )}
            </button>

            <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleStar(conv.id);
                }}
                title={conv.starred ? 'Remove star' : 'Star chat'}
                aria-label={conv.starred ? 'Remove star' : 'Star chat'}
                className="p-1 rounded hover:bg-[#1A1917]/8 dark:hover:bg-[#FFFFFF]/10 text-[#6E6A63] dark:text-[#8B8F9A] cursor-pointer"
              >
                <Star
                  className={`w-3.5 h-3.5 ${
                    conv.starred ? 'fill-[#2563EB] text-[#2563EB] dark:fill-[#38BDF8] dark:text-[#38BDF8]' : ''
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setDraftTitle(conv.title);
                  setEditingId(conv.id);
                }}
                title="Rename chat"
                aria-label="Rename chat"
                className="p-1 rounded hover:bg-[#1A1917]/8 dark:hover:bg-[#FFFFFF]/10 text-[#6E6A63] dark:text-[#8B8F9A] cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteConversation(conv.id);
                }}
                title="Delete chat"
                aria-label="Delete chat"
                className="p-1 rounded hover:bg-[#DC2626]/10 text-[#6E6A63] hover:text-[#DC2626] dark:text-[#8B8F9A] dark:hover:text-[#FCA5A5] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </>
        )}
      </div>
    );
  };

  if (!isOpen) return null;

  const displayName = account?.name || preferences.userName.trim() || 'Guest';
  const displayInitial = displayName[0]?.toUpperCase() || 'E';

  return (
    <aside className="flex flex-col h-full w-[264px] shrink-0 bg-[#F3F1EC] dark:bg-[#14161A] border-r border-[#1A1917]/8 dark:border-[#FFFFFF]/8 select-none">
      {/* Top Brand Bar */}
      <div className="flex items-center justify-between px-3.5 pt-3.5 pb-2.5">
        <button
          type="button"
          onClick={() => {
            onGoHome();
            onCloseMobile();
          }}
          title="Go to home page"
          aria-label="Go to home page"
          className="group flex items-center gap-2.5 rounded-lg pr-1 text-[#1A1917] dark:text-[#F4F3EF] hover:opacity-85 transition-opacity cursor-pointer"
        >
          <span className="transition-transform duration-150 group-hover:scale-105">
            <EasyMark size={28} />
          </span>
          <span className="text-[17px] font-semibold tracking-tight whitespace-nowrap">
            EasyAI
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleCollapse}
          title="Collapse sidebar"
          aria-label="Collapse sidebar"
          className="p-1.5 rounded-lg text-[#6E6A63] dark:text-[#8B8F9A] hover:text-[#1A1917] dark:hover:text-[#F4F3EF] hover:bg-[#1A1917]/6 dark:hover:bg-[#FFFFFF]/8 transition-colors cursor-pointer"
        >
          <PanelLeftClose className="w-4 h-4" />
        </button>
      </div>

      {/* Primary "+ New chat" rounded button */}
      <div className="px-3 pt-1 pb-2.5">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium border border-[#1A1917]/14 dark:border-[#FFFFFF]/12 bg-[#FFFFFF] dark:bg-[#1B1D22] text-[#1A1917] dark:text-[#F4F3EF] hover:bg-[#EAE6DC]/60 dark:hover:bg-[#23262D] transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>New chat</span>
        </button>
      </div>

      {/* Navigation List: Search, Projects, Artifacts, Plug-ins */}
      <nav className="px-2.5 space-y-0.5 pb-2 border-b border-[#1A1917]/8 dark:border-[#FFFFFF]/8">
        <button
          type="button"
          onClick={() => setSearchOpen((v) => !v)}
          className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[14px] font-medium transition-colors cursor-pointer ${
            searchOpen
              ? 'bg-[#E8E4DA] dark:bg-[#22252C] text-[#1A1917] dark:text-[#F4F3EF]'
              : 'text-[#4A4741] dark:text-[#C5C7CE] hover:bg-[#EAE6DC]/70 dark:hover:bg-[#1E2026]'
          }`}
        >
          <Search className="w-4 h-4 shrink-0" />
          <span>Search</span>
        </button>

        {searchOpen && (
          <div className="px-1.5 py-1.5">
            <div className="relative flex items-center">
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter chats by keyword…"
                aria-label="Search chats"
                className="w-full pl-2.5 pr-7 py-1.5 rounded-lg text-xs bg-white dark:bg-[#1B1D22] border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 text-[#1A1917] dark:text-[#F4F3EF] placeholder:text-[#8E887E] focus:outline-none focus:border-[#2563EB]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 text-[#8E887E] hover:text-[#1A1917] dark:hover:text-[#F4F3EF] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            onOpenProjects();
            onCloseMobile();
          }}
          className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[14px] font-medium text-[#4A4741] dark:text-[#C5C7CE] hover:bg-[#EAE6DC]/70 dark:hover:bg-[#1E2026] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-3">
            <FolderKanban className="w-4 h-4 shrink-0" />
            <span>Projects</span>
          </span>
          {projects.length > 0 && (
            <span className="text-xs text-[#6E6A63] dark:text-[#8B8F9A] tabular-nums">
              {projects.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenArtifactsLibrary();
            onCloseMobile();
          }}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[14px] font-medium text-[#4A4741] dark:text-[#C5C7CE] hover:bg-[#EAE6DC]/70 dark:hover:bg-[#1E2026] transition-colors cursor-pointer"
        >
          <Layers className="w-4 h-4 shrink-0" />
          <span>Artifacts</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenPlugins();
            onCloseMobile();
          }}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[14px] font-medium text-[#4A4741] dark:text-[#C5C7CE] hover:bg-[#EAE6DC]/70 dark:hover:bg-[#1E2026] transition-colors cursor-pointer"
        >
          <Plug className="w-4 h-4 shrink-0" />
          <span>Plug-ins</span>
        </button>
      </nav>

      {/* Recent Chats Section */}
      <div className="flex-1 overflow-y-auto px-2 py-2.5 space-y-4">
        {starred.length > 0 && (
          <div>
            <p className="px-2.5 pb-1 text-[11px] font-medium text-[#6E6A63] dark:text-[#8B8F9A]">
              Starred
            </p>
            <div className="space-y-0.5">{starred.map(renderConvRow)}</div>
          </div>
        )}

        <div>
          <p className="px-2.5 pb-1 text-[11px] font-medium text-[#6E6A63] dark:text-[#8B8F9A]">
            Recent
          </p>
          {(['Today', 'Yesterday', 'Previous 7 days', 'Earlier'] as const).map((bucket) => {
            const items = grouped[bucket];
            if (!items || items.length === 0) return null;
            return (
              <div key={bucket} className="mb-3">
                <p className="px-2.5 pb-0.5 text-[10.5px] text-[#8E887E] dark:text-[#6B707B]">
                  {bucket}
                </p>
                <div className="space-y-0.5">{items.map(renderConvRow)}</div>
              </div>
            );
          })}
        </div>

        {filtered.length === 0 && (
          <p className="px-3 py-4 text-xs text-center text-[#8E887E] dark:text-[#6B707B]">
            {query ? 'No matching chats' : 'Your recent chats appear here'}
          </p>
        )}
      </div>

      {/* Token Quota Meter */}
      <div className="px-3 py-2 border-t border-[#1A1917]/8 dark:border-[#FFFFFF]/8">
        <button
          type="button"
          onClick={() => onOpenSettings('billing')}
          className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-[#EAE6DC]/70 dark:hover:bg-[#1E2026] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11.5px] mb-1.5">
            <span className="font-medium text-[#4A4741] dark:text-[#C5C7CE]">
              {roleLabel ? `Tokens used (${roleLabel})` : 'Tokens used'}
            </span>
            <span
              className={`font-mono-tabular ${
                isOverLimit
                  ? 'text-[#DC2626] dark:text-[#FCA5A5] font-medium'
                  : 'text-[#6E6A63] dark:text-[#8B8F9A]'
              }`}
            >
              {usage.totalTokens.toLocaleString()} / {effectiveTokenLimit >= 1000 ? `${(effectiveTokenLimit / 1000).toLocaleString()}k` : effectiveTokenLimit.toLocaleString()}
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-[#1A1917]/10 dark:bg-[#FFFFFF]/10 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                isOverLimit
                  ? 'bg-[#DC2626]'
                  : 'bg-gradient-to-r from-[#2563EB] to-[#06B6D4]'
              }`}
              style={{ width: `${Math.max(2, tokenPct)}%` }}
            />
          </div>
        </button>
      </div>

      {/* Account Menu Footer */}
      <div ref={menuContainerRef} className="relative p-2.5 border-t border-[#1A1917]/8 dark:border-[#FFFFFF]/8">
        {accountMenuOpen && (
          <div className="absolute bottom-full left-2.5 right-2.5 mb-2 rounded-xl border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-[#FFFFFF] dark:bg-[#1F2127] shadow-2xl py-1.5 z-50 text-[13.5px]">
            <button
              type="button"
              onClick={() => {
                setAccountMenuOpen(false);
                onOpenSettings('account');
              }}
              className="w-full flex items-center justify-between px-3.5 py-2 text-[#1A1917] dark:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Settings className="w-4 h-4 text-[#6E6A63] dark:text-[#9CA3AF]" />
                <span>Settings</span>
              </span>
              <span className="text-[11px] font-mono-tabular text-[#8E887E] dark:text-[#6B7280]">
                Ctrl+,
              </span>
            </button>

            {isOwnerAccount(account) && (
              <button
                type="button"
                onClick={() => {
                  setAccountMenuOpen(false);
                  onOpenSettings('user-base');
                }}
                className="w-full flex items-center justify-between px-3.5 py-2 text-[#1A1917] dark:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Lock className="w-4 h-4 text-[#2563EB] dark:text-[#38BDF8]" />
                  <span>Private · User base</span>
                </span>
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setLanguageMenuOpen((v) => !v)}
                className="w-full flex items-center justify-between px-3.5 py-2 text-[#1A1917] dark:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Globe className="w-4 h-4 text-[#6E6A63] dark:text-[#9CA3AF]" />
                  <span>Language</span>
                </span>
                <span className="text-xs text-[#6E6A63] dark:text-[#9CA3AF]">
                  {preferences.language}
                </span>
              </button>

              {languageMenuOpen && (
                <div className="mx-2 my-1 rounded-lg border border-[#1A1917]/10 dark:border-[#FFFFFF]/10 bg-[#FAF9F5] dark:bg-[#16181D] py-1">
                  {LANGUAGES.map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => {
                        onChangeLanguage(lang);
                        setLanguageMenuOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-1.5 text-xs text-[#1A1917] dark:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 cursor-pointer"
                    >
                      <span>{lang}</span>
                      {preferences.language === lang && (
                        <Check className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#38BDF8]" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setAccountMenuOpen(false);
                onOpenHelp();
              }}
              className="w-full flex items-center justify-between px-3.5 py-2 text-[#1A1917] dark:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <HelpCircle className="w-4 h-4 text-[#6E6A63] dark:text-[#9CA3AF]" />
                <span>Help</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-[#6E6A63] dark:text-[#9CA3AF]" />
            </button>

            <div className="my-1.5 border-t border-[#1A1917]/8 dark:border-[#FFFFFF]/10" />

            <button
              type="button"
              onClick={() => {
                setAccountMenuOpen(false);
                onOpenSettings('billing');
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[#1A1917] dark:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 transition-colors cursor-pointer"
            >
              <ArrowUpCircle className="w-4 h-4 text-[#2563EB] dark:text-[#38BDF8]" />
              <span>Upgrade subscription</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setAccountMenuOpen(false);
                onOpenDownloads();
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[#1A1917] dark:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 transition-colors cursor-pointer"
            >
              <MonitorSmartphone className="w-4 h-4 text-[#6E6A63] dark:text-[#9CA3AF]" />
              <span>Download apps & extensions</span>
            </button>

            <div className="my-1.5 border-t border-[#1A1917]/8 dark:border-[#FFFFFF]/10" />

            {account ? (
              <button
                type="button"
                onClick={() => {
                  setAccountMenuOpen(false);
                  onLogout();
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[#1A1917] dark:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4 text-[#6E6A63] dark:text-[#9CA3AF]" />
                <span>Log out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAccountMenuOpen(false);
                  onOpenAuth('login');
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[#1A1917] dark:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4 text-[#2563EB] dark:text-[#38BDF8]" />
                <span>Log in / Sign up</span>
              </button>
            )}
          </div>
        )}

        {/* User Trigger Bar */}
        <div className="flex items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={() => setAccountMenuOpen((o) => !o)}
            className="flex-1 min-w-0 flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-left hover:bg-[#EAE6DC] dark:hover:bg-[#202227] transition-colors cursor-pointer"
          >
            {account?.avatarUrl ? (
              <img
                src={account.avatarUrl}
                alt={displayName}
                className="w-7 h-7 rounded-full object-cover shrink-0 border border-[#1A1917]/10 dark:border-[#FFFFFF]/10"
              />
            ) : (
              <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#2563EB] to-[#06B6D4] text-white flex items-center justify-center text-xs font-semibold shrink-0">
                {displayInitial}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-[#1A1917] dark:text-[#F4F3EF] truncate">
                {displayName}
              </p>
              <p className="text-[11px] text-[#6E6A63] dark:text-[#8B8F9A] truncate">
                {currentPlan.name.replace('EasyAI ', '')} plan{roleLabel ? ` · ${roleLabel}` : ''}
              </p>
            </div>
            <ChevronUp className="w-3.5 h-3.5 text-[#6E6A63] dark:text-[#8B8F9A] shrink-0" />
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            title={preferences.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label="Toggle theme"
            className="p-2 rounded-lg text-[#6E6A63] dark:text-[#8B8F9A] hover:text-[#1A1917] dark:hover:text-[#F4F3EF] hover:bg-[#EAE6DC] dark:hover:bg-[#202227] transition-colors cursor-pointer shrink-0"
          >
            {preferences.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </aside>
  );
};
