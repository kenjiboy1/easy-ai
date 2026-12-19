const { app, BrowserWindow, Menu, shell } = require('electron');
const crypto = require('crypto');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { GoogleGenAI, ThinkingLevel } = require('@google/genai');
const dotenv = require('dotenv');

const PREFERRED_START_PORT = 47832;
const PREFERRED_END_PORT = 47842;
const FALLBACK_MODEL = 'gemini-3.5-flash-lite';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
};

const STYLE_PROMPTS = {
  normal: 'Respond in a clear, thoughtful, natural conversational tone—well-structured without unnecessary filler.',
  concise: 'Be crisp, direct, and concise. Lead with the answer and keep explanations compact unless depth is explicitly requested.',
  explanatory: 'Provide thorough, pedagogical explanations with clear intuition, concrete examples, and step-by-step reasoning.',
  formal: 'Use a polished, objective, executive-ready register with precise terminology and structured prose.',
};

function loadDesktopSettings() {
  const candidateEnvPaths = [
    path.join(app.getPath('userData'), '.env'),
    path.join(path.dirname(process.execPath), '.env'),
    path.join(__dirname, '..', '.env'),
    path.join(__dirname, '.env'),
  ];

  for (const envPath of candidateEnvPaths) {
    if (fs.existsSync(envPath)) {
      dotenv.config({ path: envPath, override: false });
    }
  }

  let remoteUrl = (process.env.EASYAI_REMOTE_URL || '').trim();
  const configPath = path.join(__dirname, 'desktop-config.json');
  if (!remoteUrl && fs.existsSync(configPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      if (parsed && typeof parsed.remoteUrl === 'string') {
        remoteUrl = parsed.remoteUrl.trim();
      }
    } catch {
      // Ignore malformed config
    }
  }

  remoteUrl = remoteUrl.replace(/\/+$/, '');
  if (remoteUrl && !/^https?:\/\//i.test(remoteUrl)) {
    remoteUrl = `https://${remoteUrl}`;
  }

  return {
    apiKey: (process.env.GEMINI_API_KEY || '').trim(),
    remoteUrl,
  };
}

