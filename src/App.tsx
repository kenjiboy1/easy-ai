import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import {
  Download,
  FolderKanban,
  Layers,
  Menu,
  PanelLeftOpen,
  X,
} from 'lucide-react';
import { ArtifactPanel } from './components/ArtifactPanel';
import { Composer, MODEL_PRESETS } from './components/Composer';
import { EasyMark, getTimeGreeting } from './components/EasyMark';
import { LandingPage } from './components/LandingPage';
import { ReviewsPage } from './components/ReviewsPage';
import { MessageItem } from './components/MessageItem';
import {
  ArtifactsLibraryModal,
  AuthModal,
  DownloadAppsModal,
  HelpModal,
  PluginsModal,
  ProjectsModal,
  SettingsModal,
} from './components/Modals';
import { SettingsTabId, Sidebar } from './components/Sidebar';
import {
  ArtifactItem,
  Attachment,
  ChatMessage,
  Conversation,
  GroundingSource,
  ModelPresetId,
  PluginConfig,
  Project,
  SubscriptionPlanId,
  TokenUsage,
  UsageStats,
  UserAccount,
  UserPreferences,
  WritingStyleId,
} from './types/chat';
import { collectConversationArtifacts } from './utils/artifacts';
import {
  DEFAULT_USAGE,
  exportConversationToMarkdown,
  fetchSyncedAccount,
  getAccountTokenLimit,
  hasSyncedSessionToken,
  isOwnerAccount,
  loadAccountUsage,
  loadConversations,
  loadCurrentAccount,
  loadPreferences,
  loadProjects,
  loadUsage,
  PLAN_CATALOG,
  pushAccountSync,
  resetUsageStorage,
  saveAccountUsage,
  saveAuthToken,
  saveConversations,
  saveCurrentAccount,
  savePreferences,
  saveProjects,
  saveUsage,
  syncLocalAccountIfUnlinked,
  syncSavedLocalAccountsToCloud,
  updateAccountPlan,
  updateAccountProfileLocal,
} from './utils/storage';
import { extractZipAttachment } from './utils/zip';

const STARTER_PROMPTS: Array<{
  title: string;
  subtitle: string;
  prompt: string;
}> = [
  {
    title: 'Interactive Solar System',
    subtitle: 'Build an animated HTML orbital simulation',
    prompt:
      'Create an interactive HTML & CSS solar system explorer artifact with smooth planetary orbits, speed controls, and clickable planet info cards.',
  },
  {
    title: 'React Expense Planner',
    subtitle: 'Create a live interactive React component',
    prompt:
      'Build a clean React monthly budget & expense tracker artifact where I can add expenses by category and see live totals and remaining budget.',
  },
  {
    title: 'Geometric Brand Emblem',
    subtitle: 'Design a crisp vector SVG illustration',
    prompt:
      'Design a minimalist architectural SVG emblem artifact for an independent bookshop named "Folio & Pine", with warm ink lines and balanced geometry.',
  },
  {
    title: 'System Design Memo',
    subtitle: 'Draft an executive technical architecture brief',
    prompt:
      'Write a concise, well-structured technical architecture memo comparing event-driven queues vs. direct RPC for a multi-region notification service.',
  },
];

