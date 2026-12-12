const { app, BrowserWindow, Menu, shell } = require('electron');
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

function mapPresetToConfig(preset, extendedThinking) {
  if (preset === 'swift') {
    return { model: FALLBACK_MODEL };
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

function toGeminiContents(messages) {
  return messages.map((msg) => {
    const parts = [];
    if (Array.isArray(msg.attachments)) {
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
  const packagedDist = path.join(__dirname, 'dist');
  if (fs.existsSync(path.join(packagedDist, 'index.html'))) {
    return packagedDist;
  }
  const devDist = path.join(__dirname, '..', 'dist');
  if (fs.existsSync(path.join(devDist, 'index.html'))) {
    return devDist;
  }
  return packagedDist;
}

async function createDesktopServer() {
  const distDir = resolveDistDir();

  const server = http.createServer(async (req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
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
        const { model, thinkingLevel, includeThoughts } = mapPresetToConfig(preset, extendedThinking);

        const systemInstruction = buildSystemInstruction(body);
        const primaryConfig = { systemInstruction };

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
        const seenUris = new Set();
        const collectedSources = [];
        let latestUsage = null;
        let hasEmittedContent = false;

        const runStream = async (targetModel, targetConfig) => {
          const aiStream = await ai.models.generateContentStream({
            model: targetModel,
            contents,
            config: targetConfig,
          });

          for await (const chunk of aiStream) {
            if (aborted) break;

            const candidate = chunk.candidates && chunk.candidates[0];
            const parts = candidate && candidate.content && candidate.content.parts;

            if (Array.isArray(parts)) {
              for (const part of parts) {
                if (typeof part.text === 'string' && part.text.length > 0) {
                  hasEmittedContent = true;
                  sendEvent({
                    type: part.thought ? 'thought' : 'text',
                    text: part.text,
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
        };

        try {
          await runStream(model, primaryConfig);
        } catch (primaryErr) {
          if (!aborted && !hasEmittedContent && model !== FALLBACK_MODEL && isQuotaOrRateLimitError(primaryErr)) {
            const fallbackConfig = { systemInstruction };
            if (body.webSearch) {
              fallbackConfig.tools = [{ googleSearch: {} }];
            }
            try {
              await runStream(FALLBACK_MODEL, fallbackConfig);
            } catch (fallbackErr) {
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
    const { server, port } = await createDesktopServer();
    localServer = server;
    const baseUrl = `http://127.0.0.1:${port}`;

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
      if (!targetUrl.startsWith(baseUrl)) {
        event.preventDefault();
        if (targetUrl.startsWith('https://') || targetUrl.startsWith('http://')) {
          shell.openExternal(targetUrl);
        }
      }
    });

    await mainWindow.loadURL(baseUrl);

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
