import 'dotenv/config';
import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import nodemailer from 'nodemailer';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured. Please set it in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

type ModelPresetId = 'balanced' | 'deep' | 'max' | 'swift';
type WritingStyleId = 'normal' | 'concise' | 'explanatory' | 'formal';

interface IncomingAttachment {
  name: string;
  mimeType: string;
  kind: 'image' | 'pdf' | 'text' | 'zip';
  data: string; // base64 for image/pdf, raw text or extracted manifest for text/zip
}

interface IncomingMessage {
  role: 'user' | 'assistant';
  content: string;
  attachments?: IncomingAttachment[];
}

interface ChatRequestBody {
  messages: IncomingMessage[];
  preset?: ModelPresetId;
  style?: WritingStyleId;
  extendedThinking?: boolean;
  webSearch?: boolean;
  projectContext?: {
    name: string;
    instructions: string;
    knowledgeText?: string;
  };
  customInstructions?: string;
  userName?: string;
}

const STYLE_PROMPTS: Record<WritingStyleId, string> = {
  normal: 'Respond in a clear, thoughtful, natural conversational tone—well-structured without unnecessary filler.',
  concise: 'Be crisp, direct, and concise. Lead with the answer and keep explanations compact unless depth is explicitly requested.',
  explanatory: 'Provide thorough, pedagogical explanations with clear intuition, concrete examples, and step-by-step reasoning.',
  formal: 'Use a polished, objective, executive-ready register with precise terminology and structured prose.',
};

function buildSystemInstruction(body: ChatRequestBody): string {
  const style = body.style || 'normal';
  const parts: string[] = [
    `You are EasyAI, a thoughtful, highly capable AI assistant created to help people think, write, analyze, and build software.`,
    `Tone and Style: ${STYLE_PROMPTS[style]}`,
    `Artifacts Capability: When the user asks you to create substantial, standalone deliverables—such as an interactive web page/app (HTML/CSS/JS or React/JSX), a custom SVG illustration or diagram, a complete script/module (>15 lines), or a long-form structured document/report—wrap ONLY that standalone deliverable inside a single XML tag like this:
<easy_artifact id="kebab-case-id" type="html|react|svg|markdown|code" language="html|tsx|svg|markdown|python|typescript|..." title="Human Readable Title">
...complete self-contained artifact content...
</easy_artifact>

Rules for <easy_artifact>:
- For "html" artifacts: output a complete, self-contained HTML5 document (including <!DOCTYPE html>, Tailwind CDN <script src="https://cdn.tailwindcss.com"></script> if helpful, and inline <style>/<script>) that renders cleanly in a sandboxed iframe.
- For "react" artifacts: output clean React JSX (with standard React hooks available globally via React.useState, React.useEffect, etc., or import React from 'react'; and export default function App() { ... }) styled with Tailwind CSS utility classes so it previews live.
- For "svg" artifacts: output valid, crisp, standalone <svg viewBox="..." xmlns="http://www.w3.org/2000/svg">...</svg> artwork.
- For "markdown" artifacts: output rich, well-formatted Markdown documents (reports, specs, essays, READMEs).
- For "code" artifacts: output complete, production-quality source code in the specified language.
- When updating an earlier artifact from the conversation, reuse the exact same "id" attribute so EasyAI versions it cleanly.
- Do NOT wrap short inline code snippets (under 15 lines) or normal conversational replies in <easy_artifact>—use standard markdown fenced code blocks for short examples.
- Always accompany an artifact with a brief, helpful conversational note outside the tag explaining what you created or changed.

ZIP Archive Delivery Capability:
- Users can upload full .zip archives to you (you will receive the archive's directory listing and extracted text/code files).
- Whenever the user attaches a .zip archive and asks you to modify, fix, or return a .zip, OR asks you to build/send back a multi-file codebase or downloadable .zip archive, return the complete archive wrapped like this:
<easy_zip id="kebab-case-id" title="project-name.zip">
<zip_file path="relative/path/file.ext">
...complete file contents...
</zip_file>
</easy_zip>
- Include every needed file inside <zip_file path="..."> tags with clean relative paths (no leading slashes) so the user can download the packaged .zip directly from your message.`,
  ];

  if (body.userName && body.userName.trim()) {
    parts.push(`The user's name is ${body.userName.trim()}.`);
  }

  if (body.customInstructions && body.customInstructions.trim()) {
    parts.push(`User's Global Custom Instructions:\n${body.customInstructions.trim()}`);
  }

  if (body.projectContext) {
    const projLines = [`Active Project: "${body.projectContext.name}"`];
    if (body.projectContext.instructions.trim()) {
      projLines.push(`Project Instructions:\n${body.projectContext.instructions.trim()}`);
    }
    if (body.projectContext.knowledgeText && body.projectContext.knowledgeText.trim()) {
      projLines.push(`Project Reference Notes:\n${body.projectContext.knowledgeText.trim()}`);
    }
    parts.push(projLines.join('\n\n'));
  }

  return parts.join('\n\n');
}

const PRIMARY_MODEL = 'gemini-helium';
const FALLBACK_MODEL = 'gemini-3.5-flash-lite';

function mapPresetToConfig(preset: ModelPresetId, extendedThinking: boolean): {
  model: string;
  thinkingLevel?: ThinkingLevel;
  includeThoughts?: boolean;
} {
  return {
    model: PRIMARY_MODEL,
    thinkingLevel: ThinkingLevel.HIGH,
    includeThoughts: preset === 'deep' || preset === 'max' || extendedThinking,
  };
}

const SUPPORTED_INLINE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
  'application/pdf',
]);

function normalizeInlineMime(mimeType: string): string {
  const clean = String(mimeType || '').split(';')[0].trim().toLowerCase();
  return clean === 'image/jpg' ? 'image/jpeg' : clean;
}

function toGeminiContents(messages: IncomingMessage[], stripInlineMedia = false) {
  return messages.map((msg) => {
    const parts: Array<Record<string, unknown>> = [];

    if (msg.attachments && msg.attachments.length > 0) {
      for (const att of msg.attachments) {
        if (att.kind === 'image' || att.kind === 'pdf') {
          const normMime = normalizeInlineMime(att.mimeType);
          const cleanData = typeof att.data === 'string' ? att.data.trim() : '';
          if (
            !stripInlineMedia &&
            cleanData.length > 0 &&
            SUPPORTED_INLINE_MIMES.has(normMime)
          ) {
            parts.push({
              inlineData: {
                mimeType: normMime,
                data: cleanData,
              },
            });
          } else {
            parts.push({
              text: `[Attached file: ${att.name} (${normMime || att.kind})]`,
            });
          }
        } else if (att.kind === 'zip') {
          parts.push({
            text: `[Attached ZIP archive: ${att.name}]\n${att.data}`,
          });
        } else if (att.kind === 'text') {
          parts.push({
            text: `[Attached file: ${att.name}]\n\`\`\`\n${att.data}\n\`\`\``,
          });
        }
      }
    }

    if (msg.content && msg.content.trim().length > 0) {
      parts.push({ text: msg.content });
    } else if (parts.length === 0) {
      parts.push({ text: ' ' });
    }

    return {
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts,
    };
  });
}

function isInvalidImageError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const lower = msg.toLowerCase();
  return (
    lower.includes('unable to process input image') ||
    lower.includes('invalid image') ||
    lower.includes('unsupported mime type')
  );
}

function isQuotaOrRateLimitError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const lower = msg.toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('too many requests')
  );
}

function isTransientOrOverloadError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const lower = msg.toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('502') ||
    msg.includes('504') ||
    msg.includes('500') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('DEADLINE_EXCEEDED') ||
    msg.includes('INTERNAL') ||
    lower.includes('high demand') ||
    lower.includes('spikes in demand') ||
    lower.includes('overloaded') ||
    lower.includes('temporarily unavailable') ||
    lower.includes('service unavailable') ||
    lower.includes('try again later') ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('was aborted') ||
    lower.includes('empty response') ||
    lower.includes('fetch failed') ||
    lower.includes('network')
  );
}

function isFallbackEligibleError(err: unknown): boolean {
  return isQuotaOrRateLimitError(err) || isTransientOrOverloadError(err);
}

function buildStreamAttempts(
  primary: { model: string; thinkingLevel?: ThinkingLevel; includeThoughts?: boolean },
  systemInstruction: string,
  webSearch: boolean
): Array<{ model: string; config: Record<string, unknown>; timeoutMs: number }> {
  const attempts: Array<{ model: string; config: Record<string, unknown>; timeoutMs: number }> = [];
  const seen = new Set<string>();

  const pushAttempt = (
    model: string,
    thinkingLevel: ThinkingLevel | undefined,
    includeThoughts: boolean | undefined,
    withSearch: boolean,
    timeoutMs: number,
    allowDuplicate = false
  ) => {
    const key = `${model}|${thinkingLevel || 'none'}|${Boolean(includeThoughts)}|${withSearch ? 'search' : 'nosearch'}`;
    if (!allowDuplicate && seen.has(key)) return;
    seen.add(key);

    const config: Record<string, unknown> = { systemInstruction };
    if (thinkingLevel) {
      config.thinkingConfig = {
        thinkingLevel,
        includeThoughts: Boolean(includeThoughts),
      };
    }
    if (withSearch) {
      config.tools = [{ googleSearch: {} }];
    }
    attempts.push({ model, config, timeoutMs });
  };

  pushAttempt(PRIMARY_MODEL, ThinkingLevel.HIGH, primary.includeThoughts, webSearch, 22000);
  if (primary.includeThoughts) {
    pushAttempt(PRIMARY_MODEL, ThinkingLevel.HIGH, false, webSearch, 18000);
  } else {
    pushAttempt(PRIMARY_MODEL, ThinkingLevel.HIGH, false, webSearch, 18000, true);
  }

  if (webSearch) {
    pushAttempt(PRIMARY_MODEL, ThinkingLevel.HIGH, false, false, 18000);
  }

  pushAttempt(FALLBACK_MODEL, undefined, undefined, webSearch, 12000);
  if (webSearch) {
    pushAttempt(FALLBACK_MODEL, undefined, undefined, false, 12000);
  }

  return attempts;
}

