import { GoogleGenAI, ThinkingLevel } from '@google/genai';

interface Env {
  GEMINI_API_KEY?: string;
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

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/health') {
      return Response.json({ ok: true });
    }

    if (url.pathname === '/api/title' && request.method === 'POST') {
      try {
        const body = (await request.json()) as { prompt?: string };
        if (!body.prompt || !body.prompt.trim()) {
          return Response.json({ title: 'New conversation' });
        }
        const ai = getAiClient(env);
        const response = await ai.models.generateContent({
          model: 'gemini-3.5-flash-lite',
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

            const config: Record<string, unknown> = {
              systemInstruction: buildSystemInstruction(body),
            };

            if (thinkingLevel) {
              config.thinkingConfig = {
                thinkingLevel,
                includeThoughts: Boolean(includeThoughts),
              };
            }

            if (body.webSearch) {
              config.tools = [{ googleSearch: {} }];
            }

            const contents = toGeminiContents(body.messages);
            const aiStream = await ai.models.generateContentStream({
              model,
              contents,
              config,
            });

            const seenUris = new Set<string>();
            const collectedSources: Array<{ uri: string; title: string }> = [];
            let latestUsage: {
              inputTokens: number;
              outputTokens: number;
              totalTokens: number;
            } | null = null;

            for await (const chunk of aiStream) {
              const candidate = chunk.candidates?.[0];
              const parts = candidate?.content?.parts;

              if (Array.isArray(parts)) {
                for (const part of parts) {
                  const p = part as { text?: string; thought?: boolean };
                  if (typeof p.text === 'string' && p.text.length > 0) {
                    sendEvent({
                      type: p.thought ? 'thought' : 'text',
                      text: p.text,
                    });
                  }
                }
              } else if (typeof chunk.text === 'string' && chunk.text.length > 0) {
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

            if (latestUsage) {
              sendEvent({ type: 'usage', usage: latestUsage });
            }
            sendEvent({ type: 'done' });
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Unexpected worker error.';
            sendEvent({ type: 'error', message: msg });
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
