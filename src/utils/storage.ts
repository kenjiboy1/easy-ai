import {
  AdminManagedUser,
  Conversation,
  Project,
  SubscriptionPlanId,
  TokenUsage,
  UsageStats,
  UserAccount,
  UserPreferences,
  UserRole,
} from '../types/chat';

const CONVERSATIONS_KEY = 'easyai_conversations_v1';
const PROJECTS_KEY = 'easyai_projects_v1';
const PREFS_KEY = 'easyai_preferences_v1';
const ACCOUNT_KEY = 'easyai_account_v1';
const ACCOUNTS_DB_KEY = 'easyai_accounts_db_v1';
const AUTH_TOKEN_KEY = 'easyai_auth_token_v1';
const AUTH_RECOVERY_MAP_KEY = 'easyai_recovery_keys_v1';
const USAGE_KEY = 'easyai_usage_v1';

export const DISCORD_SERVER_URL = 'https://discord.gg/easyai';
export const OWNER_EMAIL = 'admin@easyai.app';

export const ROLE_LABELS: Record<UserRole, string> = {
  user: 'User',
  mod: 'Mod',
  staff: 'Staff',
  support: 'Support',
  admin: 'Admin',
  co_founder: 'Co-Founder',
};

export function isOwnerAccount(account: UserAccount | null | undefined): boolean {
  return Boolean(account && (account.email === OWNER_EMAIL || account.id === 'usr_admin'));
}

export function getRoleLabel(role: UserRole | undefined): string {
  if (!role || role === 'user') return '';
  return ROLE_LABELS[role] || '';
}

export function getAccountTokenLimit(account: UserAccount | null | undefined): number {
  const planLimit = PLAN_CATALOG[account?.plan ?? 'free'].monthlyTokenLimit;
  if (
    typeof account?.customTokenLimit === 'number' &&
    Number.isFinite(account.customTokenLimit) &&
    account.customTokenLimit >= 0
  ) {
    return Math.floor(account.customTokenLimit);
  }
  return planLimit;
}

export const PLAN_CATALOG: Record<
  SubscriptionPlanId,
  {
    id: SubscriptionPlanId;
    name: string;
    monthlyPrice: number;
    annualMonthlyPrice: number;
    monthlyTokenLimit: number;
    tagline: string;
    features: string[];
  }
> = {
  free: {
    id: 'free',
    name: 'EasyAI Free',
    monthlyPrice: 0,
    annualMonthlyPrice: 0,
    monthlyTokenLimit: 100_000,
    tagline: 'For everyday questions, writing, and exploring',
    features: [
      '100,000 monthly tokens included',
      'Access to EasyAI Balanced & Swift',
      'Live HTML, SVG & Markdown Artifacts',
      'Local Projects & custom instructions',
    ],
  },
  pro: {
    id: 'pro',
    name: 'EasyAI Pro',
    monthlyPrice: 20,
    annualMonthlyPrice: 17,
    monthlyTokenLimit: 2_000_000,
    tagline: 'For daily builders, writers, and analysts',
    features: [
      '2,000,000 monthly tokens included',
      'Priority access to Deep Think & Max Reason',
      'Unlimited Projects & Web Search grounding',
      'Full interactive React & code Artifacts',
    ],
  },
  max: {
    id: 'max',
    name: 'EasyAI Max',
    monthlyPrice: 100,
    annualMonthlyPrice: 85,
    monthlyTokenLimit: 10_000_000,
    tagline: 'For power users and high-volume engineering',
    features: [
      '10,000,000 monthly tokens included',
      'Maximum extended reasoning throughput',
      'Early access to new plug-ins & tools',
      'Full workspace & conversation export',
    ],
  },
};

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'dark',
  language: 'English',
  userName: '',
  callMeName: '',
  personalizedGreetings: true,
  workCategory: 'Engineering',
  twoFactorEnabled: false,
  customInstructions: '',
  defaultPreset: 'balanced',
  defaultStyle: 'normal',
  plugins: {
    webSearch: false,
    extendedThinking: false,
    artifactsEngine: true,
    codeSandbox: true,
  },
  notifications: {
    responseCompleteSound: false,
    usageAlertAt80: true,
  },
  privacy: {
    saveHistoryLocally: true,
    autoGenerateTitles: true,
  },
  wellbeing: {
    sessionReminders: false,
    calmPacing: true,
  },
  codeSettings: {
    preferredLanguage: 'TypeScript',
    showLineNumbers: true,
    tabSize: 2,
  },
};

export const DEFAULT_USAGE: UsageStats = {
  totalInputTokens: 0,
  totalOutputTokens: 0,
  totalTokens: 0,
  messagesCount: 0,
  periodStart: Date.now(),
};

export function loadConversations(): Conversation[] {
  try {
    const raw = localStorage.getItem(CONVERSATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveConversations(conversations: Conversation[]): void {
  try {
    localStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(conversations));
  } catch {
    try {
      const trimmed = conversations.map((conv) => ({
        ...conv,
        messages: conv.messages.map((m) => ({
          ...m,
          attachments: m.attachments?.map((a) => ({
            ...a,
            data: a.kind === 'image' || a.kind === 'pdf' ? '' : a.data.slice(0, 12000),
            previewUrl: undefined,
          })),
        })),
      }));
      localStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(trimmed));
    } catch {
      // Ignore quota errors
    }
  }
}

export function loadProjects(): Project[] {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveProjects(projects: Project[]): void {
  try {
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
  } catch {
    // Ignore storage error
  }
}

export function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
      plugins: {
        ...DEFAULT_PREFERENCES.plugins,
        ...(parsed?.plugins || {}),
      },
      notifications: {
        ...DEFAULT_PREFERENCES.notifications,
        ...(parsed?.notifications || {}),
      },
      privacy: {
        ...DEFAULT_PREFERENCES.privacy,
        ...(parsed?.privacy || {}),
      },
      wellbeing: {
        ...DEFAULT_PREFERENCES.wellbeing,
        ...(parsed?.wellbeing || {}),
      },
      codeSettings: {
        ...DEFAULT_PREFERENCES.codeSettings,
        ...(parsed?.codeSettings || {}),
      },
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage error
  }
}

export function loadUsage(): UsageStats {
  try {
    const raw = localStorage.getItem(USAGE_KEY);
    if (!raw) return DEFAULT_USAGE;
    return { ...DEFAULT_USAGE, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_USAGE;
  }
}

export function saveUsage(usage: UsageStats): void {
  try {
    localStorage.setItem(USAGE_KEY, JSON.stringify(usage));
  } catch {
    // Ignore storage error
  }
}

export function loadCurrentAccount(): UserAccount | null {
  try {
    const raw = localStorage.getItem(ACCOUNT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as UserAccount;
  } catch {
    return null;
  }
}

export function saveCurrentAccount(account: UserAccount | null): void {
  try {
    if (!account) {
      localStorage.removeItem(ACCOUNT_KEY);
    } else {
      localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account));
    }
  } catch {
    // Ignore storage error
  }
}

interface StoredCredentialAccount extends UserAccount {
  passwordHash: string;
  recoveryKey?: string;
  usage?: UsageStats;
  callMeName?: string;
  updatedAt?: number;
}

