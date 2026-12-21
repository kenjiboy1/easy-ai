import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Briefcase,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  Code2,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  FolderPlus,
  Globe,
  Heart,
  KeyRound,
  Laptop,
  Lock,
  Mail,
  MessageSquarePlus,
  MonitorSmartphone,
  Palette,
  Plug,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Trash2,
  User,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  AdminManagedUser,
  ArtifactItem,
  Conversation,
  ModelPresetId,
  PluginConfig,
  Project,
  SubscriptionPlanId,
  UsageStats,
  UserAccount,
  UserPreferences,
  UserRole,
  WritingStyleId,
} from '../types/chat';
import {
  changePasswordWithSync,
  confirmPasswordResetWithSync,
  DISCORD_SERVER_URL,
  fetchAdminUsers,
  getAccountTokenLimit,
  getRoleLabel,
  getSavedLocalAccounts,
  hasSyncedSessionToken,
  isOwnerAccount,
  isValidBirthDate,
  loadRecoveryKeyForEmail,
  loginAccountWithSync,
  OWNER_EMAIL,
  PLAN_CATALOG,
  provisionAdminUser,
  requestPasswordResetEmail,
  requestSignupCodeWithSync,
  ROLE_LABELS,
  rotateRecoveryKeyWithSync,
  updateAdminUser,
  verifyPasswordResetTokenWithSync,
  verifySignupCodeWithSync,
} from '../utils/storage';
import { MODEL_PRESETS, WRITING_STYLES } from './Composer';
import { EasyMark } from './EasyMark';
import { SettingsTabId } from './Sidebar';
import { AUTH_COPY, AUTH_LANGUAGE_OPTIONS, AuthLang } from './authCopy';
import { SliderSecurityCheck } from './SliderSecurityCheck';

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

const ALLOWED_AVATAR_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

