import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Briefcase,
  Check,
  Code2,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  FolderPlus,
  Heart,
  Laptop,
  MessageSquarePlus,
  MonitorSmartphone,
  Palette,
  Plug,
  Search,
  Shield,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  ArtifactItem,
  Conversation,
  ModelPresetId,
  PluginConfig,
  Project,
  SubscriptionPlanId,
  UsageStats,
  UserAccount,
  UserPreferences,
  WritingStyleId,
} from '../types/chat';
import {
  DISCORD_SERVER_URL,
  loginAccountWithSync,
  PLAN_CATALOG,
  registerAccountWithSync,
} from '../utils/storage';
import { MODEL_PRESETS, WRITING_STYLES } from './Composer';
import { EasyMark } from './EasyMark';
import { SettingsTabId } from './Sidebar';

interface DesktopExeStatus {
  loading: boolean;
  available: boolean;
  url: string | null;
  filename: string;
}

function useDesktopExeStatus(): DesktopExeStatus {
  const [status, setStatus] = useState<DesktopExeStatus>({
    loading: true,
    available: false,
    url: null,
    filename: 'EasyAI.exe',
  });

  useEffect(() => {
    let cancelled = false;
    fetch('/api/desktop-download/info')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { available?: boolean; url?: string | null; filename?: string } | null) => {
        if (cancelled) return;
        setStatus({
          loading: false,
          available: Boolean(data?.available && data?.url),
          url: data?.url || null,
          filename: data?.filename || 'EasyAI.exe',
        });
      })
      .catch(() => {
        if (cancelled) return;
        setStatus((prev) => ({ ...prev, loading: false, available: false }));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return status;
}

interface ToggleSwitchProps {
  checked: boolean;
  onChange: () => void;
  ariaLabel: string;
}

const ToggleSwitch: React.FC<ToggleSwitchProps> = ({ checked, onChange, ariaLabel }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    onClick={onChange}
    className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer ${
      checked ? 'bg-[#2563EB]' : 'bg-[#1A1917]/18 dark:bg-[#FFFFFF]/18'
    }`}
  >
    <div
      className={`w-5 h-5 rounded-full bg-white transition-transform ${
        checked ? 'translate-x-5' : 'translate-x-0'
      }`}
    />
  </button>
);

interface ProjectsModalProps {
  projects: Project[];
  onClose: () => void;
  onSaveProject: (project: Project) => void;
  onDeleteProject: (id: string) => void;
  onStartChatInProject: (projectId: string) => void;
}

export const ProjectsModal: React.FC<ProjectsModalProps> = ({
  projects,
  onClose,
  onSaveProject,
  onDeleteProject,
  onStartChatInProject,
}) => {
  const [editing, setEditing] = useState<Project | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [knowledgeText, setKnowledgeText] = useState('');

  const openCreate = () => {
    setEditing({
      id: `proj_${Date.now()}`,
      name: '',
      description: '',
      instructions: '',
      knowledgeText: '',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    setName('');
    setDescription('');
    setInstructions('');
    setKnowledgeText('');
  };

  const openEdit = (p: Project) => {
    setEditing(p);
    setName(p.name);
    setDescription(p.description);
    setInstructions(p.instructions);
    setKnowledgeText(p.knowledgeText);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !name.trim()) return;
    onSaveProject({
      ...editing,
      name: name.trim(),
      description: description.trim(),
      instructions: instructions.trim(),
      knowledgeText: knowledgeText.trim(),
      updatedAt: Date.now(),
    });
    setEditing(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]">
      <div className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-[#FAF9F5] dark:bg-[#16181D] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#1A1917]/8 dark:border-[#FFFFFF]/10">
          <div>
            <h2 className="font-editorial text-xl font-medium text-[#1A1917] dark:text-[#F4F3EF]">
              {editing ? (editing.name ? `Edit ${editing.name}` : 'New Project') : 'Projects'}
            </h2>
            <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A]">
              Organize reusable system instructions and reference notes for focused work
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close projects"
            className="p-2 rounded-lg text-[#6E6A63] hover:text-[#1A1917] dark:text-[#8B8F9A] dark:hover:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {editing ? (
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#4A4741] dark:text-[#C5C7CE] mb-1.5">
                  Project Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Product Strategy, TypeScript Refactoring"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#1A1917]/14 dark:border-[#FFFFFF]/14 bg-white dark:bg-[#111317] text-sm text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4A4741] dark:text-[#C5C7CE] mb-1.5">
                  Short Description
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional summary of what this project covers"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#1A1917]/14 dark:border-[#FFFFFF]/14 bg-white dark:bg-[#111317] text-sm text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4A4741] dark:text-[#C5C7CE] mb-1.5">
                  Custom Project Instructions
                </label>
                <textarea
                  rows={4}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="How should EasyAI behave inside this project?"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#1A1917]/14 dark:border-[#FFFFFF]/14 bg-white dark:bg-[#111317] text-sm text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none focus:border-[#2563EB] resize-y"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4A4741] dark:text-[#C5C7CE] mb-1.5">
                  Project Knowledge / Reference Notes
                </label>
                <textarea
                  rows={4}
                  value={knowledgeText}
                  onChange={(e) => setKnowledgeText(e.target.value)}
                  placeholder="Paste architecture notes, brand voice guidelines, or specs..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#1A1917]/14 dark:border-[#FFFFFF]/14 bg-white dark:bg-[#111317] text-sm text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none focus:border-[#2563EB] resize-y"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 rounded-xl text-sm font-medium text-[#6E6A63] dark:text-[#8B8F9A] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-sm font-medium bg-[#2563EB] text-white hover:bg-[#1D4ED8] cursor-pointer"
                >
                  Save Project
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={openCreate}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-[#2563EB] text-white hover:bg-[#1D4ED8] cursor-pointer"
                >
                  <FolderPlus className="w-4 h-4" />
                  <span>Create Project</span>
                </button>
              </div>

              {projects.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#1A1917]/15 dark:border-[#FFFFFF]/15 p-10 text-center">
                  <p className="font-editorial text-lg text-[#1A1917] dark:text-[#F4F3EF] mb-1">
                    No projects yet
                  </p>
                  <p className="text-sm text-[#6E6A63] dark:text-[#8B8F9A] max-w-sm mx-auto">
                    Create a project to attach persistent instructions and reference notes across multiple chats.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {projects.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-col justify-between p-4 rounded-xl border border-[#1A1917]/10 dark:border-[#FFFFFF]/10 bg-white dark:bg-[#1C1E24]"
                    >
                      <div>
                        <h3 className="text-sm font-semibold text-[#1A1917] dark:text-[#F4F3EF] truncate">
                          {p.name}
                        </h3>
                        <p className="mt-1 text-xs text-[#6E6A63] dark:text-[#8B8F9A] line-clamp-2">
                          {p.description || p.instructions || 'No description'}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-[#1A1917]/8 dark:border-[#FFFFFF]/10">
                        <button
                          type="button"
                          onClick={() => {
                            onStartChatInProject(p.id);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] dark:text-[#38BDF8] hover:underline cursor-pointer"
                        >
                          <MessageSquarePlus className="w-3.5 h-3.5" />
                          <span>New chat</span>
                        </button>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            className="text-xs font-medium text-[#6E6A63] dark:text-[#8B8F9A] hover:text-[#1A1917] dark:hover:text-[#F4F3EF] cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteProject(p.id)}
                            aria-label={`Delete ${p.name}`}
                            className="p-1 text-[#6E6A63] hover:text-[#DC2626] dark:text-[#8B8F9A] dark:hover:text-[#FCA5A5] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface SettingsModalProps {
  initialTab: SettingsTabId;
  preferences: UserPreferences;
  account: UserAccount | null;
  usage: UsageStats;
  conversations: Conversation[];
  onUpdatePreferences: (updater: (prev: UserPreferences) => UserPreferences) => void;
  onUpdateAccountName: (name: string) => void;
  onSelectPlan: (plan: SubscriptionPlanId, billingCycle: 'monthly' | 'annual') => void;
  onResetUsage: () => void;
  onClearAllChats: () => void;
  onLogout: () => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onClose: () => void;
}

const SETTINGS_NAV: Array<{
  id: SettingsTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group: number;
  keywords: string;
}> = [
  { id: 'account', label: 'Account', icon: User, group: 0, keywords: 'profile name photo organization two-step security sessions' },
  { id: 'billing', label: 'Billing', icon: CreditCard, group: 0, keywords: 'subscription plan upgrade pro max tokens usage quota' },
  { id: 'appearance', label: 'Appearance', icon: Palette, group: 1, keywords: 'theme light dark language style' },
  { id: 'your-easyai', label: 'Your EasyAI', icon: Sparkles, group: 1, keywords: 'custom instructions prompt model preset default' },
  { id: 'capabilities', label: 'Capabilities', icon: Briefcase, group: 1, keywords: 'artifacts web search thinking sandbox' },
  { id: 'notifications', label: 'Notifications', icon: Bell, group: 1, keywords: 'alerts sound usage 80%' },
  { id: 'privacy', label: 'Privacy', icon: Shield, group: 1, keywords: 'local storage history export clear data' },
  { id: 'wellbeing', label: 'Wellbeing', icon: Heart, group: 1, keywords: 'break reminder calm pacing' },
  { id: 'plugins', label: 'Plugins', icon: Plug, group: 2, keywords: 'web search extended reasoning code sandbox' },
  { id: 'code', label: 'Code', icon: Code2, group: 2, keywords: 'language typescript line numbers tab size' },
  { id: 'desktop', label: 'Desktop app', icon: Laptop, group: 3, keywords: 'install web app desktop download' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  initialTab,
  preferences,
  account,
  usage,
  conversations,
  onUpdatePreferences,
  onUpdateAccountName,
  onSelectPlan,
  onResetUsage,
  onClearAllChats,
  onLogout,
  onOpenAuth,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab);
  const [navSearch, setNavSearch] = useState('');
  const [copiedOrg, setCopiedOrg] = useState(false);
  const desktopExeStatus = useDesktopExeStatus();
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>(
    account?.billingCycle ?? 'monthly'
  );
  const [confirmClear, setConfirmClear] = useState(false);

  const currentPlanId: SubscriptionPlanId = account?.plan ?? 'free';
  const currentPlan = PLAN_CATALOG[currentPlanId];
  const usagePct = Math.min(
    100,
    Math.round((usage.totalTokens / currentPlan.monthlyTokenLimit) * 100)
  );
  const remainingTokens = Math.max(0, currentPlan.monthlyTokenLimit - usage.totalTokens);

  const filteredNav = useMemo(() => {
    const q = navSearch.trim().toLowerCase();
    if (!q) return SETTINGS_NAV;
    return SETTINGS_NAV.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || item.keywords.toLowerCase().includes(q)
    );
  }, [navSearch]);

  const convTokenBreakdown = useMemo(
    () =>
      conversations
        .map((c) => {
          const tokens = c.messages.reduce((acc, m) => acc + (m.usage?.totalTokens ?? 0), 0);
          return { id: c.id, title: c.title, tokens, messages: c.messages.length };
        })
        .filter((row) => row.tokens > 0)
        .sort((a, b) => b.tokens - a.tokens)
        .slice(0, 6),
    [conversations]
  );

  const workspaceId = account?.id ? `ws-${account.id.replace('usr_', '')}-easyai` : 'ws-local-easyai-workspace';
  const displayName = account?.name || preferences.userName || 'User';
  const displayInitial = displayName[0]?.toUpperCase() || 'E';

  const handleCopyOrg = async () => {
    try {
      await navigator.clipboard.writeText(workspaceId);
      setCopiedOrg(true);
      setTimeout(() => setCopiedOrg(false), 1600);
    } catch {
      // Ignore
    }
  };

  const handleExportAll = () => {
    const blob = new Blob([JSON.stringify({ conversations, preferences, usage }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `easyai-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-[2px]">
      <div className="w-full max-w-4xl h-[86vh] flex flex-col rounded-2xl border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-[#FAF9F5] dark:bg-[#191A1F] shadow-2xl overflow-hidden">
        {/* Top Title Bar */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#1A1917]/8 dark:border-[#FFFFFF]/8 shrink-0">
          <h2 className="text-base font-semibold text-[#1A1917] dark:text-[#F4F3EF]">
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 rounded-lg text-[#6E6A63] hover:text-[#1A1917] dark:text-[#9CA3AF] dark:hover:text-[#F4F3EF] hover:bg-[#1A1917]/6 dark:hover:bg-[#FFFFFF]/8 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Two-Column Body */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row">
          {/* Left Settings Sidebar (matching Screenshot 1) */}
          <aside className="w-full md:w-[228px] shrink-0 border-b md:border-b-0 md:border-r border-[#1A1917]/8 dark:border-[#FFFFFF]/8 p-3 overflow-y-auto bg-[#F3F1EC]/60 dark:bg-[#15161A]">
            <div className="relative flex items-center mb-3">
              <Search className="w-3.5 h-3.5 text-[#8E887E] absolute left-2.5 pointer-events-none" />
              <input
                type="text"
                value={navSearch}
                onChange={(e) => setNavSearch(e.target.value)}
                placeholder="Search"
                aria-label="Search settings"
                className="w-full pl-8 pr-3 py-1.5 rounded-lg text-xs bg-white dark:bg-[#1E2027] border border-[#1A1917]/10 dark:border-[#FFFFFF]/10 text-[#1A1917] dark:text-[#F4F3EF] placeholder:text-[#8E887E] focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div className="flex md:flex-col gap-1 overflow-x-auto md:overflow-visible">
              {filteredNav.map((item, idx) => {
                const Icon = item.icon;
                const prevGroup = idx > 0 ? filteredNav[idx - 1].group : item.group;
                const showDivider = !navSearch && idx > 0 && item.group !== prevGroup;
                const isActive = activeTab === item.id;

                return (
                  <React.Fragment key={item.id}>
                    {showDivider && (
                      <div className="hidden md:block my-2 border-t border-[#1A1917]/8 dark:border-[#FFFFFF]/8" />
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive
                          ? 'bg-[#E8E4DA] dark:bg-[#262830] text-[#1A1917] dark:text-[#F4F3EF]'
                          : 'text-[#4A4741] dark:text-[#B4B7C0] hover:bg-[#EAE6DC]/70 dark:hover:bg-[#1F2128]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
          </aside>

          {/* Right Settings Content Pane */}
          <div className="flex-1 min-w-0 overflow-y-auto p-6 md:px-10 md:py-7">
            {activeTab === 'account' && (
              <div className="max-w-2xl space-y-6">
                <div>
                  <h3 className="text-base font-semibold text-[#1A1917] dark:text-[#F4F3EF] mb-4">
                    Profile
                  </h3>

                  <div className="divide-y divide-[#1A1917]/8 dark:divide-[#FFFFFF]/8">
                    <div className="flex items-center justify-between py-3.5 gap-4">
                      <div>
                        <p className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF]">
                          Profile photo
                        </p>
                        <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A] mt-0.5">
                          Generated from your account display name
                        </p>
                      </div>
                      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#10B981] to-[#059669] text-white flex items-center justify-center text-sm font-semibold shrink-0">
                        {displayInitial}
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between py-3.5 gap-3">
                      <label className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF]">
                        Full name
                      </label>
                      <input
                        type="text"
                        value={account ? account.name : preferences.userName}
                        onChange={(e) => {
                          const val = e.target.value;
                          onUpdatePreferences((p) => ({ ...p, userName: val }));
                          if (account) onUpdateAccountName(val);
                        }}
                        placeholder="Your name"
                        className="w-full sm:w-56 px-3 py-1.5 rounded-lg border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-white dark:bg-[#23252C] text-sm text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none focus:border-[#2563EB]"
                      />
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between py-3.5 gap-3">
                      <label className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF]">
                        What should EasyAI call you?
                      </label>
                      <input
                        type="text"
                        value={preferences.callMeName}
                        onChange={(e) =>
                          onUpdatePreferences((p) => ({ ...p, callMeName: e.target.value }))
                        }
                        placeholder={displayName}
                        className="w-full sm:w-56 px-3 py-1.5 rounded-lg border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-white dark:bg-[#23252C] text-sm text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none focus:border-[#2563EB]"
                      />
                    </div>

                    <div className="flex items-center justify-between py-3.5 gap-4">
                      <div>
                        <p className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF]">
                          Personalized greetings
                        </p>
                        <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A] mt-0.5">
                          Greet you by name on the home screen
                        </p>
                      </div>
                      <ToggleSwitch
                        checked={preferences.personalizedGreetings}
                        ariaLabel="Personalized greetings"
                        onChange={() =>
                          onUpdatePreferences((p) => ({
                            ...p,
                            personalizedGreetings: !p.personalizedGreetings,
                          }))
                        }
                      />
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between py-3.5 gap-3">
                      <label className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF]">
                        What best describes your work?
                      </label>
                      <select
                        value={preferences.workCategory}
                        onChange={(e) =>
                          onUpdatePreferences((p) => ({ ...p, workCategory: e.target.value }))
                        }
                        className="px-3 py-1.5 rounded-lg border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-white dark:bg-[#23252C] text-sm text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none cursor-pointer"
                      >
                        {[
                          'Engineering',
                          'Design',
                          'Finance',
                          'Product',
                          'Research',
                          'Writing',
                          'Education',
                          'Other',
                        ].map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center justify-between py-3.5 gap-4">
                      <span className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF]">
                        Workspace ID
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono-tabular text-[#6E6A63] dark:text-[#8B8F9A]">
                          {workspaceId}
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyOrg}
                          aria-label="Copy workspace ID"
                          className="p-1.5 rounded-md text-[#6E6A63] dark:text-[#8B8F9A] hover:text-[#1A1917] dark:hover:text-[#F4F3EF] hover:bg-[#1A1917]/6 dark:hover:bg-[#FFFFFF]/8 cursor-pointer"
                        >
                          {copiedOrg ? (
                            <Check className="w-3.5 h-3.5 text-[#15803D] dark:text-[#4ADE80]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#1A1917]/8 dark:border-[#FFFFFF]/8">
                  <h3 className="text-base font-semibold text-[#1A1917] dark:text-[#F4F3EF] mb-1">
                    Two-step verification
                  </h3>
                  <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A] mb-4">
                    Add an extra verification step when signing in to your EasyAI account.
                  </p>
                  <div className="flex items-center justify-between py-2">
                    <div>
                      <p className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF]">
                        Verification lock
                      </p>
                      <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A]">
                        {preferences.twoFactorEnabled ? 'Enabled' : 'Off'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdatePreferences((p) => ({
                          ...p,
                          twoFactorEnabled: !p.twoFactorEnabled,
                        }))
                      }
                      className="px-3.5 py-1.5 rounded-lg text-xs font-medium border border-[#1A1917]/15 dark:border-[#FFFFFF]/15 bg-white dark:bg-[#23252C] text-[#1A1917] dark:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 cursor-pointer"
                    >
                      {preferences.twoFactorEnabled ? 'Disable' : 'Set up'}
                    </button>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#1A1917]/8 dark:border-[#FFFFFF]/8">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-base font-semibold text-[#1A1917] dark:text-[#F4F3EF]">
                      Where you&apos;re logged in
                    </h3>
                    {account && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onLogout();
                        }}
                        className="px-3.5 py-1.5 rounded-lg text-xs font-medium border border-[#1A1917]/15 dark:border-[#FFFFFF]/15 bg-white dark:bg-[#23252C] text-[#1A1917] dark:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 cursor-pointer"
                      >
                        Log out of all devices
                      </button>
                    )}
                  </div>

                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-[#1A1917]/8 dark:border-[#FFFFFF]/8 text-[#6E6A63] dark:text-[#8B8F9A]">
                        <th className="text-left font-medium py-2">Device</th>
                        <th className="text-left font-medium py-2">Account</th>
                        <th className="text-right font-medium py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="text-[#1A1917] dark:text-[#F4F3EF]">
                        <td className="py-2.5">This Browser Session</td>
                        <td className="py-2.5 text-[#6E6A63] dark:text-[#8B8F9A]">
                          {account ? account.email : 'Signed out'}
                        </td>
                        <td className="py-2.5 text-right text-[#15803D] dark:text-[#4ADE80]">
                          Active now
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'billing' && (
              <div className="max-w-2xl space-y-6">
                {/* Token Usage Summary */}
                <div className="p-5 rounded-xl border border-[#1A1917]/10 dark:border-[#FFFFFF]/10 bg-white dark:bg-[#202229]">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div>
                      <p className="text-sm font-semibold text-[#1A1917] dark:text-[#F4F3EF]">
                        Monthly Token Usage · {currentPlan.name}
                      </p>
                      <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A]">
                        {remainingTokens.toLocaleString()} tokens remaining this period
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onResetUsage}
                      className="text-xs text-[#6E6A63] dark:text-[#8B8F9A] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] cursor-pointer"
                    >
                      Reset counter
                    </button>
                  </div>

                  <div className="w-full h-2.5 rounded-full bg-[#1A1917]/8 dark:bg-[#FFFFFF]/10 overflow-hidden mb-2">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#06B6D4] transition-all"
                      style={{ width: `${Math.max(2, usagePct)}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs text-[#6E6A63] dark:text-[#8B8F9A] font-mono-tabular">
                    <span>{usage.totalTokens.toLocaleString()} used ({usagePct}%)</span>
                    <span>{currentPlan.monthlyTokenLimit.toLocaleString()} limit</span>
                  </div>

                  <div className="grid grid-cols-3 gap-3 mt-4 pt-4 border-t border-[#1A1917]/8 dark:border-[#FFFFFF]/8 text-xs">
                    <div>
                      <p className="text-[#6E6A63] dark:text-[#8B8F9A]">Input tokens</p>
                      <p className="font-semibold font-mono-tabular text-sm mt-0.5 text-[#1A1917] dark:text-[#F4F3EF]">
                        {usage.totalInputTokens.toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#6E6A63] dark:text-[#8B8F9A]">Output tokens</p>
                      <p className="font-semibold font-mono-tabular text-sm mt-0.5 text-[#1A1917] dark:text-[#F4F3EF]">
                        {usage.totalOutputTokens.toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#6E6A63] dark:text-[#8B8F9A]">Responses</p>
                      <p className="font-semibold font-mono-tabular text-sm mt-0.5 text-[#1A1917] dark:text-[#F4F3EF]">
                        {usage.messagesCount.toLocaleString()}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Subscription Purchase Section */}
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-semibold text-[#1A1917] dark:text-[#F4F3EF]">
                        Subscription Plans
                      </h3>
                      <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A]">
                        Plans are currently sold through our Discord server. Clicking Buy opens Discord in a new tab.
                      </p>
                    </div>

                    <div className="flex items-center gap-1 p-1 rounded-lg bg-[#1A1917]/6 dark:bg-[#FFFFFF]/8">
                      <button
                        type="button"
                        onClick={() => setBillingCycle('monthly')}
                        className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                          billingCycle === 'monthly'
                            ? 'bg-white dark:bg-[#2B2E37] text-[#1A1917] dark:text-[#F4F3EF] shadow-xs'
                            : 'text-[#6E6A63] dark:text-[#8B8F9A]'
                        }`}
                      >
                        Monthly
                      </button>
                      <button
                        type="button"
                        onClick={() => setBillingCycle('annual')}
                        className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                          billingCycle === 'annual'
                            ? 'bg-white dark:bg-[#2B2E37] text-[#1A1917] dark:text-[#F4F3EF] shadow-xs'
                            : 'text-[#6E6A63] dark:text-[#8B8F9A]'
                        }`}
                      >
                        Annual (Save 15%)
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {(['free', 'pro', 'max'] as const).map((planId) => {
                      const p = PLAN_CATALOG[planId];
                      const isCurrent = currentPlanId === planId;
                      const price =
                        billingCycle === 'annual' ? p.annualMonthlyPrice : p.monthlyPrice;

                      return (
                        <div
                          key={planId}
                          className={`flex flex-col justify-between p-4 rounded-xl border ${
                            planId === 'pro'
                              ? 'border-[#2563EB]/60 bg-white dark:bg-[#20232C]'
                              : 'border-[#1A1917]/10 dark:border-[#FFFFFF]/10 bg-white dark:bg-[#202229]'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="text-sm font-semibold text-[#1A1917] dark:text-[#F4F3EF]">
                                {p.name}
                              </h4>
                              {isCurrent && (
                                <span className="text-[11px] font-medium text-[#2563EB] dark:text-[#38BDF8]">
                                  Current
                                </span>
                              )}
                            </div>
                            <p className="mt-2 flex items-baseline gap-1">
                              <span className="text-2xl font-semibold font-mono-tabular text-[#1A1917] dark:text-[#F4F3EF]">
                                ${price}
                              </span>
                              <span className="text-xs text-[#6E6A63] dark:text-[#8B8F9A]">/mo</span>
                            </p>
                            <ul className="mt-3 space-y-1.5">
                              {p.features.map((feat) => (
                                <li
                                  key={feat}
                                  className="flex items-start gap-1.5 text-xs text-[#4A4741] dark:text-[#C5C7CE]"
                                >
                                  <Check className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#38BDF8] shrink-0 mt-0.5" />
                                  <span>{feat}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          {planId === 'free' ? (
                            <button
                              type="button"
                              disabled={isCurrent}
                              onClick={() => onSelectPlan('free', billingCycle)}
                              className={`mt-4 w-full py-2 rounded-xl text-xs font-medium transition-colors ${
                                isCurrent
                                  ? 'bg-[#1A1917]/6 dark:bg-[#FFFFFF]/8 text-[#6E6A63] dark:text-[#8B8F9A] cursor-default'
                                  : 'border border-[#1A1917]/15 dark:border-[#FFFFFF]/15 text-[#1A1917] dark:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 cursor-pointer'
                              }`}
                            >
                              {isCurrent ? 'Active Plan' : 'Switch to Free'}
                            </button>
                          ) : isCurrent ? (
                            <button
                              type="button"
                              disabled
                              className="mt-4 w-full py-2 rounded-xl text-xs font-medium bg-[#1A1917]/6 dark:bg-[#FFFFFF]/8 text-[#6E6A63] dark:text-[#8B8F9A] cursor-default"
                            >
                              Active Plan
                            </button>
                          ) : (
                            <a
                              href={DISCORD_SERVER_URL}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`mt-4 w-full py-2 px-3 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
                                planId === 'pro'
                                  ? 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
                                  : 'border border-[#1A1917]/15 dark:border-[#FFFFFF]/15 text-[#1A1917] dark:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8'
                              }`}
                            >
                              <span>Buy {p.name}</span>
                              <ExternalLink className="w-3 h-3 opacity-80" />
                            </a>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Conversation Usage Table */}
                {convTokenBreakdown.length > 0 && (
                  <div className="rounded-xl border border-[#1A1917]/10 dark:border-[#FFFFFF]/10 bg-white dark:bg-[#202229] overflow-hidden">
                    <div className="px-4 py-3 border-b border-[#1A1917]/8 dark:border-[#FFFFFF]/8">
                      <h4 className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF]">
                        Top Conversations by Token Usage
                      </h4>
                    </div>
                    <table className="w-full text-xs">
                      <tbody>
                        {convTokenBreakdown.map((row) => (
                          <tr
                            key={row.id}
                            className="border-b last:border-b-0 border-[#1A1917]/6 dark:border-[#FFFFFF]/6"
                          >
                            <td className="px-4 py-2.5 text-[#1A1917] dark:text-[#F4F3EF] truncate max-w-[240px]">
                              {row.title}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono-tabular text-[#6E6A63] dark:text-[#8B8F9A]">
                              {row.messages} msgs
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono-tabular font-medium text-[#1A1917] dark:text-[#F4F3EF]">
                              {row.tokens.toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'appearance' && (
              <div className="max-w-xl space-y-6">
                <h3 className="text-base font-semibold text-[#1A1917] dark:text-[#F4F3EF]">
                  Appearance
                </h3>

                <div className="divide-y divide-[#1A1917]/8 dark:divide-[#FFFFFF]/8">
                  <div className="flex items-center justify-between py-3.5">
                    <div>
                      <p className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF]">
                        Color mode
                      </p>
                      <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A]">
                        Choose light parchment or dark slate-navy workspace
                      </p>
                    </div>
                    <div className="flex items-center gap-1 p-1 rounded-lg bg-[#1A1917]/6 dark:bg-[#FFFFFF]/8">
                      <button
                        type="button"
                        onClick={() => onUpdatePreferences((p) => ({ ...p, theme: 'light' }))}
                        className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                          preferences.theme === 'light'
                            ? 'bg-white text-[#1A1917] shadow-xs'
                            : 'text-[#6E6A63] dark:text-[#8B8F9A]'
                        }`}
                      >
                        Light
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdatePreferences((p) => ({ ...p, theme: 'dark' }))}
                        className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                          preferences.theme === 'dark'
                            ? 'bg-[#2A2D35] text-[#F4F3EF] shadow-xs'
                            : 'text-[#6E6A63] dark:text-[#8B8F9A]'
                        }`}
                      >
                        Dark
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between py-3.5">
                    <div>
                      <p className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF]">
                        Interface & response language
                      </p>
                      <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A]">
                        Preferred language for EasyAI replies
                      </p>
                    </div>
                    <select
                      value={preferences.language}
                      onChange={(e) =>
                        onUpdatePreferences((p) => ({
                          ...p,
                          language: e.target.value as UserPreferences['language'],
                        }))
                      }
                      className="px-3 py-1.5 rounded-lg border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-white dark:bg-[#23252C] text-sm text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none cursor-pointer"
                    >
                      {(['English', 'Nederlands', 'Español', 'Français', 'Deutsch'] as const).map(
                        (lang) => (
                          <option key={lang} value={lang}>
                            {lang}
                          </option>
                        )
                      )}
                    </select>
                  </div>

                  <div className="flex items-center justify-between py-3.5">
                    <div>
                      <p className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF]">
                        Default writing style
                      </p>
                      <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A]">
                        Tone applied when starting a new conversation
                      </p>
                    </div>
                    <select
                      value={preferences.defaultStyle}
                      onChange={(e) =>
                        onUpdatePreferences((p) => ({
                          ...p,
                          defaultStyle: e.target.value as WritingStyleId,
                        }))
                      }
                      className="px-3 py-1.5 rounded-lg border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-white dark:bg-[#23252C] text-sm text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none cursor-pointer"
                    >
                      {WRITING_STYLES.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'your-easyai' && (
              <div className="max-w-xl space-y-5">
                <div>
                  <h3 className="text-base font-semibold text-[#1A1917] dark:text-[#F4F3EF]">
                    Your EasyAI
                  </h3>
                  <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A] mt-0.5">
                    Shape how EasyAI thinks, formats answers, and collaborates with you
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF] mb-1.5">
                    Custom Instructions
                  </label>
                  <textarea
                    rows={5}
                    value={preferences.customInstructions}
                    onChange={(e) =>
                      onUpdatePreferences((p) => ({ ...p, customInstructions: e.target.value }))
                    }
                    placeholder="Tell EasyAI about your background, preferred output format, or coding conventions..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#1A1917]/14 dark:border-[#FFFFFF]/12 bg-white dark:bg-[#23252C] text-sm text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none focus:border-[#2563EB] resize-y"
                  />
                </div>

                <div className="flex items-center justify-between py-3 border-t border-[#1A1917]/8 dark:border-[#FFFFFF]/8">
                  <div>
                    <p className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF]">
                      Default model mode
                    </p>
                    <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A]">
                      Selected automatically for new chats
                    </p>
                  </div>
                  <select
                    value={preferences.defaultPreset}
                    onChange={(e) =>
                      onUpdatePreferences((p) => ({
                        ...p,
                        defaultPreset: e.target.value as ModelPresetId,
                      }))
                    }
                    className="px-3 py-1.5 rounded-lg border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-white dark:bg-[#23252C] text-sm text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none cursor-pointer"
                  >
                    {MODEL_PRESETS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {(activeTab === 'capabilities' || activeTab === 'plugins') && (
              <div className="max-w-xl space-y-5">
                <div>
                  <h3 className="text-base font-semibold text-[#1A1917] dark:text-[#F4F3EF]">
                    {activeTab === 'capabilities' ? 'Capabilities' : 'Plug-ins'}
                  </h3>
                  <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A] mt-0.5">
                    Enable or disable built-in EasyAI tools and workspace plug-ins
                  </p>
                </div>

                <div className="divide-y divide-[#1A1917]/8 dark:divide-[#FFFFFF]/8">
                  {(
                    [
                      {
                        key: 'artifactsEngine',
                        name: 'Artifacts & live previews',
                        desc: 'Open standalone HTML, React, SVG, and Markdown deliverables in the split pane',
                      },
                      {
                        key: 'codeSandbox',
                        name: 'Interactive code sandbox',
                        desc: 'Render live browser previews inside a sandboxed iframe',
                      },
                      {
                        key: 'webSearch',
                        name: 'Web Search grounding',
                        desc: 'Search live web pages and attach citations to responses by default',
                      },
                      {
                        key: 'extendedThinking',
                        name: 'Extended reasoning',
                        desc: 'Show step-by-step thinking traces by default in new chats',
                      },
                    ] as const
                  ).map((cap) => (
                    <div key={cap.key} className="flex items-center justify-between py-3.5 gap-4">
                      <div>
                        <p className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF]">
                          {cap.name}
                        </p>
                        <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A] mt-0.5">
                          {cap.desc}
                        </p>
                      </div>
                      <ToggleSwitch
                        checked={preferences.plugins[cap.key]}
                        ariaLabel={cap.name}
                        onChange={() =>
                          onUpdatePreferences((p) => ({
                            ...p,
                            plugins: {
                              ...p.plugins,
                              [cap.key]: !p.plugins[cap.key],
                            },
                          }))
                        }
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'notifications' && (
              <div className="max-w-xl space-y-5">
                <h3 className="text-base font-semibold text-[#1A1917] dark:text-[#F4F3EF]">
                  Notifications
                </h3>

                <div className="divide-y divide-[#1A1917]/8 dark:divide-[#FFFFFF]/8">
                  <div className="flex items-center justify-between py-3.5 gap-4">
                    <div>
                      <p className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF]">
                        Response completion cue
                      </p>
                      <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A]">
                        Subtle indicator when long reasoning responses finish
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={preferences.notifications.responseCompleteSound}
                      ariaLabel="Response completion cue"
                      onChange={() =>
                        onUpdatePreferences((p) => ({
                          ...p,
                          notifications: {
                            ...p.notifications,
                            responseCompleteSound: !p.notifications.responseCompleteSound,
                          },
                        }))
                      }
                    />
                  </div>

                  <div className="flex items-center justify-between py-3.5 gap-4">
                    <div>
                      <p className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF]">
                        Monthly token usage alert (80%)
                      </p>
                      <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A]">
                        Warn when you reach 80% of your plan&apos;s monthly token quota
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={preferences.notifications.usageAlertAt80}
                      ariaLabel="Usage alert at 80%"
                      onChange={() =>
                        onUpdatePreferences((p) => ({
                          ...p,
                          notifications: {
                            ...p.notifications,
                            usageAlertAt80: !p.notifications.usageAlertAt80,
                          },
                        }))
                      }
                    />
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'privacy' && (
              <div className="max-w-xl space-y-5">
                <h3 className="text-base font-semibold text-[#1A1917] dark:text-[#F4F3EF]">
                  Privacy & Data
                </h3>

                <div className="divide-y divide-[#1A1917]/8 dark:divide-[#FFFFFF]/8">
                  <div className="flex items-center justify-between py-3.5 gap-4">
                    <div>
                      <p className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF]">
                        Save chat history locally
                      </p>
                      <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A]">
                        Conversations are stored in your browser&apos;s localStorage
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={preferences.privacy.saveHistoryLocally}
                      ariaLabel="Save chat history locally"
                      onChange={() =>
                        onUpdatePreferences((p) => ({
                          ...p,
                          privacy: {
                            ...p.privacy,
                            saveHistoryLocally: !p.privacy.saveHistoryLocally,
                          },
                        }))
                      }
                    />
                  </div>

                  <div className="flex items-center justify-between py-3.5 gap-4">
                    <div>
                      <p className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF]">
                        Auto-generate chat titles
                      </p>
                      <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A]">
                        Summarize your first prompt into a short sidebar title
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={preferences.privacy.autoGenerateTitles}
                      ariaLabel="Auto-generate chat titles"
                      onChange={() =>
                        onUpdatePreferences((p) => ({
                          ...p,
                          privacy: {
                            ...p.privacy,
                            autoGenerateTitles: !p.privacy.autoGenerateTitles,
                          },
                        }))
                      }
                    />
                  </div>

                  <div className="flex items-center justify-between py-3.5 gap-4">
                    <div>
                      <p className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF]">
                        Export workspace data
                      </p>
                      <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A]">
                        Download all conversations, preferences, and usage stats as JSON
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleExportAll}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-medium border border-[#1A1917]/15 dark:border-[#FFFFFF]/15 bg-white dark:bg-[#23252C] text-[#1A1917] dark:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 cursor-pointer"
                    >
                      Export JSON
                    </button>
                  </div>

                  <div className="flex items-center justify-between py-3.5 gap-4">
                    <div>
                      <p className="text-sm font-medium text-[#DC2626] dark:text-[#FCA5A5]">
                        Clear all conversations
                      </p>
                      <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A]">
                        Permanently remove all saved chats from this browser
                      </p>
                    </div>
                    {confirmClear ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmClear(false)}
                          className="px-3 py-1.5 rounded-lg text-xs text-[#6E6A63] dark:text-[#8B8F9A] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onClearAllChats();
                            setConfirmClear(false);
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#DC2626] text-white cursor-pointer"
                        >
                          Confirm Clear
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmClear(true)}
                        className="px-3.5 py-1.5 rounded-lg text-xs font-medium border border-[#DC2626]/30 text-[#DC2626] dark:text-[#FCA5A5] hover:bg-[#DC2626]/10 cursor-pointer"
                      >
                        Clear all
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'wellbeing' && (
              <div className="max-w-xl space-y-5">
                <h3 className="text-base font-semibold text-[#1A1917] dark:text-[#F4F3EF]">
                  Wellbeing
                </h3>

                <div className="divide-y divide-[#1A1917]/8 dark:divide-[#FFFFFF]/8">
                  <div className="flex items-center justify-between py-3.5 gap-4">
                    <div>
                      <p className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF]">
                        Focus & break reminders
                      </p>
                      <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A]">
                        Keep long deep-work sessions balanced with gentle pause prompts
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={preferences.wellbeing.sessionReminders}
                      ariaLabel="Focus and break reminders"
                      onChange={() =>
                        onUpdatePreferences((p) => ({
                          ...p,
                          wellbeing: {
                            ...p.wellbeing,
                            sessionReminders: !p.wellbeing.sessionReminders,
                          },
                        }))
                      }
                    />
                  </div>

                  <div className="flex items-center justify-between py-3.5 gap-4">
                    <div>
                      <p className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF]">
                        Calm conversational pacing
                      </p>
                      <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A]">
                        Prefer unhurried, clear prose without noisy formatting
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={preferences.wellbeing.calmPacing}
                      ariaLabel="Calm conversational pacing"
                      onChange={() =>
                        onUpdatePreferences((p) => ({
                          ...p,
                          wellbeing: {
                            ...p.wellbeing,
                            calmPacing: !p.wellbeing.calmPacing,
                          },
                        }))
                      }
                    />
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'code' && (
              <div className="max-w-xl space-y-5">
                <h3 className="text-base font-semibold text-[#1A1917] dark:text-[#F4F3EF]">
                  Code Preferences
                </h3>

                <div className="divide-y divide-[#1A1917]/8 dark:divide-[#FFFFFF]/8">
                  <div className="flex items-center justify-between py-3.5 gap-4">
                    <div>
                      <p className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF]">
                        Preferred language
                      </p>
                      <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A]">
                        Default language when asking EasyAI for code examples
                      </p>
                    </div>
                    <select
                      value={preferences.codeSettings.preferredLanguage}
                      onChange={(e) =>
                        onUpdatePreferences((p) => ({
                          ...p,
                          codeSettings: {
                            ...p.codeSettings,
                            preferredLanguage: e.target.value,
                          },
                        }))
                      }
                      className="px-3 py-1.5 rounded-lg border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-white dark:bg-[#23252C] text-sm text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none cursor-pointer"
                    >
                      {['TypeScript', 'JavaScript', 'Python', 'Rust', 'Go', 'SQL'].map((lang) => (
                        <option key={lang} value={lang}>
                          {lang}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center justify-between py-3.5 gap-4">
                    <div>
                      <p className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF]">
                        Indentation width
                      </p>
                      <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A]">
                        Spaces per indent level in generated code
                      </p>
                    </div>
                    <div className="flex items-center gap-1 p-1 rounded-lg bg-[#1A1917]/6 dark:bg-[#FFFFFF]/8">
                      {([2, 4] as const).map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() =>
                            onUpdatePreferences((p) => ({
                              ...p,
                              codeSettings: { ...p.codeSettings, tabSize: sz },
                            }))
                          }
                          className={`px-3 py-1 rounded-md text-xs font-mono-tabular cursor-pointer ${
                            preferences.codeSettings.tabSize === sz
                              ? 'bg-white dark:bg-[#2B2E37] text-[#1A1917] dark:text-[#F4F3EF] shadow-xs'
                              : 'text-[#6E6A63] dark:text-[#8B8F9A]'
                          }`}
                        >
                          {sz} spaces
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'desktop' && (
              <div className="max-w-xl space-y-5">
                <h3 className="text-base font-semibold text-[#1A1917] dark:text-[#F4F3EF]">
                  Desktop app
                </h3>
                <div className="p-5 rounded-xl border border-[#1A1917]/10 dark:border-[#FFFFFF]/10 bg-white dark:bg-[#202229] space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <EasyMark size={36} />
                      <div>
                        <p className="text-sm font-semibold text-[#1A1917] dark:text-[#F4F3EF]">
                          {(window as unknown as { easyDesktop?: { isDesktop?: boolean } }).easyDesktop?.isDesktop
                            ? 'EasyAI Windows Desktop (Active)'
                            : 'EasyAI Windows Desktop (.exe)'}
                        </p>
                        <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A]">
                          Windows 10 / 11 · Standalone Desktop App
                        </p>
                      </div>
                    </div>
                    {(window as unknown as { easyDesktop?: { isDesktop?: boolean } }).easyDesktop?.isDesktop ? (
                      <span className="text-xs font-medium text-[#15803D] dark:text-[#4ADE80] shrink-0">
                        Active
                      </span>
                    ) : desktopExeStatus.available && desktopExeStatus.url ? (
                      <a
                        href={desktopExeStatus.url}
                        download={desktopExeStatus.filename}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] dark:bg-[#38BDF8] dark:hover:bg-[#0EA5E9] text-white dark:text-[#0B0F17] text-xs font-medium transition-colors shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download .exe
                      </a>
                    ) : (
                      <span className="text-xs font-medium text-[#6E6A63] dark:text-[#8B8F9A] shrink-0">
                        {desktopExeStatus.loading ? 'Checking…' : 'Coming soon'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A] leading-relaxed">
                    {(window as unknown as { easyDesktop?: { isDesktop?: boolean } }).easyDesktop?.isDesktop
                      ? 'You are running the native EasyAI Desktop app with full parity to the web workspace—including Artifacts, ZIP workflows, and keyboard shortcuts (Ctrl+, for Settings).'
                      : desktopExeStatus.available
                        ? 'Download the standalone EasyAI.exe Windows app for full parity with the web workspace.'
                        : 'Use your browser’s “Install App” option to launch EasyAI in a standalone desktop window with keyboard shortcuts (Ctrl+, for Settings).'}
                  </p>
                  {account?.role === 'admin' && !desktopExeStatus.loading && !desktopExeStatus.available && (
                    <p className="text-[11px] text-[#6E6A63] dark:text-[#8B8F9A] border-t border-[#1A1917]/8 dark:border-[#FFFFFF]/10 pt-3">
                      Admin: Run <code>build-windows-exe.bat</code> on Windows to compile <code>EasyAI.exe</code>, then set <code>DESKTOP_EXE_URL</code> (Cloudflare/server env) or place it at <code>public/downloads/EasyAI.exe</code> so users download only the binary.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

interface AuthModalProps {
  initialMode: 'login' | 'signup';
  onSuccess: (payload: { account: UserAccount; usage: UsageStats; callMeName: string }) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  initialMode,
  onSuccess,
}) => {
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'signup') {
        const res = await registerAccountWithSync(name, email, password);
        if (!res.ok) {
          setError(res.error);
          return;
        }
        onSuccess({ account: res.account, usage: res.usage, callMeName: res.callMeName });
      } else {
        const res = await loginAccountWithSync(email, password);
        if (!res.ok) {
          setError(res.error);
          return;
        }
        onSuccess({ account: res.account, usage: res.usage, callMeName: res.callMeName });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-[4px]">
      <div className="w-full max-w-md rounded-2xl border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-[#FAF9F5] dark:bg-[#16181D] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#1A1917]/8 dark:border-[#FFFFFF]/10">
          <div className="flex items-center gap-2.5">
            <EasyMark size={26} />
            <h2 className="font-editorial text-lg font-medium text-[#1A1917] dark:text-[#F4F3EF]">
              {mode === 'login' ? 'Log in to EasyAI' : 'Create your EasyAI account'}
            </h2>
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#1A1917]/6 dark:bg-[#FFFFFF]/8">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                mode === 'login'
                  ? 'bg-white dark:bg-[#23262F] text-[#1A1917] dark:text-[#F4F3EF] shadow-xs'
                  : 'text-[#6E6A63] dark:text-[#8B8F9A]'
              }`}
            >
              Log in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
              }}
              className={`flex-1 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                mode === 'signup'
                  ? 'bg-white dark:bg-[#23262F] text-[#1A1917] dark:text-[#F4F3EF] shadow-xs'
                  : 'text-[#6E6A63] dark:text-[#8B8F9A]'
              }`}
            >
              Sign up
            </button>
          </div>

          {error && (
            <div className="px-3.5 py-2.5 rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/10 text-xs text-[#DC2626] dark:text-[#FCA5A5]">
              {error}
            </div>
          )}

          {mode === 'signup' && (
            <div>
              <label className="block text-xs font-medium text-[#4A4741] dark:text-[#C5C7CE] mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Morgan"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#1A1917]/14 dark:border-[#FFFFFF]/14 bg-white dark:bg-[#111317] text-sm text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#4A4741] dark:text-[#C5C7CE] mb-1.5">
              {mode === 'login' ? 'Email or Username' : 'Email Address'}
            </label>
            <input
              type={mode === 'login' ? 'text' : 'email'}
              inputMode="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
              placeholder={mode === 'login' ? 'you@example.com' : 'you@example.com'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#1A1917]/14 dark:border-[#FFFFFF]/14 bg-white dark:bg-[#111317] text-sm text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4A4741] dark:text-[#C5C7CE] mb-1.5">
              Password
            </label>
            <input
              type="password"
              required
              minLength={4}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#1A1917]/14 dark:border-[#FFFFFF]/14 bg-white dark:bg-[#111317] text-sm text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-xl text-sm font-medium bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer disabled:opacity-60"
          >
            {submitting
              ? mode === 'login'
                ? 'Logging in…'
                : 'Creating account…'
              : mode === 'login'
                ? 'Log in'
                : 'Sign up'}
          </button>
        </form>
      </div>
    </div>
  );
};

interface ArtifactsLibraryModalProps {
  items: Array<{ conversationId: string; conversationTitle: string; artifact: ArtifactItem }>;
  onSelect: (conversationId: string, artifact: ArtifactItem) => void;
  onClose: () => void;
}

export const ArtifactsLibraryModal: React.FC<ArtifactsLibraryModalProps> = ({
  items,
  onSelect,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]">
      <div className="w-full max-w-2xl max-h-[82vh] flex flex-col rounded-2xl border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-[#FAF9F5] dark:bg-[#16181D] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#1A1917]/8 dark:border-[#FFFFFF]/10">
          <div>
            <h2 className="font-editorial text-xl font-medium text-[#1A1917] dark:text-[#F4F3EF]">
              Artifacts Library
            </h2>
            <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A]">
              Browse interactive apps, diagrams, documents, and code created across your chats
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close artifacts library"
            className="p-2 rounded-lg text-[#6E6A63] hover:text-[#1A1917] dark:text-[#8B8F9A] dark:hover:text-[#F4F3EF] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#1A1917]/15 dark:border-[#FFFFFF]/15 p-10 text-center">
              <p className="font-editorial text-lg text-[#1A1917] dark:text-[#F4F3EF] mb-1">
                No artifacts yet
              </p>
              <p className="text-sm text-[#6E6A63] dark:text-[#8B8F9A] max-w-sm mx-auto">
                Ask EasyAI to build an HTML page, React component, SVG illustration, or document to see it here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {items.map(({ conversationId, conversationTitle, artifact }) => (
                <button
                  key={`${conversationId}:${artifact.messageId}:${artifact.id}`}
                  type="button"
                  onClick={() => {
                    onSelect(conversationId, artifact);
                    onClose();
                  }}
                  className="flex items-start gap-3 p-4 rounded-xl border border-[#1A1917]/10 dark:border-[#FFFFFF]/10 bg-white dark:bg-[#1C1E24] hover:border-[#2563EB]/50 text-left transition-colors cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-lg bg-[#F3F1EC] dark:bg-[#252832] flex items-center justify-center shrink-0 text-[#1A1917] dark:text-[#F4F3EF]">
                    {artifact.type === 'markdown' ? (
                      <FileText className="w-4 h-4" />
                    ) : artifact.type === 'svg' ? (
                      <Sparkles className="w-4 h-4" />
                    ) : (
                      <Code2 className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF] truncate">
                      {artifact.title}
                    </p>
                    <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A] truncate mt-0.5">
                      {artifact.type.toUpperCase()} · v{artifact.version} · {conversationTitle}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface PluginsModalProps {
  plugins: PluginConfig;
  onTogglePlugin: (key: keyof PluginConfig) => void;
  onClose: () => void;
}

export const PluginsModal: React.FC<PluginsModalProps> = ({
  plugins,
  onTogglePlugin,
  onClose,
}) => {
  const list: Array<{ key: keyof PluginConfig; name: string; description: string }> = [
    {
      key: 'webSearch',
      name: 'Web Search Grounding',
      description: 'Allow EasyAI to search live web results and attach source citations.',
    },
    {
      key: 'extendedThinking',
      name: 'Extended Reasoning',
      description: 'Enable visible step-by-step reasoning traces by default in new chats.',
    },
    {
      key: 'artifactsEngine',
      name: 'Interactive Artifacts',
      description: 'Render live HTML, React, and SVG deliverables in the split preview pane.',
    },
    {
      key: 'codeSandbox',
      name: 'Browser Sandbox Preview',
      description: 'Execute standalone interactive components safely inside an isolated iframe.',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]">
      <div className="w-full max-w-lg rounded-2xl border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-[#FAF9F5] dark:bg-[#16181D] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#1A1917]/8 dark:border-[#FFFFFF]/10">
          <div className="flex items-center gap-2.5">
            <Plug className="w-4 h-4 text-[#2563EB] dark:text-[#38BDF8]" />
            <h2 className="font-editorial text-lg font-medium text-[#1A1917] dark:text-[#F4F3EF]">
              Plug-ins & Capabilities
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close plug-ins"
            className="p-2 rounded-lg text-[#6E6A63] hover:text-[#1A1917] dark:text-[#8B8F9A] dark:hover:text-[#F4F3EF] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-3">
          {list.map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between gap-4 p-4 rounded-xl border border-[#1A1917]/10 dark:border-[#FFFFFF]/10 bg-white dark:bg-[#1C1E24]"
            >
              <div>
                <p className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF]">
                  {item.name}
                </p>
                <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A] mt-0.5">
                  {item.description}
                </p>
              </div>
              <ToggleSwitch
                checked={plugins[item.key]}
                ariaLabel={item.name}
                onChange={() => onTogglePlugin(item.key)}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const HelpModal: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]">
    <div className="w-full max-w-md rounded-2xl border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-[#FAF9F5] dark:bg-[#16181D] shadow-2xl overflow-hidden">
      <div className="flex items-center justify-between px-6 py-4 border-b border-[#1A1917]/8 dark:border-[#FFFFFF]/10">
        <h2 className="font-editorial text-lg font-medium text-[#1A1917] dark:text-[#F4F3EF]">
          Help & Shortcuts
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close help"
          className="p-2 rounded-lg text-[#6E6A63] hover:text-[#1A1917] dark:text-[#8B8F9A] dark:hover:text-[#F4F3EF] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-6 space-y-3 text-sm">
        <div className="flex items-center justify-between py-2 border-b border-[#1A1917]/8 dark:border-[#FFFFFF]/8">
          <span className="text-[#4A4741] dark:text-[#C5C7CE]">Open Settings</span>
          <span className="font-mono-tabular text-xs text-[#6E6A63] dark:text-[#8B8F9A]">Ctrl + ,</span>
        </div>
        <div className="flex items-center justify-between py-2 border-b border-[#1A1917]/8 dark:border-[#FFFFFF]/8">
          <span className="text-[#4A4741] dark:text-[#C5C7CE]">Send message</span>
          <span className="font-mono-tabular text-xs text-[#6E6A63] dark:text-[#8B8F9A]">Enter</span>
        </div>
        <div className="flex items-center justify-between py-2 border-b border-[#1A1917]/8 dark:border-[#FFFFFF]/8">
          <span className="text-[#4A4741] dark:text-[#C5C7CE]">New line in composer</span>
          <span className="font-mono-tabular text-xs text-[#6E6A63] dark:text-[#8B8F9A]">Shift + Enter</span>
        </div>
        <p className="pt-2 text-xs text-[#6E6A63] dark:text-[#8B8F9A]">
          Drag and drop images, PDFs, or source files directly into the composer to analyze them with EasyAI.
        </p>
      </div>
    </div>
  </div>
);

export const DownloadAppsModal: React.FC<{ isAdmin?: boolean; onClose: () => void }> = ({
  isAdmin = false,
  onClose,
}) => {
  const exeStatus = useDesktopExeStatus();
  const isDesktopRuntime = Boolean(
    (window as unknown as { easyDesktop?: { isDesktop?: boolean } }).easyDesktop?.isDesktop
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]">
      <div className="w-full max-w-md rounded-2xl border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-[#FAF9F5] dark:bg-[#16181D] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#1A1917]/8 dark:border-[#FFFFFF]/10">
          <div className="flex items-center gap-2">
            <MonitorSmartphone className="w-4 h-4 text-[#2563EB] dark:text-[#38BDF8]" />
            <h2 className="font-editorial text-lg font-medium text-[#1A1917] dark:text-[#F4F3EF]">
              EasyAI Apps & Extensions
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close downloads"
            className="p-2 rounded-lg text-[#6E6A63] hover:text-[#1A1917] dark:text-[#8B8F9A] dark:hover:text-[#F4F3EF] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 space-y-3 text-sm">
          <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A] leading-relaxed">
            Run EasyAI on Windows or install the web workspace directly to your dock or taskbar using your browser&apos;s Install App option.
          </p>

          <div className="p-3.5 rounded-xl border border-[#1A1917]/10 dark:border-[#FFFFFF]/10 bg-white dark:bg-[#1C1E24] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF]">
                Windows Desktop (.exe)
              </p>
              <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A]">
                Windows 10 / 11 · Standalone app
              </p>
            </div>
            {isDesktopRuntime ? (
              <span className="text-xs font-medium text-[#15803D] dark:text-[#4ADE80] shrink-0">
                Active
              </span>
            ) : exeStatus.available && exeStatus.url ? (
              <a
                href={exeStatus.url}
                download={exeStatus.filename}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] dark:bg-[#38BDF8] dark:hover:bg-[#0EA5E9] text-white dark:text-[#0B0F17] text-xs font-medium transition-colors shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Download .exe
              </a>
            ) : (
              <span className="text-xs font-medium text-[#6E6A63] dark:text-[#8B8F9A] shrink-0">
                {exeStatus.loading ? 'Checking…' : 'Coming soon'}
              </span>
            )}
          </div>

          {isAdmin && !exeStatus.loading && !exeStatus.available && (
            <div className="p-3 rounded-xl border border-[#1A1917]/10 dark:border-[#FFFFFF]/10 bg-[#1A1917]/[0.03] dark:bg-white/[0.03] text-[11px] text-[#6E6A63] dark:text-[#8B8F9A] leading-relaxed">
              Admin: Compile <code>EasyAI.exe</code> on Windows with <code>build-windows-exe.bat</code>, host it (e.g. GitHub Releases or R2), and set <code>DESKTOP_EXE_URL</code> so this button downloads only <code>EasyAI.exe</code>.
            </div>
          )}

          <div className="p-3.5 rounded-xl border border-[#1A1917]/10 dark:border-[#FFFFFF]/10 bg-white dark:bg-[#1C1E24] flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF]">Web Workspace</p>
              <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A]">macOS · Windows · Linux · Mobile</p>
            </div>
            <span className="text-xs font-medium text-[#15803D] dark:text-[#4ADE80]">Active</span>
          </div>
        </div>
      </div>
    </div>
  );
};