function generateLocalRecoveryKey(): string {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function loadRecoveryKeyMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(AUTH_RECOVERY_MAP_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function loadRecoveryKeyForEmail(email: string): string | null {
  const clean = email.trim().toLowerCase();
  const target = clean === 'admin' ? OWNER_EMAIL : clean;
  const map = loadRecoveryKeyMap();
  return map[target] || null;
}

export function saveRecoveryKeyForEmail(email: string, recoveryKey: string | null | undefined): void {
  if (!recoveryKey) return;
  const clean = email.trim().toLowerCase();
  const target = clean === 'admin' ? OWNER_EMAIL : clean;
  try {
    const map = loadRecoveryKeyMap();
    map[target] = recoveryKey;
    localStorage.setItem(AUTH_RECOVERY_MAP_KEY, JSON.stringify(map));
  } catch {
    // Ignore
  }
}

export function loadAuthToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function hasSyncedSessionToken(): boolean {
  return Boolean(loadAuthToken());
}

export function saveAuthToken(token: string | null): void {
  try {
    if (!token) {
      localStorage.removeItem(AUTH_TOKEN_KEY);
    } else {
      localStorage.setItem(AUTH_TOKEN_KEY, token);
    }
  } catch {
    // Ignore
  }
}

function simpleHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

const SEEDED_ADMIN_ACCOUNT: StoredCredentialAccount = {
  id: 'usr_admin',
  name: 'EasyAI Admin',
  email: OWNER_EMAIL,
  role: 'admin',
  plan: 'max',
  billingCycle: 'monthly',
  customTokenLimit: null,
  createdAt: 1735689600000,
  passwordHash: 'vpbbnu',
  usage: { ...DEFAULT_USAGE },
};

function loadAccountsDb(): StoredCredentialAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_DB_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    const list: StoredCredentialAccount[] = Array.isArray(parsed) ? parsed : [];
    const existingAdmin = list.find((a) => a.email === SEEDED_ADMIN_ACCOUNT.email);
    const mergedAdmin: StoredCredentialAccount = existingAdmin
      ? {
          ...existingAdmin,
          id: 'usr_admin',
          email: SEEDED_ADMIN_ACCOUNT.email,
          role: 'admin',
          passwordHash: existingAdmin.passwordHash || SEEDED_ADMIN_ACCOUNT.passwordHash,
          name: existingAdmin.name || SEEDED_ADMIN_ACCOUNT.name,
        }
      : SEEDED_ADMIN_ACCOUNT;
    const filtered = list.filter((a) => a.email !== SEEDED_ADMIN_ACCOUNT.email);
    const normalized = [mergedAdmin, ...filtered];
    if (!existingAdmin || !existingAdmin.passwordHash) {
      saveAccountsDb(normalized);
    }
    return normalized;
  } catch {
    return [SEEDED_ADMIN_ACCOUNT];
  }
}

function saveAccountsDb(list: StoredCredentialAccount[]): void {
  try {
    localStorage.setItem(ACCOUNTS_DB_KEY, JSON.stringify(list));
  } catch {
    // Ignore
  }
}

export function getSavedLocalAccounts(): UserAccount[] {
  const recoveryMap = loadRecoveryKeyMap();
  return loadAccountsDb()
    .filter((entry) => {
      if (entry.email === OWNER_EMAIL && !entry.updatedAt && !recoveryMap[OWNER_EMAIL] && !entry.recoveryKey) {
        return false;
      }
      return true;
    })
    .map(({ passwordHash: _p, recoveryKey: _r, usage: _u, callMeName: _c, updatedAt: _t, ...acc }) => acc);
}

function upsertAccountInDb(
  account: UserAccount,
  extra?: { passwordHash?: string; recoveryKey?: string; usage?: UsageStats; callMeName?: string }
): void {
  const db = loadAccountsDb();
  const idx = db.findIndex((a) => a.email === account.email);
  const existing = idx >= 0 ? db[idx] : undefined;
  const merged: StoredCredentialAccount = {
    ...(existing || {}),
    ...account,
    avatarUrl: account.avatarUrl || undefined,
    passwordHash: extra?.passwordHash || existing?.passwordHash || '',
    recoveryKey: extra?.recoveryKey || existing?.recoveryKey,
    usage: extra?.usage ?? existing?.usage ?? { ...DEFAULT_USAGE },
    callMeName: extra?.callMeName !== undefined ? extra.callMeName : existing?.callMeName,
    updatedAt: Date.now(),
  };
  if (idx >= 0) {
    db[idx] = merged;
  } else {
    db.push(merged);
  }
  saveAccountsDb(db);
  if (merged.recoveryKey) {
    saveRecoveryKeyForEmail(merged.email, merged.recoveryKey);
  }
}

export function loadAccountUsage(email: string): UsageStats {
  const cleanEmail = email.trim().toLowerCase();
  const db = loadAccountsDb();
  const found = db.find((a) => a.email === cleanEmail);
  return found?.usage ? { ...DEFAULT_USAGE, ...found.usage } : { ...DEFAULT_USAGE, periodStart: Date.now() };
}

export function saveAccountUsage(email: string, usage: UsageStats): void {
  saveUsage(usage);
  const cleanEmail = email.trim().toLowerCase();
  const db = loadAccountsDb();
  const idx = db.findIndex((a) => a.email === cleanEmail);
  if (idx >= 0) {
    db[idx] = { ...db[idx], usage: { ...usage }, updatedAt: Date.now() };
    saveAccountsDb(db);
  }
}

export function updateAccountProfileLocal(
  account: UserAccount,
  patch: { name?: string; callMeName?: string; avatarUrl?: string }
): UserAccount {
  const nextAvatar =
    patch.avatarUrl === undefined ? account.avatarUrl : patch.avatarUrl || undefined;
  const nextAccount: UserAccount = {
    ...account,
    name: patch.name !== undefined ? patch.name : account.name,
    avatarUrl: nextAvatar,
  };
  saveCurrentAccount(nextAccount);
  upsertAccountInDb(nextAccount, { callMeName: patch.callMeName });
  return nextAccount;
}

export function isValidBirthDate(value: string): boolean {
  const clean = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return false;
  }
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return parsed.getTime() <= todayUtc;
}

export function registerAccount(
  name: string,
  email: string,
  password: string,
  birthDate?: string
): {
  ok: true;
  account: UserAccount;
  usage: UsageStats;
  callMeName: string;
} | {
  ok: false;
  error: string;
} {
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = name.trim();
  const cleanBirthDate = birthDate ? birthDate.trim() : '';
  if (!cleanName || !cleanEmail || password.length < 4) {
    return { ok: false, error: 'Enter your name, a valid email, and a password (min 4 characters).' };
  }
  if (cleanBirthDate && !isValidBirthDate(cleanBirthDate)) {
    return { ok: false, error: 'Enter a valid birthday (not in the future).' };
  }
  const db = loadAccountsDb();
  if (cleanEmail === 'admin' || db.some((a) => a.email === cleanEmail)) {
    return { ok: false, error: 'An account with this email already exists. Please log in.' };
  }
  const initialUsage: UsageStats = { ...DEFAULT_USAGE, periodStart: Date.now() };
  const account: UserAccount = {
    id: `usr_${Date.now()}`,
    name: cleanName,
    email: cleanEmail,
    role: 'user',
    plan: 'free',
    billingCycle: 'monthly',
    ...(cleanBirthDate ? { birthDate: cleanBirthDate } : {}),
    createdAt: Date.now(),
  };
  const recoveryKey = generateLocalRecoveryKey();
  db.push({
    ...account,
    passwordHash: simpleHash(password),
    recoveryKey,
    usage: initialUsage,
    callMeName: '',
    updatedAt: Date.now(),
  });
  saveAccountsDb(db);
  saveRecoveryKeyForEmail(account.email, recoveryKey);
  saveCurrentAccount(account);
  saveUsage(initialUsage);
  return { ok: true, account, usage: initialUsage, callMeName: '' };
}

