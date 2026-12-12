import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Download,
  FileArchive,
  FileText,
  Globe,
  Pencil,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { ArtifactItem, ChatMessage, ZipArchiveItem } from '../types/chat';
import { parseMessageSegments } from '../utils/artifacts';
import { downloadZipArchive } from '../utils/zip';
import { EasyMark } from './EasyMark';
import { MarkdownRenderer } from './MarkdownRenderer';

const ZipArchiveCard: React.FC<{ archive: ZipArchiveItem }> = ({ archive }) => {
  const [expanded, setExpanded] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const handleDownload = async () => {
    if (archive.isStreaming || archive.files.length === 0 || downloading) return;
    setDownloading(true);
    try {
      await downloadZipArchive(archive.title, archive.files);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="w-full max-w-lg rounded-xl border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-[#FFFFFF] dark:bg-[#16181D] overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg flex items-center justify-center bg-[#2563EB]/12 dark:bg-[#38BDF8]/15 text-[#2563EB] dark:text-[#38BDF8] shrink-0">
            <FileArchive className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF] truncate">
              {archive.title}
            </p>
            <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A] tabular-nums">
              {archive.isStreaming
                ? `Packaging archive… (${archive.files.length} files)`
                : `${archive.files.length} ${archive.files.length === 1 ? 'file' : 'files'} · Ready to download`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {archive.files.length > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#6E6A63] dark:text-[#8B8F9A] hover:text-[#1A1917] dark:hover:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 cursor-pointer"
            >
              {expanded ? 'Hide files' : 'Files'}
            </button>
          )}
          <button
            type="button"
            disabled={Boolean(archive.isStreaming) || archive.files.length === 0 || downloading}
            onClick={handleDownload}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              archive.isStreaming || archive.files.length === 0
                ? 'bg-[#1A1917]/10 dark:bg-[#FFFFFF]/10 text-[#6E6A63] dark:text-[#8B8F9A] cursor-not-allowed'
                : 'bg-[#2563EB] text-white hover:bg-[#1D4ED8] cursor-pointer'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>{downloading ? 'Zipping…' : 'Download .zip'}</span>
          </button>
        </div>
      </div>

      {expanded && archive.files.length > 0 && (
        <div className="border-t border-[#1A1917]/8 dark:border-[#FFFFFF]/8 px-4 py-2.5 bg-[#FAF9F5]/60 dark:bg-[#121418] max-h-48 overflow-y-auto space-y-1">
          {archive.files.map((f, idx) => (
            <div
              key={`${f.path}-${idx}`}
              className="flex items-center justify-between gap-3 text-xs font-mono text-[#4A4741] dark:text-[#B8BCC6]"
            >
              <span className="truncate">{f.path}</span>
              <span className="text-[11px] text-[#8E887E] dark:text-[#6B707B] tabular-nums shrink-0">
                {f.content.split('\n').length} lines
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

interface MessageItemProps {
  message: ChatMessage;
  versionLookup: Map<string, number>;
  activeArtifactKey: string | null;
  isStreaming: boolean;
  isLastAssistant: boolean;
  isLimitReached?: boolean;
  onSelectArtifact: (artifact: ArtifactItem) => void;
  onRegenerate?: () => void;
  onEditUserMessage?: (messageId: string, newContent: string) => void;
}

const ThinkingWaveBars: React.FC = () => (
  <span className="inline-flex items-end gap-[2.5px] h-3.5 shrink-0" aria-hidden="true">
    <span
      className="w-[2.5px] h-full rounded-full bg-[#2563EB] dark:bg-[#38BDF8] easyai-wave-bar"
      style={{ animationDelay: '0ms' }}
    />
    <span
      className="w-[2.5px] h-full rounded-full bg-[#2563EB] dark:bg-[#38BDF8] easyai-wave-bar"
      style={{ animationDelay: '180ms' }}
    />
    <span
      className="w-[2.5px] h-full rounded-full bg-[#2563EB] dark:bg-[#38BDF8] easyai-wave-bar"
      style={{ animationDelay: '360ms' }}
    />
  </span>
);

export const MessageItem: React.FC<MessageItemProps> = ({
  message,
  versionLookup,
  activeArtifactKey,
  isStreaming,
  isLastAssistant,
  isLimitReached = false,
  onSelectArtifact,
  onRegenerate,
  onEditUserMessage,
}) => {
  const [copied, setCopied] = useState(false);
  const [thinkingOpen, setThinkingOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  if (message.role === 'user') {
    const handleSaveEdit = () => {
      const trimmed = draft.trim();
      if (!trimmed || !onEditUserMessage) return;
      setEditing(false);
      onEditUserMessage(message.id, trimmed);
    };

    return (
      <div className="group flex flex-col items-end gap-2">
        {message.attachments && message.attachments.length > 0 && (
          <div className="flex flex-wrap justify-end gap-2 max-w-[85%]">
            {message.attachments.map((att) =>
              att.kind === 'image' && att.previewUrl ? (
                <div
                  key={att.id}
                  className="overflow-hidden rounded-xl border border-[#1A1917]/10 dark:border-[#FFFFFF]/10 bg-[#F3F1EC] dark:bg-[#191B20] max-w-[220px]"
                >
                  <img
                    src={att.previewUrl}
                    alt={att.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-36 object-cover"
                  />
                  <div className="px-2.5 py-1.5 text-xs text-[#6E6A63] dark:text-[#8B8F9A] truncate">
                    {att.name}
                  </div>
                </div>
              ) : (
                <div
                  key={att.id}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-[#1A1917]/10 dark:border-[#FFFFFF]/10 bg-[#F3F1EC] dark:bg-[#191B20] text-xs text-[#1A1917] dark:text-[#F4F3EF]"
                >
                  {att.kind === 'zip' ? (
                    <FileArchive className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#38BDF8] shrink-0" />
                  ) : (
                    <FileText className="w-3.5 h-3.5 text-[#6E6A63] dark:text-[#8B8F9A] shrink-0" />
                  )}
                  <span className="truncate max-w-[180px]">{att.name}</span>
                  {att.kind === 'zip' && typeof att.fileCount === 'number' && (
                    <span className="text-[11px] text-[#6E6A63] dark:text-[#8B8F9A] tabular-nums">
                      ({att.fileCount} files)
                    </span>
                  )}
                </div>
              )
            )}
          </div>
        )}

        {editing ? (
          <div className="w-full max-w-2xl rounded-2xl border border-[#1A1917]/15 dark:border-[#FFFFFF]/15 bg-[#FFFFFF] dark:bg-[#191B20] p-3.5">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={3}
              className="w-full bg-transparent text-[15px] leading-relaxed text-[#1A1917] dark:text-[#F4F3EF] focus:outline-none resize-y"
              autoFocus
            />
            <div className="flex items-center justify-end gap-2 mt-2">
              <button
                type="button"
                onClick={() => {
                  setDraft(message.content);
                  setEditing(false);
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-[#6E6A63] dark:text-[#8B8F9A] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#2563EB] text-white hover:bg-[#1D4ED8] cursor-pointer"
              >
                Save & Resend
              </button>
            </div>
          </div>
        ) : (
          <div className="relative max-w-[85%] md:max-w-[78%]">
            <div className="rounded-2xl px-4 py-3 bg-[#EFECE5] dark:bg-[#1D2026] text-[#1A1917] dark:text-[#F4F3EF] text-[15.5px] leading-relaxed whitespace-pre-wrap break-words">
              {message.content}
            </div>
            {onEditUserMessage && !isStreaming && (
              <div className="flex justify-end gap-1 mt-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                <button
                  type="button"
                  onClick={handleCopy}
                  title="Copy prompt"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-[#6E6A63] dark:text-[#8B8F9A] hover:text-[#1A1917] dark:hover:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 cursor-pointer"
                >
                  {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDraft(message.content);
                    setEditing(true);
                  }}
                  title="Edit prompt"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-[#6E6A63] dark:text-[#8B8F9A] hover:text-[#1A1917] dark:hover:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                  <span>Edit</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // Assistant Message
  const segments = parseMessageSegments(message, versionLookup);
  const isActivelyThinking = isStreaming && !message.content;

  return (
    <div className="group flex items-start gap-3.5 md:gap-4">
      <div className="relative mt-1 shrink-0 w-7 h-7 flex items-center justify-center">
        {isStreaming && (
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full border-2 border-[#2563EB]/25 dark:border-[#38BDF8]/25 border-t-[#2563EB] dark:border-t-[#38BDF8] easyai-ring-spin"
          />
        )}
        <EasyMark size={22} />
      </div>

      <div className="min-w-0 flex-1 space-y-3">
        {/* Thinking Process Accordion */}
        {message.thinking && message.thinking.trim().length > 0 && (
          <div className="rounded-xl border border-[#1A1917]/10 dark:border-[#FFFFFF]/10 bg-[#F3F1EC]/60 dark:bg-[#16181D] overflow-hidden">
            <button
              type="button"
              onClick={() => setThinkingOpen((o) => !o)}
              className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-medium text-[#6E6A63] dark:text-[#8B8F9A] hover:text-[#1A1917] dark:hover:text-[#F4F3EF] transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                {thinkingOpen ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
                {isActivelyThinking && <ThinkingWaveBars />}
                <span className={isActivelyThinking ? 'easyai-shimmer-text font-semibold' : ''}>
                  {isActivelyThinking ? 'Thinking…' : 'Thinking process'}
                </span>
              </span>
              <span className="font-mono-tabular text-[11px] opacity-80">
                {message.thinking.length} chars
              </span>
            </button>
            {(thinkingOpen || isActivelyThinking) && (
              <div className="px-3.5 pb-3 pt-1 border-t border-[#1A1917]/8 dark:border-[#FFFFFF]/8 text-[13.5px] leading-relaxed text-[#57534E] dark:text-[#B8BCC6] whitespace-pre-wrap">
                {message.thinking}
              </div>
            )}
          </div>
        )}

        {/* Loading indicator before first token */}
        {isStreaming && !message.content && !message.thinking && (
          <div className="inline-flex items-center gap-2.5 py-1.5 text-sm font-medium text-[#6E6A63] dark:text-[#9CA3AF]">
            <ThinkingWaveBars />
            <span className="easyai-shimmer-text">Thinking…</span>
          </div>
        )}

        {/* Error state */}
        {message.isError ? (
          <div className="rounded-xl border border-[#DC2626]/25 bg-[#DC2626]/6 dark:bg-[#DC2626]/12 px-4 py-3 text-sm text-[#991B1B] dark:text-[#FCA5A5]">
            {message.content}
          </div>
        ) : (
          <div className="space-y-3">
            {segments.map((seg, idx) => {
              if (seg.kind === 'text') {
                return <MarkdownRenderer key={idx} content={seg.text} />;
              }

              if (seg.kind === 'zip') {
                return <ZipArchiveCard key={`${seg.archive.messageId}:${seg.archive.id}`} archive={seg.archive} />;
              }

              const art = seg.artifact;
              const key = `${art.messageId}:${art.id}`;
              const isActive = activeArtifactKey === key;

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onSelectArtifact(art)}
                  className={`w-full max-w-md flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    isActive
                      ? 'border-[#2563EB]/60 dark:border-[#38BDF8]/60 bg-[#FAF9F5] dark:bg-[#191B20]'
                      : 'border-[#1A1917]/12 dark:border-[#FFFFFF]/12 bg-[#FFFFFF] dark:bg-[#16181D] hover:border-[#1A1917]/25 dark:hover:border-[#FFFFFF]/22'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg flex items-center justify-center bg-[#F3F1EC] dark:bg-[#22252C] text-[#1A1917] dark:text-[#F4F3EF] shrink-0">
                      {art.type === 'markdown' ? (
                        <FileText className="w-4 h-4" />
                      ) : art.type === 'svg' ? (
                        <Sparkles className="w-4 h-4" />
                      ) : (
                        <Code2 className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF] truncate">
                        {art.title}
                      </p>
                      <p className="text-xs text-[#6E6A63] dark:text-[#8B8F9A] truncate tabular-nums">
                        {art.isStreaming
                          ? 'Generating artifact…'
                          : `${art.type.toUpperCase()} · v${art.version} · Click to open`}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#6E6A63] dark:text-[#8B8F9A] shrink-0" />
                </button>
              );
            })}
            {isStreaming && message.content && !message.isError && (
              <div className="inline-flex items-center gap-2 pt-0.5 text-xs text-[#6E6A63] dark:text-[#8B8F9A]">
                <ThinkingWaveBars />
                <span className="easyai-shimmer-text font-medium">Answering…</span>
              </div>
            )}
          </div>
        )}

        {/* Grounded Web Sources */}
        {message.sources && message.sources.length > 0 && (
          <div className="pt-2 border-t border-[#1A1917]/8 dark:border-[#F4F3EF]/10">
            <p className="text-xs font-medium text-[#6E6A63] dark:text-[#A39E95] mb-1.5 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5" />
              <span>Sources</span>
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
              {message.sources.map((src, i) => (
                <a
                  key={`${src.uri}-${i}`}
                  href={src.uri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#B45309] dark:text-[#FBBF24] hover:underline truncate max-w-[260px]"
                >
                  {i + 1}. {src.title}
                </a>
              ))}
            </div>
          </div>
        )}

        {/* Footer Actions */}
        {!isStreaming && message.content && (
          <div className="flex items-center gap-2 pt-0.5 text-xs text-[#6E6A63] dark:text-[#A39E95] opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-[#1A1917]/5 dark:hover:bg-[#F4F3EF]/8 hover:text-[#1A1917] dark:hover:text-[#F4F3EF] transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#15803D] dark:text-[#4ADE80]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
            {isLastAssistant && onRegenerate && !isLimitReached && (
              <button
                type="button"
                onClick={onRegenerate}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-[#1A1917]/5 dark:hover:bg-[#F4F3EF]/8 hover:text-[#1A1917] dark:hover:text-[#F4F3EF] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            )}
            {message.modelLabel && (
              <span className="ml-1 text-[11px] opacity-75">
                · {message.modelLabel}
              </span>
            )}
            {message.usage && message.usage.totalTokens > 0 && (
              <span className="ml-1 text-[11px] opacity-75 font-mono-tabular">
                · {message.usage.totalTokens.toLocaleString()} tokens
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