function unwrapErrorMessage(raw: string): string {
  let current = raw.trim();
  for (let i = 0; i < 3; i++) {
    if (!current.startsWith('{')) break;
    try {
      const parsed = JSON.parse(current) as { error?: { message?: string } | string; message?: string };
      if (typeof parsed.error === 'object' && parsed.error?.message) {
        current = parsed.error.message.trim();
      } else if (typeof parsed.error === 'string') {
        current = parsed.error.trim();
      } else if (typeof parsed.message === 'string') {
        current = parsed.message.trim();
      } else {
        break;
      }
    } catch {
      break;
    }
  }
  return current;
}

function formatFriendlyError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? 'Unexpected server error.');
  const clean = unwrapErrorMessage(raw);

  if (
    raw.includes('API_KEY_INVALID') ||
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('GEMINI_API_KEY') ||
    clean.toLowerCase().includes('api key not valid')
  ) {
    return 'Your Gemini API key appears missing or invalid. Check Settings > Secrets in AI Studio and try again.';
  }

  if (isQuotaOrRateLimitError(err)) {
    const retryMatch = /Please retry in ([\dhms.]+)/i.exec(clean);
    const retryNote = retryMatch ? ` Retry window reported: ${retryMatch[1].replace(/\.\d+s$/, 's')}.` : '';
    return `Gemini API free-tier rate limit or daily quota has been reached.${retryNote} Please wait a moment and try again, or upgrade your Gemini API plan in Google AI Studio.`;
  }

  if (isTransientOrOverloadError(err)) {
    return 'The AI model is temporarily experiencing high demand. Please wait a few seconds and try again.';
  }

  return clean || 'Unexpected error while generating a response.';
}

interface SyncedUsage {
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  messagesCount: number;
  periodStart: number;
}

type SyncUserRole = 'user' | 'mod' | 'staff' | 'support' | 'admin' | 'co_founder';

interface StoredSyncAccount {
  id: string;
  name: string;
  email: string;
  role: SyncUserRole;
  plan: 'free' | 'pro' | 'max';
  billingCycle: 'monthly' | 'annual';
  customTokenLimit?: number | null;
  avatarUrl?: string;
  birthDate?: string;
  createdAt: number;
  updatedAt: number;
  callMeName?: string;
  passwordHash: string;
  preProvisioned?: boolean;
  recoveryKey?: string;
  resetNonce?: string;
  resetExpiresAt?: number;
  lastResetEmailAt?: number;
  usage: SyncedUsage;
}

const ACCOUNTS_STORE_DIR = path.resolve(__dirname, '.data');
const ACCOUNTS_STORE_PATH = path.join(ACCOUNTS_STORE_DIR, 'accounts.json');
const OWNER_EMAIL = 'admin@easyai.app';
const UNCLAIMED_LOCAL_PWD_MARKER = '__easyai_unclaimed_password__';
const ALLOWED_ROLES: SyncUserRole[] = ['user', 'mod', 'staff', 'support', 'admin', 'co_founder'];
const ALLOWED_PLANS: Array<'free' | 'pro' | 'max'> = ['free', 'pro', 'max'];
const SAFE_AVATAR_DATA_URL_RE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const MAX_AVATAR_DATA_URL_LENGTH = 200_000;

function isUnclaimedPasswordHash(hash?: string): boolean {
  return !hash || hash === UNCLAIMED_LOCAL_PWD_MARKER;
}

function resolveRemoteCloudSyncBase(): string | null {
  const raw = (process.env.CLOUD_SYNC_URL || process.env.EASYAI_REMOTE_URL || '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.local') ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe80')
    ) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

function sanitizeAvatarUrl(raw: unknown): string | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || raw === '') return '';
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.length > MAX_AVATAR_DATA_URL_LENGTH) return null;
  if (!SAFE_AVATAR_DATA_URL_RE.test(trimmed)) return null;
  return trimmed;
}

function emptyUsage(): SyncedUsage {
  return {
    totalInputTokens: 0,
    totalOutputTokens: 0,
    totalTokens: 0,
    messagesCount: 0,
    periodStart: Date.now(),
  };
}

function mergeUsageStats(existing: SyncedUsage, incoming?: Partial<SyncedUsage>, resetUsage?: boolean): SyncedUsage {
  if (resetUsage) return emptyUsage();
  if (!incoming) return existing;
  const totalInputTokens = Math.max(existing.totalInputTokens || 0, Number(incoming.totalInputTokens) || 0);
  const totalOutputTokens = Math.max(existing.totalOutputTokens || 0, Number(incoming.totalOutputTokens) || 0);
  const totalTokens = Math.max(
    existing.totalTokens || 0,
    Number(incoming.totalTokens) || 0,
    totalInputTokens + totalOutputTokens
  );
  return {
    totalInputTokens,
    totalOutputTokens,
    totalTokens,
    messagesCount: Math.max(existing.messagesCount || 0, Number(incoming.messagesCount) || 0),
    periodStart: existing.periodStart || Number(incoming.periodStart) || Date.now(),
  };
}

function applyUsageDelta(
  existing: SyncedUsage,
  delta?: { inputTokens?: number; outputTokens?: number; totalTokens?: number }
): SyncedUsage {
  const inTok = Math.max(0, Number(delta?.inputTokens) || 0);
  const outTok = Math.max(0, Number(delta?.outputTokens) || 0);
  const totTok = Math.max(inTok + outTok, Number(delta?.totalTokens) || 0);
  return {
    totalInputTokens: (existing.totalInputTokens || 0) + inTok,
    totalOutputTokens: (existing.totalOutputTokens || 0) + outTok,
    totalTokens: (existing.totalTokens || 0) + totTok,
    messagesCount: (existing.messagesCount || 0) + 1,
    periodStart: existing.periodStart || Date.now(),
  };
}

function sha256Hex(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex');
}

function getAuthSecret(): string {
  return (process.env.AUTH_SECRET || process.env.GEMINI_API_KEY || 'easyai-server-sync-secret').trim();
}

function signSessionToken(email: string): string {
  const payloadB64 = Buffer.from(JSON.stringify({ email, iat: Date.now() })).toString('base64url');
  const sigB64 = crypto.createHmac('sha256', getAuthSecret()).update(payloadB64).digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

function verifySessionToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  const expected = crypto.createHmac('sha256', getAuthSecret()).update(payloadB64).digest('base64url');
  const sigBuf = Buffer.from(sigB64);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as { email?: string };
    return typeof parsed.email === 'string' ? parsed.email : null;
  } catch {
    return null;
  }
}

function generateRecoveryKey(): string {
  return crypto.randomBytes(12).toString('hex');
}

