import 'dotenv/config';
import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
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

function mapPresetToConfig(preset: ModelPresetId, extendedThinking: boolean): {
  model: string;
  thinkingLevel?: ThinkingLevel;
  includeThoughts?: boolean;
} {
  if (preset === 'swift') {
    return {
      model: 'gemini-3.5-flash-lite',
    };
  }
  if (preset === 'max') {
    return {
      model: 'gemini-4-hydrogen',
      thinkingLevel: ThinkingLevel.XHIGH,
      includeThoughts: true,
    };
  }
  if (preset === 'deep' || extendedThinking) {
    return {
      model: 'gemini-4-hydrogen',
      thinkingLevel: ThinkingLevel.HIGH,
      includeThoughts: true,
    };
  }
  return {
    model: 'gemini-4-hydrogen',
    thinkingLevel: ThinkingLevel.LOW,
    includeThoughts: false,
  };
}

function toGeminiContents(messages: IncomingMessage[]) {
  return messages.map((msg) => {
    const parts: Array<Record<string, unknown>> = [];

    if (msg.attachments && msg.attachments.length > 0) {
      for (const att of msg.attachments) {
        if (att.kind === 'image' || att.kind === 'pdf') {
          parts.push({
            inlineData: {
              mimeType: att.mimeType,
              data: att.data,
            },
          });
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

const FALLBACK_MODEL = 'gemini-3.5-flash-lite';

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

  return clean || 'Unexpected error while generating a response.';
}

interface SyncedUsage {
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  messagesCount: number;
  periodStart: number;
}

interface StoredSyncAccount {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'user';
  plan: 'free' | 'pro' | 'max';
  billingCycle: 'monthly' | 'annual';
  createdAt: number;
  updatedAt: number;
  callMeName?: string;
  passwordHash: string;
  usage: SyncedUsage;
}

const ACCOUNTS_STORE_DIR = path.resolve(__dirname, '.data');
const ACCOUNTS_STORE_PATH = path.join(ACCOUNTS_STORE_DIR, 'accounts.json');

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
  if (!map['admin@easyai.app']) {
    map['admin@easyai.app'] = {
      id: 'usr_admin',
      name: 'EasyAI Admin',
      email: 'admin@easyai.app',
      role: 'admin',
      plan: 'max',
      billingCycle: 'monthly',
      createdAt: 1735689600000,
      updatedAt: Date.now(),
      callMeName: '',
      passwordHash: sha256Hex('EasyAI-Admin!26'),
      usage: emptyUsage(),
    };
    writeAccountsStore(map);
  }
  return map;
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
  const { passwordHash: _omit, usage, callMeName, ...account } = acc;
  return {
    account,
    usage: usage || emptyUsage(),
    callMeName: callMeName || '',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, sync: true });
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
    if (cleanEmail === 'admin' || store[cleanEmail]) {
      res.status(409).json({ synced: true, error: 'An account with this email already exists. Please log in.' });
      return;
    }
    const now = Date.now();
    const acc: StoredSyncAccount = {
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
      usage: mergeUsageStats(emptyUsage(), body.usage),
    };
    store[cleanEmail] = acc;
    writeAccountsStore(store);
    res.json({ synced: true, token: signSessionToken(cleanEmail), ...stripPassword(acc) });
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
    if (!acc && body.localMigration && cleanEmail && password.length >= 4) {
      const now = Date.now();
      acc = {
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
        usage: mergeUsageStats(emptyUsage(), body.localMigration.usage),
      };
      store[cleanEmail] = acc;
      writeAccountsStore(store);
    }

    if (!acc || (acc.passwordHash !== pwHash && acc.passwordHash !== pwTrimHash)) {
      res.status(401).json({ synced: true, error: 'Incorrect email or password.' });
      return;
    }

    res.json({ synced: true, token: signSessionToken(cleanEmail), ...stripPassword(acc) });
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
    res.json({ synced: true, ...stripPassword(acc) });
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
      plan?: 'free' | 'pro' | 'max';
      billingCycle?: 'monthly' | 'annual';
      usage?: Partial<SyncedUsage>;
      resetUsage?: boolean;
    };
    const updated: StoredSyncAccount = {
      ...current,
      name: typeof body.name === 'string' && body.name.trim() ? body.name.trim() : current.name,
      callMeName: typeof body.callMeName === 'string' ? body.callMeName.trim() : current.callMeName || '',
      plan: body.plan || current.plan,
      billingCycle: body.billingCycle || current.billingCycle,
      usage: mergeUsageStats(current.usage || emptyUsage(), body.usage, body.resetUsage),
      updatedAt: Date.now(),
    };
    store[authedEmail] = updated;
    writeAccountsStore(store);
    res.json({ synced: true, ...stripPassword(updated) });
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
      const { model, thinkingLevel, includeThoughts } = mapPresetToConfig(preset, extendedThinking);

      const systemInstruction = buildSystemInstruction(body);
      const primaryConfig: Record<string, unknown> = { systemInstruction };

      if (thinkingLevel) {
        primaryConfig.thinkingConfig = {
          thinkingLevel,
          includeThoughts: Boolean(includeThoughts),
        };
      }

      if (body.webSearch) {
        primaryConfig.tools = [{ googleSearch: {} }];
      }

      const contents = toGeminiContents(body.messages);
      const seenUris = new Set<string>();
      const collectedSources: Array<{ uri: string; title: string }> = [];
      let latestUsage: { inputTokens: number; outputTokens: number; totalTokens: number } | null = null;
      let hasEmittedContent = false;

      const runStream = async (targetModel: string, targetConfig: Record<string, unknown>) => {
        const stream = await ai.models.generateContentStream({
          model: targetModel,
          contents,
          config: targetConfig,
        });

        for await (const chunk of stream) {
          if (aborted) break;

          const candidate = chunk.candidates?.[0];
          const parts = candidate?.content?.parts;

          if (Array.isArray(parts)) {
            for (const part of parts) {
              const p = part as { text?: string; thought?: boolean };
              if (typeof p.text === 'string' && p.text.length > 0) {
                hasEmittedContent = true;
                if (p.thought) {
                  sendEvent({ type: 'thought', text: p.text });
                } else {
                  sendEvent({ type: 'text', text: p.text });
                }
              }
            }
          } else if (typeof chunk.text === 'string' && chunk.text.length > 0) {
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
      };

      try {
        await runStream(model, primaryConfig);
      } catch (primaryErr: unknown) {
        if (!aborted && !hasEmittedContent && model !== FALLBACK_MODEL && isQuotaOrRateLimitError(primaryErr)) {
          const fallbackConfig: Record<string, unknown> = { systemInstruction };
          if (body.webSearch) {
            fallbackConfig.tools = [{ googleSearch: {} }];
          }
          try {
            await runStream(FALLBACK_MODEL, fallbackConfig);
          } catch (fallbackErr: unknown) {
            if (!aborted && !hasEmittedContent && body.webSearch && !isQuotaOrRateLimitError(fallbackErr)) {
              await runStream(FALLBACK_MODEL, { systemInstruction });
            } else {
              throw fallbackErr;
            }
          }
        } else {
          throw primaryErr;
        }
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
