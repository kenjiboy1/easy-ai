import { ArtifactItem, ArtifactType, ChatMessage, ZipArchiveItem, ZipFileEntry } from '../types/chat';

export type MessageSegment =
  | { kind: 'text'; text: string }
  | { kind: 'artifact'; artifact: ArtifactItem }
  | { kind: 'zip'; archive: ZipArchiveItem };

function parseAttributes(rawAttrs: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex = /([a-zA-Z0-9_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(rawAttrs)) !== null) {
    attrs[match[1].toLowerCase()] = match[2] ?? match[3] ?? '';
  }
  return attrs;
}

function normalizeArtifactType(raw?: string, language?: string): ArtifactType {
  const t = (raw || '').toLowerCase().trim();
  if (t === 'html' || t === 'react' || t === 'svg' || t === 'markdown' || t === 'code') {
    return t;
  }
  const lang = (language || '').toLowerCase().trim();
  if (lang === 'html') return 'html';
  if (lang === 'svg') return 'svg';
  if (lang === 'tsx' || lang === 'jsx' || lang === 'react') return 'react';
  if (lang === 'md' || lang === 'markdown') return 'markdown';
  return 'code';
}

function parseZipFiles(body: string): ZipFileEntry[] {
  const files: ZipFileEntry[] = [];
  const fileOpenRegex = /<zip_file\b([^>]*)>/gi;
  let match: RegExpExecArray | null;

  while ((match = fileOpenRegex.exec(body)) !== null) {
    const attrs = parseAttributes(match[1] || '');
    const path = attrs.path || attrs.name || `file-${files.length + 1}.txt`;
    const afterOpen = fileOpenRegex.lastIndex;
    const closeIdx = body.indexOf('</zip_file>', afterOpen);
    const rawContent = closeIdx === -1 ? body.slice(afterOpen) : body.slice(afterOpen, closeIdx);
    files.push({
      path,
      content: rawContent.replace(/^\n/, '').replace(/\n$/, ''),
    });
    if (closeIdx === -1) break;
    fileOpenRegex.lastIndex = closeIdx + '</zip_file>'.length;
  }

  return files;
}

export function parseMessageSegments(
  message: ChatMessage,
  versionLookup?: Map<string, number>
): MessageSegment[] {
  const content = message.content || '';
  const segments: MessageSegment[] = [];
  const openTagRegex = /<(easy_artifact|easy_zip)\b([^>]*)>/gi;

  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = openTagRegex.exec(content)) !== null) {
    const tagName = match[1].toLowerCase();
    const startIdx = match.index;
    const afterOpenIdx = openTagRegex.lastIndex;

    if (startIdx > cursor) {
      const preceding = content.slice(cursor, startIdx).trim();
      if (preceding) {
        segments.push({ kind: 'text', text: preceding });
      }
    }

    const attrs = parseAttributes(match[2] || '');
    const closeTag = `</${tagName}>`;
    const closeIdx = content.indexOf(closeTag, afterOpenIdx);

    const isStreaming = closeIdx === -1;
    const rawBody = isStreaming
      ? content.slice(afterOpenIdx)
      : content.slice(afterOpenIdx, closeIdx);

    if (tagName === 'easy_zip') {
      const zipId = attrs.id || `zip-${message.id}-${startIdx}`;
      const rawTitle = attrs.title || attrs.name || 'easyai-archive.zip';
      const title = rawTitle.toLowerCase().endsWith('.zip') ? rawTitle : `${rawTitle}.zip`;
      const files = parseZipFiles(rawBody);

      segments.push({
        kind: 'zip',
        archive: {
          id: zipId,
          messageId: message.id,
          title,
          files,
          isStreaming,
        },
      });
    } else {
      const artifactId = attrs.id || `artifact-${message.id}-${startIdx}`;
      const type = normalizeArtifactType(attrs.type, attrs.language);
      const language =
        attrs.language ||
        (type === 'react'
          ? 'tsx'
          : type === 'markdown'
            ? 'markdown'
            : type === 'svg'
              ? 'svg'
              : type === 'html'
                ? 'html'
                : 'text');

      const version = versionLookup?.get(`${message.id}:${artifactId}`) ?? 1;

      segments.push({
        kind: 'artifact',
        artifact: {
          id: artifactId,
          messageId: message.id,
          title: attrs.title || 'Untitled Artifact',
          type,
          language,
          content: rawBody.replace(/^\n/, '').replace(/\n$/, ''),
          version,
          createdAt: message.createdAt,
          isStreaming,
        },
      });
    }

    if (isStreaming) {
      cursor = content.length;
      break;
    } else {
      cursor = closeIdx + closeTag.length;
      openTagRegex.lastIndex = cursor;
    }
  }

  if (cursor < content.length) {
    const trailing = content.slice(cursor).trim();
    if (trailing) {
      segments.push({ kind: 'text', text: trailing });
    }
  }

  return segments;
}

export function collectConversationArtifacts(messages: ChatMessage[]): {
  artifacts: ArtifactItem[];
  versionLookup: Map<string, number>;
} {
  const counts = new Map<string, number>();
  const versionLookup = new Map<string, number>();
  const artifacts: ArtifactItem[] = [];

  for (const msg of messages) {
    if (msg.role !== 'assistant') continue;
    const openTagRegex = /<easy_artifact\b([^>]*)>/gi;
    let match: RegExpExecArray | null;

    while ((match = openTagRegex.exec(msg.content)) !== null) {
      const attrs = parseAttributes(match[1] || '');
      const id = attrs.id || `artifact-${msg.id}-${match.index}`;
      const nextVersion = (counts.get(id) || 0) + 1;
      counts.set(id, nextVersion);
      versionLookup.set(`${msg.id}:${id}`, nextVersion);
    }

    const segments = parseMessageSegments(msg, versionLookup);
    for (const seg of segments) {
      if (seg.kind === 'artifact') {
        artifacts.push(seg.artifact);
      }
    }
  }

  return { artifacts, versionLookup };
}

export function getExtensionForArtifact(artifact: ArtifactItem): string {
  switch (artifact.type) {
    case 'html':
      return 'html';
    case 'svg':
      return 'svg';
    case 'react':
      return 'tsx';
    case 'markdown':
      return 'md';
    default: {
      const lang = artifact.language.toLowerCase();
      const map: Record<string, string> = {
        typescript: 'ts',
        javascript: 'js',
        python: 'py',
        json: 'json',
        css: 'css',
        sql: 'sql',
        bash: 'sh',
        shell: 'sh',
        rust: 'rs',
        go: 'go',
      };
      return map[lang] || lang || 'txt';
    }
  }
}
