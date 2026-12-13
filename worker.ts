import { GoogleGenAI, ThinkingLevel } from '@google/genai';

interface KvNamespaceLike {
  get: (key: string) => Promise<string | null>;
  put: (key: string, value: string) => Promise<void>;
}

interface Env {
  GEMINI_API_KEY?: string;
  DESKTOP_EXE_URL?: string;
  AUTH_SECRET?: string;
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

function mapPresetToConfig(preset: ModelPresetId, extendedThinking: boolean): {
  model: string;
  thinkingLevel?: ThinkingLevel;
  includeThoughts?: boolean;
} {
  if (preset === 'swift') {
    return { model: 'gemini-3.5-flash-lite' };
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

function getAiClient(env: Env): GoogleGenAI {
  if (!env.GEMINI_API_KEY) {
    throw new Error(
      'GEMINI_API_KEY is not set in Cloudflare. Open your Cloudflare project > Settings > Variables and Secrets, add GEMINI_API_KEY (for both Production and Preview), and redeploy.'
    );
  }
  return new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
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

function stripPassword(acc: StoredSyncAccount) {
  const { passwordHash: _omit, usage, callMeName, ...account } = acc;
  return {
    account,
    usage: usage || emptyUsage(),
    callMeName: callMeName || '',
  };
}

async function ensureAdminInKv(kv: KvNamespaceLike): Promise<StoredSyncAccount> {
  const raw = await kv.get('acc:admin@easyai.app');
  if (raw) {
    return JSON.parse(raw) as StoredSyncAccount;
  }
  const admin: StoredSyncAccount = {
    id: 'usr_admin',
    name: 'EasyAI Admin',
    email: 'admin@easyai.app',
    role: 'admin',
    plan: 'max',
    billingCycle: 'monthly',
    createdAt: 1735689600000,
    updatedAt: Date.now(),
    callMeName: '',
    passwordHash: await sha256Hex('EasyAI-Admin!26'),
    usage: emptyUsage(),
  };
  await kv.put('acc:admin@easyai.app', JSON.stringify(admin));
  return admin;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/health') {
      return Response.json({ ok: true, sync: Boolean(env.EASYAI_KV) });
    }

    if (url.pathname.startsWith('/api/auth/')) {
      const kv = env.EASYAI_KV;
      if (!kv) {
        return Response.json({ synced: false });
      }
      const authSecret = (env.AUTH_SECRET || env.GEMINI_API_KEY || 'easyai-worker-sync-secret').trim();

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
          const existing = await kv.get(`acc:${cleanEmail}`);
          if (existing) {
            return Response.json(
              { synced: true, error: 'An account with this email already exists. Please log in.' },
              { status: 409 }
            );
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
            passwordHash: await sha256Hex(password),
            usage: mergeUsageStats(emptyUsage(), body.usage),
          };
          await kv.put(`acc:${cleanEmail}`, JSON.stringify(acc));
          const token = await signSessionToken(cleanEmail, authSecret);
          return Response.json({ synced: true, token, ...stripPassword(acc) });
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
            await kv.put(`acc:${cleanEmail}`, JSON.stringify(acc));
          }

          if (!acc || (acc.passwordHash !== pwHash && acc.passwordHash !== pwTrimHash)) {
            return Response.json({ synced: true, error: 'Incorrect email or password.' }, { status: 401 });
          }

          const token = await signSessionToken(cleanEmail, authSecret);
          return Response.json({ synced: true, token, ...stripPassword(acc) });
        } catch {
          return Response.json({ synced: true, error: 'Invalid login payload.' }, { status: 400 });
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
        return Response.json({ synced: true, ...stripPassword(resolved) });
      }

      if (url.pathname === '/api/auth/sync' && request.method === 'POST') {
        const body = (await request.json().catch(() => ({}))) as {
          name?: string;
          callMeName?: string;
          plan?: 'free' | 'pro' | 'max';
          billingCycle?: 'monthly' | 'annual';
          usage?: Partial<SyncedUsage>;
          resetUsage?: boolean;
        };
        const current =
          authedEmail === 'admin@easyai.app'
            ? await ensureAdminInKv(kv)
            : await kv.get(`acc:${authedEmail}`).then((r) => (r ? (JSON.parse(r) as StoredSyncAccount) : null));
        if (!current) {
          return Response.json({ synced: true, error: 'Account not found.' }, { status: 404 });
        }
        const updated: StoredSyncAccount = {
          ...current,
          name: typeof body.name === 'string' && body.name.trim() ? body.name.trim() : current.name,
          callMeName:
            typeof body.callMeName === 'string' ? body.callMeName.trim() : current.callMeName || '',
          plan: body.plan || current.plan,
          billingCycle: body.billingCycle || current.billingCycle,
          usage: mergeUsageStats(current.usage || emptyUsage(), body.usage, body.resetUsage),
          updatedAt: Date.now(),
        };
        await kv.put(`acc:${authedEmail}`, JSON.stringify(updated));
        return Response.json({ synced: true, ...stripPassword(updated) });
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
            const { model, thinkingLevel, includeThoughts } = mapPresetToConfig(
              preset,
              extendedThinking
            );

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
            let latestUsage: {
              inputTokens: number;
              outputTokens: number;
              totalTokens: number;
            } | null = null;
            let hasEmittedContent = false;

            const runStream = async (
              targetModel: string,
              targetConfig: Record<string, unknown>
            ) => {
              const aiStream = await ai.models.generateContentStream({
                model: targetModel,
                contents,
                config: targetConfig,
              });

              for await (const chunk of aiStream) {
                const candidate = chunk.candidates?.[0];
                const parts = candidate?.content?.parts;

                if (Array.isArray(parts)) {
                  for (const part of parts) {
                    const p = part as { text?: string; thought?: boolean };
                    if (typeof p.text === 'string' && p.text.length > 0) {
                      hasEmittedContent = true;
                      sendEvent({
                        type: p.thought ? 'thought' : 'text',
                        text: p.text,
                      });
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
            };

            try {
              await runStream(model, primaryConfig);
            } catch (primaryErr: unknown) {
              if (!hasEmittedContent && model !== FALLBACK_MODEL && isQuotaOrRateLimitError(primaryErr)) {
                const fallbackConfig: Record<string, unknown> = { systemInstruction };
                if (body.webSearch) {
                  fallbackConfig.tools = [{ googleSearch: {} }];
                }
                try {
                  await runStream(FALLBACK_MODEL, fallbackConfig);
                } catch (fallbackErr: unknown) {
                  if (!hasEmittedContent && body.webSearch && !isQuotaOrRateLimitError(fallbackErr)) {
                    await runStream(FALLBACK_MODEL, { systemInstruction });
                  } else {
                    throw fallbackErr;
                  }
                }
              } else {
                throw primaryErr;
              }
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
