import { GoogleGenAI, ThinkingLevel } from '@google/genai';

interface KvNamespaceLike {
  get: (key: string) => Promise<string | null>;
  put: (key: string, value: string) => Promise<void>;
  list?: (options?: { prefix?: string; limit?: number; cursor?: string }) => Promise<{
    keys: Array<{ name: string }>;
    list_complete: boolean;
    cursor?: string;
  }>;
}

interface Env {
  GEMINI_API_KEY?: string;
  DESKTOP_EXE_URL?: string;
  AUTH_SECRET?: string;
  APP_URL?: string;
  RESEND_API_KEY?: string;
  SENDGRID_API_KEY?: string;
  BREVO_API_KEY?: string;
  EMAIL_FROM?: string;
  ADMIN_RESET_EMAIL?: string;
  EASYAI_KV?: KvNamespaceLike;
  ASSETS?: {
    fetch: (request: Request) => Promise<Response>;
  };
}

type ModelPresetId = 'balanced' | 'deep' | 'max' | 'swift';
type WritingStyleId = 'normal' | 'concise' | 'explanatory' | 'formal';

interface IncomingAttachment {
  name: string;
  mimeType: string;
  kind: 'image' | 'pdf' | 'text' | 'zip';
  data: string;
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
    'You are EasyAI, a thoughtful, highly capable AI assistant created to help people think, write, analyze, and build software.',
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

function getAiClient(env: Env): GoogleGenAI {
  if (!env.GEMINI_API_KEY) {
    throw new Error(
      'GEMINI_API_KEY is not set in Cloudflare. Open your Cloudflare project > Settings > Variables and Secrets, add GEMINI_API_KEY (for both Production and Preview), and redeploy.'
    );
  }
  return new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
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
  const raw = err instanceof Error ? err.message : String(err ?? 'Unexpected worker error.');
  const clean = unwrapErrorMessage(raw);

  if (
    raw.includes('API_KEY_INVALID') ||
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('GEMINI_API_KEY') ||
    clean.toLowerCase().includes('api key not valid')
  ) {
    return 'Your Gemini API key appears missing or invalid. Check your GEMINI_API_KEY variable in Cloudflare Settings > Variables and Secrets, then redeploy.';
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

const OWNER_EMAIL = 'admin@easyai.app';
const UNCLAIMED_LOCAL_PWD_MARKER = '__easyai_unclaimed_password__';
const ALLOWED_ROLES: SyncUserRole[] = ['user', 'mod', 'staff', 'support', 'admin', 'co_founder'];
const ALLOWED_PLANS: Array<'free' | 'pro' | 'max'> = ['free', 'pro', 'max'];
const SAFE_AVATAR_DATA_URL_RE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const MAX_AVATAR_DATA_URL_LENGTH = 200_000;

function isUnclaimedPasswordHash(hash?: string): boolean {
  return !hash || hash === UNCLAIMED_LOCAL_PWD_MARKER;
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
const LOCAL_RESET_PWD_SENTINEL = '__easyai_local_reset__';
const usedLocalResetNonces = new Set<string>();
const recentLocalResetEmails = new Map<string, number>();
const SIGNUP_CODE_TTL_MS = 10 * 60 * 1000;
const SIGNUP_RESEND_COOLDOWN_MS = 30 * 1000;
const MAX_SIGNUP_VERIFY_ATTEMPTS = 5;
const localSignupChallenges = new Map<string, { attempts: number; used: boolean; exp: number }>();
const recentLocalSignupEmails = new Map<string, number>();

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
  if (resetUsage) {
    return emptyUsage();
  }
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

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array<ArrayBuffer> {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(padded);
  const buf = new ArrayBuffer(bin.length);
  const out = new Uint8Array(buf);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function signSessionToken(email: string, secret: string): Promise<string> {
  const payload = JSON.stringify({ email, iat: Date.now() });
  const payloadB64 = toBase64Url(new TextEncoder().encode(payload));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64));
  return `${payloadB64}.${toBase64Url(new Uint8Array(sig))}`;
}

async function verifySessionToken(token: string, secret: string): Promise<string | null> {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  try {
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const ok = await crypto.subtle.verify(
      'HMAC',
      key,
      fromBase64Url(sigB64),
      new TextEncoder().encode(payloadB64)
    );
    if (!ok) return null;
    const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadB64))) as { email?: string };
    return typeof parsed.email === 'string' ? parsed.email : null;
  } catch {
    return null;
  }
}

function generateRecoveryKey(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function generateRandomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function safeEqualStr(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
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

async function signPasswordResetToken(
  email: string,
  nonce: string,
  passwordHash: string,
  exp: number,
  secret: string
): Promise<string> {
  const pwdFp = (await sha256Hex(passwordHash)).slice(0, 16);
  const payload = JSON.stringify({ purpose: 'pw_reset', email, nonce, pwdFp, exp });
  const payloadB64 = toBase64Url(new TextEncoder().encode(payload));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64));
  return `${payloadB64}.${toBase64Url(new Uint8Array(sig))}`;
}

async function verifyPasswordResetToken(
  token: string,
  secret: string
): Promise<{ email: string; nonce: string; pwdFp: string; exp: number } | null> {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  try {
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const ok = await crypto.subtle.verify(
      'HMAC',
      key,
      fromBase64Url(sigB64),
      new TextEncoder().encode(payloadB64)
    );
    if (!ok) return null;
    const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadB64))) as {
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

function isEmailDeliveryConfigured(env: Env): boolean {
  return Boolean(
    (env.RESEND_API_KEY || '').trim() ||
      (env.SENDGRID_API_KEY || '').trim() ||
      (env.BREVO_API_KEY || '').trim()
  );
}

function resolveTrustedOrigin(requestUrl: URL, env: Env): string {
  const configured = (env.APP_URL || '').trim();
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
  return requestUrl.origin;
}

function parseFromAddress(rawFrom: string): { name: string; email: string } {
  const m = /^(.+?)\s*<([^>]+)>$/.exec(rawFrom.trim());
  if (m) {
    return { name: m[1].trim().replace(/^"|"$/g, ''), email: m[2].trim() };
  }
  return { name: 'EasyAI', email: rawFrom.trim() };
}

function generateSixDigitCode(): string {
  const maxValid = Math.floor(0x100000000 / 900000) * 900000;
  const buf = new Uint32Array(1);
  while (true) {
    crypto.getRandomValues(buf);
    if (buf[0] < maxValid) {
      return String(100000 + (buf[0] % 900000));
    }
  }
}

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

async function signSignupVerifyToken(
  payload: {
    name: string;
    email: string;
    birthDate?: string;
    passwordHash: string;
    code: string;
    nonce: string;
    exp: number;
  },
  secret: string
): Promise<string> {
  const codeHash = await sha256Hex(`${payload.nonce}:${payload.code}`);
  const payloadStr = JSON.stringify({
    purpose: 'signup_verify',
    name: payload.name,
    email: payload.email,
    ...(payload.birthDate ? { birthDate: payload.birthDate } : {}),
    passwordHash: payload.passwordHash,
    codeHash,
    nonce: payload.nonce,
    exp: payload.exp,
  });
  const payloadB64 = toBase64Url(new TextEncoder().encode(payloadStr));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64));
  return `${payloadB64}.${toBase64Url(new Uint8Array(sig))}`;
}