function buildSystemInstruction(body) {
  const style = body.style || 'normal';
  const parts = [
    'You are EasyAI, a thoughtful, highly capable AI assistant created to help people think, write, analyze, and build software.',
    `Tone and Style: ${STYLE_PROMPTS[style] || STYLE_PROMPTS.normal}`,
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
    if (body.projectContext.instructions && body.projectContext.instructions.trim()) {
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

function mapPresetToConfig(preset, extendedThinking) {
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

function normalizeInlineMime(mimeType) {
  const clean = String(mimeType || '').split(';')[0].trim().toLowerCase();
  return clean === 'image/jpg' ? 'image/jpeg' : clean;
}

function toGeminiContents(messages, stripInlineMedia = false) {
  return messages.map((msg) => {
    const parts = [];
    if (Array.isArray(msg.attachments)) {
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

function isInvalidImageError(err) {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const lower = msg.toLowerCase();
  return (
    lower.includes('unable to process input image') ||
    lower.includes('invalid image') ||
    lower.includes('unsupported mime type')
  );
}

function isQuotaOrRateLimitError(err) {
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

function isTransientOrOverloadError(err) {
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

function isFallbackEligibleError(err) {
  return isQuotaOrRateLimitError(err) || isTransientOrOverloadError(err);
}

function buildStreamAttempts(primary, systemInstruction, webSearch) {
  const attempts = [];
  const seen = new Set();

  const pushAttempt = (model, thinkingLevel, includeThoughts, withSearch, timeoutMs, allowDuplicate = false) => {
    const key = `${model}|${thinkingLevel || 'none'}|${Boolean(includeThoughts)}|${withSearch ? 'search' : 'nosearch'}`;
    if (!allowDuplicate && seen.has(key)) return;
    seen.add(key);

    const config = { systemInstruction };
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

function unwrapErrorMessage(raw) {
  let current = String(raw || '').trim();
  for (let i = 0; i < 3; i++) {
    if (!current.startsWith('{')) break;
    try {
      const parsed = JSON.parse(current);
      if (parsed && typeof parsed.error === 'object' && parsed.error && parsed.error.message) {
        current = String(parsed.error.message).trim();
      } else if (parsed && typeof parsed.error === 'string') {
        current = parsed.error.trim();
      } else if (parsed && typeof parsed.message === 'string') {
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

function formatFriendlyError(err) {
  const raw = err instanceof Error ? err.message : String(err ?? 'Unexpected error.');
  const clean = unwrapErrorMessage(raw);

  if (
    raw.includes('API_KEY_INVALID') ||
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('GEMINI_API_KEY') ||
    clean.toLowerCase().includes('api key not valid')
  ) {
    return 'Your Gemini API key appears missing or invalid. Add GEMINI_API_KEY to a .env file next to EasyAI.exe, or rebuild the desktop app linked to your Cloudflare URL.';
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

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function resolveDistDir() {
  const candidates = [
    process.resourcesPath ? path.join(process.resourcesPath, 'web') : '',
    path.join(__dirname, 'web'),
    path.join(__dirname, 'dist'),
    path.join(__dirname, '..', 'dist'),
  ].filter(Boolean);

  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return candidates[0] || path.join(__dirname, 'web');
}

function emptyUsage() {
  return {
    totalInputTokens: 0,
    totalOutputTokens: 0,
    totalTokens: 0,
    messagesCount: 0,
    periodStart: Date.now(),
  };
}

function mergeUsageStats(existing, incoming, resetUsage) {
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

function applyUsageDelta(existing, delta) {
  const inTok = Math.max(0, Number(delta && delta.inputTokens) || 0);
  const outTok = Math.max(0, Number(delta && delta.outputTokens) || 0);
  const totTok = Math.max(inTok + outTok, Number(delta && delta.totalTokens) || 0);
  return {
    totalInputTokens: (existing.totalInputTokens || 0) + inTok,
    totalOutputTokens: (existing.totalOutputTokens || 0) + outTok,
    totalTokens: (existing.totalTokens || 0) + totTok,
    messagesCount: (existing.messagesCount || 0) + 1,
    periodStart: existing.periodStart || Date.now(),
  };
}

function sha256Hex(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

function signDesktopToken(email, secret) {
  const payloadB64 = Buffer.from(JSON.stringify({ email, iat: Date.now() })).toString('base64url');
  const sigB64 = crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

function verifyDesktopToken(token, secret) {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  const expected = crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
  const sigBuf = Buffer.from(sigB64);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    return parsed && typeof parsed.email === 'string' ? parsed.email : null;
  } catch {
    return null;
  }
}

function generateRecoveryKey() {
  return crypto.randomBytes(12).toString('hex');
}

function safeEqualStr(a, b) {
  if (!a || !b) return false;
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getDesktopAccountsPath() {
  return path.join(app.getPath('userData'), 'accounts.json');
}

function readDesktopAccounts() {
  const filePath = getDesktopAccountsPath();
  let map = {};
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (parsed && typeof parsed === 'object') map = parsed;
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
      customTokenLimit: null,
      createdAt: 1735689600000,
      updatedAt: Date.now(),
      callMeName: '',
      passwordHash: sha256Hex('EasyAI-Admin!26'),
      recoveryKey: generateRecoveryKey(),
      usage: emptyUsage(),
    };
    writeDesktopAccounts(map);
  }
  return map;
}

function ensureDesktopRecoveryKey(acc, store) {
  if (!acc.recoveryKey) {
    acc.recoveryKey = generateRecoveryKey();
    store[acc.email] = acc;
    writeDesktopAccounts(store);
  }
  return acc.recoveryKey;
}

function writeDesktopAccounts(map) {
  try {
    fs.writeFileSync(getDesktopAccountsPath(), JSON.stringify(map, null, 2), 'utf8');
  } catch {
    // Ignore
  }
}

const SAFE_AVATAR_DATA_URL_RE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const MAX_AVATAR_DATA_URL_LENGTH = 200000;

function sanitizeDesktopAvatarUrl(raw) {
  if (raw === undefined) return undefined;
  if (raw === null || raw === '') return '';
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.length > MAX_AVATAR_DATA_URL_LENGTH) return null;
  if (!SAFE_AVATAR_DATA_URL_RE.test(trimmed)) return null;
  return trimmed;
}

function stripDesktopPassword(acc) {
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
  const safeAvatar = sanitizeDesktopAvatarUrl(avatarUrl);
  return {
    account: {
      ...account,
      avatarUrl: typeof safeAvatar === 'string' && safeAvatar ? safeAvatar : undefined,
    },
    usage: usage || emptyUsage(),
    callMeName: callMeName || '',
  };
}

function maskDesktopEmail(email) {
  const atIdx = String(email || '').indexOf('@');
  if (atIdx <= 1) return email;
  return `${email.slice(0, Math.min(2, atIdx))}***${email.slice(atIdx)}`;
}

function signDesktopResetToken(email, nonce, passwordHash, exp, secret) {
  const pwdFp = sha256Hex(passwordHash).slice(0, 16);
  const payloadB64 = Buffer.from(
    JSON.stringify({ purpose: 'pw_reset', email, nonce, pwdFp, exp })
  ).toString('base64url');
  const sigB64 = crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

function verifyDesktopResetToken(token, secret) {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  const expected = crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
  if (!safeEqualStr(sigB64, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (
      !parsed ||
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

async function createDesktopServer() {
  const distDir = resolveDistDir();

  const server = http.createServer(async (req, res) => {
    const rawReqUrl = req.url || '/';
    const urlPath = rawReqUrl.split('?')[0];
    const settings = loadDesktopSettings();

    if (urlPath === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          ok: Boolean(settings.apiKey || settings.remoteUrl),
          mode: settings.apiKey ? 'local' : settings.remoteUrl ? 'remote' : 'unconfigured',
        })
      );
      return;
    }

    if (urlPath === '/api/desktop-download/info') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ available: false, filename: 'EasyAI.exe', url: null }));
      return;
    }

    if (urlPath.startsWith('/api/auth/') || urlPath.startsWith('/api/admin/')) {
      if (settings.remoteUrl) {
        try {
          const headers = { 'Content-Type': 'application/json' };
          if (req.headers.authorization) {
            headers.Authorization = req.headers.authorization;
          }
          const fetchOpts = { method: req.method || 'GET', headers };
          if (req.method !== 'GET' && req.method !== 'HEAD') {
            const body = await readJsonBody(req).catch(() => ({}));
            fetchOpts.body = JSON.stringify(body);
          }
          const upstream = await fetch(`${settings.remoteUrl}${rawReqUrl}`, fetchOpts);
          const text = await upstream.text();
          res.writeHead(upstream.status, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(text);
          return;
        } catch {
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ synced: false }));
          return;
        }
      }

      const secret = (settings.apiKey || 'easyai-desktop-local-secret').trim();
      if (urlPath === '/api/auth/register' && req.method === 'POST') {
        const body = await readJsonBody(req).catch(() => ({}));
        const cleanName = String(body.name || '').trim();
        const cleanEmail = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        if (!cleanName || !cleanEmail || password.length < 4) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ synced: true, error: 'Enter your name, a valid email, and a password (min 4 characters).' }));
          return;
        }
        const store = readDesktopAccounts();
        if (cleanEmail === 'admin' || store[cleanEmail]) {
          res.writeHead(409, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ synced: true, error: 'An account with this email already exists. Please log in.' }));
          return;
        }
        const now = Date.now();
        const recoveryKey = generateRecoveryKey();
        const acc = {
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
          recoveryKey,
          usage: mergeUsageStats(emptyUsage(), body.usage),
        };
        store[cleanEmail] = acc;
        writeDesktopAccounts(store);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ synced: true, token: signDesktopToken(cleanEmail, secret), recoveryKey, ...stripDesktopPassword(acc) }));
        return;
      }

      if (urlPath === '/api/auth/login' && req.method === 'POST') {
        const body = await readJsonBody(req).catch(() => ({}));
        const rawEmail = String(body.email || '').trim().toLowerCase();
        const cleanEmail = rawEmail === 'admin' ? 'admin@easyai.app' : rawEmail;
        const password = String(body.password || '');
        const pwHash = sha256Hex(password);
        const pwTrimHash = sha256Hex(password.trim());
        const store = readDesktopAccounts();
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
            recoveryKey: generateRecoveryKey(),
            usage: mergeUsageStats(emptyUsage(), body.localMigration.usage),
          };
          store[cleanEmail] = acc;
          writeDesktopAccounts(store);
        }
        if (!acc || (acc.passwordHash !== pwHash && acc.passwordHash !== pwTrimHash)) {
          res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ synced: true, error: 'Incorrect email or password.' }));
          return;
        }
        const recoveryKey = ensureDesktopRecoveryKey(acc, store);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ synced: true, token: signDesktopToken(cleanEmail, secret), recoveryKey, ...stripDesktopPassword(acc) }));
        return;
      }

      if (urlPath === '/api/auth/reset-password' && req.method === 'POST') {
        const body = await readJsonBody(req).catch(() => ({}));
        const rawEmail = String(body.email || '').trim().toLowerCase();
        const cleanEmail = rawEmail === 'admin' ? 'admin@easyai.app' : rawEmail;
        const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
        if (!cleanEmail) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ synced: true, error: 'Email or username is required.' }));
          return;
        }
        if (newPassword.length < 4 || newPassword.length > 128) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ synced: true, error: 'New password must be 4 to 128 characters.' }));
          return;
        }
        const store = readDesktopAccounts();
        const acc = store[cleanEmail];
        if (!acc) {
          res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ synced: true, error: 'No account found for that email.' }));
          return;
        }
        const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
        const suppliedKey = typeof body.recoveryKey === 'string' ? body.recoveryKey.trim() : '';
        const hasValidCurrent =
          Boolean(currentPassword) &&
          (acc.passwordHash === sha256Hex(currentPassword) ||
            acc.passwordHash === sha256Hex(currentPassword.trim()));
        const hasValidRecovery =
          Boolean(suppliedKey) && Boolean(acc.recoveryKey) && safeEqualStr(suppliedKey, acc.recoveryKey || '');
        if (!hasValidCurrent && !hasValidRecovery) {
          res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ synced: true, error: 'Enter your current password or valid recovery key to reset this password.' }));
          return;
        }
        const recoveryKey = ensureDesktopRecoveryKey(acc, store);
        const updated = {
          ...acc,
          passwordHash: sha256Hex(newPassword),
          recoveryKey,
          resetNonce: undefined,
          resetExpiresAt: undefined,
          updatedAt: Date.now(),
        };
        store[cleanEmail] = updated;
        writeDesktopAccounts(store);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ synced: true, token: signDesktopToken(cleanEmail, secret), recoveryKey, ...stripDesktopPassword(updated) }));
        return;
      }

      if (urlPath === '/api/auth/register/request-code' && req.method === 'POST') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({
          synced: true,
          sent: false,
          emailNotConfigured: true,
          error: 'Link EasyAI Desktop to your web backend (remoteUrl) with email sending enabled to verify signup codes.',
        }));
        return;
      }

      if (urlPath === '/api/auth/register/verify-code' && req.method === 'POST') {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({
          synced: true,
          error: 'Link EasyAI Desktop to your web backend (remoteUrl) with email sending enabled to verify signup codes.',
        }));
        return;
      }

      if (urlPath === '/api/auth/request-password-reset' && req.method === 'POST') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({
          synced: true,
          sent: false,
          emailNotConfigured: true,
          error: 'Link EasyAI Desktop to your web backend (remoteUrl) with email sending enabled to send reset links.',
        }));
        return;
      }

      if (urlPath === '/api/auth/verify-reset-token' && req.method === 'GET') {
        const qIdx = rawReqUrl.indexOf('?');
        const params = new URLSearchParams(qIdx >= 0 ? rawReqUrl.slice(qIdx + 1) : '');
        const token = String(params.get('token') || '').trim();
        const parsed = verifyDesktopResetToken(token, secret);
        if (!parsed) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ synced: true, valid: false, error: 'This reset link is invalid or has expired.' }));
          return;
        }
        const store = readDesktopAccounts();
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
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ synced: true, valid: false, error: 'This reset link is invalid or has already been used.' }));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ synced: true, valid: true, maskedEmail: maskDesktopEmail(acc.email) }));
        return;
      }

      if (urlPath === '/api/auth/confirm-password-reset' && req.method === 'POST') {
        const body = await readJsonBody(req).catch(() => ({}));
        const token = typeof body.token === 'string' ? body.token.trim() : '';
        const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
        if (newPassword.length < 4 || newPassword.length > 128) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ synced: true, error: 'New password must be 4 to 128 characters.' }));
          return;
        }
        const parsed = verifyDesktopResetToken(token, secret);
        if (!parsed) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ synced: true, error: 'This reset link is invalid or has expired.' }));
          return;
        }
        const store = readDesktopAccounts();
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
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ synced: true, error: 'This reset link is invalid or has already been used.' }));
          return;
        }
        const recoveryKey = ensureDesktopRecoveryKey(acc, store);
        const updated = {
          ...acc,
          passwordHash: sha256Hex(newPassword),
          recoveryKey,
          resetNonce: undefined,
          resetExpiresAt: undefined,
          updatedAt: Date.now(),
        };
        store[parsed.email] = updated;
        writeDesktopAccounts(store);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ synced: true, token: signDesktopToken(parsed.email, secret), recoveryKey, ...stripDesktopPassword(updated) }));
        return;
      }

      const authHeader = req.headers.authorization || '';
      const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const authedEmail = bearer ? verifyDesktopToken(bearer, secret) : null;
      if (!authedEmail) {
        res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ synced: true, error: 'Unauthorized.' }));
        return;
      }

      if (urlPath === '/api/auth/me' && req.method === 'GET') {
        const store = readDesktopAccounts();
        const acc = store[authedEmail];
        if (!acc) {
          res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ synced: true, error: 'Account not found.' }));
          return;
        }
        const recoveryKey = ensureDesktopRecoveryKey(acc, store);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ synced: true, recoveryKey, ...stripDesktopPassword(acc) }));
        return;
      }

      if (urlPath === '/api/auth/change-password' && req.method === 'POST') {
        const store = readDesktopAccounts();
        const acc = store[authedEmail];
        if (!acc) {
          res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ synced: true, error: 'Account not found.' }));
          return;
        }
        const body = await readJsonBody(req).catch(() => ({}));
        const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
        const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
        if (newPassword.length < 4 || newPassword.length > 128) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ synced: true, error: 'New password must be 4 to 128 characters.' }));
          return;
        }
        if (
          acc.passwordHash !== sha256Hex(currentPassword) &&
          acc.passwordHash !== sha256Hex(currentPassword.trim())
        ) {
          res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ synced: true, error: 'Current password is incorrect.' }));
          return;
        }
        const recoveryKey = ensureDesktopRecoveryKey(acc, store);
        const updated = {
          ...acc,
          passwordHash: sha256Hex(newPassword),
          recoveryKey,
          updatedAt: Date.now(),
        };
        store[authedEmail] = updated;
        writeDesktopAccounts(store);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ synced: true, ok: true, recoveryKey }));
        return;
      }

      if (urlPath === '/api/auth/recovery-key/rotate' && req.method === 'POST') {
        const store = readDesktopAccounts();
        const acc = store[authedEmail];
        if (!acc) {
          res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ synced: true, error: 'Account not found.' }));
          return;
        }
        const recoveryKey = generateRecoveryKey();
        store[authedEmail] = { ...acc, recoveryKey, updatedAt: Date.now() };
        writeDesktopAccounts(store);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ synced: true, recoveryKey }));
        return;
      }

      if (urlPath === '/api/auth/sync' && req.method === 'POST') {
        const store = readDesktopAccounts();
        const current = store[authedEmail];
        if (!current) {
          res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ synced: true, error: 'Account not found.' }));
          return;
        }
        const body = await readJsonBody(req).catch(() => ({}));
        const parsedAvatar = sanitizeDesktopAvatarUrl(body.avatarUrl);
        if (parsedAvatar === null) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ synced: true, error: 'Profile photo must be a valid PNG, JPG, WebP, or GIF image under 150 KB.' }));
          return;
        }
        const allowedPlans = ['free', 'pro', 'max'];
        let nextPlan = current.plan;
        if (body.plan && allowedPlans.includes(body.plan)) {
          if (authedEmail === 'admin@easyai.app' || body.plan === 'free') {
            nextPlan = body.plan;
          }
        }
        const nextUsage = body.resetUsage
          ? emptyUsage()
          : body.usageDelta
            ? applyUsageDelta(current.usage || emptyUsage(), body.usageDelta)
            : mergeUsageStats(current.usage || emptyUsage(), body.usage, false);
        const updated = {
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
        writeDesktopAccounts(store);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ synced: true, ...stripDesktopPassword(updated) }));
        return;
      }

      if (urlPath.startsWith('/api/admin/')) {
        if (authedEmail !== 'admin@easyai.app') {
          res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ synced: true, error: 'Owner account access only.' }));
          return;
        }
        if (urlPath === '/api/admin/users' && req.method === 'GET') {
          const store = readDesktopAccounts();
          const users = Object.values(store)
            .map((acc) => ({ ...stripDesktopPassword(acc), updatedAt: acc.updatedAt }))
            .sort((a, b) => {
              if (a.account.email === 'admin@easyai.app') return -1;
              if (b.account.email === 'admin@easyai.app') return 1;
              return (b.account.createdAt || 0) - (a.account.createdAt || 0);
            });
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ synced: true, users }));
          return;
        }
        if (urlPath === '/api/admin/users/update' && req.method === 'POST') {
          const body = await readJsonBody(req).catch(() => ({}));
          const targetEmail = String(body.email || '').trim().toLowerCase();
          const store = readDesktopAccounts();
          const current = store[targetEmail];
          if (!current) {
            res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ synced: true, error: 'User account not found.' }));
            return;
          }
          let nextPasswordHash = current.passwordHash;
          if (typeof body.newPassword === 'string' && body.newPassword.length > 0) {
            if (body.newPassword.length < 4 || body.newPassword.length > 128) {
              res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ synced: true, error: 'New password must be 4 to 128 characters.' }));
              return;
            }
            nextPasswordHash = sha256Hex(body.newPassword);
          }
          const allowedRoles = ['user', 'mod', 'staff', 'support', 'admin', 'co_founder'];
          const allowedPlans = ['free', 'pro', 'max'];
          const nextRole =
            targetEmail === 'admin@easyai.app'
              ? 'admin'
              : body.role && allowedRoles.includes(body.role)
                ? body.role
                : current.role;
          const nextPlan = body.plan && allowedPlans.includes(body.plan) ? body.plan : current.plan;
          const nextBilling =
            body.billingCycle === 'annual' ? 'annual' : body.billingCycle === 'monthly' ? 'monthly' : current.billingCycle;
          let nextLimit = current.customTokenLimit ?? null;
          if (body.customTokenLimit === null) {
            nextLimit = null;
          } else if (typeof body.customTokenLimit === 'number' && Number.isFinite(body.customTokenLimit)) {
            nextLimit = Math.min(1000000000, Math.max(0, Math.floor(body.customTokenLimit)));
          }
          const baseUsage = current.usage || emptyUsage();
          let nextUsage = baseUsage;
          if (typeof body.totalTokens === 'number' && Number.isFinite(body.totalTokens)) {
            const clampedTotal = Math.min(1000000000, Math.max(0, Math.floor(body.totalTokens)));
            nextUsage = {
              ...baseUsage,
              totalInputTokens: clampedTotal,
              totalOutputTokens: 0,
              totalTokens: clampedTotal,
            };
          }
          const updated = {
            ...current,
            role: nextRole,
            plan: nextPlan,
            billingCycle: nextBilling,
            customTokenLimit: nextLimit,
            passwordHash: nextPasswordHash,
            usage: nextUsage,
            updatedAt: Date.now(),
          };
          store[targetEmail] = updated;
          writeDesktopAccounts(store);
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ synced: true, user: { ...stripDesktopPassword(updated), updatedAt: updated.updatedAt } }));
          return;
        }
      }
    }

    if (urlPath === '/api/title' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        if (!body || !body.prompt || !String(body.prompt).trim()) {
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ title: 'New conversation' }));
          return;
        }

        if (settings.apiKey) {
          const ai = new GoogleGenAI({ apiKey: settings.apiKey });
          const response = await ai.models.generateContent({
            model: FALLBACK_MODEL,
            contents: `Summarize the following user prompt into a concise, natural 3 to 5 word conversation title in title case. Do not use quotes, punctuation, or prefixes.\n\nPrompt: ${String(body.prompt).slice(0, 600)}`,
          });
          const raw = (response.text || '').trim().replace(/^["']|["']$/g, '');
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ title: raw || 'New conversation' }));
          return;
        }

        if (settings.remoteUrl) {
          const upstream = await fetch(`${settings.remoteUrl}/api/title`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          });
          const data = await upstream.text();
          res.writeHead(upstream.status, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(data);
          return;
        }

        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ title: 'New conversation' }));
      } catch {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ title: 'New conversation' }));
      }
      return;
    }

    if (urlPath === '/api/chat' && req.method === 'POST') {
      let body;
      try {
        body = await readJsonBody(req);
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Invalid JSON body.' }));
        return;
      }

      if (!body || !Array.isArray(body.messages) || body.messages.length === 0) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Messages array is required.' }));
        return;
      }

      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      });

      const sendEvent = (payload) => {
        if (!res.writableEnded) {
          res.write(`data: ${JSON.stringify(payload)}\n\n`);
        }
      };

      let aborted = false;
      res.on('close', () => {
        if (!res.writableEnded) aborted = true;
      });

      if (!settings.apiKey && settings.remoteUrl) {
        try {
          const upstream = await fetch(`${settings.remoteUrl}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          });

          if (!upstream.ok || !upstream.body) {
            sendEvent({
              type: 'error',
              message: `Remote EasyAI backend returned HTTP ${upstream.status}.`,
            });
            res.end();
            return;
          }

          const reader = upstream.body.getReader();
          while (!aborted) {
            const { value, done } = await reader.read();
            if (done) break;
            if (value && !res.writableEnded) {
              res.write(Buffer.from(value));
            }
          }
          res.end();
        } catch (err) {
          sendEvent({
            type: 'error',
            message: `Could not reach your Cloudflare EasyAI URL (${settings.remoteUrl}): ${err instanceof Error ? err.message : 'Network error'}`,
          });
          res.end();
        }
        return;
      }

      if (!settings.apiKey) {
        sendEvent({
          type: 'error',
          message:
            'No Gemini backend is configured for this desktop app yet. Add GEMINI_API_KEY to a .env file next to EasyAI.exe, or rebuild using build-windows-exe.bat and paste your Cloudflare EasyAI URL.',
        });
        res.end();
        return;
      }

      try {
        const ai = new GoogleGenAI({ apiKey: settings.apiKey });
        const preset = body.preset || 'balanced';
        const extendedThinking = Boolean(body.extendedThinking);
        const presetConfig = mapPresetToConfig(preset, extendedThinking);
        const systemInstruction = buildSystemInstruction(body);
        const attempts = buildStreamAttempts(presetConfig, systemInstruction, Boolean(body.webSearch));

        let contents = toGeminiContents(body.messages);
        const seenUris = new Set();
        const collectedSources = [];
        let latestUsage = null;
        let hasEmittedContent = false;

        const runStream = async (targetModel, targetConfig, timeoutMs, overrideContents = contents) => {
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
              if (aborted) break;

              const candidate = chunk.candidates && chunk.candidates[0];
              const parts = candidate && candidate.content && candidate.content.parts;

              if (Array.isArray(parts)) {
                for (const part of parts) {
                  if (typeof part.text === 'string' && part.text.length > 0) {
                    clearTimer();
                    hasEmittedContent = true;
                    sendEvent({
                      type: part.thought ? 'thought' : 'text',
                      text: part.text,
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

              const groundingChunks =
                candidate &&
                candidate.groundingMetadata &&
                candidate.groundingMetadata.groundingChunks;
              if (Array.isArray(groundingChunks)) {
                let added = false;
                for (const gChunk of groundingChunks) {
                  const web = gChunk && gChunk.web;
                  if (web && web.uri && !seenUris.has(web.uri)) {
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

        let lastErr = null;
        let strippedMedia = false;

        for (let i = 0; i < attempts.length; i++) {
          if (aborted) break;
          const attempt = attempts[i];
          try {
            await runStream(attempt.model, attempt.config, attempt.timeoutMs, contents);
            lastErr = null;
            break;
          } catch (err) {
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
      } catch (err) {
        sendEvent({ type: 'error', message: formatFriendlyError(err) });
        res.end();
      }
      return;
    }

    // Serve static frontend files from dist/
    const safeRelative = path.normalize(urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, ''));
    let filePath = path.join(distDir, safeRelative);

    if (!filePath.startsWith(distDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(distDir, 'index.html');
    }

    if (!fs.existsSync(filePath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('EasyAI build files not found. Run npm run build first.');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    });
    fs.createReadStream(filePath).pipe(res);
  });

  for (let port = PREFERRED_START_PORT; port <= PREFERRED_END_PORT; port++) {
    try {
      await new Promise((resolve, reject) => {
        const onError = (err) => {
          server.removeListener('listening', onListening);
          reject(err);
        };
        const onListening = () => {
          server.removeListener('error', onError);
          resolve();
        };
        server.once('error', onError);
        server.once('listening', onListening);
        server.listen(port, '127.0.0.1');
      });
      return { server, port };
    } catch {
      // Try next port
    }
  }

  // Fallback to ephemeral port if all preferred ports are occupied
  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  const addr = server.address();
  return { server, port: typeof addr === 'object' && addr ? addr.port : PREFERRED_START_PORT };
}

let mainWindow = null;
let localServer = null;

function buildAppMenu() {
  const template = [
    {
      label: 'File',
      submenu: [
        { role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
        { role: 'toggleDevTools' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    buildAppMenu();
    const distDir = resolveDistDir();
    const hasLocalWeb = fs.existsSync(path.join(distDir, 'index.html'));
    const desktopSettings = loadDesktopSettings();

    let targetStartUrl = '';
    let allowedOrigin = '';

    if (!hasLocalWeb && desktopSettings.remoteUrl) {
      targetStartUrl = desktopSettings.remoteUrl;
      allowedOrigin = desktopSettings.remoteUrl;
    } else {
      const { server, port } = await createDesktopServer();
      localServer = server;
      targetStartUrl = `http://127.0.0.1:${port}`;
      allowedOrigin = targetStartUrl;
    }

    mainWindow = new BrowserWindow({
      title: 'EasyAI',
      width: 1320,
      height: 860,
      minWidth: 920,
      minHeight: 620,
      backgroundColor: '#111317',
      icon: path.join(__dirname, 'icon.png'),
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith('https://') || url.startsWith('http://')) {
        shell.openExternal(url);
      }
      return { action: 'deny' };
    });

    mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
      if (!targetUrl.startsWith(allowedOrigin)) {
        event.preventDefault();
        if (targetUrl.startsWith('https://') || targetUrl.startsWith('http://')) {
          shell.openExternal(targetUrl);
        }
      }
    });

    await mainWindow.loadURL(targetStartUrl);

    mainWindow.on('closed', () => {
      mainWindow = null;
    });
  });

  app.on('window-all-closed', () => {
    if (localServer) {
      localServer.close();
      localServer = null;
    }
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