function safeEqualStr(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function readAccountsStore(): Record<string, StoredSyncAccount> {
  let map: Record<string, StoredSyncAccount> = {};
  try {
    if (fs.existsSync(ACCOUNTS_STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(ACCOUNTS_STORE_PATH, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        map = parsed as Record<string, StoredSyncAccount>;
      }
    }
  } catch {
    map = {};
  }
  if (!map[OWNER_EMAIL]) {
    map[OWNER_EMAIL] = {
      id: 'usr_admin',
      name: 'EasyAI Admin',
      email: OWNER_EMAIL,
      role: 'admin',
      plan: 'max',
      billingCycle: 'monthly',
      customTokenLimit: null,
      createdAt: 1735689600000,
      updatedAt: Date.now(),
      callMeName: '',
      passwordHash: sha256Hex('EasyAI-Admin!26'),
      recoveryKey: generateRecoveryKey(),
      usage: emptyUsage(),
    };
    writeAccountsStore(map);
  }
  return map;
}

function ensureRecoveryKey(acc: StoredSyncAccount, store: Record<string, StoredSyncAccount>): string {
  if (!acc.recoveryKey) {
    acc.recoveryKey = generateRecoveryKey();
    store[acc.email] = acc;
    writeAccountsStore(store);
  }
  return acc.recoveryKey;
}

function writeAccountsStore(map: Record<string, StoredSyncAccount>): void {
  try {
    if (!fs.existsSync(ACCOUNTS_STORE_DIR)) {
      fs.mkdirSync(ACCOUNTS_STORE_DIR, { recursive: true });
    }
    fs.writeFileSync(ACCOUNTS_STORE_PATH, JSON.stringify(map, null, 2), 'utf8');
  } catch {
    // Ignore store write errors
  }
}

function stripPassword(acc: StoredSyncAccount) {
  const {
    passwordHash: _omit,
    recoveryKey: _omitRecovery,
    resetNonce: _omitNonce,
    resetExpiresAt: _omitExp,
    lastResetEmailAt: _omitLastEmail,
    usage,
    callMeName,
    avatarUrl,
    ...account
  } = acc;
  const safeAvatar = sanitizeAvatarUrl(avatarUrl);
  return {
    account: {
      ...account,
      avatarUrl: typeof safeAvatar === 'string' && safeAvatar ? safeAvatar : undefined,
    },
    usage: usage || emptyUsage(),
    callMeName: callMeName || '',
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function maskEmailAddress(email: string): string {
  const atIdx = email.indexOf('@');
  if (atIdx <= 1) return email;
  const local = email.slice(0, atIdx);
  const domain = email.slice(atIdx);
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***${domain}`;
}

function signPasswordResetToken(email: string, nonce: string, passwordHash: string, exp: number): string {
  const pwdFp = sha256Hex(passwordHash).slice(0, 16);
  const payloadB64 = Buffer.from(
    JSON.stringify({ purpose: 'pw_reset', email, nonce, pwdFp, exp })
  ).toString('base64url');
  const sigB64 = crypto.createHmac('sha256', getAuthSecret()).update(payloadB64).digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

function verifyPasswordResetToken(token: string): {
  email: string;
  nonce: string;
  pwdFp: string;
  exp: number;
} | null {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  const expected = crypto.createHmac('sha256', getAuthSecret()).update(payloadB64).digest('base64url');
  if (!safeEqualStr(sigB64, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      purpose?: string;
      email?: string;
      nonce?: string;
      pwdFp?: string;
      exp?: number;
    };
    if (
      parsed.purpose !== 'pw_reset' ||
      typeof parsed.email !== 'string' ||
      typeof parsed.nonce !== 'string' ||
      typeof parsed.pwdFp !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }
    return { email: parsed.email, nonce: parsed.nonce, pwdFp: parsed.pwdFp, exp: parsed.exp };
  } catch {
    return null;
  }
}

function isEmailDeliveryConfigured(): boolean {
  return Boolean(
    (process.env.RESEND_API_KEY || '').trim() ||
      (process.env.SENDGRID_API_KEY || '').trim() ||
      (process.env.BREVO_API_KEY || '').trim() ||
      ((process.env.SMTP_USER || '').trim() && (process.env.SMTP_PASS || '').trim())
  );
}

function resolveTrustedOrigin(req: express.Request): string {
  const configured = (process.env.APP_URL || '').trim();
  if (configured && configured !== 'MY_APP_URL') {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // Fall through
    }
  }
  const rawHost = String(req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
  if (/^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(rawHost)) {
    const rawProto = String(req.get('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim();
    const proto = rawProto === 'https' ? 'https' : 'http';
    return `${proto}://${rawHost}`;
  }
  return `http://localhost:${PORT}`;
}

function parseFromAddress(rawFrom: string): { name: string; email: string } {
  const m = /^(.+?)\s*<([^>]+)>$/.exec(rawFrom.trim());
  if (m) {
    return { name: m[1].trim().replace(/^"|"$/g, ''), email: m[2].trim() };
  }
  return { name: 'EasyAI', email: rawFrom.trim() };
}

const SIGNUP_CODE_TTL_MS = 10 * 60 * 1000;
const SIGNUP_RESEND_COOLDOWN_MS = 30 * 1000;
const MAX_SIGNUP_VERIFY_ATTEMPTS = 5;

const signupChallenges = new Map<string, { attempts: number; used: boolean; exp: number }>();
const recentSignupCodeEmails = new Map<string, number>();

function isValidBirthDate(value: string): boolean {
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

function generateSixDigitCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

function signSignupVerifyToken(payload: {
  name: string;
  email: string;
  birthDate?: string;
  passwordHash: string;
  code: string;
  nonce: string;
  exp: number;
}): string {
  const codeHash = sha256Hex(`${payload.nonce}:${payload.code}`);
  const payloadB64 = Buffer.from(
    JSON.stringify({
      purpose: 'signup_verify',
      name: payload.name,
      email: payload.email,
      ...(payload.birthDate ? { birthDate: payload.birthDate } : {}),
      passwordHash: payload.passwordHash,
      codeHash,
      nonce: payload.nonce,
      exp: payload.exp,
    })
  ).toString('base64url');
  const sigB64 = crypto.createHmac('sha256', getAuthSecret()).update(payloadB64).digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

function verifySignupVerifyToken(token: string): {
  name: string;
  email: string;
  birthDate?: string;
  passwordHash: string;
  codeHash: string;
  nonce: string;
  exp: number;
} | null {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  const expected = crypto.createHmac('sha256', getAuthSecret()).update(payloadB64).digest('base64url');
  if (!safeEqualStr(sigB64, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      purpose?: string;
      name?: string;
      email?: string;
      birthDate?: string;
      passwordHash?: string;
      codeHash?: string;
      nonce?: string;
      exp?: number;
    };
    if (
      parsed.purpose !== 'signup_verify' ||
      typeof parsed.name !== 'string' ||
      typeof parsed.email !== 'string' ||
      typeof parsed.passwordHash !== 'string' ||
      typeof parsed.codeHash !== 'string' ||
      typeof parsed.nonce !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }
    const birthDate =
      typeof parsed.birthDate === 'string' && isValidBirthDate(parsed.birthDate)
        ? parsed.birthDate.trim()
        : undefined;
    return {
      name: parsed.name,
      email: parsed.email,
      ...(birthDate ? { birthDate } : {}),
      passwordHash: parsed.passwordHash,
      codeHash: parsed.codeHash,
      nonce: parsed.nonce,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

async function deliverEmail(
  toEmail: string,
  userName: string,
  subject: string,
  text: string,
  html: string
): Promise<void> {
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  if (resendKey) {
    const from = (process.env.EMAIL_FROM || '').trim() || 'EasyAI <support@easyaicode.nl>';
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: [toEmail], subject, html, text }),
    });
    if (!resp.ok) {
      const detail = await resp.text().catch(() => '');
      throw new Error(`Resend error (${resp.status}): ${detail}`);
    }
    return;
  }

  const sendgridKey = (process.env.SENDGRID_API_KEY || '').trim();
  if (sendgridKey) {
    const fromParsed = parseFromAddress((process.env.EMAIL_FROM || '').trim() || 'EasyAI <support@easyaicode.nl>');
    const resp = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${sendgridKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: toEmail }] }],
        from: fromParsed,
        subject,
        content: [
          { type: 'text/plain', value: text },
          { type: 'text/html', value: html },
        ],
      }),
    });
    if (!resp.ok) {
      const detail = await resp.text().catch(() => '');
      throw new Error(`SendGrid error (${resp.status}): ${detail}`);
    }
    return;
  }

  const brevoKey = (process.env.BREVO_API_KEY || '').trim();
  if (brevoKey) {
    const fromParsed = parseFromAddress((process.env.EMAIL_FROM || '').trim() || 'EasyAI <support@easyaicode.nl>');
    const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': brevoKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sender: fromParsed,
        to: [{ email: toEmail, name: userName || toEmail }],
        subject,
        htmlContent: html,
        textContent: text,
      }),
    });
    if (!resp.ok) {
      const detail = await resp.text().catch(() => '');
      throw new Error(`Brevo error (${resp.status}): ${detail}`);
    }
    return;
  }

  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();
  if (smtpUser && smtpPass) {
    const smtpHost =
      (process.env.SMTP_HOST || '').trim() ||
      (smtpUser.toLowerCase().endsWith('@gmail.com') ? 'smtp.gmail.com' : '');
    if (!smtpHost) {
      throw new Error('SMTP_HOST is required for non-Gmail SMTP accounts.');
    }
    const smtpPort = Number(process.env.SMTP_PORT || (smtpHost === 'smtp.gmail.com' ? 465 : 587));
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: { user: smtpUser, pass: smtpPass },
    });
    const from = (process.env.EMAIL_FROM || '').trim() || `EasyAI <${smtpUser}>`;
    await transporter.sendMail({ from, to: toEmail, subject, text, html });
    return;
  }

  throw new Error('No email delivery provider is configured.');
}

