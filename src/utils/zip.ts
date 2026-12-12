import JSZip from 'jszip';
import { Attachment, ZipFileEntry } from '../types/chat';

const TEXT_EXTENSIONS = new Set([
  'txt', 'md', 'markdown', 'json', 'jsonc', 'js', 'jsx', 'mjs', 'cjs',
  'ts', 'tsx', 'html', 'htm', 'css', 'scss', 'sass', 'less', 'svg', 'xml',
  'yml', 'yaml', 'toml', 'ini', 'conf', 'cfg', 'env', 'example', 'gitignore',
  'py', 'rb', 'php', 'java', 'kt', 'kts', 'go', 'rs', 'c', 'h', 'cpp', 'hpp',
  'cs', 'swift', 'sql', 'sh', 'bash', 'zsh', 'ps1', 'bat', 'cmd', 'csv', 'tsv',
  'vue', 'svelte', 'astro', 'prisma', 'graphql', 'gql', 'lock',
]);

const TEXT_BASENAMES = new Set([
  'dockerfile',
  'makefile',
  'readme',
  'license',
  'procfile',
  '.gitignore',
  '.env',
  '.env.example',
  '.eslintrc',
  '.prettierrc',
]);

const SKIP_DIRS = ['node_modules/', '.git/', 'dist/', 'build/', '.next/', '__pycache__/', '__MACOSX/'];

function isLikelyTextFile(path: string): boolean {
  const lower = path.toLowerCase();
  const base = lower.split('/').pop() || lower;
  if (TEXT_BASENAMES.has(base)) return true;
  const dotIdx = base.lastIndexOf('.');
  if (dotIdx >= 0) {
    const ext = base.slice(dotIdx + 1);
    if (TEXT_EXTENSIONS.has(ext)) return true;
  }
  return false;
}

function containsBinaryBytes(str: string): boolean {
  for (let i = 0; i < Math.min(str.length, 2000); i++) {
    if (str.charCodeAt(i) === 0) return true;
  }
  return false;
}

export async function extractZipAttachment(file: File): Promise<Attachment> {
  const id = `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);

  const allEntries = Object.values(zip.files)
    .filter((entry) => !entry.dir)
    .sort((a, b) => a.name.localeCompare(b.name));

  const visibleEntries = allEntries.filter(
    (entry) =>
      !SKIP_DIRS.some((skip) => entry.name.includes(skip)) &&
      !entry.name.endsWith('.DS_Store')
  );

  const fileTree = visibleEntries.map((e) => e.name);
  const sections: string[] = [
    `ZIP Archive: ${file.name}`,
    `Total files included (${fileTree.length} shown of ${allEntries.length} total):`,
    ...fileTree.slice(0, 200).map((p) => `- ${p}`),
    '',
  ];

  const MAX_TOTAL_CHARS = 200_000;
  const MAX_FILE_CHARS = 28_000;
  const MAX_FILES_EXTRACTED = 75;

  let totalChars = 0;
  let extractedCount = 0;
  const skippedBinary: string[] = [];

  for (const entry of visibleEntries) {
    if (extractedCount >= MAX_FILES_EXTRACTED || totalChars >= MAX_TOTAL_CHARS) {
      break;
    }

    if (!isLikelyTextFile(entry.name)) {
      skippedBinary.push(entry.name);
      continue;
    }

    try {
      const content = await entry.async('string');
      if (containsBinaryBytes(content)) {
        skippedBinary.push(entry.name);
        continue;
      }

      const trimmed =
        content.length > MAX_FILE_CHARS
          ? `${content.slice(0, MAX_FILE_CHARS)}\n... [truncated after ${MAX_FILE_CHARS} characters]`
          : content;

      sections.push(`<zip_entry path="${entry.name}">\n${trimmed}\n</zip_entry>`);
      totalChars += trimmed.length;
      extractedCount += 1;
    } catch {
      skippedBinary.push(entry.name);
    }
  }

  if (skippedBinary.length > 0) {
    sections.push('', `Binary or non-text entries (${skippedBinary.length}): ${skippedBinary.slice(0, 40).join(', ')}`);
  }

  return {
    id,
    name: file.name,
    mimeType: file.type || 'application/zip',
    kind: 'zip',
    data: sections.join('\n'),
    size: file.size,
    fileCount: allEntries.length,
    fileTree,
  };
}

export async function downloadZipArchive(
  archiveName: string,
  files: ZipFileEntry[]
): Promise<void> {
  const zip = new JSZip();
  for (const file of files) {
    const cleanPath = file.path.replace(/^\/+/, '').trim();
    if (!cleanPath) continue;
    zip.file(cleanPath, file.content);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const normalized = archiveName
    .trim()
    .replace(/\.zip$/i, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-|-$/g, '') || 'easyai-project';

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${normalized}.zip`;
  a.click();
  URL.revokeObjectURL(url);
}
