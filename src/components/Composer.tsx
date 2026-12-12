import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  Brain,
  ChevronDown,
  FileArchive,
  FileText,
  Globe,
  Paperclip,
  Square,
  X,
} from 'lucide-react';
import { Attachment, ModelPresetId, WritingStyleId } from '../types/chat';

export const MODEL_PRESETS: Array<{
  id: ModelPresetId;
  label: string;
  description: string;
}> = [
  { id: 'balanced', label: 'EasyAI Balanced', description: 'Fast, thoughtful everyday intelligence' },
  { id: 'deep', label: 'EasyAI Deep Think', description: 'Visible reasoning for complex problems' },
  { id: 'max', label: 'EasyAI Max Reason', description: 'Maximum reasoning depth & analysis' },
  { id: 'swift', label: 'EasyAI Swift', description: 'Instant responses & quick drafts' },
];

export const WRITING_STYLES: Array<{
  id: WritingStyleId;
  label: string;
}> = [
  { id: 'normal', label: 'Normal' },
  { id: 'concise', label: 'Concise' },
  { id: 'explanatory', label: 'Explanatory' },
  { id: 'formal', label: 'Formal' },
];

interface ComposerProps {
  input: string;
  onInputChange: (val: string) => void;
  attachments: Attachment[];
  onAddAttachments: (files: FileList | File[]) => void;
  onRemoveAttachment: (id: string) => void;
  preset: ModelPresetId;
  onPresetChange: (preset: ModelPresetId) => void;
  style: WritingStyleId;
  onStyleChange: (style: WritingStyleId) => void;
  extendedThinking: boolean;
  onExtendedThinkingChange: (val: boolean) => void;
  webSearch: boolean;
  onWebSearchChange: (val: boolean) => void;
  isStreaming: boolean;
  limitExceededMessage?: string | null;
  onOpenBilling?: () => void;
  onSubmit: () => void;
  onStop: () => void;
  placeholder?: string;
}