export function loginAccount(email: string, password: string): {
  ok: true;
  account: UserAccount;
  usage: UsageStats;
  callMeName: string;
} | {
  ok: false;
  error: string;
} {
  const rawEmail = email.trim().toLowerCase();
  const cleanEmail = rawEmail === 'admin' ? SEEDED_ADMIN_ACCOUNT.email : rawEmail;
  const db = loadAccountsDb();
  const found = db.find((a) => a.email === cleanEmail);
  const pwHash = simpleHash(password);
  const pwTrimmedHash = simpleHash(password.trim());
  if (!found || (found.passwordHash !== pwHash && found.passwordHash !== pwTrimmedHash)) {
    return { ok: false, error: 'Incorrect email or password.' };
  }
  if (!found.recoveryKey) {
    found.recoveryKey = generateLocalRecoveryKey();
    saveAccountsDb(db);
  }
  saveRecoveryKeyForEmail(found.email, found.recoveryKey);
  const { passwordHash: _omit, recoveryKey: _rec, usage, callMeName, updatedAt: _u, ...account } = found;
  const restoredUsage = usage ? { ...DEFAULT_USAGE, ...usage } : { ...DEFAULT_USAGE, periodStart: Date.now() };
  saveCurrentAccount(account);
  saveUsage(restoredUsage);
  return { ok: true, account, usage: restoredUsage, callMeName: callMeName || '' };
}

export function resetUsageStorage(email?: string): UsageStats {
  const fresh: UsageStats = { ...DEFAULT_USAGE, periodStart: Date.now() };
  saveUsage(fresh);
  if (email) {
    saveAccountUsage(email, fresh);
  }
  return fresh;
}

export function updateAccountPlan(
  account: UserAccount,
  plan: SubscriptionPlanId,
  billingCycle: 'monthly' | 'annual'
): UserAccount {
  const updated: UserAccount = { ...account, plan, billingCycle };
  saveCurrentAccount(updated);

  const db = loadAccountsDb();
  const idx = db.findIndex((a) => a.email === updated.email);
  if (idx >= 0) {
    db[idx] = { ...db[idx], plan, billingCycle, updatedAt: Date.now() };
    saveAccountsDb(db);
  }
  return updated;
}

export interface AuthSyncResult {
  synced: boolean;
  account: UserAccount;
  usage: UsageStats;
  callMeName: string;
}

export async function requestSignupCodeWithSync(
  name: string,
  email: string,
  password: string,
  birthDate: string
): Promise<
  | { ok: true; challengeToken: string; maskedEmail: string }
  | { ok: false; error: string; emailNotConfigured?: boolean }
> {
  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();
  const cleanBirthDate = birthDate.trim();
  if (!cleanName) {
    return { ok: false, error: 'Enter your full name.' };
  }
  if (!isValidBirthDate(cleanBirthDate)) {
    return { ok: false, error: 'Enter a valid birthday (not in the future).' };
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, error: 'Enter a valid email address.' };
  }
  if (password.length < 4) {
    return { ok: false, error: 'Password must be at least 4 characters.' };
  }

  try {
    const res = await fetch('/api/auth/register/request-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: cleanName, email: cleanEmail, password, birthDate: cleanBirthDate }),
    });
    const rawText = await res.text();
    type RequestCodePayload = {
      synced?: boolean;
      sent?: boolean;
      challengeToken?: string;
      maskedEmail?: string;
      error?: string;
      emailNotConfigured?: boolean;
    };
    let data: RequestCodePayload | null = null;
    if (rawText) {
      try {
        data = JSON.parse(rawText) as RequestCodePayload;
      } catch {
        data = null;
      }
    }

    if (!data || typeof data !== 'object') {
      return {
        ok: false,
        error:
          'Could not send the verification code because this site needs its latest server or Cloudflare build deployed.',
      };
    }

    if (!data.synced) {
      return {
        ok: false,
        emailNotConfigured: true,
        error: 'Email verification is unavailable because cloud sync is not connected on this server yet.',
      };
    }

    if (!res.ok || !data.sent || !data.challengeToken) {
      return {
        ok: false,
        emailNotConfigured: Boolean(data.emailNotConfigured),
        error: data.error || 'Could not send verification email.',
      };
    }

    return {
      ok: true,
      challengeToken: data.challengeToken,
      maskedEmail: data.maskedEmail || cleanEmail,
    };
  } catch {
    return {
      ok: false,
      error: 'Could not reach the server to send a verification code. Check your connection and try again.',
    };
  }
}

export async function verifySignupCodeWithSync(
  challengeToken: string,
  code: string,
  pendingSignup: { name: string; email: string; password: string; birthDate?: string }
): Promise<
  | { ok: true; account: UserAccount; usage: UsageStats; callMeName: string }
  | { ok: false; error: string }
> {
  const cleanCode = code.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleanCode)) {
    return { ok: false, error: 'Enter the 6-digit verification code from your email.' };
  }

  try {
    const res = await fetch('/api/auth/register/verify-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeToken: challengeToken.trim(), code: cleanCode }),
    });
    const rawText = await res.text();
    type VerifyCodePayload = {
      synced?: boolean;
      localOnly?: boolean;
      verifiedAccount?: { name?: string; email?: string; birthDate?: string };
      error?: string;
      token?: string;
      recoveryKey?: string;
      account?: UserAccount;
      usage?: UsageStats;
      callMeName?: string;
    };
    let data: VerifyCodePayload | null = null;
    if (rawText) {
      try {
        data = JSON.parse(rawText) as VerifyCodePayload;
      } catch {
        data = null;
      }
    }

    if (!data || typeof data !== 'object' || !data.synced) {
      return { ok: false, error: 'Could not reach the server to verify your code. Please try again.' };
    }

    if (res.ok && data.localOnly && data.verifiedAccount) {
      return registerAccount(
        data.verifiedAccount.name || pendingSignup.name,
        data.verifiedAccount.email || pendingSignup.email,
        pendingSignup.password,
        data.verifiedAccount.birthDate || pendingSignup.birthDate
      );
    }

    if (!res.ok || data.error || !data.account) {
      return { ok: false, error: data.error || 'Could not verify that code.' };
    }

    if (data.token) saveAuthToken(data.token);
    if (data.recoveryKey) saveRecoveryKeyForEmail(data.account.email, data.recoveryKey);
    const usage = data.usage ? { ...DEFAULT_USAGE, ...data.usage } : { ...DEFAULT_USAGE, periodStart: Date.now() };
    const callMeName = data.callMeName || '';
    upsertAccountInDb(data.account, {
      passwordHash: simpleHash(pendingSignup.password),
      recoveryKey: data.recoveryKey,
      usage,
      callMeName,
    });
    saveCurrentAccount(data.account);
    saveUsage(usage);
    return { ok: true, account: data.account, usage, callMeName };
  } catch {
    return { ok: false, error: 'Network error while verifying your code. Please try again.' };
  }
}