async function verifySignupVerifyToken(
  token: string,
  secret: string
): Promise<{
  name: string;
  email: string;
  birthDate?: string;
  passwordHash: string;
  codeHash: string;
  nonce: string;
  exp: number;
} | null> {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  try {
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const ok = await crypto.subtle.verify(
      'HMAC',
      key,
      fromBase64Url(sigB64),
      new TextEncoder().encode(payloadB64)
    );
    if (!ok) return null;
    const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadB64))) as {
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
  env: Env,
  toEmail: string,
  userName: string,
  subject: string,
  text: string,
  html: string
): Promise<void> {
  const resendKey = (env.RESEND_API_KEY || '').trim();
  if (resendKey) {
    const from = (env.EMAIL_FROM || '').trim() || 'EasyAI <support@easyaicode.nl>';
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

  const sendgridKey = (env.SENDGRID_API_KEY || '').trim();
  if (sendgridKey) {
    const fromParsed = parseFromAddress((env.EMAIL_FROM || '').trim() || 'EasyAI <support@easyaicode.nl>');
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

  const brevoKey = (env.BREVO_API_KEY || '').trim();
  if (brevoKey) {
    const fromParsed = parseFromAddress((env.EMAIL_FROM || '').trim() || 'EasyAI <support@easyaicode.nl>');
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

  throw new Error('No email delivery provider is configured.');
}

async function sendPasswordResetEmail(
  env: Env,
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

  await deliverEmail(env, toEmail, userName, subject, text, html);
}

async function sendSignupVerificationEmail(
  env: Env,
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

  await deliverEmail(env, toEmail, userName, subject, text, html);
}

async function sendAccountVerifiedEmail(
  env: Env,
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

  await deliverEmail(env, toEmail, cleanName, subject, text, html);
}

async function ensureAdminInKv(kv: KvNamespaceLike): Promise<StoredSyncAccount> {
  const raw = await kv.get(`acc:${OWNER_EMAIL}`);
  if (raw) {
    const parsed = JSON.parse(raw) as StoredSyncAccount;
    if (!parsed.recoveryKey) {
      parsed.recoveryKey = generateRecoveryKey();
      await kv.put(`acc:${OWNER_EMAIL}`, JSON.stringify(parsed));
    }
    return parsed;
  }
  const admin: StoredSyncAccount = {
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
    passwordHash: await sha256Hex('EasyAI-Admin!26'),
    recoveryKey: generateRecoveryKey(),
    usage: emptyUsage(),
  };
  await kv.put(`acc:${OWNER_EMAIL}`, JSON.stringify(admin));
  return admin;
}

async function ensureRecoveryKeyInKv(
  kv: KvNamespaceLike,
  acc: StoredSyncAccount
): Promise<string> {
  if (!acc.recoveryKey) {
    acc.recoveryKey = generateRecoveryKey();
    await kv.put(`acc:${acc.email}`, JSON.stringify(acc));
  }
  return acc.recoveryKey;
}

async function recordAccountInIndex(kv: KvNamespaceLike, email: string): Promise<void> {
  try {
    const raw = await kv.get('acc_index');
    const parsed = raw ? JSON.parse(raw) : [];
    const set = new Set<string>(Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : []);
    set.add(OWNER_EMAIL);
    set.add(email);
    await kv.put('acc_index', JSON.stringify(Array.from(set)));
  } catch {
    // Ignore index errors
  }
}

async function listAllAccountsInKv(kv: KvNamespaceLike): Promise<StoredSyncAccount[]> {
  await ensureAdminInKv(kv);
  const keySet = new Set<string>([`acc:${OWNER_EMAIL}`]);

  try {
    const indexRaw = await kv.get('acc_index');
    const parsed = indexRaw ? JSON.parse(indexRaw) : [];
    if (Array.isArray(parsed)) {
      for (const email of parsed) {
        if (typeof email === 'string' && email.trim()) {
          keySet.add(`acc:${email.trim().toLowerCase()}`);
        }
      }
    }
  } catch {
    // Ignore index parse errors
  }

  if (typeof kv.list === 'function') {
    try {
      let cursor: string | undefined;
      for (let page = 0; page < 10; page++) {
        const res = await kv.list(cursor ? { prefix: 'acc:', cursor } : { prefix: 'acc:' });
        for (const k of res.keys || []) {
          if (k.name) keySet.add(k.name);
        }
        if (res.list_complete || !res.cursor) break;
        cursor = res.cursor;
      }
    } catch {
      // Fallback to acc_index keys only
    }
  }

  const fetched = await Promise.all(
    Array.from(keySet).map(async (key) => {
      try {
        const raw = await kv.get(key);
        return raw ? (JSON.parse(raw) as StoredSyncAccount) : null;
      } catch {
        return null;
      }
    })
  );

  return fetched
    .filter((acc): acc is StoredSyncAccount => Boolean(acc && acc.email))
    .sort((a, b) => {
      if (a.email === OWNER_EMAIL) return -1;
      if (b.email === OWNER_EMAIL) return 1;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/health') {
      return Response.json({ ok: true, sync: Boolean(env.EASYAI_KV), kvBound: Boolean(env.EASYAI_KV) });
    }

    if (url.pathname.startsWith('/api/auth/')) {
      const kv = env.EASYAI_KV;
      const authSecret = (env.AUTH_SECRET || env.GEMINI_API_KEY || 'easyai-worker-sync-secret').trim();

      if (url.pathname === '/api/auth/request-password-reset' && request.method === 'POST') {
        if (!isEmailDeliveryConfigured(env)) {
          return Response.json(
            {
              synced: true,
              sent: false,
              emailNotConfigured: true,
              error:
                'Email sending is not enabled on this server yet. Add RESEND_API_KEY (or SENDGRID_API_KEY / BREVO_API_KEY) in Cloudflare Secrets so reset links can be delivered to your inbox.',
            },
            { status: 200 }
          );
        }
        try {
          const body = (await request.json().catch(() => ({}))) as { email?: string; name?: string };
          const rawEmail = String(body.email || '').trim().toLowerCase();
          const cleanEmail = rawEmail === 'admin' ? OWNER_EMAIL : rawEmail;
          const providedName = String(body.name || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 80);
          if (!cleanEmail || cleanEmail.length > 254) {
            return Response.json({ synced: true, sent: false, error: 'Enter a valid email address.' }, { status: 400 });
          }

          if (kv) {
            const acc =
              cleanEmail === OWNER_EMAIL
                ? await ensureAdminInKv(kv)
                : await kv
                    .get(`acc:${cleanEmail}`)
                    .then((r) => (r ? (JSON.parse(r) as StoredSyncAccount) : null));
            const recipientEmail =
              cleanEmail === OWNER_EMAIL ? (env.ADMIN_RESET_EMAIL || '').trim() : acc?.email || '';

            if (acc && recipientEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)) {
              const now = Date.now();
              if (!acc.lastResetEmailAt || now - acc.lastResetEmailAt > 30_000) {
                const nonce = generateRandomHex(16);
                const exp = now + 30 * 60 * 1000;
                const resetToken = await signPasswordResetToken(
                  cleanEmail,
                  nonce,
                  acc.passwordHash,
                  exp,
                  authSecret
                );
                const resetUrl = `${resolveTrustedOrigin(url, env)}/?reset_token=${encodeURIComponent(resetToken)}`;
                try {
                  await sendPasswordResetEmail(
                    env,
                    recipientEmail,
                    acc.name || providedName || 'there',
                    resetUrl
                  );
                  await kv.put(
                    `acc:${cleanEmail}`,
                    JSON.stringify({
                      ...acc,
                      resetNonce: nonce,
                      resetExpiresAt: exp,
                      lastResetEmailAt: now,
                    })
                  );
                } catch (err) {
                  console.error('Worker failed to send password reset email:', err);
                  return Response.json(
                    {
                      synced: true,
                      sent: false,
                      error: 'Could not send reset email. Check your email provider settings and try again.',
                    },
                    { status: 502 }
                  );
                }
              }
            }
          } else if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            const now = Date.now();
            const lastSent = recentLocalResetEmails.get(cleanEmail) || 0;
            if (!lastSent || now - lastSent > 30_000) {
              const nonce = generateRandomHex(16);
              const exp = now + 30 * 60 * 1000;
              const resetToken = await signPasswordResetToken(
                cleanEmail,
                nonce,
                LOCAL_RESET_PWD_SENTINEL,
                exp,
                authSecret
              );
              const resetUrl = `${resolveTrustedOrigin(url, env)}/?reset_token=${encodeURIComponent(resetToken)}`;
              try {
                await sendPasswordResetEmail(env, cleanEmail, providedName || 'there', resetUrl);
                if (recentLocalResetEmails.size > 500) {
                  recentLocalResetEmails.clear();
                }
                recentLocalResetEmails.set(cleanEmail, now);
              } catch (err) {
                console.error('Worker failed to send local-mode password reset email:', err);
                return Response.json(
                  {
                    synced: true,
                    sent: false,
                    error: 'Could not send reset email. Check your email provider settings and try again.',
                  },
                  { status: 502 }
                );
              }
            }
          }

          return Response.json({
            synced: true,
            sent: true,
            message: 'If an account exists for that email, we sent a password reset link.',
          });
        } catch {
          return Response.json({ synced: true, sent: false, error: 'Invalid request payload.' }, { status: 400 });
        }
      }

      if (url.pathname === '/api/auth/verify-reset-token' && request.method === 'GET') {
        const token = String(url.searchParams.get('token') || '').trim();
        const parsed = await verifyPasswordResetToken(token, authSecret);
        if (!parsed) {
          return Response.json(
            { synced: true, valid: false, error: 'This reset link is invalid or has expired.' },
            { status: 400 }
          );
        }
        if (!kv) {
          const expectedLocalFp = (await sha256Hex(LOCAL_RESET_PWD_SENTINEL)).slice(0, 16);
          if (!safeEqualStr(expectedLocalFp, parsed.pwdFp) || usedLocalResetNonces.has(parsed.nonce)) {
            return Response.json(
              { synced: true, valid: false, error: 'This reset link is invalid or has already been used.' },
              { status: 400 }
            );
          }
          return Response.json({
            synced: true,
            localOnly: true,
            valid: true,
            maskedEmail: maskEmailAddress(parsed.email),
          });
        }
        const acc =
          parsed.email === OWNER_EMAIL
            ? await ensureAdminInKv(kv)
            : await kv
                .get(`acc:${parsed.email}`)
                .then((r) => (r ? (JSON.parse(r) as StoredSyncAccount) : null));
        const pwdFp = acc ? (await sha256Hex(acc.passwordHash)).slice(0, 16) : '';
        if (
          !acc ||
          !acc.resetNonce ||
          !acc.resetExpiresAt ||
          acc.resetExpiresAt <= Date.now() ||
          !safeEqualStr(acc.resetNonce, parsed.nonce) ||
          !safeEqualStr(pwdFp, parsed.pwdFp)
        ) {
          return Response.json(
            { synced: true, valid: false, error: 'This reset link is invalid or has already been used.' },
            { status: 400 }
          );
        }
        return Response.json({ synced: true, valid: true, maskedEmail: maskEmailAddress(acc.email) });
      }

      if (url.pathname === '/api/auth/confirm-password-reset' && request.method === 'POST') {
        try {
          const body = (await request.json().catch(() => ({}))) as {
            token?: string;
            newPassword?: string;
          };
          const token = typeof body.token === 'string' ? body.token.trim() : '';
          const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
          if (newPassword.length < 4 || newPassword.length > 128) {
            return Response.json(
              { synced: true, error: 'New password must be 4 to 128 characters.' },
              { status: 400 }
            );
          }
          const parsed = await verifyPasswordResetToken(token, authSecret);
          if (!parsed) {
            return Response.json(
              { synced: true, error: 'This reset link is invalid or has expired.' },
              { status: 400 }
            );
          }
          if (!kv) {
            const expectedLocalFp = (await sha256Hex(LOCAL_RESET_PWD_SENTINEL)).slice(0, 16);
            if (!safeEqualStr(expectedLocalFp, parsed.pwdFp) || usedLocalResetNonces.has(parsed.nonce)) {
              return Response.json(
                { synced: true, error: 'This reset link is invalid or has already been used.' },
                { status: 400 }
              );
            }
            if (usedLocalResetNonces.size > 500) {
              usedLocalResetNonces.clear();
            }
            usedLocalResetNonces.add(parsed.nonce);
            return Response.json({
              synced: true,
              localOnly: true,
              resetEmail: parsed.email,
            });
          }
          const acc =
            parsed.email === OWNER_EMAIL
              ? await ensureAdminInKv(kv)
              : await kv
                  .get(`acc:${parsed.email}`)
                  .then((r) => (r ? (JSON.parse(r) as StoredSyncAccount) : null));
          const pwdFp = acc ? (await sha256Hex(acc.passwordHash)).slice(0, 16) : '';
          if (
            !acc ||
            !acc.resetNonce ||
            !acc.resetExpiresAt ||
            acc.resetExpiresAt <= Date.now() ||
            !safeEqualStr(acc.resetNonce, parsed.nonce) ||
            !safeEqualStr(pwdFp, parsed.pwdFp)
          ) {
            return Response.json(
              { synced: true, error: 'This reset link is invalid or has already been used.' },
              { status: 400 }
            );
          }
          const recoveryKey = await ensureRecoveryKeyInKv(kv, acc);
          const updated: StoredSyncAccount = {
            ...acc,
            passwordHash: await sha256Hex(newPassword),
            preProvisioned: false,
            recoveryKey,
            resetNonce: undefined,
            resetExpiresAt: undefined,
            updatedAt: Date.now(),
          };
          await kv.put(`acc:${parsed.email}`, JSON.stringify(updated));
          await recordAccountInIndex(kv, parsed.email);
          const sessionToken = await signSessionToken(parsed.email, authSecret);
          return Response.json({
            synced: true,
            token: sessionToken,
            recoveryKey,
            ...stripPassword(updated),
          });
        } catch {
          return Response.json({ synced: true, error: 'Invalid password reset payload.' }, { status: 400 });
        }
      }

      if (url.pathname === '/api/auth/register/request-code' && request.method === 'POST') {
        if (!isEmailDeliveryConfigured(env)) {
          return Response.json(
            {
              synced: true,
              sent: false,
              emailNotConfigured: true,
              error:
                'Email verification is not enabled on this server yet. Add RESEND_API_KEY (or SENDGRID_API_KEY / BREVO_API_KEY) in Cloudflare Secrets so verification codes can be delivered to your inbox.',
            },
            { status: 200 }
          );
        }
        try {
          const body = (await request.json().catch(() => ({}))) as {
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
            return Response.json({ synced: true, sent: false, error: 'Enter your full name.' }, { status: 400 });
          }
          if (!isValidBirthDate(cleanBirthDate)) {
            return Response.json(
              { synced: true, sent: false, error: 'Enter a valid birthday (not in the future).' },
              { status: 400 }
            );
          }
          if (!cleanEmail || cleanEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            return Response.json({ synced: true, sent: false, error: 'Enter a valid email address.' }, { status: 400 });
          }
          if (password.length < 4 || password.length > 128) {
            return Response.json(
              { synced: true, sent: false, error: 'Password must be 4 to 128 characters.' },
              { status: 400 }
            );
          }
          if (cleanEmail === 'admin' || cleanEmail === OWNER_EMAIL) {
            return Response.json(
              { synced: true, sent: false, error: 'An account with this email already exists. Please log in.' },
              { status: 409 }
            );
          }

          const now = Date.now();
          if (kv) {
            const existingRaw = await kv.get(`acc:${cleanEmail}`);
            if (existingRaw) {
              const existingAcc = JSON.parse(existingRaw) as StoredSyncAccount;
              if (!(existingAcc.preProvisioned && isUnclaimedPasswordHash(existingAcc.passwordHash))) {
                return Response.json(
                  { synced: true, sent: false, error: 'An account with this email already exists. Please log in.' },
                  { status: 409 }
                );
              }
            }
            const rlRaw = await kv.get(`signup_rl:${cleanEmail}`).catch(() => null);
            if (rlRaw) {
              try {
                const rl = JSON.parse(rlRaw) as { lastSentAt?: number };
                if (rl.lastSentAt && now - rl.lastSentAt < SIGNUP_RESEND_COOLDOWN_MS) {
                  const waitSec = Math.ceil((SIGNUP_RESEND_COOLDOWN_MS - (now - rl.lastSentAt)) / 1000);
                  return Response.json(
                    {
                      synced: true,
                      sent: false,
                      error: `Please wait ${waitSec}s before requesting another verification code.`,
                    },
                    { status: 429 }
                  );
                }
              } catch {
                // Ignore malformed rate-limit record
              }
            }
          } else {
            const lastSent = recentLocalSignupEmails.get(cleanEmail) || 0;
            if (lastSent && now - lastSent < SIGNUP_RESEND_COOLDOWN_MS) {
              const waitSec = Math.ceil((SIGNUP_RESEND_COOLDOWN_MS - (now - lastSent)) / 1000);
              return Response.json(
                {
                  synced: true,
                  sent: false,
                  error: `Please wait ${waitSec}s before requesting another verification code.`,
                },
                { status: 429 }
              );
            }
          }

          const code = generateSixDigitCode();
          const nonce = generateRandomHex(16);
          const exp = now + SIGNUP_CODE_TTL_MS;
          const challengeToken = await signSignupVerifyToken(
            {
              name: cleanName,
              email: cleanEmail,
              birthDate: cleanBirthDate,
              passwordHash: await sha256Hex(password),
              code,
              nonce,
              exp,
            },
            authSecret
          );

          try {
            await sendSignupVerificationEmail(env, cleanEmail, cleanName, code);
          } catch (err) {
            console.error('Worker failed to send signup verification email:', err);
            return Response.json(
              {
                synced: true,
                sent: false,
                error: 'Could not send verification email. Check your email provider settings and try again.',
              },
              { status: 502 }
            );
          }

          if (kv) {
            await kv.put(`signup_ch:${nonce}`, JSON.stringify({ attempts: 0, used: false, exp }));
            await kv.put(`signup_rl:${cleanEmail}`, JSON.stringify({ lastSentAt: now }));
          } else {
            if (localSignupChallenges.size > 500) {
              for (const [k, v] of localSignupChallenges.entries()) {
                if (v.exp <= now || v.used) localSignupChallenges.delete(k);
              }
              if (localSignupChallenges.size > 500) localSignupChallenges.clear();
            }
            localSignupChallenges.set(nonce, { attempts: 0, used: false, exp });
            if (recentLocalSignupEmails.size > 500) recentLocalSignupEmails.clear();
            recentLocalSignupEmails.set(cleanEmail, now);
          }

          return Response.json({
            synced: true,
            sent: true,
            localOnly: !kv,
            challengeToken,
            maskedEmail: maskEmailAddress(cleanEmail),
          });
        } catch {
          return Response.json({ synced: true, sent: false, error: 'Invalid request payload.' }, { status: 400 });
        }
      }

      if (url.pathname === '/api/auth/register/verify-code' && request.method === 'POST') {
        try {
          const body = (await request.json().catch(() => ({}))) as {
            challengeToken?: string;
            code?: string;
            usage?: Partial<SyncedUsage>;
            callMeName?: string;
          };
          const challengeToken = typeof body.challengeToken === 'string' ? body.challengeToken.trim() : '';
          const cleanCode = String(body.code || '').replace(/\s+/g, '');

          if (!/^\d{6}$/.test(cleanCode)) {
            return Response.json(
              { synced: true, error: 'Enter the 6-digit verification code from your email.' },
              { status: 400 }
            );
          }

          const parsed = await verifySignupVerifyToken(challengeToken, authSecret);
          if (!parsed) {
            return Response.json(
              {
                synced: true,
                error: 'This verification code is invalid or has expired. Request a new code to continue.',
              },
              { status: 400 }
            );
          }

          let tracker: { attempts: number; used: boolean; exp: number } = {
            attempts: 0,
            used: false,
            exp: parsed.exp,
          };
          if (kv) {
            const rawTracker = await kv.get(`signup_ch:${parsed.nonce}`).catch(() => null);
            if (rawTracker) {
              try {
                const parsedTracker = JSON.parse(rawTracker) as { attempts?: number; used?: boolean; exp?: number };
                tracker = {
                  attempts: Number(parsedTracker.attempts) || 0,
                  used: Boolean(parsedTracker.used),
                  exp: Number(parsedTracker.exp) || parsed.exp,
                };
              } catch {
                // Keep default
              }
            }
          } else {
            tracker = localSignupChallenges.get(parsed.nonce) || tracker;
          }

          if (tracker.used) {
            return Response.json(
              {
                synced: true,
                error: 'This verification code has already been used. Request a new code if needed.',
              },
              { status: 400 }
            );
          }
          if (tracker.attempts >= MAX_SIGNUP_VERIFY_ATTEMPTS) {
            return Response.json(
              {
                synced: true,
                error: 'Too many incorrect code attempts. Please request a new verification code.',
              },
              { status: 429 }
            );
          }

          const candidateHash = await sha256Hex(`${parsed.nonce}:${cleanCode}`);
          if (!safeEqualStr(candidateHash, parsed.codeHash)) {
            tracker.attempts += 1;
            if (tracker.attempts >= MAX_SIGNUP_VERIFY_ATTEMPTS) {
              tracker.used = true;
            }
            if (kv) {
              await kv.put(`signup_ch:${parsed.nonce}`, JSON.stringify(tracker));
            } else {
              localSignupChallenges.set(parsed.nonce, tracker);
            }
            return Response.json(
              {
                synced: true,
                error:
                  tracker.attempts >= MAX_SIGNUP_VERIFY_ATTEMPTS
                    ? 'Too many incorrect code attempts. Please request a new verification code.'
                    : 'Incorrect verification code. Please check your email and try again.',
              },
              { status: 400 }
            );
          }

          tracker.used = true;
          if (kv) {
            await kv.put(`signup_ch:${parsed.nonce}`, JSON.stringify(tracker));
          } else {
            localSignupChallenges.set(parsed.nonce, tracker);
          }

          if (parsed.email === 'admin' || parsed.email === OWNER_EMAIL) {
            return Response.json(
              { synced: true, error: 'An account with this email already exists. Please log in.' },
              { status: 409 }
            );
          }

          if (!kv) {
            if (isEmailDeliveryConfigured(env)) {
              try {
                await sendAccountVerifiedEmail(
                  env,
                  parsed.email,
                  parsed.name,
                  resolveTrustedOrigin(url, env)
                );
              } catch (err) {
                console.error('Failed to send account verified confirmation email:', err);
              }
            }
            return Response.json({
              synced: true,
              localOnly: true,
              verifiedAccount: {
                name: parsed.name,
                email: parsed.email,
                ...(parsed.birthDate ? { birthDate: parsed.birthDate } : {}),
              },
            });
          }

          const existingRaw = await kv.get(`acc:${parsed.email}`);
          const existingAcc = existingRaw ? (JSON.parse(existingRaw) as StoredSyncAccount) : null;
          if (existingAcc && !(existingAcc.preProvisioned && isUnclaimedPasswordHash(existingAcc.passwordHash))) {
            return Response.json(
              { synced: true, error: 'An account with this email already exists. Please log in.' },
              { status: 409 }
            );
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
          await kv.put(`acc:${parsed.email}`, JSON.stringify(acc));
          await recordAccountInIndex(kv, parsed.email);
          if (isEmailDeliveryConfigured(env)) {
            try {
              await sendAccountVerifiedEmail(
                env,
                parsed.email,
                parsed.name,
                resolveTrustedOrigin(url, env)
              );
            } catch (err) {
              console.error('Failed to send account verified confirmation email:', err);
            }
          }
          const token = await signSessionToken(parsed.email, authSecret);
          return Response.json({ synced: true, token, recoveryKey, ...stripPassword(acc) });
        } catch {
          return Response.json({ synced: true, error: 'Invalid verification payload.' }, { status: 400 });
        }
      }

      if (!kv) {
        return Response.json({ synced: false });
      }

      if (url.pathname === '/api/auth/claim-local' && request.method === 'POST') {
        try {
          const body = (await request.json().catch(() => ({}))) as {
            name?: string;
            email?: string;
            recoveryKey?: string;
            callMeName?: string;
            avatarUrl?: string;
            usage?: Partial<SyncedUsage>;
          };
          const cleanEmail = String(body.email || '').trim().toLowerCase();
          if (!cleanEmail || cleanEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            return Response.json({ synced: true, error: 'Valid email is required.' }, { status: 400 });
          }
          if (cleanEmail === 'admin' || cleanEmail === OWNER_EMAIL) {
            return Response.json({ synced: true, error: 'Owner account requires password login.' }, { status: 403 });
          }
          const suppliedKey = String(body.recoveryKey || '').trim();
          if (suppliedKey.length < 12 || suppliedKey.length > 128) {
            return Response.json({ synced: true, error: 'Recovery key required.' }, { status: 400 });
          }
          const parsedAvatar = sanitizeAvatarUrl(body.avatarUrl);
          if (parsedAvatar === null) {
            return Response.json({ synced: true, error: 'Invalid avatar format.' }, { status: 400 });
          }

          const existingRaw = await kv.get(`acc:${cleanEmail}`);
          const existingAcc = existingRaw ? (JSON.parse(existingRaw) as StoredSyncAccount) : null;
          if (existingAcc && !(existingAcc.preProvisioned && isUnclaimedPasswordHash(existingAcc.passwordHash))) {
            return Response.json({ synced: true, alreadyExists: true });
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

          await kv.put(`acc:${cleanEmail}`, JSON.stringify(acc));
          await recordAccountInIndex(kv, cleanEmail);
          const token = await signSessionToken(cleanEmail, authSecret);
          return Response.json({ synced: true, token, recoveryKey, ...stripPassword(acc) });
        } catch {
          return Response.json({ synced: true, error: 'Invalid local claim payload.' }, { status: 400 });
        }
      }

      if (url.pathname === '/api/auth/register' && request.method === 'POST') {
        try {
          const body = (await request.json()) as {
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
            return Response.json(
              { synced: true, error: 'Enter your name, a valid email, and a password (min 4 characters).' },
              { status: 400 }
            );
          }
          if (cleanEmail === 'admin' || cleanEmail === 'admin@easyai.app') {
            return Response.json(
              { synced: true, error: 'An account with this email already exists. Please log in.' },
              { status: 409 }
            );
          }
          const existingRaw = await kv.get(`acc:${cleanEmail}`);
          const existingAcc = existingRaw ? (JSON.parse(existingRaw) as StoredSyncAccount) : null;
          if (existingAcc && !(existingAcc.preProvisioned && isUnclaimedPasswordHash(existingAcc.passwordHash))) {
            return Response.json(
              { synced: true, error: 'An account with this email already exists. Please log in.' },
              { status: 409 }
            );
          }
          const now = Date.now();
          const recoveryKey = existingAcc?.recoveryKey || generateRecoveryKey();
          const acc: StoredSyncAccount = existingAcc
            ? {
                ...existingAcc,
                name: cleanName,
                updatedAt: now,
                callMeName: String(body.callMeName || existingAcc.callMeName || '').trim(),
                passwordHash: await sha256Hex(password),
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
                passwordHash: await sha256Hex(password),
                preProvisioned: false,
                recoveryKey,
                usage: mergeUsageStats(emptyUsage(), body.usage),
              };
          await kv.put(`acc:${cleanEmail}`, JSON.stringify(acc));
          await recordAccountInIndex(kv, cleanEmail);
          const token = await signSessionToken(cleanEmail, authSecret);
          return Response.json({ synced: true, token, recoveryKey, ...stripPassword(acc) });
        } catch {
          return Response.json({ synced: true, error: 'Invalid registration payload.' }, { status: 400 });
        }
      }

      if (url.pathname === '/api/auth/login' && request.method === 'POST') {
        try {
          const body = (await request.json()) as {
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
          const pwHash = await sha256Hex(password);
          const pwTrimHash = await sha256Hex(password.trim());

          let acc: StoredSyncAccount | null = null;
          if (cleanEmail === 'admin@easyai.app') {
            acc = await ensureAdminInKv(kv);
          } else {
            const raw = await kv.get(`acc:${cleanEmail}`);
            if (raw) acc = JSON.parse(raw) as StoredSyncAccount;
          }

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
            await kv.put(`acc:${cleanEmail}`, JSON.stringify(acc));
            await recordAccountInIndex(kv, cleanEmail);
          }

          if (
            !acc ||
            isUnclaimedPasswordHash(acc.passwordHash) ||
            (acc.passwordHash !== pwHash && acc.passwordHash !== pwTrimHash)
          ) {
            return Response.json({ synced: true, error: 'Incorrect email or password.' }, { status: 401 });
          }

          const recoveryKey = await ensureRecoveryKeyInKv(kv, acc);
          const token = await signSessionToken(cleanEmail, authSecret);
          return Response.json({ synced: true, token, recoveryKey, ...stripPassword(acc) });
        } catch {
          return Response.json({ synced: true, error: 'Invalid login payload.' }, { status: 400 });
        }
      }

      if (url.pathname === '/api/auth/reset-password' && request.method === 'POST') {
        try {
          const body = (await request.json()) as {
            email?: string;
            newPassword?: string;
            currentPassword?: string;
            recoveryKey?: string;
          };
          const rawEmail = String(body.email || '').trim().toLowerCase();
          const cleanEmail = rawEmail === 'admin' ? OWNER_EMAIL : rawEmail;
          const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
          if (!cleanEmail) {
            return Response.json({ synced: true, error: 'Email or username is required.' }, { status: 400 });
          }
          if (newPassword.length < 4 || newPassword.length > 128) {
            return Response.json(
              { synced: true, error: 'New password must be 4 to 128 characters.' },
              { status: 400 }
            );
          }

          const acc =
            cleanEmail === OWNER_EMAIL
              ? await ensureAdminInKv(kv)
              : await kv
                  .get(`acc:${cleanEmail}`)
                  .then((r) => (r ? (JSON.parse(r) as StoredSyncAccount) : null));
          if (!acc) {
            return Response.json({ synced: true, error: 'No account found for that email.' }, { status: 404 });
          }

          const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
          const suppliedKey = typeof body.recoveryKey === 'string' ? body.recoveryKey.trim() : '';
          const hasValidCurrent =
            Boolean(currentPassword) &&
            !isUnclaimedPasswordHash(acc.passwordHash) &&
            (acc.passwordHash === (await sha256Hex(currentPassword)) ||
              acc.passwordHash === (await sha256Hex(currentPassword.trim())));
          const hasValidRecovery =
            Boolean(suppliedKey) && Boolean(acc.recoveryKey) && safeEqualStr(suppliedKey, acc.recoveryKey || '');

          if (!hasValidCurrent && !hasValidRecovery) {
            return Response.json(
              {
                synced: true,
                error: 'Enter your current password or valid recovery key to reset this password.',
              },
              { status: 401 }
            );
          }

          const recoveryKey = await ensureRecoveryKeyInKv(kv, acc);
          const updated: StoredSyncAccount = {
            ...acc,
            passwordHash: await sha256Hex(newPassword),
            preProvisioned: false,
            recoveryKey,
            resetNonce: undefined,
            resetExpiresAt: undefined,
            updatedAt: Date.now(),
          };
          await kv.put(`acc:${cleanEmail}`, JSON.stringify(updated));
          await recordAccountInIndex(kv, cleanEmail);
          const token = await signSessionToken(cleanEmail, authSecret);
          return Response.json({ synced: true, token, recoveryKey, ...stripPassword(updated) });
        } catch {
          return Response.json({ synced: true, error: 'Invalid password reset payload.' }, { status: 400 });
        }
      }



      const authHeader = request.headers.get('Authorization') || '';
      const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const authedEmail = bearer ? await verifySessionToken(bearer, authSecret) : null;
      if (!authedEmail) {
        return Response.json({ synced: true, error: 'Unauthorized.' }, { status: 401 });
      }

      if (url.pathname === '/api/auth/me' && request.method === 'GET') {
        const acc =
          authedEmail === 'admin@easyai.app'
            ? await ensureAdminInKv(kv)
            : (() => kv.get(`acc:${authedEmail}`).then((r) => (r ? (JSON.parse(r) as StoredSyncAccount) : null)))();
        const resolved = await acc;
        if (!resolved) {
          return Response.json({ synced: true, error: 'Account not found.' }, { status: 404 });
        }
        const recoveryKey = await ensureRecoveryKeyInKv(kv, resolved);
        return Response.json({ synced: true, recoveryKey, ...stripPassword(resolved) });
      }

      if (url.pathname === '/api/auth/change-password' && request.method === 'POST') {
        const body = (await request.json().catch(() => ({}))) as {
          currentPassword?: string;
          newPassword?: string;
        };
        const current =
          authedEmail === OWNER_EMAIL
            ? await ensureAdminInKv(kv)
            : await kv
                .get(`acc:${authedEmail}`)
                .then((r) => (r ? (JSON.parse(r) as StoredSyncAccount) : null));
        if (!current) {
          return Response.json({ synced: true, error: 'Account not found.' }, { status: 404 });
        }
        const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
        const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
        if (newPassword.length < 4 || newPassword.length > 128) {
          return Response.json(
            { synced: true, error: 'New password must be 4 to 128 characters.' },
            { status: 400 }
          );
        }
        if (
          current.passwordHash !== (await sha256Hex(currentPassword)) &&
          current.passwordHash !== (await sha256Hex(currentPassword.trim()))
        ) {
          return Response.json({ synced: true, error: 'Current password is incorrect.' }, { status: 401 });
        }
        const recoveryKey = await ensureRecoveryKeyInKv(kv, current);
        const updated: StoredSyncAccount = {
          ...current,
          passwordHash: await sha256Hex(newPassword),
          recoveryKey,
          updatedAt: Date.now(),
        };
        await kv.put(`acc:${authedEmail}`, JSON.stringify(updated));
        await recordAccountInIndex(kv, authedEmail);
        return Response.json({ synced: true, ok: true, recoveryKey });
      }

      if (url.pathname === '/api/auth/recovery-key/rotate' && request.method === 'POST') {
        const current =
          authedEmail === OWNER_EMAIL
            ? await ensureAdminInKv(kv)
            : await kv
                .get(`acc:${authedEmail}`)
                .then((r) => (r ? (JSON.parse(r) as StoredSyncAccount) : null));
        if (!current) {
          return Response.json({ synced: true, error: 'Account not found.' }, { status: 404 });
        }
        const recoveryKey = generateRecoveryKey();
        const updated: StoredSyncAccount = {
          ...current,
          recoveryKey,
          updatedAt: Date.now(),
        };
        await kv.put(`acc:${authedEmail}`, JSON.stringify(updated));
        return Response.json({ synced: true, recoveryKey });
      }

      if (url.pathname === '/api/auth/sync' && request.method === 'POST') {
        const body = (await request.json().catch(() => ({}))) as {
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
          return Response.json(
            {
              synced: true,
              error: 'Profile photo must be a valid PNG, JPG, WebP, or GIF image under 150 KB.',
            },
            { status: 400 }
          );
        }

        const current =
          authedEmail === OWNER_EMAIL
            ? await ensureAdminInKv(kv)
            : await kv.get(`acc:${authedEmail}`).then((r) => (r ? (JSON.parse(r) as StoredSyncAccount) : null));
        if (!current) {
          return Response.json({ synced: true, error: 'Account not found.' }, { status: 404 });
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
          callMeName:
            typeof body.callMeName === 'string' ? body.callMeName.trim() : current.callMeName || '',
          avatarUrl: parsedAvatar !== undefined ? parsedAvatar : current.avatarUrl || '',
          plan: nextPlan,
          billingCycle:
            body.billingCycle === 'annual'
              ? 'annual'
              : body.billingCycle === 'monthly'
                ? 'monthly'
                : current.billingCycle,
          usage: nextUsage,
          updatedAt: Date.now(),
        };
        await kv.put(`acc:${authedEmail}`, JSON.stringify(updated));
        await recordAccountInIndex(kv, authedEmail);
        return Response.json({ synced: true, ...stripPassword(updated) });
      }
    }

    if (url.pathname.startsWith('/api/admin/')) {
      const kv = env.EASYAI_KV;
      if (!kv) {
        return Response.json({ synced: false });
      }
      const authSecret = (env.AUTH_SECRET || env.GEMINI_API_KEY || 'easyai-worker-sync-secret').trim();
      const authHeader = request.headers.get('Authorization') || '';
      const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const authedEmail = bearer ? await verifySessionToken(bearer, authSecret) : null;
      if (!authedEmail) {
        return Response.json({ synced: true, error: 'Unauthorized.' }, { status: 401 });
      }
      if (authedEmail !== OWNER_EMAIL) {
        return Response.json({ synced: true, error: 'Owner account access only.' }, { status: 403 });
      }

      if (url.pathname === '/api/admin/users' && request.method === 'GET') {
        const list = await listAllAccountsInKv(kv);
        const users = list.map((acc) => ({ ...stripPassword(acc), updatedAt: acc.updatedAt }));
        return Response.json({ synced: true, users });
      }

      if (url.pathname === '/api/admin/users/update' && request.method === 'POST') {
        const body = (await request.json().catch(() => ({}))) as {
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
          return Response.json({ synced: true, error: 'Target user email is required.' }, { status: 400 });
        }

        const current =
          targetEmail === OWNER_EMAIL
            ? await ensureAdminInKv(kv)
            : await kv.get(`acc:${targetEmail}`).then((r) => (r ? (JSON.parse(r) as StoredSyncAccount) : null));
        if (!current) {
          return Response.json({ synced: true, error: 'User account not found.' }, { status: 404 });
        }

        let nextPasswordHash = current.passwordHash;
        if (typeof body.newPassword === 'string' && body.newPassword.length > 0) {
          if (body.newPassword.length < 4 || body.newPassword.length > 128) {
            return Response.json(
              { synced: true, error: 'New password must be 4 to 128 characters.' },
              { status: 400 }
            );
          }
          nextPasswordHash = await sha256Hex(body.newPassword);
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
        await kv.put(`acc:${targetEmail}`, JSON.stringify(updated));
        await recordAccountInIndex(kv, targetEmail);
        return Response.json({
          synced: true,
          user: { ...stripPassword(updated), updatedAt: updated.updatedAt },
        });
      }

      if (url.pathname === '/api/admin/users/provision' && request.method === 'POST') {
        const body = (await request.json().catch(() => ({}))) as {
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
          return Response.json({ synced: true, error: 'Enter a valid customer email address.' }, { status: 400 });
        }

        const existing =
          targetEmail === OWNER_EMAIL
            ? await ensureAdminInKv(kv)
            : await kv.get(`acc:${targetEmail}`).then((r) => (r ? (JSON.parse(r) as StoredSyncAccount) : null));

        const hasPassword = typeof body.newPassword === 'string' && body.newPassword.length > 0;
        if (hasPassword && (body.newPassword!.length < 4 || body.newPassword!.length > 128)) {
          return Response.json(
            { synced: true, error: 'Password must be 4 to 128 characters.' },
            { status: 400 }
          );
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
              passwordHash: hasPassword ? await sha256Hex(body.newPassword!) : existing.passwordHash,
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
              passwordHash: hasPassword ? await sha256Hex(body.newPassword!) : UNCLAIMED_LOCAL_PWD_MARKER,
              preProvisioned: !hasPassword,
              recoveryKey: generateRecoveryKey(),
              usage: emptyUsage(),
            };

        await kv.put(`acc:${targetEmail}`, JSON.stringify(nextAcc));
        await recordAccountInIndex(kv, targetEmail);
        return Response.json({
          synced: true,
          created: !existing,
          user: { ...stripPassword(nextAcc), updatedAt: nextAcc.updatedAt },
        });
      }
    }

    if (url.pathname === '/api/desktop-download/info' && request.method === 'GET') {
      const exeUrl = (env.DESKTOP_EXE_URL || '').trim();
      return Response.json({
        available: Boolean(exeUrl),
        filename: 'EasyAI.exe',
        url: exeUrl ? '/api/desktop-download' : null,
      });
    }

    if (url.pathname === '/api/desktop-download' && request.method === 'GET') {
      const exeUrl = (env.DESKTOP_EXE_URL || '').trim();
      if (!exeUrl) {
        return Response.json(
          { error: 'Windows .exe installer is not published yet.' },
          { status: 404 }
        );
      }
      return Response.redirect(exeUrl, 302);
    }

    if (url.pathname === '/api/title' && request.method === 'POST') {
      try {
        const body = (await request.json()) as { prompt?: string };
        if (!body.prompt || !body.prompt.trim()) {
          return Response.json({ title: 'New conversation' });
        }
        const ai = getAiClient(env);
        const response = await ai.models.generateContent({
          model: FALLBACK_MODEL,
          contents: `Summarize the following user prompt into a concise, natural 3 to 5 word conversation title in title case. Do not use quotes, punctuation, or prefixes.\n\nPrompt: ${body.prompt.slice(0, 600)}`,
        });
        const raw = (response.text ?? '').trim().replace(/^["']|["']$/g, '');
        return Response.json({ title: raw || 'New conversation' });
      } catch {
        return Response.json({ title: 'New conversation' });
      }
    }

    if (url.pathname === '/api/chat' && request.method === 'POST') {
      let body: ChatRequestBody;
      try {
        body = (await request.json()) as ChatRequestBody;
      } catch {
        return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
      }

      if (!body || !Array.isArray(body.messages) || body.messages.length === 0) {
        return Response.json({ error: 'Messages array is required.' }, { status: 400 });
      }

      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        async start(controller) {
          const sendEvent = (payload: Record<string, unknown>) => {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
          };

          try {
            const ai = getAiClient(env);
            const preset = body.preset || 'balanced';
            const extendedThinking = Boolean(body.extendedThinking);
            const presetConfig = mapPresetToConfig(preset, extendedThinking);
            const systemInstruction = buildSystemInstruction(body);
            const attempts = buildStreamAttempts(
              presetConfig,
              systemInstruction,
              Boolean(body.webSearch)
            );

            let contents = toGeminiContents(body.messages);
            const seenUris = new Set<string>();
            const collectedSources: Array<{ uri: string; title: string }> = [];
            let latestUsage: {
              inputTokens: number;
              outputTokens: number;
              totalTokens: number;
            } | null = null;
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
                const aiStream = await ai.models.generateContentStream({
                  model: targetModel,
                  contents: overrideContents,
                  config: {
                    ...targetConfig,
                    abortSignal: attemptController.signal,
                  },
                });

                for await (const chunk of aiStream) {
                  const candidate = chunk.candidates?.[0];
                  const parts = candidate?.content?.parts;

                  if (Array.isArray(parts)) {
                    for (const part of parts) {
                      const p = part as { text?: string; thought?: boolean };
                      if (typeof p.text === 'string' && p.text.length > 0) {
                        clearTimer();
                        hasEmittedContent = true;
                        sendEvent({
                          type: p.thought ? 'thought' : 'text',
                          text: p.text,
                        });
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
                      outputTokens:
                        (usageMeta.candidatesTokenCount ?? 0) + (usageMeta.thoughtsTokenCount ?? 0),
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

                if (!hasEmittedContent) {
                  throw new Error('Empty response received from model.');
                }
              } finally {
                clearTimer();
              }
            };

            let lastErr: unknown = null;
            let strippedMedia = false;

            for (let i = 0; i < attempts.length; i++) {
              const attempt = attempts[i];
              try {
                await runStream(attempt.model, attempt.config, attempt.timeoutMs, contents);
                lastErr = null;
                break;
              } catch (err: unknown) {
                lastErr = err;
                if (hasEmittedContent) {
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

            if (lastErr && !hasEmittedContent) {
              throw lastErr;
            }

            if (latestUsage) {
              sendEvent({ type: 'usage', usage: latestUsage });
            }
            sendEvent({ type: 'done' });
          } catch (err: unknown) {
            sendEvent({ type: 'error', message: formatFriendlyError(err) });
          } finally {
            controller.close();
          }
        },
      });

      return new Response(stream, {
        headers: {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
        },
      });
    }

    if (env.ASSETS) {
      const assetRes = await env.ASSETS.fetch(request);
      if (assetRes.status === 404 && request.method === 'GET') {
        const indexUrl = new URL('/index.html', request.url);
        return env.ASSETS.fetch(new Request(indexUrl, request));
      }
      return assetRes;
    }

    return new Response('Not found', { status: 404 });
  },
};
