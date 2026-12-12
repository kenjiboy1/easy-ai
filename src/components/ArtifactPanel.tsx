import React, { useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  FileArchive,
  Maximize2,
  Minimize2,
  RefreshCw,
  X,
} from 'lucide-react';
import { ArtifactItem } from '../types/chat';
import { getExtensionForArtifact } from '../utils/artifacts';
import { downloadZipArchive } from '../utils/zip';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ArtifactPanelProps {
  artifacts: ArtifactItem[];
  activeArtifact: ArtifactItem;
  onSelectArtifact: (artifact: ArtifactItem) => void;
  onClose: () => void;
}

function buildHtmlSrcDoc(artifact: ArtifactItem): string {
  if (artifact.type === 'svg') {
    return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      * { box-sizing: border-box; }
      html, body {
        margin: 0;
        padding: 24px;
        width: 100%;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #FAF9F5;
        font-family: system-ui, sans-serif;
      }
      svg { max-width: 100%; max-height: 85vh; height: auto; }
    </style>
  </head>
  <body>${artifact.content}</body>
</html>`;
  }

  if (artifact.type === 'react') {
    // Strip import statements cleanly and mount default export or App
    const cleaned = artifact.content
      .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
      .replace(/export\s+default\s+function\s+([A-Za-z0-9_]+)/, 'function $1')
      .replace(/export\s+default\s+([A-Za-z0-9_]+)\s*;?/, 'const __DefaultExport = $1;');

    return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <script src="https://cdn.tailwindcss.com"></script>
    <script crossorigin src="https://unpkg.com/react@18/umd/react.production.min.js"></script>
    <script crossorigin src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js"></script>
    <script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
    <style>
      body { margin: 0; background: #ffffff; color: #1A1917; font-family: system-ui, -apple-system, sans-serif; }
      #error-box { display: none; padding: 16px; margin: 16px; border-radius: 8px; background: #FEF2F2; color: #B91C1C; border: 1px solid #FECACA; font-family: monospace; font-size: 13px; white-space: pre-wrap; }
    </style>
  </head>
  <body>
    <div id="root"></div>
    <div id="error-box"></div>
    <script type="text/babel" data-presets="react,typescript">
      const { useState, useEffect, useMemo, useRef, useCallback, useReducer, Fragment } = React;
      try {
        ${cleaned}
        const RootComp = typeof __DefaultExport !== 'undefined'
          ? __DefaultExport
          : (typeof App !== 'undefined' ? App : null);
        if (RootComp) {
          ReactDOM.createRoot(document.getElementById('root')).render(<RootComp />);
        } else {
          document.getElementById('error-box').style.display = 'block';
          document.getElementById('error-box').textContent = 'Component must define export default function App() or App.';
        }
      } catch (err) {
        document.getElementById('error-box').style.display = 'block';
        document.getElementById('error-box').textContent = String(err);
      }
    </script>
  </body>
</html>`;
  }

  // Raw HTML document or snippet
  const trimmed = artifact.content.trim();
  if (/^<!doctype|^<html/i.test(trimmed)) {
    return trimmed;
  }
  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <script src="https://cdn.tailwindcss.com"></script>
    <style>body { margin: 0; padding: 20px; font-family: system-ui, -apple-system, sans-serif; }</style>
  </head>
  <body>${trimmed}</body>
</html>`;
}

export const ArtifactPanel: React.FC<ArtifactPanelProps> = ({
  artifacts,
  activeArtifact,
  onSelectArtifact,
  onClose,
}) => {
  const canPreview =
    activeArtifact.type === 'html' ||
    activeArtifact.type === 'react' ||
    activeArtifact.type === 'svg' ||
    activeArtifact.type === 'markdown';

  const [tab, setTab] = useState<'preview' | 'code'>(canPreview ? 'preview' : 'code');
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  // Sync tab availability when switching artifacts
  const effectiveTab = canPreview ? tab : 'code';

  const srcDoc = useMemo(() => {
    if (
      activeArtifact.type === 'html' ||
      activeArtifact.type === 'react' ||
      activeArtifact.type === 'svg'
    ) {
      return buildHtmlSrcDoc(activeArtifact);
    }
    return '';
  }, [activeArtifact]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeArtifact.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownload = () => {
    const ext = getExtensionForArtifact(activeArtifact);
    const safeName = activeArtifact.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'artifact';
    const blob = new Blob([activeArtifact.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadZip = async () => {
    const entries = artifacts.map((art) => {
      const ext = getExtensionForArtifact(art);
      const safeName =
        art.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || art.id;
      return {
        path: `${safeName}.${ext}`,
        content: art.content,
      };
    });
    const archiveTitle =
      activeArtifact.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'easyai-artifacts';
    await downloadZipArchive(archiveTitle, entries);
  };

  const lines = useMemo(() => activeArtifact.content.split('\n'), [activeArtifact.content]);

  return (
    <aside
      className={`${
        expanded
          ? 'fixed inset-3 z-50 rounded-2xl shadow-2xl'
          : 'h-full w-full'
      } flex flex-col bg-[#FFFFFF] dark:bg-[#16181D] border border-[#1A1917]/10 dark:border-[#FFFFFF]/10 overflow-hidden transition-colors`}
    >
      {/* Artifact Header */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#1A1917]/8 dark:border-[#FFFFFF]/8 bg-[#FAF9F5]/80 dark:bg-[#14161A]">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-sm font-semibold text-[#1A1917] dark:text-[#F4F3EF] truncate">
              {activeArtifact.title}
            </h2>
            <span className="text-xs text-[#6E6A63] dark:text-[#8B8F9A] tabular-nums whitespace-nowrap shrink-0">
              v{activeArtifact.version}
            </span>
          </div>
          <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A] truncate">
            {activeArtifact.type.toUpperCase()} · {lines.length} lines
          </p>
        </div>

        {/* Segmented Preview / Code tabs */}
        {canPreview && (
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#1A1917]/5 dark:bg-[#FFFFFF]/8 shrink-0">
            <button
              type="button"
              onClick={() => setTab('preview')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                effectiveTab === 'preview'
                  ? 'bg-[#FFFFFF] dark:bg-[#23262F] text-[#1A1917] dark:text-[#F4F3EF] shadow-xs'
                  : 'text-[#6E6A63] dark:text-[#8B8F9A] hover:text-[#1A1917] dark:hover:text-[#F4F3EF]'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('code')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                effectiveTab === 'code'
                  ? 'bg-[#FFFFFF] dark:bg-[#23262F] text-[#1A1917] dark:text-[#F4F3EF] shadow-xs'
                  : 'text-[#6E6A63] dark:text-[#8B8F9A] hover:text-[#1A1917] dark:hover:text-[#F4F3EF]'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Code</span>
            </button>
          </div>
        )}

        {/* Action controls */}
        <div className="flex items-center gap-1 shrink-0">
          {effectiveTab === 'preview' && activeArtifact.type !== 'markdown' && (
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              title="Reload preview"
              aria-label="Reload preview"
              className="p-2 rounded-lg text-[#6E6A63] dark:text-[#8B8F9A] hover:text-[#1A1917] dark:hover:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            title="Copy content"
            aria-label="Copy content"
            className="p-2 rounded-lg text-[#6E6A63] dark:text-[#8B8F9A] hover:text-[#1A1917] dark:hover:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 transition-colors cursor-pointer"
          >
            {copied ? (
              <Check className="w-4 h-4 text-[#15803D] dark:text-[#4ADE80]" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            title="Download file"
            aria-label="Download file"
            className="p-2 rounded-lg text-[#6E6A63] dark:text-[#8B8F9A] hover:text-[#1A1917] dark:hover:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleDownloadZip}
            title="Download as .zip"
            aria-label="Download as .zip"
            className="p-2 rounded-lg text-[#6E6A63] dark:text-[#8B8F9A] hover:text-[#1A1917] dark:hover:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 transition-colors cursor-pointer"
          >
            <FileArchive className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            title={expanded ? 'Exit fullscreen' : 'Expand panel'}
            aria-label={expanded ? 'Exit fullscreen' : 'Expand panel'}
            className="hidden md:inline-flex p-2 rounded-lg text-[#6E6A63] dark:text-[#8B8F9A] hover:text-[#1A1917] dark:hover:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 transition-colors cursor-pointer"
          >
            {expanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setExpanded(false);
              onClose();
            }}
            title="Close artifact"
            aria-label="Close artifact"
            className="p-2 rounded-lg text-[#6E6A63] dark:text-[#8B8F9A] hover:text-[#1A1917] dark:hover:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Artifact version / switcher bar when multiple artifacts exist */}
      {artifacts.length > 1 && (
        <div className="flex items-center gap-2 px-4 py-2 border-b border-[#1A1917]/8 dark:border-[#FFFFFF]/8 overflow-x-auto bg-[#FAF9F5]/40 dark:bg-[#121418]">
          {artifacts.map((art) => {
            const isSelected =
              art.messageId === activeArtifact.messageId && art.id === activeArtifact.id;
            return (
              <button
                key={`${art.messageId}:${art.id}`}
                type="button"
                onClick={() => onSelectArtifact(art)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isSelected
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[#6E6A63] dark:text-[#8B8F9A] hover:bg-[#1A1917]/6 dark:hover:bg-[#FFFFFF]/8'
                }`}
              >
                {art.title} · v{art.version}
              </button>
            );
          })}
        </div>
      )}

      {/* Viewport */}
      <div className="flex-1 min-h-0 overflow-auto bg-[#FFFFFF] dark:bg-[#16181D]">
        {effectiveTab === 'preview' ? (
          activeArtifact.type === 'markdown' ? (
            <div className="max-w-2xl mx-auto px-6 py-8">
              <MarkdownRenderer content={activeArtifact.content} />
            </div>
          ) : activeArtifact.isStreaming ? (
            <div className="h-full flex flex-col items-center justify-center p-8 text-center">
              <p className="font-editorial text-lg text-[#1A1917] dark:text-[#F4F3EF] mb-1">
                Writing {activeArtifact.title}…
              </p>
              <p className="text-sm text-[#6E6A63] dark:text-[#A39E95] tabular-nums">
                {lines.length} lines generated
              </p>
            </div>
          ) : (
            <iframe
              key={`${activeArtifact.messageId}-${activeArtifact.id}-${reloadNonce}`}
              title={activeArtifact.title}
              srcDoc={srcDoc}
              sandbox="allow-scripts allow-forms allow-modals"
              className="w-full h-full border-0 bg-white"
            />
          )
        ) : (
          <div className="p-4 overflow-x-auto">
            <table className="w-full border-collapse font-mono text-[13px] leading-relaxed">
              <tbody>
                {lines.map((line, idx) => (
                  <tr key={idx} className="hover:bg-[#1A1917]/3 dark:hover:bg-[#F4F3EF]/4">
                    <td className="select-none pr-4 text-right text-[#9A948A] dark:text-[#6E6A63] tabular-nums align-top w-10">
                      {idx + 1}
                    </td>
                    <td className="whitespace-pre text-[#1A1917] dark:text-[#F4F3EF]">
                      {line || ' '}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </aside>
  );
};
