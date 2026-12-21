export type ModelPresetId = 'balanced' | 'deep' | 'max' | 'swift';
export type WritingStyleId = 'normal' | 'concise' | 'explanatory' | 'formal';
export type SubscriptionPlanId = 'free' | 'pro' | 'max';

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface UsageStats {
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  messagesCount: number;
  periodStart: number;
}

export type UserRole = 'user' | 'mod' | 'staff' | 'support' | 'admin' | 'co_founder';

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  role?: UserRole;
  plan: SubscriptionPlanId;
  billingCycle: 'monthly' | 'annual';
  customTokenLimit?: number | null;
  avatarUrl?: string;
  preProvisioned?: boolean;
  birthDate?: string;
  createdAt: number;
}

export interface AdminManagedUser {
  account: UserAccount;
  usage: UsageStats;
  callMeName: string;
  updatedAt?: number;
  isLocalOnly?: boolean;
}

export interface Attachment {
  id: string;
  name: string;
  mimeType: string;
  kind: 'image' | 'pdf' | 'text' | 'zip';
  data: string;
  previewUrl?: string;
  size: number;
  fileCount?: number;
  fileTree?: string[];
}

export interface ZipFileEntry {
  path: string;
  content: string;
}

export interface ZipArchiveItem {
  id: string;
  messageId: string;
  title: string;
  files: ZipFileEntry[];
  isStreaming?: boolean;
}

export type ArtifactType = 'html' | 'react' | 'svg' | 'markdown' | 'code';

export interface ArtifactItem {
  id: string;
  messageId: string;
  title: string;
  type: ArtifactType;
  language: string;
  content: string;
  version: number;
  createdAt: number;
  isStreaming?: boolean;
}

export interface GroundingSource {
  uri: string;
  title: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  thinking?: string;
  attachments?: Attachment[];
  sources?: GroundingSource[];
  usage?: TokenUsage;
  createdAt: number;
  isError?: boolean;
  modelLabel?: string;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  instructions: string;
  knowledgeText: string;
  createdAt: number;
  updatedAt: number;
}

export interface Conversation {
  id: string;
  title: string;
  messages: ChatMessage[];
  projectId?: string;
  preset: ModelPresetId;
  style: WritingStyleId;
  starred?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface PluginConfig {
  webSearch: boolean;
  extendedThinking: boolean;
  artifactsEngine: boolean;
  codeSandbox: boolean;
}

export interface UserPreferences {
  theme: 'light' | 'dark';
  language: 'English' | 'Nederlands' | 'Español' | 'Français' | 'Deutsch';
  userName: string;
  callMeName: string;
  personalizedGreetings: boolean;
  workCategory: string;
  twoFactorEnabled: boolean;
  customInstructions: string;
  defaultPreset: ModelPresetId;
  defaultStyle: WritingStyleId;
  plugins: PluginConfig;
  notifications: {
    responseCompleteSound: boolean;
    usageAlertAt80: boolean;
  };
  privacy: {
    saveHistoryLocally: boolean;
    autoGenerateTitles: boolean;
  };
  wellbeing: {
    sessionReminders: boolean;
    calmPacing: boolean;
  };
  codeSettings: {
    preferredLanguage: string;
    showLineNumbers: boolean;
    tabSize: 2 | 4;
  };
}