export async function registerAccountWithSync(
  name: string,
  email: string,
  password: string
): Promise<
  | { ok: true; account: UserAccount; usage: UsageStats; callMeName: string }
  | { ok: false; error: string }
> {
  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanName || !cleanEmail || password.length < 4) {
    return { ok: false, error: 'Enter your name, a valid email, and a password (min 4 characters).' };
  }

  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: cleanName, email: cleanEmail, password }),
    });
    const data = (await res.json()) as {
      synced?: boolean;
      error?: string;
      token?: string;
      recoveryKey?: string;
      account?: UserAccount;
      usage?: UsageStats;
      callMeName?: string;
    };

    if (data.synced) {
      if (!res.ok || data.error || !data.account) {
        return { ok: false, error: data.error || 'Unable to register account.' };
      }
      if (data.token) saveAuthToken(data.token);
      if (data.recoveryKey) saveRecoveryKeyForEmail(data.account.email, data.recoveryKey);
      const usage = data.usage ? { ...DEFAULT_USAGE, ...data.usage } : { ...DEFAULT_USAGE, periodStart: Date.now() };
      const callMeName = data.callMeName || '';
      upsertAccountInDb(data.account, {
        passwordHash: simpleHash(password),
        recoveryKey: data.recoveryKey,
        usage,
        callMeName,
      });
      saveCurrentAccount(data.account);
      saveUsage(usage);
      return { ok: true, account: data.account, usage, callMeName };
    }
  } catch {
    // Fallback to local storage when offline
  }

  return registerAccount(name, email, password);
}

export async function loginAccountWithSync(
  email: string,
  password: string
): Promise<
  | { ok: true; account: UserAccount; usage: UsageStats; callMeName: string }
  | { ok: false; error: string }
> {
  const rawEmail = email.trim().toLowerCase();
  const cleanEmail = rawEmail === 'admin' ? SEEDED_ADMIN_ACCOUNT.email : rawEmail;
  const db = loadAccountsDb();
  const localMatch = db.find((a) => a.email === cleanEmail);
  const pwHash = simpleHash(password);
  const pwTrimmedHash = simpleHash(password.trim());
  const localPasswordValid =
    Boolean(localMatch) &&
    (localMatch!.passwordHash === pwHash || localMatch!.passwordHash === pwTrimmedHash);

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: cleanEmail,
        password,
        localMigration: localPasswordValid && localMatch
          ? {
              name: localMatch.name,
              plan: localMatch.plan,
              billingCycle: localMatch.billingCycle,
              usage: localMatch.usage,
              callMeName: localMatch.callMeName,
            }
          : undefined,
      }),
    });
    const data = (await res.json()) as {
      synced?: boolean;
      error?: string;
      token?: string;
      recoveryKey?: string;
      account?: UserAccount;
      usage?: UsageStats;
      callMeName?: string;
    };

    if (data.synced) {
      if (!res.ok || data.error || !data.account) {
        return { ok: false, error: data.error || 'Incorrect email or password.' };
      }
      if (data.token) saveAuthToken(data.token);
      if (data.recoveryKey) saveRecoveryKeyForEmail(data.account.email, data.recoveryKey);
      const serverUsage = data.usage ? { ...DEFAULT_USAGE, ...data.usage } : { ...DEFAULT_USAGE, periodStart: Date.now() };
      const callMeName = data.callMeName || '';
      upsertAccountInDb(data.account, {
        passwordHash: simpleHash(password),
        recoveryKey: data.recoveryKey,
        usage: serverUsage,
        callMeName,
      });
      saveCurrentAccount(data.account);
      saveUsage(serverUsage);
      return { ok: true, account: data.account, usage: serverUsage, callMeName };
    }
  } catch {
    // Fallback to local login
  }

  return loginAccount(email, password);
}

export async function fetchSyncedAccount(): Promise<AuthSyncResult | null> {
  const token = loadAuthToken();
  if (!token) return null;
  try {
    const res = await fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      if (res.status === 401 || res.status === 404) saveAuthToken(null);
      return null;
    }
    const data = (await res.json()) as {
      synced?: boolean;
      recoveryKey?: string;
      account?: UserAccount;
      usage?: UsageStats;
      callMeName?: string;
    };
    if (!data.synced || !data.account) return null;
    if (data.recoveryKey) saveRecoveryKeyForEmail(data.account.email, data.recoveryKey);
    const usage = data.usage ? { ...DEFAULT_USAGE, ...data.usage } : { ...DEFAULT_USAGE, periodStart: Date.now() };
    const callMeName = data.callMeName || '';
    upsertAccountInDb(data.account, { recoveryKey: data.recoveryKey, usage, callMeName });
    saveCurrentAccount(data.account);
    saveUsage(usage);
    return {
      synced: true,
      account: data.account,
      usage,
      callMeName,
    };
  } catch {
    return null;
  }
}

export async function changePasswordWithSync(
  email: string,
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanEmail = email.trim().toLowerCase() === 'admin' ? OWNER_EMAIL : email.trim().toLowerCase();
  if (newPassword.length < 4) {
    return { ok: false, error: 'New password must be at least 4 characters.' };
  }

  const token = loadAuthToken();
  if (token) {
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await res.json()) as { synced?: boolean; ok?: boolean; recoveryKey?: string; error?: string };
      if (data.synced) {
        if (!res.ok || data.error) {
          return { ok: false, error: data.error || 'Could not update password.' };
        }
        const db = loadAccountsDb();
        const idx = db.findIndex((a) => a.email === cleanEmail);
        if (idx >= 0) {
          db[idx] = {
            ...db[idx],
            passwordHash: simpleHash(newPassword),
            recoveryKey: data.recoveryKey || db[idx].recoveryKey,
            updatedAt: Date.now(),
          };
          saveAccountsDb(db);
        }
        if (data.recoveryKey) saveRecoveryKeyForEmail(cleanEmail, data.recoveryKey);
        return { ok: true };
      }
    } catch {
      // Fallback to local
    }
  }

  const db = loadAccountsDb();
  const idx = db.findIndex((a) => a.email === cleanEmail);
  if (idx < 0) return { ok: false, error: 'Account not found.' };
  const pwHash = simpleHash(currentPassword);
  const pwTrimHash = simpleHash(currentPassword.trim());
  if (db[idx].passwordHash !== pwHash && db[idx].passwordHash !== pwTrimHash) {
    return { ok: false, error: 'Current password is incorrect.' };
  }
  const recoveryKey = db[idx].recoveryKey || loadRecoveryKeyForEmail(cleanEmail) || generateLocalRecoveryKey();
  db[idx] = {
    ...db[idx],
    passwordHash: simpleHash(newPassword),
    recoveryKey,
    updatedAt: Date.now(),
  };
  saveAccountsDb(db);
  saveRecoveryKeyForEmail(cleanEmail, recoveryKey);
  return { ok: true };
}