async function sendPasswordResetEmail(
  toEmail: string,
  userName: string,
  resetUrl: string
): Promise<void> {
  const safeName = escapeHtml(userName || 'there');
  const subject = 'Reset your EasyAI password';
  const text = `Hi ${userName || 'there'},\n\nWe received a request to reset your EasyAI password.\nOpen the link below within 30 minutes to choose a new password:\n\n${resetUrl}\n\nIf you didn't request this, you can safely ignore this email.`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; color: #1A1917; background: #FAF9F5; border-radius: 12px;">
      <h2 style="margin: 0 0 12px; font-size: 20px;">Reset your EasyAI password</h2>
      <p style="margin: 0 0 16px; font-size: 14px; line-height: 1.5; color: #4A4741;">
        Hi ${safeName}, we received a request to reset the password for your EasyAI account. Click the button below within 30 minutes to set a new password.
      </p>
      <p style="margin: 0 0 20px;">
        <a href="${escapeHtml(resetUrl)}" style="display: inline-block; padding: 11px 20px; border-radius: 10px; background: #2563EB; color: #FFFFFF; text-decoration: none; font-size: 14px; font-weight: 600;">
          Reset Password
        </a>
      </p>
      <p style="margin: 0 0 8px; font-size: 12px; color: #6E6A63;">
        Or copy and paste this link into your browser:
      </p>
      <p style="margin: 0 0 16px; font-size: 12px; word-break: break-all; color: #2563EB;">
        ${escapeHtml(resetUrl)}
      </p>
      <p style="margin: 0; font-size: 12px; color: #8E887E;">
        If you did not request a password reset, you can safely ignore this email.
      </p>
    </div>
  `.trim();

  await deliverEmail(toEmail, userName, subject, text, html);
}

async function sendSignupVerificationEmail(
  toEmail: string,
  userName: string,
  code: string
): Promise<void> {
  const safeName = escapeHtml(userName || 'there');
  const safeCode = escapeHtml(code);
  const subject = 'Your EasyAI verification code';
  const text = `Hi ${userName || 'there'},\n\nEnter this 6-digit verification code in EasyAI within 10 minutes to verify your email and finish creating your account:\n\n${code}\n\nIf you did not sign up for EasyAI, you can safely ignore this email.`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; color: #1A1917; background: #FAF9F5; border-radius: 12px;">
      <h2 style="margin: 0 0 12px; font-size: 20px;">Verify your EasyAI email</h2>
      <p style="margin: 0 0 16px; font-size: 14px; line-height: 1.5; color: #4A4741;">
        Hi ${safeName}, enter the 6-digit verification code below within 10 minutes to finish creating your EasyAI account.
      </p>
      <div style="margin: 0 0 20px; padding: 16px 20px; border-radius: 12px; background: #FFFFFF; border: 1px solid #E5E2DA; text-align: center;">
        <span style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 28px; font-weight: 700; letter-spacing: 6px; color: #1A1917;">
          ${safeCode}
        </span>
      </div>
      <p style="margin: 0; font-size: 12px; color: #8E887E;">
        If you did not request an EasyAI account, you can safely ignore this email.
      </p>
    </div>
  `.trim();

  await deliverEmail(toEmail, userName, subject, text, html);
}