export const Composer: React.FC<ComposerProps> = ({
  input,
  onInputChange,
  attachments,
  onAddAttachments,
  onRemoveAttachment,
  preset,
  onPresetChange,
  style,
  onStyleChange,
  extendedThinking,
  onExtendedThinkingChange,
  webSearch,
  onWebSearchChange,
  isStreaming,
  limitExceededMessage = null,
  onOpenBilling,
  onSubmit,
  onStop,
  placeholder = 'How can EasyAI help you today?',
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [dragging, setDragging] = useState(false);

  const isLocked = Boolean(limitExceededMessage);
  const canSend = !isLocked && (input.trim().length > 0 || attachments.length > 0) && !isStreaming;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (canSend) onSubmit();
    }
  };

  const handleInputResize = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    onInputChange(e.target.value);
    const el = e.target;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onAddAttachments(e.dataTransfer.files);
    }
  };

  const thinkingForced = preset === 'deep' || preset === 'max';

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={`rounded-2xl border transition-colors bg-[#FFFFFF] dark:bg-[#111317] ${
        dragging
          ? 'border-[#2563EB] dark:border-[#38BDF8] ring-2 ring-[#2563EB]/20'
          : 'border-[#1A1917]/12 dark:border-[#FFFFFF]/12 focus-within:border-[#1A1917]/28 dark:focus-within:border-[#FFFFFF]/24'
      }`}
    >
      {/* Attachment Preview Row */}
      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2 px-4 pt-3">
          {attachments.map((att) => (
            <div
              key={att.id}
              className="group relative flex items-center gap-2 rounded-xl border border-[#1A1917]/10 dark:border-[#FFFFFF]/12 bg-[#FAF9F5] dark:bg-[#161920] p-1.5 pr-7"
            >
              {att.kind === 'image' && att.previewUrl ? (
                <img
                  src={att.previewUrl}
                  alt={att.name}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-lg object-cover shrink-0"
                />
              ) : att.kind === 'zip' ? (
                <div className="w-9 h-9 rounded-lg bg-[#2563EB]/12 dark:bg-[#38BDF8]/15 flex items-center justify-center shrink-0">
                  <FileArchive className="w-4 h-4 text-[#2563EB] dark:text-[#38BDF8]" />
                </div>
              ) : (
                <div className="w-9 h-9 rounded-lg bg-[#EFECE5] dark:bg-[#1E222B] flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4 text-[#6E6A63] dark:text-[#8B8F9A]" />
                </div>
              )}
              <div className="min-w-0 max-w-[160px]">
                <p className="text-xs font-medium text-[#1A1917] dark:text-[#F4F3EF] truncate">
                  {att.name}
                </p>
                <p className="text-[11px] text-[#6E6A63] dark:text-[#8B8F9A] tabular-nums">
                  {att.kind === 'zip' && typeof att.fileCount === 'number'
                    ? `${att.fileCount} files · ${(att.size / 1024).toFixed(1)} KB`
                    : `${(att.size / 1024).toFixed(1)} KB`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onRemoveAttachment(att.id)}
                aria-label={`Remove ${att.name}`}
                className="absolute top-1.5 right-1.5 p-0.5 rounded-md text-[#6E6A63] hover:text-[#1A1917] dark:text-[#8B8F9A] dark:hover:text-[#F4F3EF] hover:bg-[#1A1917]/8 dark:hover:bg-[#FFFFFF]/10 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Token Limit Reached Banner */}
      {limitExceededMessage && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-[#DC2626]/20 bg-[#DC2626]/8 dark:bg-[#DC2626]/12 rounded-t-2xl">
          <div className="flex items-center gap-2 text-xs text-[#991B1B] dark:text-[#FCA5A5]">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{limitExceededMessage}</span>
          </div>
          {onOpenBilling && (
            <button
              type="button"
              onClick={onOpenBilling}
              className="px-3 py-1 rounded-lg text-xs font-medium bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer shrink-0"
            >
              Upgrade plan
            </button>
          )}
        </div>
      )}

      {/* Textarea */}
      <div className="px-4 pt-3.5 pb-2">
        <textarea
          ref={textareaRef}
          value={input}
          disabled={isLocked}
          onChange={handleInputResize}
          onKeyDown={handleKeyDown}
          rows={2}
          placeholder={isLocked ? 'Monthly token limit reached — upgrade your plan to continue' : placeholder}
          className="w-full bg-transparent text-[15.5px] leading-relaxed text-[#1A1917] dark:text-[#F4F3EF] placeholder:text-[#8E887E] dark:placeholder:text-[#7A7F8B] focus:outline-none resize-none max-h-[220px] disabled:opacity-60 disabled:cursor-not-allowed"
        />
      </div>

      {/* Bottom Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-3 pt-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,.pdf,.zip,application/zip,application/x-zip-compressed,.txt,.md,.csv,.json,.ts,.tsx,.js,.jsx,.py,.html,.css,.sql,.yml,.yaml"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) onAddAttachments(e.target.files);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Attach images, PDFs, code files, or .zip archives"
            aria-label="Attach files"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#6E6A63] dark:text-[#9CA3AF] hover:text-[#1A1917] dark:hover:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Paperclip className="w-4 h-4" />
            <span className="hidden sm:inline">Attach</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!thinkingForced) onExtendedThinkingChange(!extendedThinking);
            }}
            title={
              thinkingForced
                ? 'Extended thinking is active for this model mode'
                : 'Toggle extended step-by-step reasoning'
            }
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              extendedThinking || thinkingForced
                ? 'bg-[#2563EB]/12 text-[#1D4ED8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]'
                : 'text-[#6E6A63] dark:text-[#9CA3AF] hover:text-[#1A1917] dark:hover:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8'
            }`}
          >
            <Brain className="w-3.5 h-3.5" />
            <span>Think</span>
          </button>

          <button
            type="button"
            onClick={() => onWebSearchChange(!webSearch)}
            title="Search the web for current facts and citations"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              webSearch
                ? 'bg-[#15803D]/12 text-[#166534] dark:bg-[#22C55E]/15 dark:text-[#4ADE80]'
                : 'text-[#6E6A63] dark:text-[#9CA3AF] hover:text-[#1A1917] dark:hover:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Search</span>
          </button>

          {/* Writing Style Selector */}
          <div className="relative inline-flex items-center">
            <select
              aria-label="Writing style"
              value={style}
              onChange={(e) => onStyleChange(e.target.value as WritingStyleId)}
              className="appearance-none pl-2.5 pr-6 py-1.5 rounded-lg text-xs font-medium text-[#6E6A63] dark:text-[#9CA3AF] hover:text-[#1A1917] dark:hover:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8 bg-transparent focus:outline-none cursor-pointer"
            >
              {WRITING_STYLES.map((s) => (
                <option key={s.id} value={s.id} className="bg-white dark:bg-[#161920] text-[#1A1917] dark:text-[#F4F3EF]">
                  Style: {s.label}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[#6E6A63] dark:text-[#9CA3AF] pointer-events-none absolute right-1.5" />
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Model Mode Selector */}
          <div className="relative inline-flex items-center">
            <select
              aria-label="EasyAI model mode"
              value={preset}
              onChange={(e) => onPresetChange(e.target.value as ModelPresetId)}
              className="appearance-none pl-2.5 pr-7 py-1.5 rounded-lg text-xs font-medium text-[#1A1917] dark:text-[#F4F3EF] bg-[#FAF9F5] dark:bg-[#111317] border border-[#1A1917]/10 dark:border-[#FFFFFF]/12 hover:border-[#1A1917]/20 dark:hover:border-[#FFFFFF]/24 focus:outline-none cursor-pointer"
            >
              {MODEL_PRESETS.map((m) => (
                <option key={m.id} value={m.id} className="bg-white dark:bg-[#161920]">
                  {m.label}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[#6E6A63] dark:text-[#9CA3AF] pointer-events-none absolute right-2" />
          </div>

          {isStreaming ? (
            <button
              type="button"
              onClick={onStop}
              title="Stop generating"
              aria-label="Stop generating"
              className="w-9 h-9 rounded-xl inline-flex items-center justify-center bg-[#1A1917] text-[#FAF9F5] dark:bg-[#F4F3EF] dark:text-[#111317] hover:opacity-90 transition-opacity cursor-pointer shrink-0"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSubmit}
              disabled={!canSend}
              title="Send message"
              aria-label="Send message"
              className={`w-9 h-9 rounded-xl inline-flex items-center justify-center transition-colors shrink-0 ${
                canSend
                  ? 'bg-[#2563EB] text-white hover:bg-[#1D4ED8] cursor-pointer'
                  : 'bg-[#1A1917]/10 text-[#1A1917]/35 dark:bg-[#FFFFFF]/10 dark:text-[#FFFFFF]/30 cursor-not-allowed'
              }`}
            >
              <ArrowUp className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