export async function resetPasswordWithSync(
  email: string,
  newPassword: string,
  proof?: { currentPassword?: string; recoveryKey?: string }
): Promise<
  | { ok: true; account: UserAccount; usage: UsageStats; callMeName: string }
  | { ok: false; error: string }
> {
  const rawEmail = email.trim().toLowerCase();
  const cleanEmail = rawEmail === 'admin' ? OWNER_EMAIL : rawEmail;
  if (!cleanEmail) {
    return { ok: false, error: 'Enter your email or username.' };
  }
  if (newPassword.length < 4) {
    return { ok: false, error: 'New password must be at least 4 characters.' };
  }

  const deviceRecoveryKey = loadRecoveryKeyForEmail(cleanEmail);
  const suppliedRecoveryKey = proof?.recoveryKey?.trim() || deviceRecoveryKey || undefined;
  const suppliedCurrentPassword = proof?.currentPassword || undefined;

  const db = loadAccountsDb();
  const localMatch = db.find((a) => a.email === cleanEmail);

  try {
    const res = await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: cleanEmail,
        newPassword,
        currentPassword: suppliedCurrentPassword,
        recoveryKey: suppliedRecoveryKey,
      }),
    });
    const data = (await res.json()) as {
      synced?: boolean;
      error?: string;
      token?: string;
      recoveryKey?: string;
      account?: UserAccount;
      usage?: UsageStats;
      callMeName?: string;
    };

    if (data.synced) {
      if (res.status === 404 && localMatch) {
        // Fall through to local DB reset if this account only existed locally
      } else if (!res.ok || data.error || !data.account) {
        return { ok: false, error: data.error || 'Could not reset password.' };
      } else {
        if (data.token) saveAuthToken(data.token);
        if (data.recoveryKey) saveRecoveryKeyForEmail(data.account.email, data.recoveryKey);
        const usage = data.usage ? { ...DEFAULT_USAGE, ...data.usage } : { ...DEFAULT_USAGE, periodStart: Date.now() };
        const callMeName = data.callMeName || '';
        upsertAccountInDb(data.account, {
          passwordHash: simpleHash(newPassword),
          recoveryKey: data.recoveryKey,
          usage,
          callMeName,
        });
        saveCurrentAccount(data.account);
        saveUsage(usage);
        return { ok: true, account: data.account, usage, callMeName };
      }
    }
  } catch {
    // Fallback to local DB
  }

  if (!localMatch) {
    return { ok: false, error: 'No account found for that email on this server.' };
  }
  const hasValidCurrent =
    Boolean(suppliedCurrentPassword) &&
    (localMatch.passwordHash === simpleHash(suppliedCurrentPassword!) ||
      localMatch.passwordHash === simpleHash(suppliedCurrentPassword!.trim()));
  const hasValidRecovery =
    Boolean(suppliedRecoveryKey) &&
    (localMatch.recoveryKey === suppliedRecoveryKey || deviceRecoveryKey === suppliedRecoveryKey);
  const isLocalLegacyOwner = !localMatch.recoveryKey && localMatch.email !== OWNER_EMAIL;

  if (!hasValidCurrent && !hasValidRecovery && !isLocalLegacyOwner) {
    return { ok: false, error: 'Enter your current password or your account recovery key to reset.' };
  }

  const nextRecovery = localMatch.recoveryKey || generateLocalRecoveryKey();
  const idx = db.findIndex((a) => a.email === cleanEmail);
  db[idx] = {
    ...localMatch,
    passwordHash: simpleHash(newPassword),
    recoveryKey: nextRecovery,
    updatedAt: Date.now(),
  };
  saveAccountsDb(db);
  saveRecoveryKeyForEmail(cleanEmail, nextRecovery);
  const { passwordHash: _omit, recoveryKey: _rec, usage, callMeName, updatedAt: _u, ...account } = db[idx];
  const restoredUsage = usage ? { ...DEFAULT_USAGE, ...usage } : { ...DEFAULT_USAGE, periodStart: Date.now() };
  saveCurrentAccount(account);
  saveUsage(restoredUsage);
  return { ok: true, account, usage: restoredUsage, callMeName: callMeName || '' };
}

export async function requestPasswordResetEmail(email: string): Promise<{
  ok: boolean;
  sent: boolean;
  message?: string;
  error?: string;
  emailNotConfigured?: boolean;
}> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) {
    return { ok: false, sent: false, error: 'Enter your email address.' };
  }
  const targetEmail = cleanEmail === 'admin' ? OWNER_EMAIL : cleanEmail;
  const currentAcc = loadCurrentAccount();
  const db = loadAccountsDb();
  const localMatch =
    (currentAcc && currentAcc.email.toLowerCase() === targetEmail ? currentAcc : null) ||
    db.find((a) => a.email.toLowerCase() === targetEmail);
  const accountName = localMatch?.name?.trim() || undefined;

  try {
    const res = await fetch('/api/auth/request-password-reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail, name: accountName }),
    });
    const rawText = await res.text();
    type RequestResetPayload = {
      synced?: boolean;
      sent?: boolean;
      message?: string;
      error?: string;
      emailNotConfigured?: boolean;
    };
    let data: RequestResetPayload | null = null;
    if (rawText) {
      try {
        data = JSON.parse(rawText) as RequestResetPayload;
      } catch {
        data = null;
      }
    }

    if (!data || typeof data !== 'object') {
      return {
        ok: false,
        sent: false,
        error:
          'Could not send the reset link because this site needs its latest server or Cloudflare build deployed.',
      };
    }

    if (!data.synced) {
      return {
        ok: false,
        sent: false,
        emailNotConfigured: true,
        error: 'Cloud account sync is not connected on this server yet.',
      };
    }
    if (!data.sent) {
      return {
        ok: false,
        sent: false,
        emailNotConfigured: Boolean(data.emailNotConfigured),
        error: data.error || 'Could not send reset email.',
      };
    }
    return {
      ok: true,
      sent: true,
      message: data.message || 'If an account exists for that email, we sent a password reset link.',
    };
  } catch {
    return {
      ok: false,
      sent: false,
      error: 'Could not reach the server to send the reset link. Check your connection and try again.',
    };
  }
}

export async function verifyPasswordResetTokenWithSync(token: string): Promise<{
  valid: boolean;
  maskedEmail?: string;
  error?: string;
}> {
  const clean = token.trim();
  if (!clean) {
    return { valid: false, error: 'Missing password reset token.' };
  }
  try {
    const res = await fetch(`/api/auth/verify-reset-token?token=${encodeURIComponent(clean)}`);
    const data = (await res.json()) as {
      synced?: boolean;
      valid?: boolean;
      maskedEmail?: string;
      error?: string;
    };
    if (!data.synced) {
      return { valid: false, error: 'Password reset link verification is unavailable offline.' };
    }
    if (!res.ok || !data.valid) {
      return { valid: false, error: data.error || 'This reset link is invalid or has expired.' };
    }
    return { valid: true, maskedEmail: data.maskedEmail };
  } catch {
    return { valid: false, error: 'Could not verify reset link. Check your connection and try again.' };
  }
}