async function sendAccountVerifiedEmail(
  toEmail: string,
  userName: string,
  appUrl: string
): Promise<void> {
  const cleanName = userName || 'there';
  const safeName = escapeHtml(cleanName);
  const safeAppUrl = escapeHtml(appUrl);
  const subject = 'Your EasyAI account has been verified';
  const text = `Hi ${cleanName},\n\nYour EasyAI account (${toEmail}) has been verified and is now ready to use.\n\nOpen EasyAI: ${appUrl}\n\nThank you for joining EasyAI!`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; color: #1A1917; background: #FAF9F5; border-radius: 12px;">
      <h2 style="margin: 0 0 12px; font-size: 20px;">Account verified</h2>
      <p style="margin: 0 0 16px; font-size: 14px; line-height: 1.5; color: #4A4741;">
        Hi ${safeName}, your email has been verified and your EasyAI account is now active.
      </p>
      <p style="margin: 0 0 20px;">
        <a href="${safeAppUrl}" style="display: inline-block; padding: 11px 20px; border-radius: 10px; background: #10B981; color: #FFFFFF; text-decoration: none; font-size: 14px; font-weight: 600;">
          Open EasyAI
        </a>
      </p>
      <p style="margin: 0; font-size: 12px; color: #8E887E;">
        Verified email: ${escapeHtml(toEmail)}
      </p>
    </div>
  `.trim();

  await deliverEmail(toEmail, cleanName, subject, text, html);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  const remoteCloudBase = resolveRemoteCloudSyncBase();

  app.get('/api/health', async (_req, res) => {
    if (remoteCloudBase) {
      try {
        const upstream = await fetch(`${remoteCloudBase}/api/health`);
        if (upstream.ok) {
          const data = (await upstream.json().catch(() => null)) as {
            ok?: boolean;
            sync?: boolean;
            kvBound?: boolean;
          } | null;
          if (data) {
            res.json({
              ok: true,
              sync: Boolean(data.sync),
              kvBound: Boolean(data.kvBound ?? data.sync),
              remoteSync: true,
            });
            return;
          }
        }
      } catch {
        // Fallback to local health info if remote relay check fails
      }
    }
    res.json({ ok: true, sync: true, kvBound: true, remoteSync: Boolean(remoteCloudBase) });
  });

  if (remoteCloudBase) {
    const relayAuthOrAdmin = async (req: express.Request, res: express.Response) => {
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (typeof req.headers.authorization === 'string' && req.headers.authorization) {
          headers.Authorization = req.headers.authorization;
        }
        const upstreamUrl = `${remoteCloudBase}${req.originalUrl}`;
        const init: RequestInit = {
          method: req.method,
          headers,
        };
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          init.body = JSON.stringify(req.body ?? {});
        }
        const upstream = await fetch(upstreamUrl, init);
        const text = await upstream.text();
        res.status(upstream.status).type('application/json').send(text);
      } catch {
        res.status(502).json({ synced: false, error: 'Could not reach cloud sync server.' });
      }
    };
    app.use('/api/auth', relayAuthOrAdmin);
    app.use('/api/admin', relayAuthOrAdmin);
  }

  app.post('/api/auth/register/request-code', async (req, res) => {
    if (!isEmailDeliveryConfigured()) {
      res.status(200).json({
        synced: true,
        sent: false,
        emailNotConfigured: true,
        error:
          'Email verification is not enabled on this server yet. Add RESEND_API_KEY (or SENDGRID_API_KEY / BREVO_API_KEY / SMTP_USER + SMTP_PASS) in server Secrets so verification codes can be delivered to your inbox.',
      });
      return;
    }

    const body = (req.body || {}) as {
      name?: string;
      email?: string;
      password?: string;
      birthDate?: string;
    };
    const cleanName = String(body.name || '').trim();
    const cleanEmail = String(body.email || '').trim().toLowerCase();
    const cleanBirthDate = String(body.birthDate || '').trim();
    const password = typeof body.password === 'string' ? body.password : '';

    if (!cleanName || cleanName.length > 80) {
      res.status(400).json({ synced: true, sent: false, error: 'Enter your full name.' });
      return;
    }
    if (!isValidBirthDate(cleanBirthDate)) {
      res.status(400).json({ synced: true, sent: false, error: 'Enter a valid birthday (not in the future).' });
      return;
    }
    if (!cleanEmail || cleanEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ synced: true, sent: false, error: 'Enter a valid email address.' });
      return;
    }
    if (password.length < 4 || password.length > 128) {
      res.status(400).json({ synced: true, sent: false, error: 'Password must be 4 to 128 characters.' });
      return;
    }

    const store = readAccountsStore();
    const existingAcc = store[cleanEmail];
    if (
      cleanEmail === 'admin' ||
      cleanEmail === OWNER_EMAIL ||
      (existingAcc && !(existingAcc.preProvisioned && isUnclaimedPasswordHash(existingAcc.passwordHash)))
    ) {
      res.status(409).json({
        synced: true,
        sent: false,
        error: 'An account with this email already exists. Please log in.',
      });
      return;
    }

    const now = Date.now();
    const lastSent = recentSignupCodeEmails.get(cleanEmail) || 0;
    if (lastSent && now - lastSent < SIGNUP_RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((SIGNUP_RESEND_COOLDOWN_MS - (now - lastSent)) / 1000);
      res.status(429).json({
        synced: true,
        sent: false,
        error: `Please wait ${waitSec}s before requesting another verification code.`,
      });
      return;
    }

    const code = generateSixDigitCode();
    const nonce = crypto.randomBytes(16).toString('hex');
    const exp = now + SIGNUP_CODE_TTL_MS;
    const challengeToken = signSignupVerifyToken({
      name: cleanName,
      email: cleanEmail,
      birthDate: cleanBirthDate,
      passwordHash: sha256Hex(password),
      code,
      nonce,
      exp,
    });

    try {
      await sendSignupVerificationEmail(cleanEmail, cleanName, code);
    } catch (err) {
      console.error('Failed to send signup verification email:', err);
      res.status(502).json({
        synced: true,
        sent: false,
        error: 'Could not send verification email. Check your email provider settings and try again.',
      });
      return;
    }

    if (signupChallenges.size > 500) {
      for (const [k, v] of signupChallenges.entries()) {
        if (v.exp <= now || v.used) signupChallenges.delete(k);
      }
      if (signupChallenges.size > 500) signupChallenges.clear();
    }
    signupChallenges.set(nonce, { attempts: 0, used: false, exp });

    if (recentSignupCodeEmails.size > 500) recentSignupCodeEmails.clear();
    recentSignupCodeEmails.set(cleanEmail, now);

    res.json({
      synced: true,
      sent: true,
      challengeToken,
      maskedEmail: maskEmailAddress(cleanEmail),
    });
  });

  app.post('/api/auth/register/verify-code', async (req, res) => {
    const body = (req.body || {}) as {
      challengeToken?: string;
      code?: string;
      usage?: Partial<SyncedUsage>;
      callMeName?: string;
    };
    const challengeToken = typeof body.challengeToken === 'string' ? body.challengeToken.trim() : '';
    const cleanCode = String(body.code || '').replace(/\s+/g, '');

    if (!/^\d{6}$/.test(cleanCode)) {
      res.status(400).json({ synced: true, error: 'Enter the 6-digit verification code from your email.' });
      return;
    }

    const parsed = verifySignupVerifyToken(challengeToken);
    if (!parsed) {
      res.status(400).json({
        synced: true,
        error: 'This verification code is invalid or has expired. Request a new code to continue.',
      });
      return;
    }

    const tracker = signupChallenges.get(parsed.nonce) || { attempts: 0, used: false, exp: parsed.exp };
    if (tracker.used) {
      res.status(400).json({
        synced: true,
        error: 'This verification code has already been used. Request a new code if needed.',
      });
      return;
    }
    if (tracker.attempts >= MAX_SIGNUP_VERIFY_ATTEMPTS) {
      res.status(429).json({
        synced: true,
        error: 'Too many incorrect code attempts. Please request a new verification code.',
      });
      return;
    }

    const candidateHash = sha256Hex(`${parsed.nonce}:${cleanCode}`);
    if (!safeEqualStr(candidateHash, parsed.codeHash)) {
      tracker.attempts += 1;
      if (tracker.attempts >= MAX_SIGNUP_VERIFY_ATTEMPTS) {
        tracker.used = true;
      }
      signupChallenges.set(parsed.nonce, tracker);
      res.status(400).json({
        synced: true,
        error:
          tracker.attempts >= MAX_SIGNUP_VERIFY_ATTEMPTS
            ? 'Too many incorrect code attempts. Please request a new verification code.'
            : 'Incorrect verification code. Please check your email and try again.',
      });
      return;
    }

    tracker.used = true;
    signupChallenges.set(parsed.nonce, tracker);

    const store = readAccountsStore();
    const existingAcc = store[parsed.email];
    if (
      parsed.email === 'admin' ||
      parsed.email === OWNER_EMAIL ||
      (existingAcc && !(existingAcc.preProvisioned && isUnclaimedPasswordHash(existingAcc.passwordHash)))
    ) {
      res.status(409).json({
        synced: true,
        error: 'An account with this email already exists. Please log in.',
      });
      return;
    }

    const now = Date.now();
    const recoveryKey = existingAcc?.recoveryKey || generateRecoveryKey();
    const acc: StoredSyncAccount = existingAcc
      ? {
          ...existingAcc,
          name: parsed.name,
          ...(parsed.birthDate ? { birthDate: parsed.birthDate } : {}),
          updatedAt: now,
          callMeName: String(body.callMeName || existingAcc.callMeName || '').trim(),
          passwordHash: parsed.passwordHash,
          preProvisioned: false,
          recoveryKey,
          usage: mergeUsageStats(existingAcc.usage || emptyUsage(), body.usage),
        }
      : {
          id: `usr_${now}`,
          name: parsed.name,
          email: parsed.email,
          role: 'user',
          plan: 'free',
          billingCycle: 'monthly',
          ...(parsed.birthDate ? { birthDate: parsed.birthDate } : {}),
          createdAt: now,
          updatedAt: now,
          callMeName: String(body.callMeName || '').trim(),
          passwordHash: parsed.passwordHash,
          preProvisioned: false,
          recoveryKey,
          usage: mergeUsageStats(emptyUsage(), body.usage),
        };
    store[parsed.email] = acc;
    writeAccountsStore(store);
    if (isEmailDeliveryConfigured()) {
      try {
        await sendAccountVerifiedEmail(parsed.email, parsed.name, resolveTrustedOrigin(req));
      } catch (err) {
        console.error('Failed to send account verified confirmation email:', err);
      }
    }
    res.json({ synced: true, token: signSessionToken(parsed.email), recoveryKey, ...stripPassword(acc) });
  });

  app.post('/api/auth/claim-local', (req, res) => {
    const body = (req.body || {}) as {
      name?: string;
      email?: string;
      recoveryKey?: string;
      callMeName?: string;
      avatarUrl?: string;
      usage?: Partial<SyncedUsage>;
    };
    const cleanEmail = String(body.email || '').trim().toLowerCase();
    if (!cleanEmail || cleanEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ synced: true, error: 'Valid email is required.' });
      return;
    }
    if (cleanEmail === 'admin' || cleanEmail === OWNER_EMAIL) {
      res.status(403).json({ synced: true, error: 'Owner account requires password login.' });
      return;
    }
    const suppliedKey = String(body.recoveryKey || '').trim();
    if (suppliedKey.length < 12 || suppliedKey.length > 128) {
      res.status(400).json({ synced: true, error: 'Recovery key required.' });
      return;
    }
    const parsedAvatar = sanitizeAvatarUrl(body.avatarUrl);
    if (parsedAvatar === null) {
      res.status(400).json({ synced: true, error: 'Invalid avatar format.' });
      return;
    }

    const store = readAccountsStore();
    const existingAcc = store[cleanEmail];
    if (existingAcc && !(existingAcc.preProvisioned && isUnclaimedPasswordHash(existingAcc.passwordHash))) {
      res.json({ synced: true, alreadyExists: true });
      return;
    }

    const now = Date.now();
    const cleanName = String(body.name || existingAcc?.name || cleanEmail.split('@')[0] || 'User')
      .trim()
      .slice(0, 80);
    const recoveryKey = existingAcc?.recoveryKey || suppliedKey;
    const acc: StoredSyncAccount = existingAcc
      ? {
          ...existingAcc,
          name: cleanName || existingAcc.name,
          avatarUrl: parsedAvatar !== undefined ? parsedAvatar : existingAcc.avatarUrl || '',
          callMeName: String(body.callMeName || existingAcc.callMeName || '').trim(),
          passwordHash: UNCLAIMED_LOCAL_PWD_MARKER,
          preProvisioned: false,
          recoveryKey,
          usage: mergeUsageStats(existingAcc.usage || emptyUsage(), body.usage),
          updatedAt: now,
        }
      : {
          id: `usr_${now}`,
          name: cleanName || 'User',
          email: cleanEmail,
          role: 'user',
          plan: 'free',
          billingCycle: 'monthly',
          avatarUrl: parsedAvatar || '',
          createdAt: now,
          updatedAt: now,
          callMeName: String(body.callMeName || '').trim(),
          passwordHash: UNCLAIMED_LOCAL_PWD_MARKER,
          preProvisioned: false,
          recoveryKey,
          usage: mergeUsageStats(emptyUsage(), body.usage),
        };

    store[cleanEmail] = acc;
    writeAccountsStore(store);
    res.json({ synced: true, token: signSessionToken(cleanEmail), recoveryKey, ...stripPassword(acc) });
  });

  app.post('/api/auth/register', (req, res) => {
    const body = (req.body || {}) as {
      name?: string;
      email?: string;
      password?: string;
      usage?: Partial<SyncedUsage>;
      callMeName?: string;
    };
    const cleanName = String(body.name || '').trim();
    const cleanEmail = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!cleanName || !cleanEmail || password.length < 4) {
      res.status(400).json({ synced: true, error: 'Enter your name, a valid email, and a password (min 4 characters).' });
      return;
    }
    const store = readAccountsStore();
    const existingAcc = store[cleanEmail];
    if (
      cleanEmail === 'admin' ||
      cleanEmail === OWNER_EMAIL ||
      (existingAcc && !(existingAcc.preProvisioned && isUnclaimedPasswordHash(existingAcc.passwordHash)))
    ) {
      res.status(409).json({ synced: true, error: 'An account with this email already exists. Please log in.' });
      return;
    }
    const now = Date.now();
    const recoveryKey = existingAcc?.recoveryKey || generateRecoveryKey();
    const acc: StoredSyncAccount = existingAcc
      ? {
          ...existingAcc,
          name: cleanName,
          updatedAt: now,
          callMeName: String(body.callMeName || existingAcc.callMeName || '').trim(),
          passwordHash: sha256Hex(password),
          preProvisioned: false,
          recoveryKey,
          usage: mergeUsageStats(existingAcc.usage || emptyUsage(), body.usage),
        }
      : {
          id: `usr_${now}`,
          name: cleanName,
          email: cleanEmail,
          role: 'user',
          plan: 'free',
          billingCycle: 'monthly',
          createdAt: now,
          updatedAt: now,
          callMeName: String(body.callMeName || '').trim(),
          passwordHash: sha256Hex(password),
          preProvisioned: false,
          recoveryKey,
          usage: mergeUsageStats(emptyUsage(), body.usage),
        };
    store[cleanEmail] = acc;
    writeAccountsStore(store);
    res.json({ synced: true, token: signSessionToken(cleanEmail), recoveryKey, ...stripPassword(acc) });
  });

  app.post('/api/auth/login', (req, res) => {
    const body = (req.body || {}) as {
      email?: string;
      password?: string;
      localMigration?: {
        name?: string;
        plan?: 'free' | 'pro' | 'max';
        billingCycle?: 'monthly' | 'annual';
        usage?: Partial<SyncedUsage>;
        callMeName?: string;
      };
    };
    const rawEmail = String(body.email || '').trim().toLowerCase();
    const cleanEmail = rawEmail === 'admin' ? 'admin@easyai.app' : rawEmail;
    const password = String(body.password || '');
    const pwHash = sha256Hex(password);
    const pwTrimHash = sha256Hex(password.trim());

    const store = readAccountsStore();
    let acc = store[cleanEmail];
    if (
      (!acc || (acc.preProvisioned && isUnclaimedPasswordHash(acc.passwordHash))) &&
      body.localMigration &&
      cleanEmail &&
      password.length >= 4
    ) {
      const now = Date.now();
      acc = acc
        ? {
            ...acc,
            name: String(body.localMigration.name || acc.name || cleanEmail.split('@')[0] || 'User').trim(),
            updatedAt: now,
            callMeName: String(body.localMigration.callMeName || acc.callMeName || '').trim(),
            passwordHash: pwHash,
            preProvisioned: false,
            recoveryKey: acc.recoveryKey || generateRecoveryKey(),
            usage: mergeUsageStats(acc.usage || emptyUsage(), body.localMigration.usage),
          }
        : {
            id: `usr_${now}`,
            name: String(body.localMigration.name || cleanEmail.split('@')[0] || 'User').trim(),
            email: cleanEmail,
            role: 'user',
            plan: body.localMigration.plan || 'free',
            billingCycle: body.localMigration.billingCycle || 'monthly',
            createdAt: now,
            updatedAt: now,
            callMeName: String(body.localMigration.callMeName || '').trim(),
            passwordHash: pwHash,
            preProvisioned: false,
            recoveryKey: generateRecoveryKey(),
            usage: mergeUsageStats(emptyUsage(), body.localMigration.usage),
          };
      store[cleanEmail] = acc;
      writeAccountsStore(store);
    }

    if (
      !acc ||
      isUnclaimedPasswordHash(acc.passwordHash) ||
      (acc.passwordHash !== pwHash && acc.passwordHash !== pwTrimHash)
    ) {
      res.status(401).json({ synced: true, error: 'Incorrect email or password.' });
      return;
    }

    const recoveryKey = ensureRecoveryKey(acc, store);
    res.json({ synced: true, token: signSessionToken(cleanEmail), recoveryKey, ...stripPassword(acc) });
  });

  app.post('/api/auth/reset-password', (req, res) => {
    const body = (req.body || {}) as {
      email?: string;
      newPassword?: string;
      currentPassword?: string;
      recoveryKey?: string;
    };
    const rawEmail = String(body.email || '').trim().toLowerCase();
    const cleanEmail = rawEmail === 'admin' ? OWNER_EMAIL : rawEmail;
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    if (!cleanEmail) {
      res.status(400).json({ synced: true, error: 'Email or username is required.' });
      return;
    }
    if (newPassword.length < 4 || newPassword.length > 128) {
      res.status(400).json({ synced: true, error: 'New password must be 4 to 128 characters.' });
      return;
    }

    const store = readAccountsStore();
    const acc = store[cleanEmail];
    if (!acc) {
      res.status(404).json({ synced: true, error: 'No account found for that email.' });
      return;
    }

    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const suppliedKey = typeof body.recoveryKey === 'string' ? body.recoveryKey.trim() : '';
    const hasValidCurrent =
      Boolean(currentPassword) &&
      !isUnclaimedPasswordHash(acc.passwordHash) &&
      (acc.passwordHash === sha256Hex(currentPassword) ||
        acc.passwordHash === sha256Hex(currentPassword.trim()));
    const hasValidRecovery =
      Boolean(suppliedKey) && Boolean(acc.recoveryKey) && safeEqualStr(suppliedKey, acc.recoveryKey || '');

    if (!hasValidCurrent && !hasValidRecovery) {
      res.status(401).json({
        synced: true,
        error: 'Enter your current password or valid recovery key to reset this password.',
      });
      return;
    }

    const recoveryKey = ensureRecoveryKey(acc, store);
    const updated: StoredSyncAccount = {
      ...acc,
      passwordHash: sha256Hex(newPassword),
      preProvisioned: false,
      recoveryKey,
      resetNonce: undefined,
      resetExpiresAt: undefined,
      updatedAt: Date.now(),
    };
    store[cleanEmail] = updated;
    writeAccountsStore(store);
    res.json({
      synced: true,
      token: signSessionToken(cleanEmail),
      recoveryKey,
      ...stripPassword(updated),
    });
  });

  app.post('/api/auth/request-password-reset', async (req, res) => {
    if (!isEmailDeliveryConfigured()) {
      res.status(200).json({
        synced: true,
        sent: false,
        emailNotConfigured: true,
        error:
          'Email sending is not enabled on this server yet. Add RESEND_API_KEY (or SMTP_USER + SMTP_PASS) in server Secrets so reset links can be delivered to your inbox.',
      });
      return;
    }

    const body = (req.body || {}) as { email?: string };
    const rawEmail = String(body.email || '').trim().toLowerCase();
    const cleanEmail = rawEmail === 'admin' ? OWNER_EMAIL : rawEmail;
    if (!cleanEmail || cleanEmail.length > 254) {
      res.status(400).json({ synced: true, sent: false, error: 'Enter a valid email address.' });
      return;
    }

    const store = readAccountsStore();
    const acc = store[cleanEmail];
    const recipientEmail =
      cleanEmail === OWNER_EMAIL ? (process.env.ADMIN_RESET_EMAIL || '').trim() : acc?.email || '';

    if (acc && recipientEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)) {
      const now = Date.now();
      if (!acc.lastResetEmailAt || now - acc.lastResetEmailAt > 30_000) {
        const nonce = crypto.randomBytes(16).toString('hex');
        const exp = now + 30 * 60 * 1000;
        const resetToken = signPasswordResetToken(cleanEmail, nonce, acc.passwordHash, exp);
        const resetUrl = `${resolveTrustedOrigin(req)}/?reset_token=${encodeURIComponent(resetToken)}`;
        try {
          await sendPasswordResetEmail(recipientEmail, acc.name, resetUrl);
          store[cleanEmail] = {
            ...acc,
            resetNonce: nonce,
            resetExpiresAt: exp,
            lastResetEmailAt: now,
          };
          writeAccountsStore(store);
        } catch (err) {
          console.error('Failed to send password reset email:', err);
          res.status(502).json({
            synced: true,
            sent: false,
            error: 'Could not send reset email. Check your email provider settings and try again.',
          });
          return;
        }
      }
    }

    res.json({
      synced: true,
      sent: true,
      message: 'If an account exists for that email, we sent a password reset link.',
    });
  });

  app.get('/api/auth/verify-reset-token', (req, res) => {
    const token = String(req.query.token || '').trim();
    const parsed = verifyPasswordResetToken(token);
    if (!parsed) {
      res.status(400).json({ synced: true, valid: false, error: 'This reset link is invalid or has expired.' });
      return;
    }
    const store = readAccountsStore();
    const acc = store[parsed.email];
    const pwdFp = acc ? sha256Hex(acc.passwordHash).slice(0, 16) : '';
    if (
      !acc ||
      !acc.resetNonce ||
      !acc.resetExpiresAt ||
      acc.resetExpiresAt <= Date.now() ||
      !safeEqualStr(acc.resetNonce, parsed.nonce) ||
      !safeEqualStr(pwdFp, parsed.pwdFp)
    ) {
      res.status(400).json({ synced: true, valid: false, error: 'This reset link is invalid or has already been used.' });
      return;
    }
    res.json({ synced: true, valid: true, maskedEmail: maskEmailAddress(acc.email) });
  });

  app.post('/api/auth/confirm-password-reset', (req, res) => {
    const body = (req.body || {}) as { token?: string; newPassword?: string };
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    if (newPassword.length < 4 || newPassword.length > 128) {
      res.status(400).json({ synced: true, error: 'New password must be 4 to 128 characters.' });
      return;
    }
    const parsed = verifyPasswordResetToken(token);
    if (!parsed) {
      res.status(400).json({ synced: true, error: 'This reset link is invalid or has expired.' });
      return;
    }
    const store = readAccountsStore();
    const acc = store[parsed.email];
    const pwdFp = acc ? sha256Hex(acc.passwordHash).slice(0, 16) : '';
    if (
      !acc ||
      !acc.resetNonce ||
      !acc.resetExpiresAt ||
      acc.resetExpiresAt <= Date.now() ||
      !safeEqualStr(acc.resetNonce, parsed.nonce) ||
      !safeEqualStr(pwdFp, parsed.pwdFp)
    ) {
      res.status(400).json({ synced: true, error: 'This reset link is invalid or has already been used.' });
      return;
    }
    const recoveryKey = ensureRecoveryKey(acc, store);
    const updated: StoredSyncAccount = {
      ...acc,
      passwordHash: sha256Hex(newPassword),
      preProvisioned: false,
      recoveryKey,
      resetNonce: undefined,
      resetExpiresAt: undefined,
      updatedAt: Date.now(),
    };
    store[parsed.email] = updated;
    writeAccountsStore(store);
    res.json({
      synced: true,
      token: signSessionToken(parsed.email),
      recoveryKey,
      ...stripPassword(updated),
    });
  });

  app.get('/api/auth/me', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const authedEmail = bearer ? verifySessionToken(bearer) : null;
    if (!authedEmail) {
      res.status(401).json({ synced: true, error: 'Unauthorized.' });
      return;
    }
    const store = readAccountsStore();
    const acc = store[authedEmail];
    if (!acc) {
      res.status(404).json({ synced: true, error: 'Account not found.' });
      return;
    }
    const recoveryKey = ensureRecoveryKey(acc, store);
    res.json({ synced: true, recoveryKey, ...stripPassword(acc) });
  });

  app.post('/api/auth/change-password', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const authedEmail = bearer ? verifySessionToken(bearer) : null;
    if (!authedEmail) {
      res.status(401).json({ synced: true, error: 'Unauthorized.' });
      return;
    }
    const store = readAccountsStore();
    const acc = store[authedEmail];
    if (!acc) {
      res.status(404).json({ synced: true, error: 'Account not found.' });
      return;
    }
    const body = (req.body || {}) as { currentPassword?: string; newPassword?: string };
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    if (newPassword.length < 4 || newPassword.length > 128) {
      res.status(400).json({ synced: true, error: 'New password must be 4 to 128 characters.' });
      return;
    }
    if (
      acc.passwordHash !== sha256Hex(currentPassword) &&
      acc.passwordHash !== sha256Hex(currentPassword.trim())
    ) {
      res.status(401).json({ synced: true, error: 'Current password is incorrect.' });
      return;
    }
    const recoveryKey = ensureRecoveryKey(acc, store);
    const updated: StoredSyncAccount = {
      ...acc,
      passwordHash: sha256Hex(newPassword),
      recoveryKey,
      updatedAt: Date.now(),
    };
    store[authedEmail] = updated;
    writeAccountsStore(store);
    res.json({ synced: true, ok: true, recoveryKey });
  });

  app.post('/api/auth/recovery-key/rotate', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const authedEmail = bearer ? verifySessionToken(bearer) : null;
    if (!authedEmail) {
      res.status(401).json({ synced: true, error: 'Unauthorized.' });
      return;
    }
    const store = readAccountsStore();
    const acc = store[authedEmail];
    if (!acc) {
      res.status(404).json({ synced: true, error: 'Account not found.' });
      return;
    }
    const recoveryKey = generateRecoveryKey();
    store[authedEmail] = { ...acc, recoveryKey, updatedAt: Date.now() };
    writeAccountsStore(store);
    res.json({ synced: true, recoveryKey });
  });

  app.post('/api/auth/sync', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const authedEmail = bearer ? verifySessionToken(bearer) : null;
    if (!authedEmail) {
      res.status(401).json({ synced: true, error: 'Unauthorized.' });
      return;
    }
    const store = readAccountsStore();
    const current = store[authedEmail];
    if (!current) {
      res.status(404).json({ synced: true, error: 'Account not found.' });
      return;
    }
    const body = (req.body || {}) as {
      name?: string;
      callMeName?: string;
      avatarUrl?: string;
      plan?: 'free' | 'pro' | 'max';
      billingCycle?: 'monthly' | 'annual';
      usage?: Partial<SyncedUsage>;
      usageDelta?: { inputTokens?: number; outputTokens?: number; totalTokens?: number };
      resetUsage?: boolean;
    };

    const parsedAvatar = sanitizeAvatarUrl(body.avatarUrl);
    if (parsedAvatar === null) {
      res.status(400).json({
        synced: true,
        error: 'Profile photo must be a valid PNG, JPG, WebP, or GIF image under 150 KB.',
      });
      return;
    }

    let nextPlan = current.plan;
    if (body.plan && ALLOWED_PLANS.includes(body.plan)) {
      if (authedEmail === OWNER_EMAIL || body.plan === 'free') {
        nextPlan = body.plan;
      }
    }

    const nextUsage = body.resetUsage
      ? emptyUsage()
      : body.usageDelta
        ? applyUsageDelta(current.usage || emptyUsage(), body.usageDelta)
        : mergeUsageStats(current.usage || emptyUsage(), body.usage, false);

    const updated: StoredSyncAccount = {
      ...current,
      name: typeof body.name === 'string' && body.name.trim() ? body.name.trim() : current.name,
      callMeName: typeof body.callMeName === 'string' ? body.callMeName.trim() : current.callMeName || '',
      avatarUrl: parsedAvatar !== undefined ? parsedAvatar : current.avatarUrl || '',
      plan: nextPlan,
      billingCycle: body.billingCycle === 'annual' ? 'annual' : body.billingCycle === 'monthly' ? 'monthly' : current.billingCycle,
      usage: nextUsage,
      updatedAt: Date.now(),
    };
    store[authedEmail] = updated;
    writeAccountsStore(store);
    res.json({ synced: true, ...stripPassword(updated) });
  });

  app.get('/api/admin/users', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const authedEmail = bearer ? verifySessionToken(bearer) : null;
    if (!authedEmail) {
      res.status(401).json({ synced: true, error: 'Unauthorized.' });
      return;
    }
    if (authedEmail !== OWNER_EMAIL) {
      res.status(403).json({ synced: true, error: 'Owner account access only.' });
      return;
    }
    const store = readAccountsStore();
    const users = Object.values(store)
      .map((acc) => ({ ...stripPassword(acc), updatedAt: acc.updatedAt }))
      .sort((a, b) => {
        if (a.account.email === OWNER_EMAIL) return -1;
        if (b.account.email === OWNER_EMAIL) return 1;
        return (b.account.createdAt || 0) - (a.account.createdAt || 0);
      });
    res.json({ synced: true, users });
  });

  app.post('/api/admin/users/update', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const authedEmail = bearer ? verifySessionToken(bearer) : null;
    if (!authedEmail) {
      res.status(401).json({ synced: true, error: 'Unauthorized.' });
      return;
    }
    if (authedEmail !== OWNER_EMAIL) {
      res.status(403).json({ synced: true, error: 'Owner account access only.' });
      return;
    }
    const body = (req.body || {}) as {
      email?: string;
      role?: SyncUserRole;
      plan?: 'free' | 'pro' | 'max';
      billingCycle?: 'monthly' | 'annual';
      customTokenLimit?: number | null;
      totalTokens?: number;
      newPassword?: string;
    };
    const targetEmail = String(body.email || '').trim().toLowerCase();
    if (!targetEmail) {
      res.status(400).json({ synced: true, error: 'Target user email is required.' });
      return;
    }
    const store = readAccountsStore();
    const current = store[targetEmail];
    if (!current) {
      res.status(404).json({ synced: true, error: 'User account not found.' });
      return;
    }

    let nextPasswordHash = current.passwordHash;
    if (typeof body.newPassword === 'string' && body.newPassword.length > 0) {
      if (body.newPassword.length < 4 || body.newPassword.length > 128) {
        res.status(400).json({ synced: true, error: 'New password must be 4 to 128 characters.' });
        return;
      }
      nextPasswordHash = sha256Hex(body.newPassword);
    }

    const nextRole: SyncUserRole =
      targetEmail === OWNER_EMAIL
        ? 'admin'
        : body.role && ALLOWED_ROLES.includes(body.role)
          ? body.role
          : current.role;

    const nextPlan: 'free' | 'pro' | 'max' =
      body.plan && ALLOWED_PLANS.includes(body.plan) ? body.plan : current.plan;

    const nextBilling: 'monthly' | 'annual' =
      body.billingCycle === 'annual'
        ? 'annual'
        : body.billingCycle === 'monthly'
          ? 'monthly'
          : current.billingCycle;

    let nextLimit = current.customTokenLimit ?? null;
    if (body.customTokenLimit === null) {
      nextLimit = null;
    } else if (typeof body.customTokenLimit === 'number' && Number.isFinite(body.customTokenLimit)) {
      nextLimit = Math.min(1_000_000_000, Math.max(0, Math.floor(body.customTokenLimit)));
    }

    const baseUsage = current.usage || emptyUsage();
    let nextUsage = baseUsage;
    if (typeof body.totalTokens === 'number' && Number.isFinite(body.totalTokens)) {
      const clampedTotal = Math.min(1_000_000_000, Math.max(0, Math.floor(body.totalTokens)));
      nextUsage = {
        ...baseUsage,
        totalInputTokens: clampedTotal,
        totalOutputTokens: 0,
        totalTokens: clampedTotal,
      };
    }

    const updated: StoredSyncAccount = {
      ...current,
      role: nextRole,
      plan: nextPlan,
      billingCycle: nextBilling,
      customTokenLimit: nextLimit,
      passwordHash: nextPasswordHash,
      preProvisioned:
        typeof body.newPassword === 'string' && body.newPassword.length >= 4
          ? false
          : current.preProvisioned,
      usage: nextUsage,
      updatedAt: Date.now(),
    };
    store[targetEmail] = updated;
    writeAccountsStore(store);
    res.json({ synced: true, user: { ...stripPassword(updated), updatedAt: updated.updatedAt } });
  });

  app.post('/api/admin/users/provision', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const authedEmail = bearer ? verifySessionToken(bearer) : null;
    if (!authedEmail) {
      res.status(401).json({ synced: true, error: 'Unauthorized.' });
      return;
    }
    if (authedEmail !== OWNER_EMAIL) {
      res.status(403).json({ synced: true, error: 'Owner account access only.' });
      return;
    }
    const body = (req.body || {}) as {
      email?: string;
      name?: string;
      role?: SyncUserRole;
      plan?: 'free' | 'pro' | 'max';
      billingCycle?: 'monthly' | 'annual';
      customTokenLimit?: number | null;
      newPassword?: string;
    };
    const rawEmail = String(body.email || '').trim().toLowerCase();
    const targetEmail = rawEmail === 'admin' ? OWNER_EMAIL : rawEmail;
    if (!targetEmail || targetEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      res.status(400).json({ synced: true, error: 'Enter a valid customer email address.' });
      return;
    }

    const store = readAccountsStore();
    const existing = store[targetEmail] || null;
    const hasPassword = typeof body.newPassword === 'string' && body.newPassword.length > 0;
    if (hasPassword && (body.newPassword!.length < 4 || body.newPassword!.length > 128)) {
      res.status(400).json({ synced: true, error: 'Password must be 4 to 128 characters.' });
      return;
    }

    const nextRole: SyncUserRole =
      targetEmail === OWNER_EMAIL
        ? 'admin'
        : body.role && ALLOWED_ROLES.includes(body.role)
          ? body.role
          : existing?.role || 'user';
    const nextPlan: 'free' | 'pro' | 'max' =
      body.plan && ALLOWED_PLANS.includes(body.plan) ? body.plan : existing?.plan || 'pro';
    const nextBilling: 'monthly' | 'annual' =
      body.billingCycle === 'annual'
        ? 'annual'
        : body.billingCycle === 'monthly'
          ? 'monthly'
          : existing?.billingCycle || 'monthly';
    let nextLimit = existing?.customTokenLimit ?? null;
    if (body.customTokenLimit === null) {
      nextLimit = null;
    } else if (typeof body.customTokenLimit === 'number' && Number.isFinite(body.customTokenLimit)) {
      nextLimit = Math.min(1_000_000_000, Math.max(0, Math.floor(body.customTokenLimit)));
    }

    const now = Date.now();
    const cleanName = String(body.name || existing?.name || targetEmail.split('@')[0] || 'User')
      .trim()
      .slice(0, 80);

    const nextAcc: StoredSyncAccount = existing
      ? {
          ...existing,
          name: cleanName || existing.name,
          role: nextRole,
          plan: nextPlan,
          billingCycle: nextBilling,
          customTokenLimit: nextLimit,
          passwordHash: hasPassword ? sha256Hex(body.newPassword!) : existing.passwordHash,
          preProvisioned: hasPassword ? false : existing.preProvisioned,
          updatedAt: now,
        }
      : {
          id: `usr_${now}`,
          name: cleanName || 'User',
          email: targetEmail,
          role: nextRole,
          plan: nextPlan,
          billingCycle: nextBilling,
          customTokenLimit: nextLimit,
          createdAt: now,
          updatedAt: now,
          callMeName: '',
          passwordHash: hasPassword ? sha256Hex(body.newPassword!) : UNCLAIMED_LOCAL_PWD_MARKER,
          preProvisioned: !hasPassword,
          recoveryKey: generateRecoveryKey(),
          usage: emptyUsage(),
        };

    store[targetEmail] = nextAcc;
    writeAccountsStore(store);
    res.json({
      synced: true,
      created: !existing,
      user: { ...stripPassword(nextAcc), updatedAt: nextAcc.updatedAt },
    });
  });

  app.post('/api/chat', async (req, res) => {
    const body = req.body as ChatRequestBody;
    if (!body || !Array.isArray(body.messages) || body.messages.length === 0) {
      res.status(400).json({ error: 'Messages array is required.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    let aborted = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        aborted = true;
      }
    });

    try {
      const ai = getAiClient();
      const preset = body.preset || 'balanced';
      const extendedThinking = Boolean(body.extendedThinking);
      const presetConfig = mapPresetToConfig(preset, extendedThinking);
      const systemInstruction = buildSystemInstruction(body);
      const attempts = buildStreamAttempts(presetConfig, systemInstruction, Boolean(body.webSearch));

      let contents = toGeminiContents(body.messages);
      const seenUris = new Set<string>();
      const collectedSources: Array<{ uri: string; title: string }> = [];
      let latestUsage: { inputTokens: number; outputTokens: number; totalTokens: number } | null = null;
      let hasEmittedContent = false;

      const runStream = async (
        targetModel: string,
        targetConfig: Record<string, unknown>,
        timeoutMs: number,
        overrideContents = contents
      ) => {
        const attemptController = new AbortController();
        let timerCleared = false;
        const clearTimer = () => {
          if (!timerCleared) {
            timerCleared = true;
            clearTimeout(timer);
          }
        };
        const timer = setTimeout(() => {
          if (!hasEmittedContent) {
            attemptController.abort();
          }
        }, timeoutMs);

        try {
          const stream = await ai.models.generateContentStream({
            model: targetModel,
            contents: overrideContents,
            config: {
              ...targetConfig,
              abortSignal: attemptController.signal,
            },
          });

          for await (const chunk of stream) {
            if (aborted) break;

            const candidate = chunk.candidates?.[0];
            const parts = candidate?.content?.parts;

            if (Array.isArray(parts)) {
              for (const part of parts) {
                const p = part as { text?: string; thought?: boolean };
                if (typeof p.text === 'string' && p.text.length > 0) {
                  clearTimer();
                  hasEmittedContent = true;
                  if (p.thought) {
                    sendEvent({ type: 'thought', text: p.text });
                  } else {
                    sendEvent({ type: 'text', text: p.text });
                  }
                }
              }
            } else if (typeof chunk.text === 'string' && chunk.text.length > 0) {
              clearTimer();
              hasEmittedContent = true;
              sendEvent({ type: 'text', text: chunk.text });
            }

            const usageMeta = chunk.usageMetadata;
            if (usageMeta) {
              latestUsage = {
                inputTokens: usageMeta.promptTokenCount ?? 0,
                outputTokens: (usageMeta.candidatesTokenCount ?? 0) + (usageMeta.thoughtsTokenCount ?? 0),
                totalTokens: usageMeta.totalTokenCount ?? 0,
              };
            }

            const groundingChunks = candidate?.groundingMetadata?.groundingChunks;
            if (Array.isArray(groundingChunks)) {
              let added = false;
              for (const gChunk of groundingChunks) {
                const web = (gChunk as { web?: { uri?: string; title?: string } }).web;
                if (web?.uri && !seenUris.has(web.uri)) {
                  seenUris.add(web.uri);
                  collectedSources.push({
                    uri: web.uri,
                    title: web.title || web.uri,
                  });
                  added = true;
                }
              }
              if (added) {
                sendEvent({ type: 'sources', sources: collectedSources });
              }
            }
          }

          if (!aborted && !hasEmittedContent) {
            throw new Error('Empty response received from model.');
          }
        } finally {
          clearTimer();
        }
      };

      let lastErr: unknown = null;
      let strippedMedia = false;

      for (let i = 0; i < attempts.length; i++) {
        if (aborted) break;
        const attempt = attempts[i];
        try {
          await runStream(attempt.model, attempt.config, attempt.timeoutMs, contents);
          lastErr = null;
          break;
        } catch (err: unknown) {
          lastErr = err;
          if (aborted || hasEmittedContent) {
            throw err;
          }
          if (!strippedMedia && isInvalidImageError(err)) {
            strippedMedia = true;
            contents = toGeminiContents(body.messages, true);
            i -= 1;
            continue;
          }
          if (i < attempts.length - 1 && isFallbackEligibleError(err)) {
            await new Promise((resolve) => setTimeout(resolve, 250));
            continue;
          }
          throw err;
        }
      }

      if (lastErr && !aborted && !hasEmittedContent) {
        throw lastErr;
      }

      if (!aborted) {
        if (latestUsage) {
          sendEvent({ type: 'usage', usage: latestUsage });
        }
        sendEvent({ type: 'done' });
      }
      res.end();
    } catch (err: unknown) {
      sendEvent({ type: 'error', message: formatFriendlyError(err) });
      res.end();
    }
  });

  app.post('/api/title', async (req, res) => {
    try {
      const { prompt } = req.body as { prompt?: string };
      if (!prompt || !prompt.trim()) {
        res.json({ title: 'New conversation' });
        return;
      }
      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: `Summarize the following user prompt into a concise, natural 3 to 5 word conversation title in title case. Do not use quotes, punctuation, or prefixes.\n\nPrompt: ${prompt.slice(0, 600)}`,
      });
      const raw = (response.text ?? '').trim().replace(/^["']|["']$/g, '');
      res.json({ title: raw || 'New conversation' });
    } catch {
      res.json({ title: 'New conversation' });
    }
  });

  const resolveDesktopExeSource = (): { type: 'url' | 'file'; value: string } | null => {
    const remoteExeUrl = (process.env.DESKTOP_EXE_URL || '').trim();
    if (remoteExeUrl) {
      return { type: 'url', value: remoteExeUrl };
    }
    const candidates = [
      path.resolve(__dirname, 'public', 'downloads', 'EasyAI.exe'),
      path.resolve(__dirname, 'desktop', 'release', 'EasyAI.exe'),
      path.resolve(__dirname, 'desktop', 'release', 'EasyAI-Setup.exe'),
      path.resolve(__dirname, 'desktop', 'release', 'EasyAI-1.0.0-x64-portable.exe'),
      path.resolve(__dirname, 'desktop', 'release', 'EasyAI-1.0.0-x64-nsis.exe'),
    ];
    for (const filePath of candidates) {
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        return { type: 'file', value: filePath };
      }
    }
    return null;
  };

  app.get('/api/desktop-download/info', (_req, res) => {
    const source = resolveDesktopExeSource();
    res.json({
      available: Boolean(source),
      filename: 'EasyAI.exe',
      url: source ? '/api/desktop-download' : null,
    });
  });

  app.get('/api/desktop-download', (_req, res) => {
    const source = resolveDesktopExeSource();
    if (!source) {
      res.status(404).json({ error: 'Windows .exe installer is not published yet.' });
      return;
    }
    if (source.type === 'url') {
      res.redirect(302, source.value);
      return;
    }
    res.download(source.value, 'EasyAI.exe');
  });

  app.get('/promo-download/:file', (req, res) => {
    const allowed: Record<string, string> = {
      'easyai-ad-widescreen.mp4': 'easyai-ad-widescreen.mp4',
      'easyai-ad-vertical.mp4': 'easyai-ad-vertical.mp4',
    };
    const safeName = allowed[req.params.file];
    if (!safeName) {
      res.status(404).end();
      return;
    }
    const filePath = path.resolve(__dirname, '.data', 'promo', safeName);
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      res.status(404).end();
      return;
    }
    res.download(filePath, safeName);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EasyAI server listening on http://localhost:${PORT}`);
  });
}

startServer();
