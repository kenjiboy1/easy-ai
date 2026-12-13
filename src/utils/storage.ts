import {
  Conversation,
  Project,
  SubscriptionPlanId,
  UsageStats,
  UserAccount,
  UserPreferences,
} from '../types/chat';

const CONVERSATIONS_KEY = 'easyai_conversations_v1';
const PROJECTS_KEY = 'easyai_projects_v1';
const PREFS_KEY = 'easyai_preferences_v1';
const ACCOUNT_KEY = 'easyai_account_v1';
const ACCOUNTS_DB_KEY = 'easyai_accounts_db_v1';
const AUTH_TOKEN_KEY = 'easyai_auth_token_v1';
const USAGE_KEY = 'easyai_usage_v1';

export const DISCORD_SERVER_URL = 'https://discord.gg/easyai';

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
  usage?: UsageStats;
  callMeName?: string;
  updatedAt?: number;
}

export function loadAuthToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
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
  email: 'admin@easyai.app',
  role: 'admin',
  plan: 'max',
  billingCycle: 'monthly',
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
          plan: 'max',
          passwordHash: SEEDED_ADMIN_ACCOUNT.passwordHash,
          name: existingAdmin.name || SEEDED_ADMIN_ACCOUNT.name,
        }
      : SEEDED_ADMIN_ACCOUNT;
    const filtered = list.filter((a) => a.email !== SEEDED_ADMIN_ACCOUNT.email);
    const normalized = [mergedAdmin, ...filtered];
    if (!existingAdmin || existingAdmin.passwordHash !== SEEDED_ADMIN_ACCOUNT.passwordHash) {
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

function upsertAccountInDb(
  account: UserAccount,
  extra?: { passwordHash?: string; usage?: UsageStats; callMeName?: string }
): void {
  const db = loadAccountsDb();
  const idx = db.findIndex((a) => a.email === account.email);
  const existing = idx >= 0 ? db[idx] : undefined;
  const merged: StoredCredentialAccount = {
    ...(existing || {}),
    ...account,
    passwordHash: extra?.passwordHash || existing?.passwordHash || '',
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
  patch: { name?: string; callMeName?: string }
): UserAccount {
  const nextAccount: UserAccount = {
    ...account,
    name: patch.name !== undefined ? patch.name : account.name,
  };
  saveCurrentAccount(nextAccount);
  upsertAccountInDb(nextAccount, { callMeName: patch.callMeName });
  return nextAccount;
}

export function registerAccount(name: string, email: string, password: string): {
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
  if (!cleanName || !cleanEmail || password.length < 4) {
    return { ok: false, error: 'Enter your name, a valid email, and a password (min 4 characters).' };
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
    createdAt: Date.now(),
  };
  db.push({
    ...account,
    passwordHash: simpleHash(password),
    usage: initialUsage,
    callMeName: '',
    updatedAt: Date.now(),
  });
  saveAccountsDb(db);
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
  const { passwordHash: _omit, usage, callMeName, updatedAt: _u, ...account } = found;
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
      account?: UserAccount;
      usage?: UsageStats;
      callMeName?: string;
    };

    if (data.synced) {
      if (!res.ok || data.error || !data.account) {
        return { ok: false, error: data.error || 'Unable to register account.' };
      }
      if (data.token) saveAuthToken(data.token);
      const usage = data.usage ? { ...DEFAULT_USAGE, ...data.usage } : { ...DEFAULT_USAGE, periodStart: Date.now() };
      const callMeName = data.callMeName || '';
      upsertAccountInDb(data.account, {
        passwordHash: simpleHash(password),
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
      account?: UserAccount;
      usage?: UsageStats;
      callMeName?: string;
    };

    if (data.synced) {
      if (!res.ok || data.error || !data.account) {
        return { ok: false, error: data.error || 'Incorrect email or password.' };
      }
      if (data.token) saveAuthToken(data.token);
      const serverUsage = data.usage ? { ...DEFAULT_USAGE, ...data.usage } : { ...DEFAULT_USAGE, periodStart: Date.now() };
      const callMeName = data.callMeName || '';
      upsertAccountInDb(data.account, {
        passwordHash: simpleHash(password),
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

export async function pushAccountSync(patch: {
  name?: string;
  callMeName?: string;
  plan?: SubscriptionPlanId;
  billingCycle?: 'monthly' | 'annual';
  usage?: UsageStats;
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