export async function confirmPasswordResetWithSync(
  token: string,
  newPassword: string
): Promise<
  | { ok: true; account: UserAccount; usage: UsageStats; callMeName: string }
  | { ok: false; error: string }
> {
  if (newPassword.length < 4) {
    return { ok: false, error: 'New password must be at least 4 characters.' };
  }
  try {
    const res = await fetch('/api/auth/confirm-password-reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: token.trim(), newPassword }),
    });
    const data = (await res.json()) as {
      synced?: boolean;
      localOnly?: boolean;
      resetEmail?: string;
      error?: string;
      token?: string;
      recoveryKey?: string;
      account?: UserAccount;
      usage?: UsageStats;
      callMeName?: string;
    };
    if (!data.synced) {
      return { ok: false, error: 'Cannot reach the server to complete password reset.' };
    }
    if (res.ok && data.localOnly && data.resetEmail) {
      const cleanEmail = data.resetEmail.trim().toLowerCase();
      const db = loadAccountsDb();
      const idx = db.findIndex((a) => a.email === cleanEmail);
      if (idx < 0) {
        return {
          ok: false,
          error:
            'No local account found on this device for that email. Sign up first or bind EASYAI_KV in Cloudflare for synced accounts.',
        };
      }
      const nextRecovery = db[idx].recoveryKey || generateLocalRecoveryKey();
      db[idx] = {
        ...db[idx],
        passwordHash: simpleHash(newPassword),
        recoveryKey: nextRecovery,
        updatedAt: Date.now(),
      };
      saveAccountsDb(db);
      saveRecoveryKeyForEmail(cleanEmail, nextRecovery);
      const { passwordHash: _omit, recoveryKey: _rec, usage: rawUsage, callMeName, updatedAt: _u, ...account } =
        db[idx];
      const restoredUsage = rawUsage
        ? { ...DEFAULT_USAGE, ...rawUsage }
        : { ...DEFAULT_USAGE, periodStart: Date.now() };
      saveCurrentAccount(account);
      saveUsage(restoredUsage);
      return { ok: true, account, usage: restoredUsage, callMeName: callMeName || '' };
    }
    if (!res.ok || data.error || !data.account) {
      return { ok: false, error: data.error || 'This reset link is invalid or has expired.' };
    }
    if (data.token) saveAuthToken(data.token);
    if (data.recoveryKey) saveRecoveryKeyForEmail(data.account.email, data.recoveryKey);
    const usage = data.usage ? { ...DEFAULT_USAGE, ...data.usage } : { ...DEFAULT_USAGE, periodStart: Date.now() };
    const callMeName = data.callMeName || '';
    upsertAccountInDb(data.account, {
      passwordHash: simpleHash(newPassword),
      recoveryKey: data.recoveryKey,
      usage,
      callMeName,
    });
    saveCurrentAccount(data.account);
    saveUsage(usage);
    return { ok: true, account: data.account, usage, callMeName };
  } catch {
    return { ok: false, error: 'Network error while updating your password.' };
  }
}

export async function rotateRecoveryKeyWithSync(email: string): Promise<string | null> {
  const cleanEmail = email.trim().toLowerCase() === 'admin' ? OWNER_EMAIL : email.trim().toLowerCase();
  const token = loadAuthToken();
  if (token) {
    try {
      const res = await fetch('/api/auth/recovery-key/rotate', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as { synced?: boolean; recoveryKey?: string };
      if (data.synced && res.ok && data.recoveryKey) {
        saveRecoveryKeyForEmail(cleanEmail, data.recoveryKey);
        return data.recoveryKey;
      }
    } catch {
      // Fallback
    }
  }
  const nextKey = generateLocalRecoveryKey();
  const db = loadAccountsDb();
  const idx = db.findIndex((a) => a.email === cleanEmail);
  if (idx >= 0) {
    db[idx] = { ...db[idx], recoveryKey: nextKey, updatedAt: Date.now() };
    saveAccountsDb(db);
  }
  saveRecoveryKeyForEmail(cleanEmail, nextKey);
  return nextKey;
}

export async function pushAccountSync(patch: {
  name?: string;
  callMeName?: string;
  avatarUrl?: string;
  plan?: SubscriptionPlanId;
  billingCycle?: 'monthly' | 'annual';
  usage?: UsageStats;
  usageDelta?: TokenUsage;
  resetUsage?: boolean;
}): Promise<AuthSyncResult | null> {
  const token = loadAuthToken();
  if (!token) return null;
  try {
    const res = await fetch('/api/auth/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(patch),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      synced?: boolean;
      account?: UserAccount;
      usage?: UsageStats;
      callMeName?: string;
    };
    if (!data.synced || !data.account) return null;
    const usage = data.usage ? { ...DEFAULT_USAGE, ...data.usage } : { ...DEFAULT_USAGE, periodStart: Date.now() };
    const callMeName = data.callMeName || '';
    upsertAccountInDb(data.account, { usage, callMeName });
    saveCurrentAccount(data.account);
    saveUsage(usage);
    return {
      synced: true,
      account: data.account,
      usage,
      callMeName,
    };
  } catch {
    return null;
  }
}

function sanitizeAvatarForSync(raw?: string): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed) && trimmed.length <= 195_000) {
    return trimmed;
  }
  return undefined;
}

export async function syncLocalAccountIfUnlinked(
  account: UserAccount,
  usage: UsageStats,
  callMeName = ''
): Promise<AuthSyncResult | null> {
  if (!account || isOwnerAccount(account) || loadAuthToken()) return null;
  const cleanEmail = account.email.trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return null;

  let recoveryKey = loadRecoveryKeyForEmail(cleanEmail);
  if (!recoveryKey || recoveryKey.length < 12) {
    recoveryKey = generateLocalRecoveryKey();
    saveRecoveryKeyForEmail(cleanEmail, recoveryKey);
  }

  try {
    const res = await fetch('/api/auth/claim-local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: account.name,
        email: cleanEmail,
        recoveryKey,
        callMeName,
        avatarUrl: sanitizeAvatarForSync(account.avatarUrl),
        usage,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      synced?: boolean;
      alreadyExists?: boolean;
      token?: string;
      recoveryKey?: string;
      account?: UserAccount;
      usage?: UsageStats;
      callMeName?: string;
    };
    if (!data.synced || data.alreadyExists || !data.token || !data.account) {
      return null;
    }
    saveAuthToken(data.token);
    if (data.recoveryKey) saveRecoveryKeyForEmail(data.account.email, data.recoveryKey);
    const syncedUsage = data.usage
      ? { ...DEFAULT_USAGE, ...data.usage }
      : { ...DEFAULT_USAGE, periodStart: Date.now() };
    const nextCallMeName = data.callMeName || callMeName || '';
    upsertAccountInDb(data.account, {
      recoveryKey: data.recoveryKey || recoveryKey,
      usage: syncedUsage,
      callMeName: nextCallMeName,
    });
    saveCurrentAccount(data.account);
    saveUsage(syncedUsage);
    return {
      synced: true,
      account: data.account,
      usage: syncedUsage,
      callMeName: nextCallMeName,
    };
  } catch {
    return null;
  }
}