async function resizeAvatarImage(file: File): Promise<string> {
  if (!ALLOWED_AVATAR_MIME_TYPES.has(file.type)) {
    throw new Error('Please choose a PNG, JPG, WebP, or GIF image.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image file must be 10 MB or smaller.');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read that image file.'));
      el.src = objectUrl;
    });
    const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    if (!side || side <= 0) {
      throw new Error('Image dimensions could not be read.');
    }
    const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - side) / 2));
    const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - side) / 2));
    const canvas = document.createElement('canvas');
    canvas.width = 192;
    canvas.height = 192;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image editor is unavailable in this browser.');
    }
    ctx.drawImage(img, sx, sy, side, side, 0, 0, 192, 192);
    let dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    if (dataUrl.length > 180_000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.7);
    }
    if (dataUrl.length > 195_000) {
      throw new Error('Compressed photo is still too large. Try a smaller image.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

interface UserBaseRowProps {
  entry: AdminManagedUser;
  onSave: (
    email: string,
    patch: {
      role: UserRole;
      plan: SubscriptionPlanId;
      billingCycle: 'monthly' | 'annual';
      customTokenLimit: number | null;
      totalTokens: number;
      newPassword?: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
}

const UserBaseRow: React.FC<UserBaseRowProps> = ({ entry, onSave }) => {
  const isOwner = entry.account.email === OWNER_EMAIL || entry.account.id === 'usr_admin';
  const [role, setRole] = useState<UserRole>(entry.account.role || 'user');
  const [plan, setPlan] = useState<SubscriptionPlanId>(entry.account.plan || 'free');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>(
    entry.account.billingCycle || 'monthly'
  );
  const [limitInput, setLimitInput] = useState<string>(
    typeof entry.account.customTokenLimit === 'number'
      ? String(entry.account.customTokenLimit)
      : ''
  );
  const [usedInput, setUsedInput] = useState<string>(String(entry.usage.totalTokens || 0));
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedText, setSavedText] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);

  useEffect(() => {
    setRole(entry.account.role || 'user');
    setPlan(entry.account.plan || 'free');
    setBillingCycle(entry.account.billingCycle || 'monthly');
    setLimitInput(
      typeof entry.account.customTokenLimit === 'number'
        ? String(entry.account.customTokenLimit)
        : ''
    );
    setUsedInput(String(entry.usage.totalTokens || 0));
    setNewPasswordInput('');
  }, [entry]);

  const parsedLimit: number | null =
    limitInput.trim() === ''
      ? null
      : Math.max(0, Math.floor(Number(limitInput) || 0));
  const parsedUsed = Math.max(0, Math.floor(Number(usedInput) || 0));
  const effectiveLimit =
    parsedLimit !== null ? parsedLimit : PLAN_CATALOG[plan].monthlyTokenLimit;
  const remaining = Math.max(0, effectiveLimit - parsedUsed);

  const storedLimit =
    typeof entry.account.customTokenLimit === 'number'
      ? entry.account.customTokenLimit
      : null;

  const isDirty =
    role !== (entry.account.role || 'user') ||
    plan !== (entry.account.plan || 'free') ||
    billingCycle !== (entry.account.billingCycle || 'monthly') ||
    parsedLimit !== storedLimit ||
    parsedUsed !== (entry.usage.totalTokens || 0) ||
    newPasswordInput.length > 0;

  const adjustTokenLimit = (delta: number) => {
    const next = Math.max(0, effectiveLimit + delta);
    setLimitInput(String(next));
  };

  const adjustTokensUsed = (delta: number) => {
    const next = Math.max(0, parsedUsed + delta);
    setUsedInput(String(next));
  };

  const handleSave = async () => {
    if (saving) return;
    if (newPasswordInput.length > 0 && newPasswordInput.length < 4) {
      setRowError('New password must be at least 4 characters.');
      return;
    }
    const hadPasswordUpdate = newPasswordInput.length >= 4;
    setSaving(true);
    setRowError(null);
    setSavedText(null);
    try {
      const res = await onSave(entry.account.email, {
        role: isOwner ? 'admin' : role,
        plan,
        billingCycle,
        customTokenLimit: parsedLimit,
        totalTokens: parsedUsed,
        newPassword: hadPasswordUpdate ? newPasswordInput : undefined,
      });
      if (!res.ok) {
        setRowError(res.error || 'Could not save changes.');
      } else {
        setNewPasswordInput('');
        setSavedText(hadPasswordUpdate ? 'Saved & password updated' : 'Saved & synced');
        window.setTimeout(() => setSavedText(null), 2200);
      }
    } finally {
      setSaving(false);
    }
  };

  const roleBadgeText = isOwner ? 'Owner · Admin' : ROLE_LABELS[role] || 'User';

  return (
    <div className="p-4 rounded-xl border border-[#1A1917]/10 dark:border-[#FFFFFF]/10 bg-white dark:bg-[#202229] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {entry.account.avatarUrl ? (
            <img
              src={entry.account.avatarUrl}
              alt={entry.account.name || entry.account.email}
              className="w-9 h-9 rounded-full object-cover shrink-0 border border-[#1A1917]/10 dark:border-[#FFFFFF]/10"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#2563EB] to-[#06B6D4] text-white flex items-center justify-center text-xs font-semibold shrink-0">
              {(entry.account.name?.[0] || entry.account.email[0] || 'U').toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-sm font-semibold text-[#1A1917] dark:text-[#F4F3EF] truncate">
                {entry.account.name || 'Unnamed user'}
              </p>
              <span
                className={`text-[11px] font-medium px-2 py-0.5 rounded-md border ${
                  role === 'admin' || role === 'co_founder'
                    ? 'border-[#2563EB]/30 bg-[#2563EB]/10 text-[#2563EB] dark:text-[#38BDF8]'
                    : role === 'mod'
                      ? 'border-[#7C3AED]/30 bg-[#7C3AED]/10 text-[#7C3AED] dark:text-[#A78BFA]'
                      : role === 'staff'
                        ? 'border-[#0284C7]/30 bg-[#0284C7]/10 text-[#0284C7] dark:text-[#38BDF8]'
                        : role === 'support'
                          ? 'border-[#10B981]/30 bg-[#10B981]/10 text-[#059669] dark:text-[#34D399]'
                          : 'border-[#1A1917]/12 dark:border-[#FFFFFF]/12 text-[#6E6A63] dark:text-[#9CA3AF]'
                }`}
              >
                {roleBadgeText}
              </span>
              {entry.isLocalOnly && (
                <span className="text-[10.5px] font-medium px-1.5 py-0.5 rounded-md border border-[#F59E0B]/30 bg-[#F59E0B]/10 text-[#B45309] dark:text-[#FBBF24]">
                  Offline
                </span>
              )}
              {entry.account.preProvisioned && (
                <span className="text-[10.5px] font-medium px-1.5 py-0.5 rounded-md border border-[#10B981]/30 bg-[#10B981]/10 text-[#059669] dark:text-[#34D399]">
                  Pending claim
                </span>
              )}
            </div>
            <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A] truncate">
              {entry.account.email}
            </p>
          </div>
        </div>

        <div className="text-right text-xs font-mono-tabular text-[#6E6A63] dark:text-[#8B8F9A]">
          <p>
            Remaining:{' '}
            <span className="font-semibold text-[#1A1917] dark:text-[#F4F3EF]">
              {remaining.toLocaleString()}
            </span>
          </p>
          <p className="text-[11px]">
            {parsedUsed.toLocaleString()} / {effectiveLimit.toLocaleString()} tokens
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#1A1917]/8 dark:border-[#FFFFFF]/8">
        <div>
          <label className="block text-[11px] font-medium text-[#6E6A63] dark:text-[#8B8F9A] mb-1">
            Role
          </label>
          <select
            value={isOwner ? 'admin' : role}
            disabled={isOwner}
            onChange={(e) => setRole(e.target.value as UserRole)}
            className="w-full px-3 py-1.5 rounded-lg border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-[#FAF9F5] dark:bg-[#17191F] text-xs text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none focus:border-[#2563EB] disabled:opacity-60 cursor-pointer"
          >
            <option value="user">User</option>
            <option value="mod">Mod</option>
            <option value="staff">Staff</option>
            <option value="support">Support</option>
            <option value="admin">Admin</option>
            <option value="co_founder">Co-Founder</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-[#6E6A63] dark:text-[#8B8F9A] mb-1">
            Subscription
          </label>
          <div className="flex items-center gap-1.5">
            <select
              value={plan}
              onChange={(e) => setPlan(e.target.value as SubscriptionPlanId)}
              className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-[#FAF9F5] dark:bg-[#17191F] text-xs text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none focus:border-[#2563EB] cursor-pointer"
            >
              <option value="free">EasyAI Free (100k)</option>
              <option value="pro">EasyAI Pro (2M)</option>
              <option value="max">EasyAI Max (10M)</option>
            </select>
            <select
              value={billingCycle}
              onChange={(e) => setBillingCycle(e.target.value as 'monthly' | 'annual')}
              aria-label="Billing cycle"
              className="px-2.5 py-1.5 rounded-lg border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-[#FAF9F5] dark:bg-[#17191F] text-xs text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none cursor-pointer"
            >
              <option value="monthly">Monthly</option>
              <option value="annual">Annual</option>
            </select>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-[11px] font-medium text-[#6E6A63] dark:text-[#8B8F9A]">
              Token allowance (higher or lower)
            </label>
            {limitInput !== '' && (
              <button
                type="button"
                onClick={() => setLimitInput('')}
                className="text-[11px] text-[#2563EB] dark:text-[#38BDF8] hover:underline cursor-pointer"
              >
                Use default
              </button>
            )}
          </div>
          <input
            type="number"
            min={0}
            step={1000}
            value={limitInput}
            onChange={(e) => setLimitInput(e.target.value)}
            placeholder={`Plan default (${PLAN_CATALOG[plan].monthlyTokenLimit.toLocaleString()})`}
            className="w-full px-3 py-1.5 rounded-lg border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-[#FAF9F5] dark:bg-[#17191F] text-xs font-mono-tabular text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none focus:border-[#2563EB]"
          />
          <div className="flex flex-wrap items-center gap-1 mt-1.5">
            {[
              { label: '-100k', delta: -100_000 },
              { label: '-50k', delta: -50_000 },
              { label: '+50k', delta: 50_000 },
              { label: '+500k', delta: 500_000 },
            ].map((stepBtn) => (
              <button
                key={stepBtn.label}
                type="button"
                onClick={() => adjustTokenLimit(stepBtn.delta)}
                className="px-2 py-0.5 rounded border border-[#2563EB]/20 bg-[#2563EB]/[0.06] text-[10.5px] font-mono-tabular text-[#2563EB] dark:text-[#38BDF8] hover:bg-[#2563EB]/15 cursor-pointer"
              >
                {stepBtn.label}
              </button>
            ))}
            {[
              { label: 'Default', val: '' },
              { label: '2M', val: '2000000' },
              { label: '10M', val: '10000000' },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setLimitInput(preset.val)}
                className="px-2 py-0.5 rounded border border-[#1A1917]/10 dark:border-[#FFFFFF]/10 text-[10.5px] font-mono-tabular text-[#6E6A63] dark:text-[#9CA3AF] hover:text-[#1A1917] dark:hover:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-[11px] font-medium text-[#6E6A63] dark:text-[#8B8F9A]">
              Tokens used
            </label>
            <button
              type="button"
              onClick={() => setUsedInput('0')}
              className="text-[11px] text-[#2563EB] dark:text-[#38BDF8] hover:underline cursor-pointer"
            >
              Reset to 0
            </button>
          </div>
          <input
            type="number"
            min={0}
            step={100}
            value={usedInput}
            onChange={(e) => setUsedInput(e.target.value)}
            className="w-full px-3 py-1.5 rounded-lg border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-[#FAF9F5] dark:bg-[#17191F] text-xs font-mono-tabular text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none focus:border-[#2563EB]"
          />
          <div className="flex flex-wrap items-center gap-1 mt-1.5">
            {[
              { label: '-50k', delta: -50_000 },
              { label: '-10k', delta: -10_000 },
              { label: '+10k', delta: 10_000 },
              { label: '+50k', delta: 50_000 },
            ].map((stepBtn) => (
              <button
                key={stepBtn.label}
                type="button"
                onClick={() => adjustTokensUsed(stepBtn.delta)}
                className="px-2 py-0.5 rounded border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 text-[10.5px] font-mono-tabular text-[#6E6A63] dark:text-[#9CA3AF] hover:text-[#1A1917] dark:hover:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 cursor-pointer"
              >
                {stepBtn.label}
              </button>
            ))}
          </div>
        </div>

        <div className="sm:col-span-2">
          <label className="block text-[11px] font-medium text-[#6E6A63] dark:text-[#8B8F9A] mb-1">
            Set new password (no current password needed)
          </label>
          <div className="relative flex items-center">
            <input
              type={showNewPassword ? 'text' : 'password'}
              value={newPasswordInput}
              onChange={(e) => {
                setNewPasswordInput(e.target.value);
                if (rowError) setRowError(null);
              }}
              placeholder="Enter new password for this user (min 4 chars)"
              className="w-full pl-3 pr-9 py-1.5 rounded-lg border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-[#FAF9F5] dark:bg-[#17191F] text-xs text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none focus:border-[#2563EB]"
            />
            <button
              type="button"
              onClick={() => setShowNewPassword((v) => !v)}
              aria-label={showNewPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 text-[#6E6A63] dark:text-[#8B8F9A] hover:text-[#1A1917] dark:hover:text-[#F4F3EF] cursor-pointer"
            >
              {showNewPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1A1917]/8 dark:border-[#FFFFFF]/8">
        <div className="text-xs">
          {rowError ? (
            <span className="text-[#DC2626] dark:text-[#FCA5A5]">{rowError}</span>
          ) : savedText ? (
            <span className="inline-flex items-center gap-1 text-[#15803D] dark:text-[#4ADE80]">
              <Check className="w-3.5 h-3.5" />
              {savedText}
            </span>
          ) : (
            <span className="text-[11px] text-[#8E887E] dark:text-[#6B707B]">
              {entry.usage.messagesCount.toLocaleString()} responses recorded
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={!isDirty || saving}
          onClick={() => void handleSave()}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
            isDirty
              ? 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white cursor-pointer'
              : 'bg-[#1A1917]/6 dark:bg-[#FFFFFF]/8 text-[#8E887E] dark:text-[#6B707B] cursor-default'
          }`}
        >
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    </div>
  );
};

interface UserBasePanelProps {
  currentAccount: UserAccount | null;
  onAdminSelfUpdated?: (payload: { account: UserAccount; usage: UsageStats }) => void;
}

const UserBasePanel: React.FC<UserBasePanelProps> = ({ currentAccount, onAdminSelfUpdated }) => {
  const [users, setUsers] = useState<AdminManagedUser[]>([]);
  const [synced, setSynced] = useState(true);
  const [needsAdminReauth, setNeedsAdminReauth] = useState(false);
  const [kvNotBound, setKvNotBound] = useState(false);
  const [reauthPassword, setReauthPassword] = useState('');
  const [reauthing, setReauthing] = useState(false);
  const [reauthError, setReauthError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [grantOpen, setGrantOpen] = useState(false);
  const [grantEmail, setGrantEmail] = useState('');
  const [grantName, setGrantName] = useState('');
  const [grantPlan, setGrantPlan] = useState<SubscriptionPlanId>('pro');
  const [grantBilling, setGrantBilling] = useState<'monthly' | 'annual'>('monthly');
  const [grantRole, setGrantRole] = useState<UserRole>('user');
  const [grantPassword, setGrantPassword] = useState('');
  const [grantBusy, setGrantBusy] = useState(false);
  const [grantNotice, setGrantNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminUsers();
      setSynced(res.synced);
      setNeedsAdminReauth(Boolean(res.needsAdminReauth));
      setKvNotBound(Boolean(res.kvNotBound));
      if (res.error) {
        setError(res.error);
        setUsers([]);
      } else {
        setUsers(res.users);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleAdminReauth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reauthPassword || reauthing) return;
    setReauthing(true);
    setReauthError(null);
    try {
      const loginRes = await loginAccountWithSync(OWNER_EMAIL, reauthPassword);
      if (!loginRes.ok) {
        setReauthError(loginRes.error || 'Incorrect admin password.');
        return;
      }
      setReauthPassword('');
      onAdminSelfUpdated?.({ account: loginRes.account, usage: loginRes.usage });
      await loadUsers();
    } finally {
      setReauthing(false);
    }
  };

  const handleGrantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (grantBusy) return;
    setGrantNotice(null);
    if (grantPassword && grantPassword.length < 4) {
      setGrantNotice({ type: 'err', text: 'Optional password must be at least 4 characters.' });
      return;
    }
    setGrantBusy(true);
    try {
      const res = await provisionAdminUser({
        email: grantEmail,
        name: grantName || undefined,
        role: grantRole,
        plan: grantPlan,
        billingCycle: grantBilling,
        newPassword: grantPassword || undefined,
      });
      if (!res.ok || !res.user) {
        setGrantNotice({ type: 'err', text: res.error || 'Could not save customer account.' });
        return;
      }
      setUsers((prev) => {
        const exists = prev.some((u) => u.account.email === res.user!.account.email);
        if (exists) {
          return prev.map((u) => (u.account.email === res.user!.account.email ? res.user! : u));
        }
        return [prev[0], res.user!, ...prev.slice(1)].filter(Boolean);
      });
      setGrantNotice({
        type: 'ok',
        text: res.created
          ? `Added ${res.user.account.email} with ${PLAN_CATALOG[res.user.account.plan].name}.`
          : `Updated ${res.user.account.email} to ${PLAN_CATALOG[res.user.account.plan].name}.`,
      });
      setGrantEmail('');
      setGrantName('');
      setGrantPassword('');
    } finally {
      setGrantBusy(false);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => {
      const roleText = (ROLE_LABELS[u.account.role || 'user'] || 'User').toLowerCase();
      return (
        u.account.name.toLowerCase().includes(q) ||
        u.account.email.toLowerCase().includes(q) ||
        roleText.includes(q) ||
        u.account.plan.toLowerCase().includes(q)
      );
    });
  }, [users, search]);

  const handleSaveUser = async (
    email: string,
    patch: {
      role: UserRole;
      plan: SubscriptionPlanId;
      billingCycle: 'monthly' | 'annual';
      customTokenLimit: number | null;
      totalTokens: number;
      newPassword?: string;
    }
  ): Promise<{ ok: boolean; error?: string }> => {
    const res = await updateAdminUser({ email, ...patch });
    if (!res.ok || !res.user) {
      return { ok: false, error: res.error || 'Failed to update user.' };
    }
    setUsers((prev) =>
      prev.map((row) =>
        row.account.email === res.user!.account.email
          ? { ...res.user!, isLocalOnly: !res.synced && row.isLocalOnly }
          : row
      )
    );
    if (currentAccount && res.user.account.email === currentAccount.email) {
      onAdminSelfUpdated?.({ account: res.user.account, usage: res.user.usage });
    }
    return { ok: true };
  };

  return (
    <div className="max-w-2xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[#1A1917] dark:text-[#F4F3EF]">
            Private · User Base
          </h3>
          <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A] mt-0.5">
            Manage accounts, assign Mod or Staff roles, set subscriptions, raise or lower tokens, and reset passwords
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setGrantOpen((v) => !v);
              setGrantNotice(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Add / Grant plan</span>
          </button>

          <button
            type="button"
            onClick={() => void loadUsers()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[#1A1917]/15 dark:border-[#FFFFFF]/15 bg-white dark:bg-[#23252C] text-[#1A1917] dark:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {grantOpen && (
        <form
          onSubmit={(e) => void handleGrantSubmit(e)}
          className="p-4 rounded-xl border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-white dark:bg-[#1E2027] space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-semibold text-[#1A1917] dark:text-[#F4F3EF]">
                Grant subscription or add customer by email
              </h4>
              <p className="text-[11px] text-[#6E6A63] dark:text-[#8B8F9A]">
                Works even if the buyer hasn&apos;t signed into this site yet — their plan activates as soon as they sign up or log in.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setGrantOpen(false)}
              aria-label="Close add customer form"
              className="p-1 rounded text-[#8E887E] hover:text-[#1A1917] dark:hover:text-[#F4F3EF] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-[#6E6A63] dark:text-[#8B8F9A] mb-1">
                Customer email *
              </label>
              <input
                type="email"
                required
                value={grantEmail}
                onChange={(e) => {
                  setGrantEmail(e.target.value);
                  if (grantNotice) setGrantNotice(null);
                }}
                placeholder="customer@gmail.com"
                className="w-full px-3 py-1.5 rounded-lg border border-[#1A1917]/15 dark:border-[#FFFFFF]/15 bg-[#FAF9F5] dark:bg-[#17191F] text-xs text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#6E6A63] dark:text-[#8B8F9A] mb-1">
                Name (optional)
              </label>
              <input
                type="text"
                value={grantName}
                onChange={(e) => setGrantName(e.target.value)}
                placeholder="Display name"
                className="w-full px-3 py-1.5 rounded-lg border border-[#1A1917]/15 dark:border-[#FFFFFF]/15 bg-[#FAF9F5] dark:bg-[#17191F] text-xs text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#6E6A63] dark:text-[#8B8F9A] mb-1">
                Subscription
              </label>
              <div className="flex items-center gap-1.5">
                <select
                  value={grantPlan}
                  onChange={(e) => setGrantPlan(e.target.value as SubscriptionPlanId)}
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-[#1A1917]/15 dark:border-[#FFFFFF]/15 bg-[#FAF9F5] dark:bg-[#17191F] text-xs text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none focus:border-[#2563EB] cursor-pointer"
                >
                  <option value="free">EasyAI Free (100k)</option>
                  <option value="pro">EasyAI Pro (2M)</option>
                  <option value="max">EasyAI Max (10M)</option>
                </select>
                <select
                  value={grantBilling}
                  onChange={(e) => setGrantBilling(e.target.value as 'monthly' | 'annual')}
                  aria-label="Customer billing cycle"
                  className="px-2 py-1.5 rounded-lg border border-[#1A1917]/15 dark:border-[#FFFFFF]/15 bg-[#FAF9F5] dark:bg-[#17191F] text-xs text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none cursor-pointer"
                >
                  <option value="monthly">Monthly</option>
                  <option value="annual">Annual</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#6E6A63] dark:text-[#8B8F9A] mb-1">
                Role
              </label>
              <select
                value={grantRole}
                onChange={(e) => setGrantRole(e.target.value as UserRole)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-[#1A1917]/15 dark:border-[#FFFFFF]/15 bg-[#FAF9F5] dark:bg-[#17191F] text-xs text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none focus:border-[#2563EB] cursor-pointer"
              >
                <option value="user">User</option>
                <option value="mod">Mod</option>
                <option value="staff">Staff</option>
                <option value="support">Support</option>
                <option value="admin">Admin</option>
                <option value="co_founder">Co-Founder</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-[#6E6A63] dark:text-[#8B8F9A] mb-1">
                Initial password (optional — leave blank so buyer sets their own via signup or reset)
              </label>
              <input
                type="password"
                value={grantPassword}
                onChange={(e) => setGrantPassword(e.target.value)}
                placeholder="Optional password (min 4 chars)"
                className="w-full px-3 py-1.5 rounded-lg border border-[#1A1917]/15 dark:border-[#FFFFFF]/15 bg-[#FAF9F5] dark:bg-[#17191F] text-xs text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="text-xs">
              {grantNotice && (
                <span
                  className={
                    grantNotice.type === 'ok'
                      ? 'text-[#15803D] dark:text-[#4ADE80]'
                      : 'text-[#DC2626] dark:text-[#FCA5A5]'
                  }
                >
                  {grantNotice.text}
                </span>
              )}
            </div>
            <button
              type="submit"
              disabled={grantBusy || !grantEmail.trim()}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white cursor-pointer disabled:opacity-60"
            >
              {grantBusy ? 'Saving…' : 'Save customer & plan'}
            </button>
          </div>
        </form>
      )}

      {synced && !loading && !error && (
        <div className="px-3.5 py-2 rounded-xl border border-[#10B981]/25 bg-[#10B981]/[0.06] text-xs text-[#047857] dark:text-[#34D399]">
          Cloud database connected — showing {users.length} {users.length === 1 ? 'account' : 'accounts'} across every browser &amp; device.
        </div>
      )}

      {!synced && !loading && needsAdminReauth && (
        <form
          onSubmit={(e) => void handleAdminReauth(e)}
          className="p-3.5 rounded-xl border border-[#2563EB]/30 bg-[#2563EB]/[0.06] space-y-2.5"
        >
          <p className="text-xs font-medium text-[#1A1917] dark:text-[#F4F3EF]">
            Same-browser cache only — confirm your admin password to connect to your website&apos;s live database and load accounts from all other browsers &amp; devices:
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="password"
              value={reauthPassword}
              onChange={(e) => {
                setReauthPassword(e.target.value);
                if (reauthError) setReauthError(null);
              }}
              placeholder="Admin password"
              className="flex-1 px-3 py-1.5 rounded-lg border border-[#1A1917]/15 dark:border-[#FFFFFF]/15 bg-white dark:bg-[#17191F] text-xs text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none focus:border-[#2563EB]"
            />
            <button
              type="submit"
              disabled={reauthing || !reauthPassword}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white cursor-pointer disabled:opacity-60 shrink-0"
            >
              {reauthing ? 'Connecting…' : 'Sync live accounts'}
            </button>
          </div>
          {reauthError && (
            <p className="text-xs text-[#DC2626] dark:text-[#FCA5A5]">{reauthError}</p>
          )}
        </form>
      )}

      {!synced && !loading && kvNotBound && (
        <div className="px-3.5 py-2.5 rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/[0.07] text-xs text-[#92400E] dark:text-[#FCD34D]">
          Cloud database (<code>EASYAI_KV</code>) is not active on this Cloudflare deployment yet. Push the latest code or redeploy in Cloudflare so accounts sync across different websites and devices.
        </div>
      )}

      {!synced && !loading && !needsAdminReauth && !kvNotBound && (
        <div className="px-3.5 py-2.5 rounded-xl border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-[#1A1917]/[0.03] dark:bg-white/[0.03] text-xs text-[#6E6A63] dark:text-[#8B8F9A]">
          Offline mode — showing all cached &amp; local accounts on this device. Changes are saved locally.
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-[#8E887E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by name, email, role, or plan…"
            className="w-full pl-8 pr-3 py-2 rounded-xl border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-white dark:bg-[#23252C] text-xs text-[#1A1917] dark:text-[#F4F3EF] placeholder:text-[#8E887E] focus:outline-none focus:border-[#2563EB]"
          />
        </div>
        <span className="text-xs font-mono-tabular text-[#6E6A63] dark:text-[#8B8F9A] shrink-0">
          {filteredUsers.length} {filteredUsers.length === 1 ? 'account' : 'accounts'}
        </span>
      </div>

      {error && (
        <div className="px-3.5 py-2.5 rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/10 text-xs text-[#DC2626] dark:text-[#FCA5A5]">
          {error}
        </div>
      )}

      {loading && users.length === 0 ? (
        <div className="py-12 text-center text-xs text-[#6E6A63] dark:text-[#8B8F9A]">
          Loading accounts…
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#1A1917]/15 dark:border-[#FFFFFF]/15 p-8 text-center text-xs text-[#6E6A63] dark:text-[#8B8F9A]">
          No matching accounts found.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredUsers.map((entry) => (
            <UserBaseRow key={entry.account.email} entry={entry} onSave={handleSaveUser} />
          ))}
        </div>
      )}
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
  onUpdateAccountAvatar: (avatarUrl: string) => void;
  onSelectPlan: (plan: SubscriptionPlanId, billingCycle: 'monthly' | 'annual') => void;
  onAdminSelfUpdated?: (payload: { account: UserAccount; usage: UsageStats }) => void;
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
  sectionLabel?: string;
  keywords: string;
  ownerOnly?: boolean;
}> = [
  { id: 'account', label: 'Account', icon: User, group: 0, keywords: 'profile name photo avatar organization two-step security sessions' },
  { id: 'billing', label: 'Billing', icon: CreditCard, group: 0, keywords: 'subscription plan upgrade pro max tokens usage quota' },
  { id: 'user-base', label: 'User base', icon: Users, group: 1, sectionLabel: 'Private', keywords: 'private admin users accounts roles mod staff support co founder tokens password subscription', ownerOnly: true },
  { id: 'appearance', label: 'Appearance', icon: Palette, group: 2, keywords: 'theme light dark language style' },
  { id: 'your-easyai', label: 'Your EasyAI', icon: Sparkles, group: 2, keywords: 'custom instructions prompt model preset default' },
  { id: 'capabilities', label: 'Capabilities', icon: Briefcase, group: 2, keywords: 'artifacts web search thinking sandbox' },
  { id: 'notifications', label: 'Notifications', icon: Bell, group: 2, keywords: 'alerts sound usage 80%' },
  { id: 'privacy', label: 'Privacy', icon: Shield, group: 2, keywords: 'local storage history export clear data' },
  { id: 'wellbeing', label: 'Wellbeing', icon: Heart, group: 2, keywords: 'break reminder calm pacing' },
  { id: 'plugins', label: 'Plugins', icon: Plug, group: 3, keywords: 'web search extended reasoning code sandbox' },
  { id: 'code', label: 'Code', icon: Code2, group: 3, keywords: 'language typescript line numbers tab size' },
  { id: 'desktop', label: 'Desktop app', icon: Laptop, group: 4, keywords: 'install web app desktop download' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  initialTab,
  preferences,
  account,
  usage,
  conversations,
  onUpdatePreferences,
  onUpdateAccountName,
  onUpdateAccountAvatar,
  onSelectPlan,
  onAdminSelfUpdated,
  onResetUsage,
  onClearAllChats,
  onLogout,
  onOpenAuth,
  onClose,
}) => {
  const canViewUserBase = isOwnerAccount(account);
  const [activeTab, setActiveTab] = useState<SettingsTabId>(
    initialTab === 'user-base' && !canViewUserBase ? 'account' : initialTab
  );
  const [navSearch, setNavSearch] = useState('');
  const [copiedOrg, setCopiedOrg] = useState(false);
  const desktopExeStatus = useDesktopExeStatus();
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>(
    account?.billingCycle ?? 'monthly'
  );
  const [confirmClear, setConfirmClear] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordStatus, setPasswordStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [changingPassword, setChangingPassword] = useState(false);
  const [recoveryKey, setRecoveryKey] = useState<string | null>(() =>
    account ? loadRecoveryKeyForEmail(account.email) : null
  );
  const [showRecoveryKey, setShowRecoveryKey] = useState(false);
  const [copiedRecoveryKey, setCopiedRecoveryKey] = useState(false);
  const [rotatingRecoveryKey, setRotatingRecoveryKey] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  useEffect(() => {
    setRecoveryKey(account ? loadRecoveryKeyForEmail(account.email) : null);
  }, [account]);

  const currentPlanId: SubscriptionPlanId = account?.plan ?? 'free';
  const currentPlan = PLAN_CATALOG[currentPlanId];
  const effectiveTokenLimit = getAccountTokenLimit(account);
  const roleLabel = getRoleLabel(account?.role);
  const usagePct =
    effectiveTokenLimit > 0
      ? Math.min(100, Math.round((usage.totalTokens / effectiveTokenLimit) * 100))
      : usage.totalTokens > 0
        ? 100
        : 0;
  const remainingTokens = Math.max(0, effectiveTokenLimit - usage.totalTokens);

  const filteredNav = useMemo(() => {
    const allowed = SETTINGS_NAV.filter((item) => !item.ownerOnly || canViewUserBase);
    const q = navSearch.trim().toLowerCase();
    if (!q) return allowed;
    return allowed.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || item.keywords.toLowerCase().includes(q)
    );
  }, [navSearch, canViewUserBase]);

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

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!account || changingPassword) return;
    setPasswordStatus(null);
    if (newPassword.length < 4) {
      setPasswordStatus({ type: 'err', text: 'New password must be at least 4 characters.' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordStatus({ type: 'err', text: 'New passwords do not match.' });
      return;
    }
    setChangingPassword(true);
    try {
      const res = await changePasswordWithSync(account.email, currentPassword, newPassword);
      if (!res.ok) {
        setPasswordStatus({ type: 'err', text: res.error || 'Could not update password.' });
      } else {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmNewPassword('');
        setRecoveryKey(loadRecoveryKeyForEmail(account.email));
        setPasswordStatus({ type: 'ok', text: 'Password updated across your account.' });
      }
    } finally {
      setChangingPassword(false);
    }
  };

  const handleCopyRecoveryKey = async () => {
    if (!recoveryKey) return;
    try {
      await navigator.clipboard.writeText(recoveryKey);
      setCopiedRecoveryKey(true);
      window.setTimeout(() => setCopiedRecoveryKey(false), 1600);
    } catch {
      // Ignore
    }
  };

  const handleRotateRecoveryKey = async () => {
    if (!account || rotatingRecoveryKey) return;
    setRotatingRecoveryKey(true);
    try {
      const next = await rotateRecoveryKeyWithSync(account.email);
      if (next) setRecoveryKey(next);
    } finally {
      setRotatingRecoveryKey(false);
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
                    {item.sectionLabel && (
                      <div className="hidden md:flex items-center gap-1.5 px-3 pt-1 pb-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#8E887E] dark:text-[#6B707B]">
                        <Lock className="w-3 h-3" />
                        <span>{item.sectionLabel}</span>
                      </div>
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
                    <div className="flex flex-wrap items-center justify-between py-3.5 gap-4">
                      <div>
                        <p className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF]">
                          Profile photo
                        </p>
                        <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A] mt-0.5">
                          {account
                            ? 'Upload a PNG, JPG, WebP, or GIF image for your EasyAI account'
                            : 'Log in or sign up to add a custom profile photo'}
                        </p>
                        {avatarError && (
                          <p className="text-xs text-[#DC2626] dark:text-[#FCA5A5] mt-1">
                            {avatarError}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <input
                          ref={avatarInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file || !account) return;
                            setAvatarError(null);
                            setAvatarBusy(true);
                            try {
                              const dataUrl = await resizeAvatarImage(file);
                              onUpdateAccountAvatar(dataUrl);
                            } catch (err) {
                              setAvatarError(
                                err instanceof Error ? err.message : 'Could not update profile photo.'
                              );
                            } finally {
                              setAvatarBusy(false);
                            }
                          }}
                        />
                        {account?.avatarUrl ? (
                          <img
                            src={account.avatarUrl}
                            alt={displayName}
                            className="w-11 h-11 rounded-full object-cover border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 shrink-0"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#10B981] to-[#059669] text-white flex items-center justify-center text-sm font-semibold shrink-0">
                            {displayInitial}
                          </div>
                        )}
                        {account ? (
                          <>
                            <button
                              type="button"
                              disabled={avatarBusy}
                              onClick={() => avatarInputRef.current?.click()}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[#1A1917]/15 dark:border-[#FFFFFF]/15 bg-white dark:bg-[#23252C] text-[#1A1917] dark:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 cursor-pointer disabled:opacity-60"
                            >
                              <Camera className="w-3.5 h-3.5" />
                              <span>
                                {avatarBusy
                                  ? 'Uploading…'
                                  : account.avatarUrl
                                    ? 'Change'
                                    : 'Upload photo'}
                              </span>
                            </button>
                            {account.avatarUrl && (
                              <button
                                type="button"
                                disabled={avatarBusy}
                                onClick={() => {
                                  setAvatarError(null);
                                  onUpdateAccountAvatar('');
                                }}
                                className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#DC2626] dark:text-[#FCA5A5] hover:bg-[#DC2626]/10 cursor-pointer disabled:opacity-60"
                              >
                                Remove
                              </button>
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenAuth('login');
                            }}
                            className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[#1A1917]/15 dark:border-[#FFFFFF]/15 bg-white dark:bg-[#23252C] text-[#1A1917] dark:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 cursor-pointer"
                          >
                            Log in
                          </button>
                        )}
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

                {account && (
                  <div className="pt-2 border-t border-[#1A1917]/8 dark:border-[#FFFFFF]/8 space-y-5">
                    <div>
                      <h3 className="text-base font-semibold text-[#1A1917] dark:text-[#F4F3EF] mb-1">
                        Password &amp; recovery
                      </h3>
                      <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A] mb-4">
                        Update your password or view your recovery key to get back into your account after logging out.
                      </p>

                      <form onSubmit={(e) => void handleChangePassword(e)} className="space-y-3 p-4 rounded-xl border border-[#1A1917]/10 dark:border-[#FFFFFF]/10 bg-white dark:bg-[#202229]">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-medium text-[#6E6A63] dark:text-[#8B8F9A] mb-1">
                              Current password
                            </label>
                            <input
                              type="password"
                              required
                              value={currentPassword}
                              onChange={(e) => {
                                setCurrentPassword(e.target.value);
                                if (passwordStatus) setPasswordStatus(null);
                              }}
                              placeholder="••••••••"
                              className="w-full px-3 py-1.5 rounded-lg border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-[#FAF9F5] dark:bg-[#17191F] text-xs text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none focus:border-[#2563EB]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-[#6E6A63] dark:text-[#8B8F9A] mb-1">
                              New password
                            </label>
                            <input
                              type="password"
                              required
                              minLength={4}
                              value={newPassword}
                              onChange={(e) => {
                                setNewPassword(e.target.value);
                                if (passwordStatus) setPasswordStatus(null);
                              }}
                              placeholder="Min 4 characters"
                              className="w-full px-3 py-1.5 rounded-lg border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-[#FAF9F5] dark:bg-[#17191F] text-xs text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none focus:border-[#2563EB]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-[#6E6A63] dark:text-[#8B8F9A] mb-1">
                              Confirm password
                            </label>
                            <input
                              type="password"
                              required
                              minLength={4}
                              value={confirmNewPassword}
                              onChange={(e) => {
                                setConfirmNewPassword(e.target.value);
                                if (passwordStatus) setPasswordStatus(null);
                              }}
                              placeholder="Repeat password"
                              className="w-full px-3 py-1.5 rounded-lg border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-[#FAF9F5] dark:bg-[#17191F] text-xs text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none focus:border-[#2563EB]"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="text-xs">
                            {passwordStatus && (
                              <span
                                className={
                                  passwordStatus.type === 'ok'
                                    ? 'text-[#15803D] dark:text-[#4ADE80]'
                                    : 'text-[#DC2626] dark:text-[#FCA5A5]'
                                }
                              >
                                {passwordStatus.text}
                              </span>
                            )}
                          </div>
                          <button
                            type="submit"
                            disabled={changingPassword}
                            className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors cursor-pointer disabled:opacity-60"
                          >
                            {changingPassword ? 'Updating…' : 'Update password'}
                          </button>
                        </div>
                      </form>
                    </div>

                    <div className="p-4 rounded-xl border border-[#1A1917]/10 dark:border-[#FFFFFF]/10 bg-white dark:bg-[#202229] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <KeyRound className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#38BDF8]" />
                          <p className="text-xs font-semibold text-[#1A1917] dark:text-[#F4F3EF]">
                            Account recovery key
                          </p>
                        </div>
                        <p className="text-[11px] text-[#6E6A63] dark:text-[#8B8F9A] mt-0.5">
                          Saved on this device automatically so you can reset your password even after logging out.
                        </p>
                        {recoveryKey && (
                          <p className="mt-1.5 text-xs font-mono-tabular text-[#1A1917] dark:text-[#F4F3EF] break-all">
                            {showRecoveryKey ? recoveryKey : '•••• •••• •••• •••• •••• ••••'}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {recoveryKey && (
                          <>
                            <button
                              type="button"
                              onClick={() => setShowRecoveryKey((v) => !v)}
                              className="px-2.5 py-1.5 rounded-lg text-xs border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 text-[#1A1917] dark:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 cursor-pointer"
                            >
                              {showRecoveryKey ? 'Hide' : 'Show'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleCopyRecoveryKey()}
                              className="px-2.5 py-1.5 rounded-lg text-xs border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 text-[#1A1917] dark:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 cursor-pointer"
                            >
                              {copiedRecoveryKey ? 'Copied' : 'Copy'}
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          disabled={rotatingRecoveryKey}
                          onClick={() => void handleRotateRecoveryKey()}
                          className="px-2.5 py-1.5 rounded-lg text-xs border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 text-[#1A1917] dark:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 cursor-pointer disabled:opacity-60"
                        >
                          {rotatingRecoveryKey ? 'Rotating…' : recoveryKey ? 'Rotate' : 'Generate'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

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
                        <td className="py-2.5 text-right">
                          {account ? (
                            hasSyncedSessionToken() ? (
                              <span className="text-[#15803D] dark:text-[#4ADE80]">
                                Active now · Cloud synced
                              </span>
                            ) : (
                              <span className="text-[#B45309] dark:text-[#FBBF24]">
                                Local only (re-log in to sync)
                              </span>
                            )
                          ) : (
                            <span className="text-[#6E6A63] dark:text-[#8B8F9A]">Signed out</span>
                          )}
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
                        Monthly Token Usage · {currentPlan.name}{roleLabel ? ` · ${roleLabel}` : ''}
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
                    <span>{effectiveTokenLimit.toLocaleString()} limit</span>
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

            {activeTab === 'user-base' && canViewUserBase && (
              <UserBasePanel
                currentAccount={account}
                onAdminSelfUpdated={onAdminSelfUpdated}
              />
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
                  {isOwnerAccount(account) && !desktopExeStatus.loading && !desktopExeStatus.available && (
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
  initialLanguage?: AuthLang;
  onLanguageChange?: (lang: AuthLang) => void;
  initialResetToken?: string | null;
  onClearResetToken?: () => void;
  onClose?: () => void;
  onSuccess: (payload: { account: UserAccount; usage: UsageStats; callMeName: string }) => void;
}

type ResetStage = 'request-email' | 'email-sent' | 'confirm-token';
type SignupStage = 'form' | 'verify-code';

export const AuthModal: React.FC<AuthModalProps> = ({
  initialMode,
  initialLanguage = 'en',
  onLanguageChange,
  initialResetToken,
  onClearResetToken,
  onClose,
  onSuccess,
}) => {
  const [lang, setLang] = useState<AuthLang>(initialLanguage);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>(() =>
    initialResetToken ? 'reset' : initialMode
  );
  const [resetStage, setResetStage] = useState<ResetStage>(() =>
    initialResetToken ? 'confirm-token' : 'request-email'
  );
  const [resetToken, setResetToken] = useState<string>(initialResetToken || '');
  const [verifyingResetToken, setVerifyingResetToken] = useState<boolean>(Boolean(initialResetToken));
  const [resetTokenValid, setResetTokenValid] = useState<boolean>(false);
  const [resetMaskedEmail, setResetMaskedEmail] = useState<string>('');

  const [signupStage, setSignupStage] = useState<SignupStage>('form');
  const [signupChallengeToken, setSignupChallengeToken] = useState('');
  const [signupMaskedEmail, setSignupMaskedEmail] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [resendNotice, setResendNotice] = useState<string | null>(null);
  const [resendingCode, setResendingCode] = useState(false);

  const [name, setName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [securityVerified, setSecurityVerified] = useState(false);
  const [securityResetTrigger, setSecurityResetTrigger] = useState(0);

  const maxBirthDate = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }, []);

  const savedAccounts = useMemo(() => getSavedLocalAccounts(), [mode]);

  useEffect(() => {
    setLang(initialLanguage);
  }, [initialLanguage]);

  useEffect(() => {
    if (!langMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLangMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [langMenuOpen]);

  useEffect(() => {
    if (!onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !langMenuOpen) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, langMenuOpen]);

  useEffect(() => {
    if (initialResetToken) {
      setMode('reset');
      setResetStage('confirm-token');
      setResetToken(initialResetToken);
      setError(null);
      setVerifyingResetToken(true);
      setResetTokenValid(false);
      void verifyPasswordResetTokenWithSync(initialResetToken).then((res) => {
        setVerifyingResetToken(false);
        if (res.valid) {
          setResetTokenValid(true);
          setResetMaskedEmail(res.maskedEmail || '');
        } else {
          setResetTokenValid(false);
          setError(res.error || 'This password reset link is invalid or has expired.');
        }
      });
    }
  }, [initialResetToken]);

  useEffect(() => {
    if (!initialResetToken) {
      setMode(initialMode);
      setResetStage('request-email');
      setSignupStage('form');
      setSignupChallengeToken('');
      setSignupMaskedEmail('');
      setVerificationCode('');
      setResendNotice(null);
      setError(null);
    }
  }, [initialMode, initialResetToken]);

  useEffect(() => {
    setSecurityVerified(false);
    setSecurityResetTrigger((n) => n + 1);
  }, [mode]);

  useEffect(() => {
    if (mode === 'login' && !email && savedAccounts.length > 0) {
      setEmail(savedAccounts[0].email);
    }
  }, [mode, email, savedAccounts]);

  const handleSelectSavedAccount = (acc: UserAccount, targetMode: 'login' | 'reset' = 'login') => {
    setEmail(acc.email);
    setMode(targetMode);
    if (targetMode === 'reset') {
      setResetStage('request-email');
    }
    setPassword('');
    setConfirmPassword('');
    setError(null);
    setSecurityVerified(false);
    setSecurityResetTrigger((n) => n + 1);
  };

  const handleOpenReset = () => {
    setMode('reset');
    setResetStage('request-email');
    setPassword('');
    setConfirmPassword('');
    setError(null);
  };

  const handleResendSignupCode = async () => {
    if (resendingCode || submitting) return;
    setError(null);
    setResendNotice(null);
    setResendingCode(true);
    try {
      const res = await requestSignupCodeWithSync(name, email, password, birthDate);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSignupChallengeToken(res.challengeToken);
      setSignupMaskedEmail(res.maskedEmail);
      setVerificationCode('');
      setResendNotice('A new 6-digit verification code was sent to your inbox.');
    } finally {
      setResendingCode(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setResendNotice(null);

    if (mode === 'reset') {
      if (resetStage === 'request-email') {
        setSubmitting(true);
        try {
          const res = await requestPasswordResetEmail(email);
          if (!res.ok) {
            setError(res.error || 'Could not send reset email.');
            return;
          }
          setResetStage('email-sent');
        } finally {
          setSubmitting(false);
        }
        return;
      }

      if (resetStage === 'confirm-token') {
        if (password.length < 4) {
          setError('New password must be at least 4 characters.');
          return;
        }
        if (password !== confirmPassword) {
          setError('New passwords do not match.');
          return;
        }
        setSubmitting(true);
        try {
          const res = await confirmPasswordResetWithSync(resetToken, password);
          if (!res.ok) {
            setError(res.error);
            return;
          }
          onSuccess({ account: res.account, usage: res.usage, callMeName: res.callMeName });
        } finally {
          setSubmitting(false);
        }
        return;
      }
      return;
    }

    const isSecurityGated = mode === 'login' || (mode === 'signup' && signupStage === 'form');
    if (isSecurityGated && !securityVerified) {
      setError(AUTH_COPY[lang].securityCheckRequired);
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signup') {
        if (signupStage === 'form') {
          if (!isValidBirthDate(birthDate)) {
            setError(t.birthdayInvalidError);
            return;
          }
          const res = await requestSignupCodeWithSync(name, email, password, birthDate);
          if (!res.ok) {
            setError(res.error);
            setSecurityVerified(false);
            setSecurityResetTrigger((n) => n + 1);
            return;
          }
          setSignupChallengeToken(res.challengeToken);
          setSignupMaskedEmail(res.maskedEmail);
          setVerificationCode('');
          setSignupStage('verify-code');
          return;
        }

        const verifyRes = await verifySignupCodeWithSync(signupChallengeToken, verificationCode, {
          name,
          email,
          password,
          birthDate,
        });
        if (!verifyRes.ok) {
          setError(verifyRes.error);
          return;
        }
        onSuccess({
          account: verifyRes.account,
          usage: verifyRes.usage,
          callMeName: verifyRes.callMeName,
        });
      } else {
        const res = await loginAccountWithSync(email, password);
        if (!res.ok) {
          setError(res.error);
          setSecurityVerified(false);
          setSecurityResetTrigger((n) => n + 1);
          return;
        }
        onSuccess({ account: res.account, usage: res.usage, callMeName: res.callMeName });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const t = AUTH_COPY[lang];
  const handleSelectLang = (next: AuthLang) => {
    setLang(next);
    setLangMenuOpen(false);
    onLanguageChange?.(next);
  };

  const passwordStrength = useMemo(() => {
    if (!password) return 0;
    let score = 0;
    if (password.length >= 6) score += 1;
    if (password.length >= 10) score += 1;
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
    if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1;
    return Math.max(1, Math.min(4, score));
  }, [password]);

  const passwordStrengthLabel =
    passwordStrength <= 1
      ? t.strengthWeak
      : passwordStrength === 2
        ? t.strengthFair
        : passwordStrength === 3
          ? t.strengthGood
          : t.strengthStrong;

  const passwordStrengthColor =
    passwordStrength <= 1
      ? 'bg-[#EF4444]'
      : passwordStrength === 2
        ? 'bg-[#F59E0B]'
        : passwordStrength === 3
          ? 'bg-[#3B82F6]'
          : 'bg-[#10B981]';

  const authEase: [number, number, number, number] = [0.16, 1, 0.3, 1];
  const headerKey =
    mode === 'login'
      ? `login-${lang}`
      : mode === 'signup'
        ? `signup-${signupStage}-${lang}`
        : `reset-${resetStage}-${lang}`;

  const headerTitle =
    mode === 'login'
      ? t.loginTitle
      : mode === 'signup'
        ? signupStage === 'verify-code'
          ? t.verifyTitle
          : t.signupTitle
        : resetStage === 'confirm-token'
          ? t.resetConfirmTitle
          : t.resetTitle;

  const headerSubtitle =
    mode === 'login'
      ? t.loginSubtitle
      : mode === 'signup'
        ? signupStage === 'verify-code'
          ? t.verifySubtitle
          : t.signupSubtitle
        : t.resetSubtitle;

  const stageKey =
    mode === 'reset'
      ? `reset-${resetStage}-${verifyingResetToken ? 'v' : resetTokenValid ? 'ok' : 'bad'}`
      : mode === 'signup'
        ? `signup-${signupStage}`
        : 'login';

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        key="auth-fullscreen"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.24, ease: 'easeOut' }}
        className="fixed inset-0 z-50 bg-[#111317] text-[#F4F3EF] grid grid-cols-1 lg:grid-cols-12 overflow-y-auto lg:overflow-hidden"
      >
        {/* Left Editorial Column — calm, refined brand panel */}
        <aside className="relative hidden lg:flex lg:col-span-5 flex-col justify-between bg-[#0B0D11] border-r border-white/[0.07] p-11 xl:p-14">
          <div className="flex items-center">
            <button
              type="button"
              onClick={onClose}
              className="group flex items-center gap-2.5 text-[16px] font-semibold tracking-tight text-[#F4F3EF] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-lg pr-1"
            >
              <span className="transition-transform duration-200 group-hover:scale-105">
                <EasyMark size={26} />
              </span>
              <span>EasyAI</span>
            </button>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: authEase }}
            className="max-w-[390px] space-y-7 my-auto"
          >
            <div className="space-y-4">
              <AnimatePresence mode="wait" initial={false}>
                <motion.h1
                  key={`${mode === 'signup' ? 'signup' : 'login'}-${lang}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: authEase }}
                  className="font-editorial font-medium tracking-[-0.028em] leading-[1.08] text-[#F4F3EF]"
                  style={{ fontSize: 'clamp(2.1rem, 2.85vw, 2.75rem)', textWrap: 'balance' }}
                >
                  <span className="block">
                    {mode === 'signup' ? t.signupHeadlineTop : t.loginHeadlineTop}
                  </span>
                  <span className="block text-[#7E8799]">
                    {mode === 'signup' ? t.signupHeadlineAccent : t.loginHeadlineAccent}
                  </span>
                </motion.h1>
              </AnimatePresence>

              <p className="text-[14.5px] leading-[1.65] text-[#8B8F9A] max-w-[36ch]">
                {t.brandSubtitle}
              </p>
            </div>

            <div className="border-t border-white/[0.08] pt-6 space-y-3.5">
              {t.highlights.map((item, idx) => {
                const Icon = [Shield, Code2, MonitorSmartphone][idx] || Shield;
                return (
                  <div key={`${lang}-auth-hl-${idx}`} className="flex items-start gap-3">
                    <Icon
                      className="w-4 h-4 text-[#7E8799] shrink-0 mt-0.5"
                      strokeWidth={1.6}
                    />
                    <div className="space-y-0.5">
                      <p className="text-[13.5px] font-medium text-[#E5E7EB] leading-snug">
                        {item.title}
                      </p>
                      <p className="text-[12.5px] text-[#7A7F8B] leading-snug">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>

          <div className="pt-5 border-t border-white/[0.06] flex items-center justify-between gap-4 text-xs text-[#6B7280]">
            <span>{t.footerLeft}</span>
            <span className="font-mono-tabular whitespace-nowrap">easyaicode.nl</span>
          </div>
        </aside>

        {/* Right Auth Panel — clean, borderless form directly on matte canvas */}
        <section className="relative lg:col-span-7 flex flex-col min-h-screen lg:min-h-0 lg:h-full bg-[#111317] lg:overflow-y-auto px-5 sm:px-8 py-5 sm:py-7">
          {/* Quiet Top Bar */}
          <div className="flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              {onClose ? (
                <button
                  type="button"
                  onClick={onClose}
                  className="group inline-flex items-center gap-1.5 py-1.5 text-xs font-medium text-[#8B8F9A] hover:text-[#F4F3EF] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5 transition-transform duration-150 group-hover:-translate-x-0.5" />
                  <span>{t.backToHome}</span>
                </button>
              ) : (
                <div className="lg:hidden flex items-center gap-2 text-[15px] font-semibold text-[#F4F3EF]">
                  <EasyMark size={24} />
                  <span>EasyAI</span>
                </div>
              )}

              {onClose && (
                <div className="hidden sm:flex lg:hidden items-center gap-2 text-[15px] font-semibold text-[#F4F3EF]">
                  <EasyMark size={22} />
                  <span>EasyAI</span>
                </div>
              )}
            </div>

            {/* 5-Language Dropdown Switcher */}
            <div ref={langMenuRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setLangMenuOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  langMenuOpen
                    ? 'border-white/[0.18] bg-white/[0.07] text-[#F4F3EF]'
                    : 'border-white/[0.08] bg-white/[0.02] text-[#9CA3AF] hover:text-[#F4F3EF] hover:border-white/[0.15] hover:bg-white/[0.05]'
                }`}
                aria-label={t.switchLanguageAria}
                aria-expanded={langMenuOpen}
                aria-haspopup="listbox"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{lang.toUpperCase()}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-200 ${
                    langMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <AnimatePresence>
                {langMenuOpen && (
                  <motion.div
                    role="listbox"
                    aria-label={t.switchLanguageAria}
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.97 }}
                    transition={{ duration: 0.16, ease: authEase }}
                    className="absolute right-0 mt-2 w-44 rounded-xl border border-white/[0.12] bg-[#16181D] p-1.5 shadow-[0_18px_44px_-16px_rgba(0,0,0,0.9)] z-50"
                  >
                    {AUTH_LANGUAGE_OPTIONS.map((option) => {
                      const isSelected = option.id === lang;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => handleSelectLang(option.id)}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#2563EB]/15 text-[#F4F3EF]'
                              : 'text-[#C5C7CE] hover:bg-white/[0.06] hover:text-[#F4F3EF]'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <span className="font-mono-tabular text-[10.5px] text-[#8B8F9A] w-5 text-left">
                              {option.code}
                            </span>
                            <span className="font-medium">{option.label}</span>
                          </span>
                          {isSelected && <Check className="w-3.5 h-3.5 text-[#60A5FA]" />}
                        </button>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Centered Borderless Auth Form */}
          <div className="flex-1 flex flex-col items-center justify-center py-6 sm:py-10">
            <motion.div
              key="auth-card"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.28, ease: authEase }}
              className="w-full max-w-[416px]"
            >
              <div className="pb-6 space-y-1.5">
                <div className="lg:hidden flex pb-2">
                  <EasyMark size={30} />
                </div>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={headerKey}
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -5 }}
                    transition={{ duration: 0.16, ease: authEase }}
                    className="space-y-1"
                  >
                    <h2 className="font-editorial text-[28px] leading-tight font-medium tracking-[-0.02em] text-[#F4F3EF]">
                      {headerTitle}
                    </h2>
                    <p className="text-[14px] text-[#8B8F9A]">
                      {headerSubtitle}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                {/* Clean Log in / Sign up Segmented Switcher */}
                {resetStage !== 'confirm-token' && (
                  <div className="relative flex items-center gap-1 p-1 rounded-xl bg-[#16181D] border border-white/[0.07]">
                    {(
                      [
                        { id: 'login', label: t.tabLogin },
                        { id: 'signup', label: t.tabSignup },
                      ] as const
                    ).map((tab) => {
                      const isActive =
                        tab.id === 'login' ? mode === 'login' || mode === 'reset' : mode === 'signup';
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            setMode(tab.id);
                            setSignupStage('form');
                            setSignupChallengeToken('');
                            setVerificationCode('');
                            setResendNotice(null);
                            setError(null);
                          }}
                          className={`relative flex-1 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                            isActive ? 'text-[#F4F3EF]' : 'text-[#8B8F9A] hover:text-[#D1D5DB]'
                          }`}
                        >
                          {isActive && (
                            <motion.span
                              layoutId="authModeActivePill"
                              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                              className="absolute inset-0 rounded-lg bg-[#22262F] border border-white/[0.07]"
                            />
                          )}
                          <span className="relative z-10">{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Animated Error Banner */}
                <AnimatePresence initial={false}>
                  {error && (
                    <motion.div
                      key="auth-error"
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.2, ease: authEase }}
                      className="px-3.5 py-2.5 rounded-xl border border-[#DC2626]/35 bg-[#DC2626]/12 text-xs text-[#FCA5A5] leading-relaxed"
                    >
                      {error}
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Animated Form Stage Body */}
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={stageKey}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.22, ease: authEase }}
                    className="space-y-4"
                  >
                    {mode === 'reset' ? (
                      resetStage === 'email-sent' ? (
                        <div className="space-y-4">
                          <div className="p-5 rounded-2xl border border-[#10B981]/30 bg-[#10B981]/8 space-y-2.5 text-center">
                            <div className="w-10 h-10 rounded-full bg-[#10B981]/18 text-[#34D399] flex items-center justify-center mx-auto">
                              <Mail className="w-4.5 h-4.5" />
                            </div>
                            <p className="text-sm font-semibold text-[#F4F3EF]">
                              {t.checkEmailTitle}
                            </p>
                            <p className="text-xs text-[#B8BCC6] leading-relaxed">
                              {email}
                            </p>
                          </div>

                          <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                setResetStage('request-email');
                                setError(null);
                              }}
                              className="text-[#60A5FA] hover:underline cursor-pointer"
                            >
                              {t.sendAgainOrAnother}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMode('login');
                                setError(null);
                              }}
                              className="text-[#8B8F9A] hover:text-[#F4F3EF] transition-colors cursor-pointer"
                            >
                              {t.backToLogin}
                            </button>
                          </div>
                        </div>
                      ) : resetStage === 'confirm-token' ? (
                        verifyingResetToken ? (
                          <div className="py-8 flex flex-col items-center gap-2.5 text-center text-xs text-[#8B8F9A]">
                            <RefreshCw className="w-4 h-4 animate-spin text-[#60A5FA]" />
                            <span>Verifying your password reset link…</span>
                          </div>
                        ) : resetTokenValid ? (
                          <div className="space-y-4">
                            {resetMaskedEmail && (
                              <div className="px-3.5 py-2.5 rounded-xl border border-[#2563EB]/30 bg-[#2563EB]/10 text-xs text-[#E5E7EB]">
                                <span className="font-semibold text-[#F4F3EF]">{resetMaskedEmail}</span>
                              </div>
                            )}

                            <div>
                              <label className="block text-xs font-medium text-[#C5C7CE] mb-1.5">
                                {t.newPasswordLabel}
                              </label>
                              <div className="relative">
                                <Lock className="w-4 h-4 text-[#6B7280] pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
                                <input
                                  type={showPassword ? 'text' : 'password'}
                                  required
                                  minLength={4}
                                  value={password}
                                  onChange={(e) => {
                                    setPassword(e.target.value);
                                    if (error) setError(null);
                                  }}
                                  placeholder="Min 4 characters"
                                  className="w-full h-11 pl-10 pr-10 rounded-xl border border-white/[0.09] bg-[#16181D] text-sm text-[#F4F3EF] placeholder:text-[#6B7280] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 transition-[border-color,box-shadow]"
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowPassword((v) => !v)}
                                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#6B7280] hover:text-[#D1D5DB] transition-colors cursor-pointer"
                                >
                                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                              </div>
                            </div>

                            <div>
                              <label className="block text-xs font-medium text-[#C5C7CE] mb-1.5">
                                {t.confirmPasswordLabel}
                              </label>
                              <div className="relative">
                                <Lock className="w-4 h-4 text-[#6B7280] pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
                                <input
                                  type={showConfirmPassword ? 'text' : 'password'}
                                  required
                                  minLength={4}
                                  value={confirmPassword}
                                  onChange={(e) => {
                                    setConfirmPassword(e.target.value);
                                    if (error) setError(null);
                                  }}
                                  placeholder="••••••••"
                                  className="w-full h-11 pl-10 pr-10 rounded-xl border border-white/[0.09] bg-[#16181D] text-sm text-[#F4F3EF] placeholder:text-[#6B7280] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 transition-[border-color,box-shadow]"
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowConfirmPassword((v) => !v)}
                                  aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#6B7280] hover:text-[#D1D5DB] transition-colors cursor-pointer"
                                >
                                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                              </div>
                            </div>

                            <motion.button
                              type="submit"
                              whileTap={{ scale: 0.985 }}
                              disabled={submitting}
                              className="w-full h-11 rounded-xl text-sm font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                            >
                              {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                              <span>{submitting ? t.updatingPassword : t.savePasswordLogin}</span>
                            </motion.button>

                            <button
                              type="button"
                              onClick={() => {
                                onClearResetToken?.();
                                setMode('login');
                                setResetStage('request-email');
                                setPassword('');
                                setConfirmPassword('');
                                setError(null);
                              }}
                              className="w-full py-1 text-xs font-medium text-[#8B8F9A] hover:text-[#F4F3EF] transition-colors cursor-pointer"
                            >
                              {t.cancelGoLogin}
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.985 }}
                              onClick={() => {
                                onClearResetToken?.();
                                setResetStage('request-email');
                                setError(null);
                              }}
                              className="w-full h-11 rounded-xl text-sm font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors cursor-pointer"
                            >
                              {t.requestNewResetLink}
                            </motion.button>
                            <button
                              type="button"
                              onClick={() => {
                                onClearResetToken?.();
                                setMode('login');
                                setResetStage('request-email');
                                setError(null);
                              }}
                              className="w-full py-1 text-xs font-medium text-[#8B8F9A] hover:text-[#F4F3EF] transition-colors cursor-pointer"
                            >
                              {t.backToLogin}
                            </button>
                          </div>
                        )
                      ) : (
                        <div className="space-y-4">
                          {savedAccounts.length > 0 && (
                            <div className="space-y-1.5">
                              <p className="text-[11px] font-medium text-[#8B8F9A]">
                                {t.savedAccountsLabel}
                              </p>
                              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                                {savedAccounts.map((acc) => {
                                  const isSelected = email.trim().toLowerCase() === acc.email.toLowerCase();
                                  return (
                                    <button
                                      key={acc.email}
                                      type="button"
                                      onClick={() => handleSelectSavedAccount(acc, 'reset')}
                                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                                        isSelected
                                          ? 'border-[#2563EB]/55 bg-[#2563EB]/10'
                                          : 'border-white/[0.08] bg-[#16181D] hover:border-white/[0.15]'
                                      }`}
                                    >
                                      {acc.avatarUrl ? (
                                        <img
                                          src={acc.avatarUrl}
                                          alt={acc.name || acc.email}
                                          className="w-7 h-7 rounded-full object-cover shrink-0 border border-white/15"
                                        />
                                      ) : (
                                        <div className="w-7 h-7 rounded-full bg-[#2563EB] text-white flex items-center justify-center text-xs font-semibold shrink-0">
                                          {(acc.name?.[0] || acc.email[0] || 'U').toUpperCase()}
                                        </div>
                                      )}
                                      <div className="min-w-0 flex-1">
                                        <p className="text-xs font-medium text-[#F4F3EF] truncate">
                                          {acc.name || acc.email}
                                        </p>
                                        <p className="text-[11px] text-[#8B8F9A] truncate">
                                          {acc.email}
                                        </p>
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          <p className="text-xs text-[#9CA3AF] leading-relaxed">
                            {t.resetIntro}
                          </p>

                          <div>
                            <label className="block text-xs font-medium text-[#C5C7CE] mb-1.5">
                              {t.emailLabel}
                            </label>
                            <div className="relative">
                              <Mail className="w-4 h-4 text-[#6B7280] pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
                              <input
                                type="email"
                                inputMode="email"
                                autoComplete="email"
                                required
                                value={email}
                                onChange={(e) => {
                                  setEmail(e.target.value);
                                  if (error) setError(null);
                                }}
                                placeholder="you@example.com"
                                className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-white/[0.09] bg-[#16181D] text-sm text-[#F4F3EF] placeholder:text-[#6B7280] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 transition-[border-color,box-shadow]"
                              />
                            </div>
                          </div>

                          <motion.button
                            type="submit"
                            whileTap={{ scale: 0.985 }}
                            disabled={submitting}
                            className="w-full h-11 rounded-xl text-sm font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                          >
                            {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                            <span>{submitting ? t.sendingResetLink : t.sendResetLink}</span>
                          </motion.button>

                          <button
                            type="button"
                            onClick={() => {
                              setMode('login');
                              setError(null);
                            }}
                            className="w-full py-1 text-xs font-medium text-[#60A5FA] hover:underline cursor-pointer"
                          >
                            {t.backToLogin}
                          </button>
                        </div>
                      )
                    ) : mode === 'signup' && signupStage === 'verify-code' ? (
                      <div className="space-y-4">
                        <div className="p-4 rounded-2xl border border-[#2563EB]/30 bg-[#2563EB]/10 space-y-2 text-center">
                          <div className="w-10 h-10 rounded-full bg-[#2563EB]/20 text-[#60A5FA] flex items-center justify-center mx-auto">
                            <Mail className="w-4.5 h-4.5" />
                          </div>
                          <p className="text-sm font-semibold text-[#F4F3EF]">
                            {t.checkEmailTitle}
                          </p>
                          <p className="text-xs text-[#B8BCC6] leading-relaxed">
                            {t.verifyBodyPrefix}{' '}
                            <span className="font-semibold text-[#F4F3EF]">
                              {signupMaskedEmail || email}
                            </span>
                            . {t.verifyBodySuffix}
                          </p>
                        </div>

                        <AnimatePresence initial={false}>
                          {resendNotice && (
                            <motion.div
                              initial={{ opacity: 0, y: -5 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -5 }}
                              className="px-3.5 py-2.5 rounded-xl border border-[#10B981]/30 bg-[#10B981]/10 text-xs text-[#34D399]"
                            >
                              {resendNotice}
                            </motion.div>
                          )}
                        </AnimatePresence>

                        <div>
                          <label className="block text-xs font-medium text-[#C5C7CE] mb-1.5">
                            {t.verifyCodeLabel}
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            required
                            maxLength={6}
                            value={verificationCode}
                            onChange={(e) => {
                              const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                              setVerificationCode(digits);
                              if (error) setError(null);
                            }}
                            placeholder="000000"
                            className="w-full h-12 px-3.5 rounded-xl border border-white/[0.09] bg-[#16181D] text-center font-mono-tabular text-lg font-semibold tracking-[0.4em] text-[#F4F3EF] placeholder:text-[#525866] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 transition-[border-color,box-shadow]"
                          />
                        </div>

                        <motion.button
                          type="submit"
                          whileTap={{ scale: 0.985 }}
                          disabled={submitting || verificationCode.length !== 6}
                          className="w-full h-11 rounded-xl text-sm font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                        >
                          {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                          <span>{submitting ? t.verifySubmitBusy : t.verifySubmit}</span>
                        </motion.button>

                        <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                          <button
                            type="button"
                            disabled={resendingCode || submitting}
                            onClick={() => void handleResendSignupCode()}
                            className="text-[#60A5FA] hover:underline cursor-pointer disabled:opacity-60"
                          >
                            {resendingCode ? t.resendingCode : t.resendCode}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSignupStage('form');
                              setSignupChallengeToken('');
                              setVerificationCode('');
                              setResendNotice(null);
                              setError(null);
                            }}
                            className="text-[#8B8F9A] hover:text-[#F4F3EF] transition-colors cursor-pointer"
                          >
                            {t.changeDetails}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {mode === 'login' && savedAccounts.length > 0 && (
                          <div className="space-y-2.5">
                            <p className="text-[11px] font-medium text-[#8B8F9A]">
                              {t.savedAccountsLabel}
                            </p>
                            <div className="space-y-1.5 max-h-36 overflow-y-auto">
                              {savedAccounts.map((acc) => {
                                const isSelected = email.trim().toLowerCase() === acc.email.toLowerCase();
                                return (
                                  <div
                                    key={acc.email}
                                    className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border transition-colors ${
                                      isSelected
                                        ? 'border-[#2563EB]/55 bg-[#2563EB]/10'
                                        : 'border-white/[0.08] bg-[#16181D] hover:border-white/[0.15]'
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => handleSelectSavedAccount(acc, 'login')}
                                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                                    >
                                      {acc.avatarUrl ? (
                                        <img
                                          src={acc.avatarUrl}
                                          alt={acc.name || acc.email}
                                          className="w-8 h-8 rounded-full object-cover shrink-0 border border-white/15"
                                        />
                                      ) : (
                                        <div className="w-8 h-8 rounded-full bg-[#2563EB] text-white flex items-center justify-center text-xs font-semibold shrink-0">
                                          {(acc.name?.[0] || acc.email[0] || 'U').toUpperCase()}
                                        </div>
                                      )}
                                      <div className="min-w-0">
                                        <p className="text-[13px] font-medium text-[#F4F3EF] truncate leading-tight">
                                          {acc.name || acc.email}
                                        </p>
                                        <p className="text-[11.5px] text-[#8B8F9A] truncate mt-0.5">
                                          {acc.email}
                                        </p>
                                      </div>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleSelectSavedAccount(acc, 'reset')}
                                      className="px-2 py-1 rounded-md text-[11px] font-medium text-[#8B95A7] hover:text-[#F4F3EF] hover:bg-white/[0.06] transition-colors shrink-0 cursor-pointer"
                                    >
                                      {t.resetButton}
                                    </button>
                                  </div>
                                );
                              })}
                            </div>

                            <div className="flex items-center gap-3 pt-1">
                              <span className="h-px flex-1 bg-white/[0.07]" />
                              <span className="text-[11px] text-[#7A7F8B]">
                                {t.orContinueWithPassword}
                              </span>
                              <span className="h-px flex-1 bg-white/[0.07]" />
                            </div>
                          </div>
                        )}

                        <div className="space-y-3.5">
                          {mode === 'signup' && (
                            <>
                              <div>
                                <label className="block text-xs font-medium text-[#C5C7CE] mb-1.5">
                                  {t.fullNameLabel}
                                </label>
                                <div className="relative">
                                  <User className="w-4 h-4 text-[#6B7280] pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
                                  <input
                                    type="text"
                                    autoComplete="name"
                                    required
                                    value={name}
                                    onChange={(e) => {
                                      setName(e.target.value);
                                      if (error) setError(null);
                                    }}
                                    placeholder="Alex Morgan"
                                    className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-white/[0.09] bg-[#16181D] text-sm text-[#F4F3EF] placeholder:text-[#6B7280] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 transition-[border-color,box-shadow]"
                                  />
                                </div>
                              </div>

                              <div>
                                <label
                                  htmlFor="auth-signup-birthday"
                                  className="block text-xs font-medium text-[#C5C7CE] mb-1.5"
                                >
                                  {t.birthdayLabel}
                                </label>
                                <div className="relative">
                                  <Calendar className="w-4 h-4 text-[#6B7280] pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
                                  <input
                                    id="auth-signup-birthday"
                                    type="date"
                                    autoComplete="bday"
                                    required
                                    min="1900-01-01"
                                    max={maxBirthDate}
                                    value={birthDate}
                                    onChange={(e) => {
                                      setBirthDate(e.target.value);
                                      if (error) setError(null);
                                    }}
                                    className={`w-full h-11 pl-10 pr-3 rounded-xl border border-white/[0.09] bg-[#16181D] text-sm [color-scheme:dark] [&::-webkit-calendar-picker-indicator]:opacity-45 [&::-webkit-calendar-picker-indicator]:hover:opacity-85 [&::-webkit-calendar-picker-indicator]:cursor-pointer focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 transition-[border-color,box-shadow] ${
                                      birthDate ? 'text-[#F4F3EF]' : 'text-[#6B7280]'
                                    }`}
                                  />
                                </div>
                              </div>
                            </>
                          )}

                          <div>
                            <label className="block text-xs font-medium text-[#C5C7CE] mb-1.5">
                              {mode === 'signup' ? t.emailLabel : t.emailOrUsernameLabel}
                            </label>
                            <div className="relative">
                              <Mail className="w-4 h-4 text-[#6B7280] pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
                              <input
                                type={mode === 'signup' ? 'email' : 'text'}
                                inputMode="email"
                                autoComplete={mode === 'signup' ? 'email' : 'username'}
                                required
                                value={email}
                                onChange={(e) => {
                                  setEmail(e.target.value);
                                  if (error) setError(null);
                                }}
                                placeholder="you@example.com"
                                className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-white/[0.09] bg-[#16181D] text-sm text-[#F4F3EF] placeholder:text-[#6B7280] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 transition-[border-color,box-shadow]"
                              />
                            </div>
                          </div>

                          <div>
                            <div className="flex items-center justify-between mb-1.5">
                              <label className="block text-xs font-medium text-[#C5C7CE]">
                                {t.passwordLabel}
                              </label>
                              {mode === 'login' && (
                                <button
                                  type="button"
                                  onClick={handleOpenReset}
                                  className="text-xs font-medium text-[#8B95A7] hover:text-[#F4F3EF] transition-colors cursor-pointer"
                                >
                                  {t.forgotPassword}
                                </button>
                              )}
                            </div>
                            <div className="relative">
                              <Lock className="w-4 h-4 text-[#6B7280] pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
                              <input
                                type={showPassword ? 'text' : 'password'}
                                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                                required
                                minLength={4}
                                value={password}
                                onChange={(e) => {
                                  setPassword(e.target.value);
                                  if (error) setError(null);
                                }}
                                placeholder="••••••••"
                                className="w-full h-11 pl-10 pr-10 rounded-xl border border-white/[0.09] bg-[#16181D] text-sm text-[#F4F3EF] placeholder:text-[#6B7280] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 transition-[border-color,box-shadow]"
                              />
                              <button
                                type="button"
                                onClick={() => setShowPassword((v) => !v)}
                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#6B7280] hover:text-[#D1D5DB] transition-colors cursor-pointer"
                              >
                                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                              </button>
                            </div>

                            {mode === 'signup' && password.length > 0 && (
                              <div className="mt-2 space-y-1">
                                <div className="grid grid-cols-4 gap-1">
                                  {[1, 2, 3, 4].map((step) => (
                                    <div
                                      key={step}
                                      className={`h-1 rounded-full transition-colors duration-200 ${
                                        step <= passwordStrength
                                          ? passwordStrengthColor
                                          : 'bg-white/[0.08]'
                                      }`}
                                    />
                                  ))}
                                </div>
                                <p className="text-[11px] text-[#8B8F9A] flex items-center justify-between">
                                  <span>{t.strengthLabel}</span>
                                  <span className="text-[#D1D5DB] font-medium">
                                    {passwordStrengthLabel}
                                  </span>
                                </p>
                              </div>
                            )}
                          </div>
                        </div>

                        <SliderSecurityCheck
                          copy={t.securityCheck}
                          resetTrigger={securityResetTrigger}
                          verified={securityVerified}
                          onVerifyChange={(ok) => {
                            setSecurityVerified(ok);
                            if (ok && error === t.securityCheckRequired) {
                              setError(null);
                            }
                          }}
                        />

                        <motion.button
                          type="submit"
                          whileTap={{ scale: 0.985 }}
                          disabled={submitting}
                          className="group w-full h-11 rounded-xl text-sm font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                        >
                          {submitting ? (
                            <>
                              <RefreshCw className="w-4 h-4 animate-spin" />
                              <span>
                                {mode === 'login' ? t.submitLoginBusy : t.submitSignupBusy}
                              </span>
                            </>
                          ) : (
                            <>
                              <span>{mode === 'login' ? t.submitLogin : t.submitSignup}</span>
                              <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                            </>
                          )}
                        </motion.button>

                        <p className="text-center text-xs text-[#8B8F9A] pt-0.5">
                          {mode === 'login' ? (
                            <>
                              {t.newHere}{' '}
                              <button
                                type="button"
                                onClick={() => {
                                  setMode('signup');
                                  setSignupStage('form');
                                  setError(null);
                                }}
                                className="text-[#E5E7EB] hover:text-white font-medium underline decoration-white/25 underline-offset-4 transition-colors cursor-pointer"
                              >
                                {t.createAccountLink}
                              </button>
                            </>
                          ) : (
                            <>
                              {t.alreadyHaveAccount}{' '}
                              <button
                                type="button"
                                onClick={() => {
                                  setMode('login');
                                  setSignupStage('form');
                                  setError(null);
                                }}
                                className="text-[#E5E7EB] hover:text-white font-medium underline decoration-white/25 underline-offset-4 transition-colors cursor-pointer"
                              >
                                {t.logInLink}
                              </button>
                            </>
                          )}
                        </p>
                      </div>
                    )}
                  </motion.div>
                </AnimatePresence>
              </form>
            </motion.div>
          </div>

          {/* Quiet Footer Note */}
          <p className="text-center text-[11.5px] text-[#6B7280] shrink-0">
            {t.rightFooterNote}
          </p>
        </section>
      </motion.div>
    </MotionConfig>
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
