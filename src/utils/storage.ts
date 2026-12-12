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
};

function loadAccountsDb(): StoredCredentialAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_DB_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    const list: StoredCredentialAccount[] = Array.isArray(parsed) ? parsed : [];
    const filtered = list.filter((a) => a.email !== SEEDED_ADMIN_ACCOUNT.email);
    const normalized = [SEEDED_ADMIN_ACCOUNT, ...filtered];
    if (list.length !== normalized.length || !list.some((a) => a.email === SEEDED_ADMIN_ACCOUNT.email && a.passwordHash === SEEDED_ADMIN_ACCOUNT.passwordHash)) {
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

export function registerAccount(name: string, email: string, password: string): {
  ok: true;
  account: UserAccount;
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
  if (db.some((a) => a.email === cleanEmail)) {
    return { ok: false, error: 'An account with this email already exists. Please log in.' };
  }
  const account: UserAccount = {
    id: `usr_${Date.now()}`,
    name: cleanName,
    email: cleanEmail,
    role: 'user',
    plan: 'free',
    billingCycle: 'monthly',
    createdAt: Date.now(),
  };
  db.push({ ...account, passwordHash: simpleHash(password) });
  saveAccountsDb(db);
  saveCurrentAccount(account);
  return { ok: true, account };
}

export function loginAccount(email: string, password: string): {
  ok: true;
  account: UserAccount;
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
  const { passwordHash: _omit, ...account } = found;
  saveCurrentAccount(account);
  return { ok: true, account };
}

export function resetUsageStorage(): UsageStats {
  const fresh: UsageStats = { ...DEFAULT_USAGE, periodStart: Date.now() };
  saveUsage(fresh);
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
    db[idx] = { ...db[idx], plan, billingCycle };
    saveAccountsDb(db);
  }
  return updated;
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