export async function syncSavedLocalAccountsToCloud(
  options?: { excludeEmail?: string; onlyEmails?: Set<string> }
): Promise<AdminManagedUser[]> {
  const exclude = options?.excludeEmail?.trim().toLowerCase() || '';
  const db = loadAccountsDb();
  const candidates = db.filter((entry) => {
    const cleanEmail = entry.email.trim().toLowerCase();
    if (!cleanEmail || cleanEmail === OWNER_EMAIL || cleanEmail === exclude) return false;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return false;
    if (options?.onlyEmails && !options.onlyEmails.has(cleanEmail)) return false;
    return true;
  });
  if (candidates.length === 0) return [];

  const newlySynced: AdminManagedUser[] = [];
  for (const entry of candidates) {
    const cleanEmail = entry.email.trim().toLowerCase();
    let recoveryKey = entry.recoveryKey || loadRecoveryKeyForEmail(cleanEmail);
    if (!recoveryKey || recoveryKey.length < 12) {
      recoveryKey = generateLocalRecoveryKey();
      saveRecoveryKeyForEmail(cleanEmail, recoveryKey);
    }
    try {
      const res = await fetch('/api/auth/claim-local', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: entry.name,
          email: cleanEmail,
          recoveryKey,
          callMeName: entry.callMeName || '',
          avatarUrl: sanitizeAvatarForSync(entry.avatarUrl),
          usage: entry.usage,
        }),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as {
        synced?: boolean;
        alreadyExists?: boolean;
        recoveryKey?: string;
        account?: UserAccount;
        usage?: UsageStats;
        callMeName?: string;
      };
      if (!data.synced) return newlySynced;
      if (data.alreadyExists || !data.account) continue;
      const syncedUsage = data.usage ? { ...DEFAULT_USAGE, ...data.usage } : { ...DEFAULT_USAGE, periodStart: Date.now() };
      const nextCallMeName = data.callMeName || entry.callMeName || '';
      upsertAccountInDb(data.account, {
        recoveryKey: data.recoveryKey || recoveryKey,
        usage: syncedUsage,
        callMeName: nextCallMeName,
      });
      newlySynced.push({
        account: data.account,
        usage: syncedUsage,
        callMeName: nextCallMeName,
        updatedAt: Date.now(),
      });
    } catch {
      return newlySynced;
    }
  }
  return newlySynced;
}

function toManagedUser(entry: StoredCredentialAccount): AdminManagedUser {
  const { passwordHash: _omit, recoveryKey: _rec, usage, callMeName, updatedAt, ...account } = entry;
  return {
    account,
    usage: usage ? { ...DEFAULT_USAGE, ...usage } : { ...DEFAULT_USAGE },
    callMeName: callMeName || '',
    updatedAt,
  };
}

function sortAdminUsers(list: AdminManagedUser[]): AdminManagedUser[] {
  return [...list].sort((a, b) => {
    if (a.account.email === OWNER_EMAIL) return -1;
    if (b.account.email === OWNER_EMAIL) return 1;
    return (b.account.createdAt || 0) - (a.account.createdAt || 0);
  });
}

async function probeServerSyncStatus(): Promise<{
  reachable: boolean;
  sync: boolean;
  kvBound: boolean;
}> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return { reachable: false, sync: false, kvBound: false };
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      sync?: boolean;
      kvBound?: boolean;
    } | null;
    if (!data || !data.ok) return { reachable: false, sync: false, kvBound: false };
    const sync = Boolean(data.sync);
    const kvBound = data.kvBound !== undefined ? Boolean(data.kvBound) : sync;
    return { reachable: true, sync, kvBound };
  } catch {
    return { reachable: false, sync: false, kvBound: false };
  }
}

export async function fetchAdminUsers(): Promise<{
  synced: boolean;
  users: AdminManagedUser[];
  error?: string;
  needsAdminReauth?: boolean;
  kvNotBound?: boolean;
}> {
  const token = loadAuthToken();
  let authFailed = false;
  let serverError: string | undefined;

  if (token) {
    try {
      const res = await fetch('/api/admin/users', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as {
        synced?: boolean;
        users?: AdminManagedUser[];
        error?: string;
      };
      if (data.synced) {
        if (res.ok) {
          const remoteUsers = Array.isArray(data.users) ? data.users : [];
          const remoteEmails = new Set<string>();
          for (const entry of remoteUsers) {
            if (entry?.account?.email) {
              remoteEmails.add(entry.account.email.toLowerCase());
              upsertAccountInDb(entry.account, {
                usage: entry.usage,
                callMeName: entry.callMeName,
              });
            }
          }
          const missingLocalEntries = loadAccountsDb().filter(
            (entry) => !remoteEmails.has(entry.email.toLowerCase())
          );
          let uploadedMap = new Map<string, AdminManagedUser>();
          if (missingLocalEntries.length > 0) {
            const uploaded = await syncSavedLocalAccountsToCloud({
              onlyEmails: new Set(missingLocalEntries.map((e) => e.email.toLowerCase())),
            });
            uploadedMap = new Map(uploaded.map((u) => [u.account.email.toLowerCase(), u]));
          }
          const extraLocalUsers = missingLocalEntries.map((entry) => {
            const clean = entry.email.toLowerCase();
            return uploadedMap.get(clean) || { ...toManagedUser(entry), isLocalOnly: true };
          });
          return {
            synced: true,
            users: sortAdminUsers([...remoteUsers, ...extraLocalUsers]),
          };
        }
        if (res.status === 401 || res.status === 403) {
          if (res.status === 401) saveAuthToken(null);
          authFailed = true;
          serverError = data.error;
        }
      }
    } catch {
      // Fallback to health check & cached accounts when offline
    }
  }

  const localUsers = sortAdminUsers(loadAccountsDb().map(toManagedUser));
  const current = loadCurrentAccount();
  if (!isOwnerAccount(current)) {
    return {
      synced: authFailed,
      users: [],
      error: serverError || 'Owner account access only.',
    };
  }

  const health = await probeServerSyncStatus();
  if (health.reachable) {
    if (!health.sync || !health.kvBound) {
      return { synced: false, kvNotBound: true, users: localUsers };
    }
    return { synced: false, needsAdminReauth: true, users: localUsers };
  }

  return { synced: false, users: localUsers };
}

export async function updateAdminUser(payload: {
  email: string;
  role?: UserRole;
  plan?: SubscriptionPlanId;
  billingCycle?: 'monthly' | 'annual';
  customTokenLimit?: number | null;
  totalTokens?: number;
  newPassword?: string;
}): Promise<{
  ok: boolean;
  synced: boolean;
  user?: AdminManagedUser;
  error?: string;
}> {
  const cleanEmail = payload.email.trim().toLowerCase();
  const token = loadAuthToken();

  if (token) {
    try {
      const res = await fetch('/api/admin/users/update', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ...payload, email: cleanEmail }),
      });
      const data = (await res.json()) as {
        synced?: boolean;
        user?: AdminManagedUser;
        error?: string;
      };
      if (data.synced) {
        if (res.ok && data.user) {
          upsertAccountInDb(data.user.account, {
            passwordHash:
              payload.newPassword && payload.newPassword.length >= 4
                ? simpleHash(payload.newPassword)
                : undefined,
            usage: data.user.usage,
            callMeName: data.user.callMeName,
          });
          const current = loadCurrentAccount();
          if (current && current.email === data.user.account.email) {
            saveCurrentAccount(data.user.account);
            saveUsage(data.user.usage);
          }
          return { ok: true, synced: true, user: data.user };
        }
        if (res.status !== 404 && res.status !== 401 && res.status !== 403) {
          return { ok: false, synced: true, error: data.error || 'Failed to update user.' };
        }
      }
    } catch {
      // Fallback to local DB when offline
    }
  }

  const db = loadAccountsDb();
  const idx = db.findIndex((a) => a.email === cleanEmail);
  if (idx < 0) {
    return { ok: false, synced: false, error: 'Account not found.' };
  }
  const existing = db[idx];
  const nextRole: UserRole =
    cleanEmail === OWNER_EMAIL ? 'admin' : payload.role || existing.role || 'user';
  const nextPlan: SubscriptionPlanId = payload.plan || existing.plan;
  const nextBilling: 'monthly' | 'annual' = payload.billingCycle || existing.billingCycle;
  const nextLimit =
    payload.customTokenLimit === undefined
      ? existing.customTokenLimit ?? null
      : payload.customTokenLimit === null
        ? null
        : Math.max(0, Math.floor(payload.customTokenLimit));

  const currentUsage = existing.usage ? { ...DEFAULT_USAGE, ...existing.usage } : { ...DEFAULT_USAGE };
  const nextUsage: UsageStats =
    typeof payload.totalTokens === 'number' && Number.isFinite(payload.totalTokens)
      ? {
          ...currentUsage,
          totalInputTokens: Math.max(0, Math.floor(payload.totalTokens)),
          totalOutputTokens: 0,
          totalTokens: Math.max(0, Math.floor(payload.totalTokens)),
        }
      : currentUsage;

  const nextPasswordHash =
    payload.newPassword && payload.newPassword.length >= 4
      ? simpleHash(payload.newPassword)
      : existing.passwordHash;

  const updatedEntry: StoredCredentialAccount = {
    ...existing,
    role: nextRole,
    plan: nextPlan,
    billingCycle: nextBilling,
    customTokenLimit: nextLimit,
    passwordHash: nextPasswordHash,
    usage: nextUsage,
    updatedAt: Date.now(),
  };
  db[idx] = updatedEntry;
  saveAccountsDb(db);

  const managed = toManagedUser(updatedEntry);
  const current = loadCurrentAccount();
  if (current && current.email === cleanEmail) {
    saveCurrentAccount(managed.account);
    saveUsage(managed.usage);
  }
  return { ok: true, synced: false, user: managed };
}