async function readFileAsAttachment(file: File): Promise<Attachment> {
  const lower = file.name.toLowerCase();
  if (
    lower.endsWith('.zip') ||
    file.type === 'application/zip' ||
    file.type === 'application/x-zip-compressed'
  ) {
    return extractZipAttachment(file);
  }

  return new Promise((resolve, reject) => {
    const id = `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const isSvg = file.type === 'image/svg+xml' || lower.endsWith('.svg');
    const isImage = !isSvg && file.type.startsWith('image/');
    const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read file'));

    if (isImage || isPdf) {
      reader.onload = () => {
        const result = String(reader.result || '');
        const commaIdx = result.indexOf(',');
        const base64 = commaIdx >= 0 ? result.slice(commaIdx + 1) : result;
        resolve({
          id,
          name: file.name,
          mimeType: file.type || (isPdf ? 'application/pdf' : 'image/png'),
          kind: isImage ? 'image' : 'pdf',
          data: base64,
          previewUrl: isImage ? result : undefined,
          size: file.size,
        });
      };
      reader.readAsDataURL(file);
    } else {
      reader.onload = () => {
        resolve({
          id,
          name: file.name,
          mimeType: file.type || 'text/plain',
          kind: 'text',
          data: String(reader.result || ''),
          size: file.size,
        });
      };
      reader.readAsText(file);
    }
  });
}

export default function App() {
  const [preferences, setPreferences] = useState<UserPreferences>(() => loadPreferences());
  const [conversations, setConversations] = useState<Conversation[]>(() => loadConversations());
  const [projects, setProjects] = useState<Project[]>(() => loadProjects());
  const [account, setAccount] = useState<UserAccount | null>(() => loadCurrentAccount());
  const [usage, setUsage] = useState<UsageStats>(() => {
    const curAcc = loadCurrentAccount();
    const sessionUsage = loadUsage();
    if (!curAcc) return sessionUsage;
    const accUsage = loadAccountUsage(curAcc.email);
    return accUsage.totalTokens > sessionUsage.totalTokens ? accUsage : sessionUsage;
  });

  const [activeConversationId, setActiveConversationId] = useState<string | null>(() => {
    const saved = loadConversations();
    if (saved.length === 0) return null;
    return [...saved].sort((a, b) => b.updatedAt - a.updatedAt)[0]?.id ?? null;
  });
  const [draftProjectId, setDraftProjectId] = useState<string | null>(null);

  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [preset, setPreset] = useState<ModelPresetId>(preferences.defaultPreset);
  const [style, setStyle] = useState<WritingStyleId>(preferences.defaultStyle);
  const [extendedThinking, setExtendedThinking] = useState(preferences.plugins.extendedThinking);
  const [webSearch, setWebSearch] = useState(preferences.plugins.webSearch);

  const [sidebarOpenDesktop, setSidebarOpenDesktop] = useState(true);
  const [sidebarOpenMobile, setSidebarOpenMobile] = useState(false);

  const [projectsModalOpen, setProjectsModalOpen] = useState(false);
  const [settingsModalTab, setSettingsModalTab] = useState<SettingsTabId | null>(null);
  // Show the homepage when logged out; open AuthModal on user action or reset link
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup' | null>(null);
  const [viewingHome, setViewingHome] = useState(false);
  const [viewingReviews, setViewingReviews] = useState(() => {
    try {
      return window.location.pathname === '/reviews';
    } catch {
      return false;
    }
  });
  const [autoOpenReviewComposer, setAutoOpenReviewComposer] = useState(false);
  const [urlResetToken, setUrlResetToken] = useState<string | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('reset_token')?.trim() || null;
    } catch {
      return null;
    }
  });
  const [artifactsLibraryOpen, setArtifactsLibraryOpen] = useState(false);
  const [pluginsModalOpen, setPluginsModalOpen] = useState(false);
  const [helpModalOpen, setHelpModalOpen] = useState(false);
  const [downloadsModalOpen, setDownloadsModalOpen] = useState(false);

  const [streamingConvId, setStreamingConvId] = useState<string | null>(null);
  const [activeArtifactRef, setActiveArtifactRef] = useState<{
    messageId: string;
    id: string;
  } | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const autoOpenedMessageRef = useRef<Set<string>>(new Set());
  const pendingPromptRef = useRef<string | null>(null);
  const pendingReviewAuthRef = useRef(false);
  const lastProfileEditRef = useRef<number>(0);
  const profileSyncTimerRef = useRef<number | null>(null);

  const scheduleProfileSync = useCallback(
    (patch: { name?: string; callMeName?: string }) => {
      lastProfileEditRef.current = Date.now();
      if (profileSyncTimerRef.current !== null) {
        window.clearTimeout(profileSyncTimerRef.current);
      }
      profileSyncTimerRef.current = window.setTimeout(() => {
        profileSyncTimerRef.current = null;
        void pushAccountSync(patch);
      }, 400);
    },
    []
  );

  // Sync dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [preferences.theme]);

  // Strip reset_token from address bar once captured so it isn't leaked in history
  useEffect(() => {
    if (!urlResetToken) return;
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('reset_token')) {
        url.searchParams.delete('reset_token');
        const cleaned = url.pathname + (url.searchParams.toString() ? `?${url.searchParams.toString()}` : '') + url.hash;
        window.history.replaceState({}, '', cleaned);
      }
    } catch {
      // Ignore
    }
  }, [urlResetToken]);

  // Keep /reviews view synced with browser Back / Forward navigation
  useEffect(() => {
    const handlePopState = () => {
      try {
        setViewingReviews(window.location.pathname === '/reviews');
      } catch {
        // Ignore
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Live cross-device / website <-> desktop app sync for name, plan, and tokens
  const localClaimCheckedEmailRef = useRef<string | null>(null);
  const localBatchSyncedRef = useRef(false);
  useEffect(() => {
    if (!account) {
      localClaimCheckedEmailRef.current = null;
      return;
    }
    let cancelled = false;

    const pullSync = async () => {
      if (cancelled || Date.now() - lastProfileEditRef.current < 2500) return;
      let synced = await fetchSyncedAccount();
      if (
        !synced &&
        !isOwnerAccount(account) &&
        !hasSyncedSessionToken() &&
        localClaimCheckedEmailRef.current !== account.email
      ) {
        localClaimCheckedEmailRef.current = account.email;
        synced = await syncLocalAccountIfUnlinked(account, loadUsage(), loadPreferences().callMeName);
      }
      if (!localBatchSyncedRef.current) {
        localBatchSyncedRef.current = true;
        void syncSavedLocalAccountsToCloud({ excludeEmail: account.email });
      }
      if (cancelled || !synced || Date.now() - lastProfileEditRef.current < 2500) return;

      setAccount((prev) => {
        if (!prev || prev.email !== synced.account.email) return prev;
        if (
          prev.name === synced.account.name &&
          prev.plan === synced.account.plan &&
          prev.billingCycle === synced.account.billingCycle &&
          prev.role === synced.account.role &&
          (prev.avatarUrl || '') === (synced.account.avatarUrl || '') &&
          (prev.customTokenLimit ?? null) === (synced.account.customTokenLimit ?? null)
        ) {
          return prev;
        }
        return synced.account;
      });

      setPreferences((prev) => {
        const nextUserName = synced.account.name || prev.userName;
        const nextCallMe = synced.callMeName !== undefined ? synced.callMeName : prev.callMeName;
        if (prev.userName === nextUserName && prev.callMeName === nextCallMe) {
          return prev;
        }
        return {
          ...prev,
          userName: nextUserName,
          callMeName: nextCallMe,
        };
      });

      setUsage((prev) => {
        if (
          prev.totalTokens === synced.usage.totalTokens &&
          prev.totalInputTokens === synced.usage.totalInputTokens &&
          prev.totalOutputTokens === synced.usage.totalOutputTokens &&
          prev.messagesCount === synced.usage.messagesCount
        ) {
          return prev;
        }
        return synced.usage;
      });
    };

    void pullSync();
    const onFocus = () => void pullSync();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void pullSync();
      }
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void pullSync();
      }
    }, 8000);

    return () => {
      cancelled = true;
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(interval);
    };
  }, [account?.email]);

  // Ctrl+, / Cmd+, shortcut to open Settings
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === ',') {
        e.preventDefault();
        setSettingsModalTab('account');
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  // Persist state to localStorage
  useEffect(() => {
    if (preferences.privacy.saveHistoryLocally) {
      saveConversations(conversations);
    }
  }, [conversations, preferences.privacy.saveHistoryLocally]);

  useEffect(() => {
    saveProjects(projects);
  }, [projects]);

  useEffect(() => {
    savePreferences(preferences);
  }, [preferences]);

  useEffect(() => {
    saveUsage(usage);
    if (account?.email) {
      saveAccountUsage(account.email, usage);
    }
  }, [usage, account?.email]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [conversations, activeConversationId]
  );

  const activeProject = useMemo(() => {
    const pid = activeConversation?.projectId ?? draftProjectId;
    if (!pid) return null;
    return projects.find((p) => p.id === pid) || null;
  }, [activeConversation, draftProjectId, projects]);

  const { artifacts: conversationArtifacts, versionLookup } = useMemo(() => {
    if (!activeConversation) {
      return { artifacts: [], versionLookup: new Map<string, number>() };
    }
    return collectConversationArtifacts(activeConversation.messages);
  }, [activeConversation]);

  const allArtifactsLibrary = useMemo(() => {
    const items: Array<{
      conversationId: string;
      conversationTitle: string;
      artifact: ArtifactItem;
    }> = [];
    for (const conv of conversations) {
      const { artifacts } = collectConversationArtifacts(conv.messages);
      for (const art of artifacts) {
        items.push({
          conversationId: conv.id,
          conversationTitle: conv.title,
          artifact: art,
        });
      }
    }
    return items.sort((a, b) => b.artifact.createdAt - a.artifact.createdAt);
  }, [conversations]);

  const activeArtifact = useMemo(() => {
    if (!activeArtifactRef) return null;
    return (
      conversationArtifacts.find(
        (a) => a.messageId === activeArtifactRef.messageId && a.id === activeArtifactRef.id
      ) || null
    );
  }, [conversationArtifacts, activeArtifactRef]);

  // Auto-scroll during streaming
  useEffect(() => {
    if (streamingConvId && streamingConvId === activeConversationId) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeConversation?.messages, streamingConvId, activeConversationId]);

  const handleAddAttachments = useCallback(async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).slice(0, 6);
    const loaded = await Promise.all(
      files.map(async (f) => {
        try {
          return await readFileAsAttachment(f);
        } catch {
          return null;
        }
      })
    );
    const valid = loaded.filter((a): a is Attachment => a !== null);
    if (valid.length > 0) {
      setAttachments((prev) => [...prev, ...valid].slice(0, 6));
    }
  }, []);

  const handleRemoveAttachment = useCallback((id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const handleNewChat = useCallback(
    (projectId?: string) => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
        setStreamingConvId(null);
      }
      setActiveConversationId(null);
      setActiveArtifactRef(null);
      setDraftProjectId(projectId ?? null);
      setInput('');
      setAttachments([]);
      setPreset(preferences.defaultPreset);
      setStyle(preferences.defaultStyle);
    },
    [preferences.defaultPreset, preferences.defaultStyle]
  );

  const handleSelectConversation = useCallback(
    (id: string) => {
      const target = conversations.find((c) => c.id === id);
      setActiveConversationId(id);
      setDraftProjectId(null);
      setActiveArtifactRef(null);
      if (target) {
        setPreset(target.preset);
        setStyle(target.style);
      }
    },
    [conversations]
  );

  const streamResponse = useCallback(
    async (
      convId: string,
      historyMessages: ChatMessage[],
      assistantMsgId: string,
      usedPreset: ModelPresetId,
      usedStyle: WritingStyleId,
      usedProject: Project | null
    ) => {
      const controller = new AbortController();
      abortControllerRef.current = controller;
      setStreamingConvId(convId);

      const presetObj = MODEL_PRESETS.find((m) => m.id === usedPreset);
      const modelLabel = presetObj?.label ?? 'EasyAI Balanced';

      const payloadMessages = historyMessages.map((m) => ({
        role: m.role,
        content: m.content,
        attachments: m.attachments?.map((a) => {
          if ((a.kind === 'image' || a.kind === 'pdf') && (!a.data || !a.data.trim())) {
            return {
              name: a.name,
              mimeType: 'text/plain',
              kind: 'text' as const,
              data: '[Previously attached media unavailable in history]',
            };
          }
          return {
            name: a.name,
            mimeType: a.mimeType,
            kind: a.kind,
            data: a.data,
          };
        }),
      }));

      const effectiveCustomInstructions = [
        preferences.customInstructions.trim(),
        preferences.workCategory ? `User's field/role: ${preferences.workCategory}.` : '',
        preferences.codeSettings.preferredLanguage
          ? `Preferred programming language when unspecified: ${preferences.codeSettings.preferredLanguage} (${preferences.codeSettings.tabSize}-space indentation).`
          : '',
        preferences.language !== 'English'
          ? `Respond in ${preferences.language} unless the user writes in another language.`
          : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            messages: payloadMessages,
            preset: usedPreset,
            style: usedStyle,
            extendedThinking,
            webSearch,
            userName: preferences.callMeName.trim() || account?.name || preferences.userName,
            customInstructions: effectiveCustomInstructions,
            projectContext: usedProject
              ? {
                  name: usedProject.name,
                  instructions: usedProject.instructions,
                  knowledgeText: usedProject.knowledgeText,
                }
              : undefined,
          }),
        });

        if (!res.ok || !res.body) {
          throw new Error(`Request failed (${res.status})`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let accText = '';
        let accThought = '';
        let accSources: GroundingSource[] = [];
        let streamUsage: TokenUsage | null = null;
        let sawError = false;

        const updateAssistant = (patch: Partial<ChatMessage>) => {
          setConversations((prev) =>
            prev.map((c) => {
              if (c.id !== convId) return c;
              return {
                ...c,
                updatedAt: Date.now(),
                messages: c.messages.map((m) =>
                  m.id === assistantMsgId ? { ...m, ...patch, modelLabel } : m
                ),
              };
            })
          );
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) continue;
            const jsonStr = trimmed.slice(5).trim();
            if (!jsonStr) continue;

            try {
              const event = JSON.parse(jsonStr) as {
                type: 'text' | 'thought' | 'sources' | 'usage' | 'error' | 'done';
                text?: string;
                sources?: GroundingSource[];
                usage?: TokenUsage;
                message?: string;
              };

              if (event.type === 'thought' && event.text) {
                accThought += event.text;
                updateAssistant({ thinking: accThought });
              } else if (event.type === 'text' && event.text) {
                accText += event.text;
                updateAssistant({ content: accText });

                if (
                  preferences.plugins.artifactsEngine &&
                  !autoOpenedMessageRef.current.has(assistantMsgId) &&
                  accText.includes('<easy_artifact')
                ) {
                  const openMatch = /<easy_artifact\b([^>]*)>/i.exec(accText);
                  if (openMatch) {
                    const idMatch = /id\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(openMatch[1] || '');
                    const artId = idMatch?.[1] || idMatch?.[2];
                    if (artId) {
                      autoOpenedMessageRef.current.add(assistantMsgId);
                      setActiveArtifactRef({ messageId: assistantMsgId, id: artId });
                    }
                  }
                }
              } else if (event.type === 'sources' && event.sources) {
                accSources = event.sources;
                updateAssistant({ sources: accSources });
              } else if (event.type === 'usage' && event.usage) {
                streamUsage = event.usage;
                updateAssistant({ usage: streamUsage });
              } else if (event.type === 'error') {
                sawError = true;
                updateAssistant({
                  content: event.message || 'Unable to generate response.',
                  isError: true,
                });
              }
            } catch {
              // Ignore partial JSON chunk
            }
          }
        }

        if (!accText && !accThought && !sawError) {
          sawError = true;
          updateAssistant({
            content: 'No response was received. Please try sending your message again.',
            isError: true,
          });
        }

        if (!sawError && (accText || accThought)) {
          const finalUsage: TokenUsage = streamUsage ?? {
            inputTokens: Math.max(
              1,
              Math.round(historyMessages.reduce((s, m) => s + m.content.length, 0) / 4)
            ),
            outputTokens: Math.max(1, Math.round((accText.length + accThought.length) / 4)),
            totalTokens: 0,
          };
          if (!streamUsage) {
            finalUsage.totalTokens = finalUsage.inputTokens + finalUsage.outputTokens;
            updateAssistant({ usage: finalUsage });
          }

          setUsage((prev) => {
            const nextUsage: UsageStats = {
              ...prev,
              totalInputTokens: prev.totalInputTokens + finalUsage.inputTokens,
              totalOutputTokens: prev.totalOutputTokens + finalUsage.outputTokens,
              totalTokens: prev.totalTokens + finalUsage.totalTokens,
              messagesCount: prev.messagesCount + 1,
            };
            if (account?.email) {
              saveAccountUsage(account.email, nextUsage);
            }
            void pushAccountSync({ usage: nextUsage, usageDelta: finalUsage });
            return nextUsage;
          });
        }
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          // User stopped generation
        } else {
          const message = err instanceof Error ? err.message : 'Connection failed.';
          setConversations((prev) =>
            prev.map((c) => {
              if (c.id !== convId) return c;
              return {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === assistantMsgId
                    ? { ...m, content: m.content || message, isError: !m.content }
                    : m
                ),
              };
            })
          );
        }
      } finally {
        abortControllerRef.current = null;
        setStreamingConvId(null);
      }
    },
    [
      extendedThinking,
      webSearch,
      account?.email,
      account?.name,
      preferences.userName,
      preferences.callMeName,
      preferences.workCategory,
      preferences.customInstructions,
      preferences.language,
      preferences.plugins.artifactsEngine,
      preferences.codeSettings.preferredLanguage,
      preferences.codeSettings.tabSize,
    ]
  );

  const generateAutoTitle = useCallback(
    async (convId: string, firstPrompt: string) => {
      if (!preferences.privacy.autoGenerateTitles) return;
      try {
        const res = await fetch('/api/title', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: firstPrompt }),
        });
        const data = (await res.json()) as { title?: string };
        if (data.title && data.title !== 'New conversation') {
          setConversations((prev) =>
            prev.map((c) => (c.id === convId ? { ...c, title: data.title! } : c))
          );
        }
      } catch {
        // Keep fallback title
      }
    },
    [preferences.privacy.autoGenerateTitles]
  );

  const currentPlanInfo = PLAN_CATALOG[account?.plan ?? 'free'];
  const effectiveTokenLimit = getAccountTokenLimit(account);
  const isUnlimitedStaff = Boolean(
    account &&
      (isOwnerAccount(account) ||
        ((account.role === 'admin' || account.role === 'co_founder') &&
          typeof account.customTokenLimit !== 'number'))
  );
  const isOverTokenLimit = Boolean(
    account && !isUnlimitedStaff && usage.totalTokens >= effectiveTokenLimit
  );
  const limitExceededMessage = isOverTokenLimit
    ? `You've used ${usage.totalTokens.toLocaleString()} / ${effectiveTokenLimit.toLocaleString()} tokens on ${currentPlanInfo.name}. Upgrade your plan to continue.`
    : null;

  const handleSend = useCallback(
    async (overridePrompt?: string) => {
      if (isOverTokenLimit) {
        setSettingsModalTab('billing');
        return;
      }
      const text = (overridePrompt ?? input).trim();
      if (!text && attachments.length === 0) return;
      if (streamingConvId) return;

      const now = Date.now();
      const userMsg: ChatMessage = {
        id: `msg_${now}_u`,
        role: 'user',
        content: text,
        attachments: attachments.length > 0 ? [...attachments] : undefined,
        createdAt: now,
      };
      const assistantMsg: ChatMessage = {
        id: `msg_${now}_a`,
        role: 'assistant',
        content: '',
        createdAt: now + 1,
      };

      if (!overridePrompt) {
        setInput('');
      }
      setAttachments([]);

      if (!activeConversation) {
        const newConvId = `conv_${now}`;
        const fallbackTitle =
          text.slice(0, 44) + (text.length > 44 ? '…' : '') || 'New conversation';

        const newConv: Conversation = {
          id: newConvId,
          title: fallbackTitle,
          messages: [userMsg, assistantMsg],
          projectId: draftProjectId ?? undefined,
          preset,
          style,
          createdAt: now,
          updatedAt: now,
        };

        setConversations((prev) => [newConv, ...prev]);
        setActiveConversationId(newConvId);
        setDraftProjectId(null);

        generateAutoTitle(newConvId, text || attachments[0]?.name || 'New chat');
        await streamResponse(newConvId, [userMsg], assistantMsg.id, preset, style, activeProject);
      } else {
        const updatedHistory = [...activeConversation.messages, userMsg];
        setConversations((prev) =>
          prev.map((c) =>
            c.id === activeConversation.id
              ? {
                  ...c,
                  preset,
                  style,
                  updatedAt: now,
                  messages: [...updatedHistory, assistantMsg],
                }
              : c
          )
        );
        await streamResponse(
          activeConversation.id,
          updatedHistory,
          assistantMsg.id,
          preset,
          style,
          activeProject
        );
      }
    },
    [
      isOverTokenLimit,
      input,
      attachments,
      streamingConvId,
      activeConversation,
      draftProjectId,
      preset,
      style,
      activeProject,
      generateAutoTitle,
      streamResponse,
    ]
  );

  const handleStop = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  const handleRegenerate = useCallback(async () => {
    if (isOverTokenLimit) {
      setSettingsModalTab('billing');
      return;
    }
    if (!activeConversation || streamingConvId) return;
    const msgs = activeConversation.messages;
    if (msgs.length === 0) return;

    const lastUserIdx = [...msgs].reverse().findIndex((m) => m.role === 'user');
    if (lastUserIdx === -1) return;
    const cutIdx = msgs.length - 1 - lastUserIdx;
    const historyUpToUser = msgs.slice(0, cutIdx + 1);

    const newAssistantId = `msg_${Date.now()}_a`;
    const newAssistant: ChatMessage = {
      id: newAssistantId,
      role: 'assistant',
      content: '',
      createdAt: Date.now(),
    };

    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversation.id
          ? { ...c, updatedAt: Date.now(), messages: [...historyUpToUser, newAssistant] }
          : c
      )
    );

    await streamResponse(
      activeConversation.id,
      historyUpToUser,
      newAssistantId,
      preset,
      style,
      activeProject
    );
  }, [isOverTokenLimit, activeConversation, streamingConvId, preset, style, activeProject, streamResponse]);

  const handleEditUserMessage = useCallback(
    async (messageId: string, newContent: string) => {
      if (isOverTokenLimit) {
        setSettingsModalTab('billing');
        return;
      }
      if (!activeConversation || streamingConvId) return;
      const idx = activeConversation.messages.findIndex((m) => m.id === messageId);
      if (idx === -1) return;

      const editedUser: ChatMessage = {
        ...activeConversation.messages[idx],
        content: newContent,
      };
      const historyUpToEdited = [...activeConversation.messages.slice(0, idx), editedUser];
      const newAssistantId = `msg_${Date.now()}_a`;
      const newAssistant: ChatMessage = {
        id: newAssistantId,
        role: 'assistant',
        content: '',
        createdAt: Date.now(),
      };

      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConversation.id
            ? { ...c, updatedAt: Date.now(), messages: [...historyUpToEdited, newAssistant] }
            : c
        )
      );

      await streamResponse(
        activeConversation.id,
        historyUpToEdited,
        newAssistantId,
        preset,
        style,
        activeProject
      );
    },
    [isOverTokenLimit, activeConversation, streamingConvId, preset, style, activeProject, streamResponse]
  );

  const handleDeleteConversation = useCallback(
    (id: string) => {
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConversationId === id) {
        setActiveConversationId(null);
        setActiveArtifactRef(null);
      }
    },
    [activeConversationId]
  );

  const handleRenameConversation = useCallback((id: string, title: string) => {
    setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, title } : c)));
  }, []);

  const handleToggleStar = useCallback((id: string) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, starred: !c.starred } : c))
    );
  }, []);

  const handleExportMarkdown = useCallback(() => {
    if (!activeConversation) return;
    const md = exportConversationToMarkdown(activeConversation);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeConversation.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'chat'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }, [activeConversation]);

  const handleSelectArtifact = useCallback((artifact: ArtifactItem) => {
    setActiveArtifactRef({ messageId: artifact.messageId, id: artifact.id });
  }, []);

  const handleTogglePlugin = useCallback((key: keyof PluginConfig) => {
    setPreferences((prev) => {
      const nextVal = !prev.plugins[key];
      if (key === 'webSearch') setWebSearch(nextVal);
      if (key === 'extendedThinking') setExtendedThinking(nextVal);
      return {
        ...prev,
        plugins: {
          ...prev.plugins,
          [key]: nextVal,
        },
      };
    });
  }, []);

  const handleSelectPlan = useCallback(
    (plan: SubscriptionPlanId, billingCycle: 'monthly' | 'annual') => {
      if (!account) return;
      const updated = updateAccountPlan(account, plan, billingCycle);
      setAccount(updated);
      void pushAccountSync({ plan, billingCycle });
    },
    [account]
  );

  const handleLogout = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      setStreamingConvId(null);
    }
    if (account?.email) {
      saveAccountUsage(account.email, usage);
    }
    saveAuthToken(null);
    saveCurrentAccount(null);
    setAccount(null);
    const clearedSessionUsage = { ...DEFAULT_USAGE, periodStart: Date.now() };
    saveUsage(clearedSessionUsage);
    setUsage(clearedSessionUsage);
    setSettingsModalTab(null);
    setProjectsModalOpen(false);
    setArtifactsLibraryOpen(false);
    setPluginsModalOpen(false);
    setHelpModalOpen(false);
    setDownloadsModalOpen(false);
    setAuthModalMode(null);
    setViewingHome(false);
  }, [account?.email, usage]);

  const handleUpdatePreferences = useCallback(
    (updater: (prev: UserPreferences) => UserPreferences) => {
      setPreferences((prev) => {
        const next = updater(prev);
        setWebSearch(next.plugins.webSearch);
        setExtendedThinking(next.plugins.extendedThinking);
        if (account && next.callMeName !== prev.callMeName) {
          updateAccountProfileLocal(account, { callMeName: next.callMeName });
          scheduleProfileSync({ callMeName: next.callMeName });
        }
        return next;
      });
    },
    [account, scheduleProfileSync]
  );

  const isEmptyHome = !activeConversation || activeConversation.messages.length === 0;
  const activeArtifactKey = activeArtifact
    ? `${activeArtifact.messageId}:${activeArtifact.id}`
    : null;

  const lastAssistantId = useMemo(() => {
    if (!activeConversation) return null;
    for (let i = activeConversation.messages.length - 1; i >= 0; i--) {
      if (activeConversation.messages[i].role === 'assistant') {
        return activeConversation.messages[i].id;
      }
    }
    return null;
  }, [activeConversation]);

  useEffect(() => {
    if (!account) return;
    const queued = pendingPromptRef.current;
    if (!queued) return;
    pendingPromptRef.current = null;
    if (isOverTokenLimit) {
      setInput(queued);
      return;
    }
    void handleSend(queued);
  }, [account, handleSend, isOverTokenLimit]);

  const greetingName = preferences.personalizedGreetings
    ? preferences.callMeName.trim() || account?.name || preferences.userName
    : undefined;

  if (!account || viewingHome || viewingReviews) {
    const landingLangMap: Record<UserPreferences['language'], 'en' | 'nl' | 'de' | 'fr' | 'es'> = {
      English: 'en',
      Nederlands: 'nl',
      Deutsch: 'de',
      'Français': 'fr',
      'Español': 'es',
    };
    const prefLangMap: Record<'en' | 'nl' | 'de' | 'fr' | 'es', UserPreferences['language']> = {
      en: 'English',
      nl: 'Nederlands',
      de: 'Deutsch',
      fr: 'Français',
      es: 'Español',
    };
    const landingLang = landingLangMap[preferences.language] ?? 'en';

    const resetReviewsPath = () => {
      try {
        if (window.location.pathname === '/reviews') {
          window.history.pushState({}, '', '/');
        }
      } catch {
        // Ignore
      }
    };

    const handleOpenReviews = () => {
      try {
        if (window.location.pathname !== '/reviews') {
          window.history.pushState({}, '', '/reviews');
        }
      } catch {
        // Ignore
      }
      setViewingReviews(true);
      window.scrollTo({ top: 0, behavior: 'auto' });
    };

    const handleBackHome = (sectionId?: 'features' | 'pricing' | 'download' | 'faq') => {
      pendingReviewAuthRef.current = false;
      setAutoOpenReviewComposer(false);
      resetReviewsPath();
      setViewingReviews(false);
      if (account) {
        setViewingHome(true);
      }
      if (sectionId) {
        window.setTimeout(() => {
          document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
        }, 80);
      } else {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    };

    const handleOpenWorkspace = () => {
      pendingReviewAuthRef.current = false;
      setAutoOpenReviewComposer(false);
      resetReviewsPath();
      setViewingReviews(false);
      setViewingHome(false);
    };

    return (
      <>
        {viewingReviews ? (
          <ReviewsPage
            initialLanguage={landingLang}
            isSignedIn={Boolean(account)}
            authorName={account?.name ?? ''}
            authorEmail={account?.email ?? ''}
            autoOpenComposer={autoOpenReviewComposer}
            onComposerOpened={() => setAutoOpenReviewComposer(false)}
            onLanguageChange={(nextLang) =>
              setPreferences((p) => ({
                ...p,
                language: prefLangMap[nextLang],
              }))
            }
            onBackHome={handleBackHome}
            onOpenAuth={(mode, forReview) => {
              pendingReviewAuthRef.current = Boolean(forReview);
              setAuthModalMode(mode);
            }}
            onOpenWorkspace={handleOpenWorkspace}
          />
        ) : (
          <LandingPage
            initialLanguage={landingLang}
            isSignedIn={Boolean(account)}
            onLanguageChange={(nextLang) =>
              setPreferences((p) => ({
                ...p,
                language: prefLangMap[nextLang],
              }))
            }
            onOpenAuth={(mode) => {
              pendingReviewAuthRef.current = false;
              setAuthModalMode(mode);
            }}
            onOpenWorkspace={handleOpenWorkspace}
            onOpenReviews={handleOpenReviews}
            onSubmitPrompt={(text) => {
              if (account) {
                handleOpenWorkspace();
                if (!isOverTokenLimit) {
                  void handleSend(text);
                }
                return;
              }
              pendingPromptRef.current = text;
              pendingReviewAuthRef.current = false;
              setAuthModalMode('signup');
            }}
            onOpenDownloads={() => setDownloadsModalOpen(true)}
          />
        )}

        <AnimatePresence>
          {(authModalMode || Boolean(urlResetToken)) && (
            <AuthModal
              key="landing-auth-modal"
              initialMode={authModalMode ?? 'login'}
              initialLanguage={landingLang}
              onLanguageChange={(nextLang) =>
                setPreferences((p) => ({
                  ...p,
                  language: prefLangMap[nextLang],
                }))
              }
              initialResetToken={urlResetToken}
              onClose={() => {
                pendingReviewAuthRef.current = false;
                setAuthModalMode(null);
                if (urlResetToken) {
                  setUrlResetToken(null);
                }
              }}
              onClearResetToken={() => setUrlResetToken(null)}
              onSuccess={({ account: acc, usage: restoredUsage, callMeName }) => {
                const returnToReviewComposer = pendingReviewAuthRef.current;
                pendingReviewAuthRef.current = false;
                setAccount(acc);
                setUsage(restoredUsage);
                setAuthModalMode(null);
                setUrlResetToken(null);
                setPreferences((p) => ({
                  ...p,
                  userName: acc.name || p.userName,
                  callMeName: callMeName || p.callMeName,
                }));
                if (returnToReviewComposer) {
                  setViewingReviews(true);
                  setViewingHome(false);
                  setAutoOpenReviewComposer(true);
                } else {
                  resetReviewsPath();
                  setViewingReviews(false);
                  setViewingHome(false);
                  setAutoOpenReviewComposer(false);
                }
              }}
            />
          )}
        </AnimatePresence>

        {downloadsModalOpen && (
          <DownloadAppsModal
            isAdmin={false}
            onClose={() => setDownloadsModalOpen(false)}
          />
        )}
      </>
    );
  }

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[#FAF9F5] dark:bg-[#111317] text-[#1A1917] dark:text-[#F4F3EF]">
      {/* Desktop Sidebar */}
      <div className="hidden md:flex h-full">
        <Sidebar
          conversations={conversations}
          projects={projects}
          activeConversationId={activeConversationId}
          account={account}
          usage={usage}
          preferences={preferences}
          isOpen={sidebarOpenDesktop}
          onCloseMobile={() => {}}
          onToggleCollapse={() => setSidebarOpenDesktop(false)}
          onGoHome={() => setViewingHome(true)}
          onNewChat={handleNewChat}
          onSelectConversation={handleSelectConversation}
          onDeleteConversation={handleDeleteConversation}
          onRenameConversation={handleRenameConversation}
          onToggleStar={handleToggleStar}
          onOpenProjects={() => setProjectsModalOpen(true)}
          onOpenArtifactsLibrary={() => setArtifactsLibraryOpen(true)}
          onOpenPlugins={() => setPluginsModalOpen(true)}
          onOpenSettings={(tab) => setSettingsModalTab(tab ?? 'account')}
          onOpenAuth={(mode) => setAuthModalMode(mode)}
          onLogout={handleLogout}
          onOpenHelp={() => setHelpModalOpen(true)}
          onOpenDownloads={() => setDownloadsModalOpen(true)}
          onChangeLanguage={(lang) => setPreferences((p) => ({ ...p, language: lang }))}
          onToggleTheme={() =>
            setPreferences((p) => ({ ...p, theme: p.theme === 'dark' ? 'light' : 'dark' }))
          }
        />
      </div>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpenMobile && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setSidebarOpenMobile(false)}
          />
          <div className="relative z-50 h-full">
            <Sidebar
              conversations={conversations}
              projects={projects}
              activeConversationId={activeConversationId}
              account={account}
              usage={usage}
              preferences={preferences}
              isOpen={true}
              onCloseMobile={() => setSidebarOpenMobile(false)}
              onToggleCollapse={() => setSidebarOpenMobile(false)}
              onGoHome={() => setViewingHome(true)}
              onNewChat={handleNewChat}
              onSelectConversation={handleSelectConversation}
              onDeleteConversation={handleDeleteConversation}
              onRenameConversation={handleRenameConversation}
              onToggleStar={handleToggleStar}
              onOpenProjects={() => setProjectsModalOpen(true)}
              onOpenArtifactsLibrary={() => setArtifactsLibraryOpen(true)}
              onOpenPlugins={() => setPluginsModalOpen(true)}
              onOpenSettings={(tab) => setSettingsModalTab(tab ?? 'account')}
              onOpenAuth={(mode) => setAuthModalMode(mode)}
              onLogout={handleLogout}
              onOpenHelp={() => setHelpModalOpen(true)}
              onOpenDownloads={() => setDownloadsModalOpen(true)}
              onChangeLanguage={(lang) => setPreferences((p) => ({ ...p, language: lang }))}
              onToggleTheme={() =>
                setPreferences((p) => ({ ...p, theme: p.theme === 'dark' ? 'light' : 'dark' }))
              }
            />
          </div>
        </div>
      )}

      {/* Main Content + Optional Split Artifacts Pane */}
      <div className="flex-1 min-w-0 h-full flex">
        {/* Chat Column */}
        <main
          className={`flex flex-col h-full min-w-0 transition-all ${
            activeArtifact ? 'w-full lg:w-[50%]' : 'w-full'
          }`}
        >
          {/* Top Workspace Header */}
          <header className="h-13 shrink-0 flex items-center justify-between gap-4 px-4 border-b border-[#1A1917]/6 dark:border-[#FFFFFF]/8">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpenMobile(true)}
                aria-label="Open navigation"
                className="md:hidden p-2 rounded-lg text-[#6E6A63] dark:text-[#8B8F9A] hover:bg-[#1A1917]/6 dark:hover:bg-[#FFFFFF]/8 cursor-pointer"
              >
                <Menu className="w-4 h-4" />
              </button>

              {!sidebarOpenDesktop && (
                <button
                  type="button"
                  onClick={() => setSidebarOpenDesktop(true)}
                  title="Expand sidebar"
                  aria-label="Expand sidebar"
                  className="hidden md:inline-flex p-2 rounded-lg text-[#6E6A63] dark:text-[#8B8F9A] hover:text-[#1A1917] dark:hover:text-[#F4F3EF] hover:bg-[#1A1917]/6 dark:hover:bg-[#FFFFFF]/8 cursor-pointer"
                >
                  <PanelLeftOpen className="w-4 h-4" />
                </button>
              )}

              <div className="flex items-center gap-2 min-w-0">
                {activeProject && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] dark:text-[#38BDF8] whitespace-nowrap shrink-0">
                    <FolderKanban className="w-3.5 h-3.5" />
                    <span>{activeProject.name}</span>
                    <span className="text-[#8E887E]" aria-hidden="true">
                      /
                    </span>
                  </span>
                )}
                <h1 className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF] truncate">
                  {activeConversation ? activeConversation.title : 'EasyAI'}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {activeConversation && activeConversation.messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportMarkdown}
                  title="Export conversation as Markdown"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#6E6A63] dark:text-[#8B8F9A] hover:text-[#1A1917] dark:hover:text-[#F4F3EF] hover:bg-[#1A1917]/6 dark:hover:bg-[#FFFFFF]/8 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Export</span>
                </button>
              )}

              {conversationArtifacts.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (activeArtifact) {
                      setActiveArtifactRef(null);
                    } else {
                      const latest = conversationArtifacts[conversationArtifacts.length - 1];
                      setActiveArtifactRef({ messageId: latest.messageId, id: latest.id });
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeArtifact
                      ? 'bg-[#2563EB] text-white'
                      : 'border border-[#1A1917]/12 dark:border-[#FFFFFF]/12 text-[#1A1917] dark:text-[#F4F3EF] hover:bg-[#1A1917]/5 dark:hover:bg-[#FFFFFF]/8'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>
                    Artifacts · <span className="tabular-nums">{conversationArtifacts.length}</span>
                  </span>
                </button>
              )}
            </div>
          </header>

          {/* Body: Home Empty State OR Active Message Thread */}
          {isEmptyHome ? (
            <div className="flex-1 overflow-y-auto flex flex-col items-center justify-center px-4 py-10">
              <div className="w-full max-w-2xl space-y-7">
                {/* Editorial Greeting with User's EasyAI Logo */}
                <div className="flex flex-col items-center text-center space-y-3.5">
                  <EasyMark size={48} className="shadow-md" />
                  <h2
                    className="font-editorial text-3xl sm:text-4xl font-normal tracking-tight text-[#1A1917] dark:text-[#F4F3EF]"
                    style={{ textWrap: 'balance' }}
                  >
                    {getTimeGreeting(greetingName)}
                  </h2>
                  {activeProject && (
                    <div className="inline-flex items-center gap-2 text-xs text-[#6E6A63] dark:text-[#8B8F9A]">
                      <span>Using project context: {activeProject.name}</span>
                      <button
                        type="button"
                        onClick={() => setDraftProjectId(null)}
                        aria-label="Clear project context"
                        className="inline-flex items-center gap-0.5 text-[#2563EB] dark:text-[#38BDF8] hover:underline cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                        <span>Clear</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Centered Composer */}
                <Composer
                  input={input}
                  onInputChange={setInput}
                  attachments={attachments}
                  onAddAttachments={handleAddAttachments}
                  onRemoveAttachment={handleRemoveAttachment}
                  preset={preset}
                  onPresetChange={setPreset}
                  style={style}
                  onStyleChange={setStyle}
                  extendedThinking={extendedThinking}
                  onExtendedThinkingChange={setExtendedThinking}
                  webSearch={webSearch}
                  onWebSearchChange={setWebSearch}
                  isStreaming={Boolean(streamingConvId)}
                  limitExceededMessage={limitExceededMessage}
                  onOpenBilling={() => setSettingsModalTab('billing')}
                  onSubmit={() => handleSend()}
                  onStop={handleStop}
                />

                {/* Starter Suggestions */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {STARTER_PROMPTS.map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      disabled={isOverTokenLimit}
                      onClick={() => handleSend(item.prompt)}
                      className="p-3.5 rounded-xl border border-[#1A1917]/10 dark:border-[#FFFFFF]/10 bg-[#FFFFFF]/70 dark:bg-[#111317] hover:bg-[#FFFFFF] dark:hover:bg-[#181B21] hover:border-[#1A1917]/20 dark:hover:border-[#FFFFFF]/20 text-left transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <p className="text-sm font-medium text-[#1A1917] dark:text-[#F4F3EF]">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs text-[#6E6A63] dark:text-[#8B8F9A]">
                        {item.subtitle}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Message Feed */}
              <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
                <div className="max-w-3xl mx-auto space-y-7">
                  {activeConversation.messages.map((msg) => (
                    <MessageItem
                      key={msg.id}
                      message={msg}
                      versionLookup={versionLookup}
                      activeArtifactKey={activeArtifactKey}
                      isStreaming={
                        streamingConvId === activeConversation.id && msg.id === lastAssistantId
                      }
                      isLastAssistant={msg.id === lastAssistantId}
                      isLimitReached={isOverTokenLimit}
                      onSelectArtifact={handleSelectArtifact}
                      onRegenerate={handleRegenerate}
                      onEditUserMessage={isOverTokenLimit ? undefined : handleEditUserMessage}
                    />
                  ))}
                  <div ref={messagesEndRef} />
                </div>
              </div>

              {/* Bottom Composer */}
              <div className="shrink-0 px-4 sm:px-6 pb-4 pt-2 bg-gradient-to-t from-[#FAF9F5] via-[#FAF9F5] to-transparent dark:from-[#111317] dark:via-[#111317]">
                <div className="max-w-3xl mx-auto">
                  <Composer
                    input={input}
                    onInputChange={setInput}
                    attachments={attachments}
                    onAddAttachments={handleAddAttachments}
                    onRemoveAttachment={handleRemoveAttachment}
                    preset={preset}
                    onPresetChange={setPreset}
                    style={style}
                    onStyleChange={setStyle}
                    extendedThinking={extendedThinking}
                    onExtendedThinkingChange={setExtendedThinking}
                    webSearch={webSearch}
                    onWebSearchChange={setWebSearch}
                    isStreaming={streamingConvId === activeConversation.id}
                    limitExceededMessage={limitExceededMessage}
                    onOpenBilling={() => setSettingsModalTab('billing')}
                    onSubmit={() => handleSend()}
                    onStop={handleStop}
                    placeholder="Reply to EasyAI…"
                  />
                  <p className="mt-2 text-center text-[11px] text-[#8E887E] dark:text-[#6B707B]">
                    EasyAI can make mistakes. Verify important information.
                  </p>
                </div>
              </div>
            </>
          )}
        </main>

        {/* Desktop Split Artifacts Panel */}
        {activeArtifact && (
          <div className="hidden lg:block lg:w-[50%] h-full p-2.5 pl-0">
            <ArtifactPanel
              artifacts={conversationArtifacts}
              activeArtifact={activeArtifact}
              onSelectArtifact={handleSelectArtifact}
              onClose={() => setActiveArtifactRef(null)}
            />
          </div>
        )}

        {/* Mobile / Tablet Overlay Artifacts Panel */}
        {activeArtifact && (
          <div className="fixed inset-0 z-50 lg:hidden bg-black/45 p-2 sm:p-4">
            <ArtifactPanel
              artifacts={conversationArtifacts}
              activeArtifact={activeArtifact}
              onSelectArtifact={handleSelectArtifact}
              onClose={() => setActiveArtifactRef(null)}
            />
          </div>
        )}
      </div>

      {/* Modals */}
      {projectsModalOpen && (
        <ProjectsModal
          projects={projects}
          onClose={() => setProjectsModalOpen(false)}
          onSaveProject={(proj) => {
            setProjects((prev) => {
              const exists = prev.some((p) => p.id === proj.id);
              return exists ? prev.map((p) => (p.id === proj.id ? proj : p)) : [proj, ...prev];
            });
          }}
          onDeleteProject={(id) => {
            setProjects((prev) => prev.filter((p) => p.id !== id));
            if (draftProjectId === id) setDraftProjectId(null);
          }}
          onStartChatInProject={(projectId) => handleNewChat(projectId)}
        />
      )}

      {settingsModalTab && (
        <SettingsModal
          initialTab={settingsModalTab}
          preferences={preferences}
          account={account}
          usage={usage}
          conversations={conversations}
          onUpdatePreferences={handleUpdatePreferences}
          onUpdateAccountName={(name) => {
            if (!account) return;
            const nextAcc = updateAccountProfileLocal(account, { name });
            setAccount(nextAcc);
            scheduleProfileSync({ name });
          }}
          onUpdateAccountAvatar={(avatarUrl) => {
            if (!account) return;
            lastProfileEditRef.current = Date.now();
            const nextAcc = updateAccountProfileLocal(account, { avatarUrl });
            setAccount(nextAcc);
            void pushAccountSync({ avatarUrl });
          }}
          onSelectPlan={handleSelectPlan}
          onAdminSelfUpdated={({ account: updatedAcc, usage: updatedUsage }) => {
            setAccount(updatedAcc);
            setUsage(updatedUsage);
          }}
          onResetUsage={() => {
            const fresh = resetUsageStorage(account?.email);
            setUsage(fresh);
            void pushAccountSync({ usage: fresh, resetUsage: true });
          }}
          onClearAllChats={() => {
            setConversations([]);
            setActiveConversationId(null);
            setActiveArtifactRef(null);
            saveConversations([]);
          }}
          onLogout={handleLogout}
          onOpenAuth={(mode) => setAuthModalMode(mode)}
          onClose={() => {
            if (account && profileSyncTimerRef.current !== null) {
              window.clearTimeout(profileSyncTimerRef.current);
              profileSyncTimerRef.current = null;
              void pushAccountSync({
                name: account.name,
                callMeName: preferences.callMeName,
              });
            }
            setSettingsModalTab(null);
          }}
        />
      )}

      <AnimatePresence>
        {(authModalMode || Boolean(urlResetToken)) && (
          <AuthModal
            key="app-auth-modal"
            initialMode={authModalMode ?? 'login'}
            initialLanguage={
              preferences.language === 'Nederlands'
                ? 'nl'
                : preferences.language === 'Deutsch'
                  ? 'de'
                  : preferences.language === 'Français'
                    ? 'fr'
                    : preferences.language === 'Español'
                      ? 'es'
                      : 'en'
            }
            onLanguageChange={(nextLang) =>
              setPreferences((p) => ({
                ...p,
                language:
                  nextLang === 'nl'
                    ? 'Nederlands'
                    : nextLang === 'de'
                      ? 'Deutsch'
                      : nextLang === 'fr'
                        ? 'Français'
                        : nextLang === 'es'
                          ? 'Español'
                          : 'English',
              }))
            }
            initialResetToken={urlResetToken}
            onClose={() => {
              setAuthModalMode(null);
              if (urlResetToken) {
                setUrlResetToken(null);
              }
            }}
            onClearResetToken={() => setUrlResetToken(null)}
            onSuccess={({ account: acc, usage: restoredUsage, callMeName }) => {
              setAccount(acc);
              setUsage(restoredUsage);
              setAuthModalMode(null);
              setUrlResetToken(null);
              setPreferences((p) => ({
                ...p,
                userName: acc.name || p.userName,
                callMeName: callMeName || p.callMeName,
              }));
            }}
          />
        )}
      </AnimatePresence>

      {artifactsLibraryOpen && (
        <ArtifactsLibraryModal
          items={allArtifactsLibrary}
          onSelect={(convId, artifact) => {
            setActiveConversationId(convId);
            setActiveArtifactRef({ messageId: artifact.messageId, id: artifact.id });
          }}
          onClose={() => setArtifactsLibraryOpen(false)}
        />
      )}

      {pluginsModalOpen && (
        <PluginsModal
          plugins={preferences.plugins}
          onTogglePlugin={handleTogglePlugin}
          onClose={() => setPluginsModalOpen(false)}
        />
      )}

      {helpModalOpen && <HelpModal onClose={() => setHelpModalOpen(false)} />}

      {downloadsModalOpen && (
        <DownloadAppsModal
          isAdmin={isOwnerAccount(account)}
          onClose={() => setDownloadsModalOpen(false)}
        />
      )}
    </div>
  );
}