export async function provisionAdminUser(payload: {
  email: string;
  name?: string;
  role?: UserRole;
  plan?: SubscriptionPlanId;
  billingCycle?: 'monthly' | 'annual';
  customTokenLimit?: number | null;
  newPassword?: string;
}): Promise<{
  ok: boolean;
  synced: boolean;
  created?: boolean;
  user?: AdminManagedUser;
  error?: string;
}> {
  const rawEmail = payload.email.trim().toLowerCase();
  const cleanEmail = rawEmail === 'admin' ? OWNER_EMAIL : rawEmail;
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, synced: false, error: 'Enter a valid customer email address.' };
  }

  const token = loadAuthToken();
  if (token) {
    try {
      const res = await fetch('/api/admin/users/provision', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ...payload, email: cleanEmail }),
      });
      const data = (await res.json()) as {
        synced?: boolean;
        created?: boolean;
        user?: AdminManagedUser;
        error?: string;
      };
      if (data.synced) {
        if (res.ok && data.user) {
          upsertAccountInDb(data.user.account, {
            passwordHash:
              payload.newPassword && payload.newPassword.length >= 4
                ? simpleHash(payload.newPassword)
                : undefined,
            usage: data.user.usage,
            callMeName: data.user.callMeName,
          });
          return {
            ok: true,
            synced: true,
            created: Boolean(data.created),
            user: data.user,
          };
        }
        if (res.status !== 401 && res.status !== 403 && res.status !== 404) {
          return { ok: false, synced: true, error: data.error || 'Could not save customer account.' };
        }
      }
    } catch {
      // Fallback to local DB when offline
    }
  }

  const db = loadAccountsDb();
  const idx = db.findIndex((a) => a.email === cleanEmail);
  const existing = idx >= 0 ? db[idx] : null;
  const now = Date.now();
  const nextRole: UserRole =
    cleanEmail === OWNER_EMAIL ? 'admin' : payload.role || existing?.role || 'user';
  const nextPlan: SubscriptionPlanId = payload.plan || existing?.plan || 'pro';
  const nextBilling: 'monthly' | 'annual' = payload.billingCycle || existing?.billingCycle || 'monthly';
  const nextLimit =
    payload.customTokenLimit === undefined
      ? existing?.customTokenLimit ?? null
      : payload.customTokenLimit === null
        ? null
        : Math.max(0, Math.floor(payload.customTokenLimit));

  const nextEntry: StoredCredentialAccount = existing
    ? {
        ...existing,
        name: payload.name?.trim() || existing.name,
        role: nextRole,
        plan: nextPlan,
        billingCycle: nextBilling,
        customTokenLimit: nextLimit,
        passwordHash:
          payload.newPassword && payload.newPassword.length >= 4
            ? simpleHash(payload.newPassword)
            : existing.passwordHash,
        updatedAt: now,
      }
    : {
        id: `usr_${now}`,
        name: payload.name?.trim() || cleanEmail.split('@')[0] || 'User',
        email: cleanEmail,
        role: nextRole,
        plan: nextPlan,
        billingCycle: nextBilling,
        customTokenLimit: nextLimit,
        preProvisioned: !(payload.newPassword && payload.newPassword.length >= 4),
        createdAt: now,
        updatedAt: now,
        passwordHash:
          payload.newPassword && payload.newPassword.length >= 4
            ? simpleHash(payload.newPassword)
            : '',
        recoveryKey: generateLocalRecoveryKey(),
        usage: { ...DEFAULT_USAGE, periodStart: now },
        callMeName: '',
      };

  if (idx >= 0) {
    db[idx] = nextEntry;
  } else {
    db.push(nextEntry);
  }
  saveAccountsDb(db);
  return {
    ok: true,
    synced: false,
    created: !existing,
    user: { ...toManagedUser(nextEntry), isLocalOnly: true },
  };
}

export function exportConversationToMarkdown(conv: Conversation): string {
  const lines: string[] = [`# ${conv.title}`, ''];
  for (const msg of conv.messages) {
    lines.push(msg.role === 'user' ? '## You' : '## EasyAI');
    if (msg.thinking) {
      lines.push('<details>', '<summary>Thinking process</summary>', '', msg.thinking, '', '</details>', '');
    }
    lines.push(msg.content, '');
  }
  return lines.join('\n');
}
