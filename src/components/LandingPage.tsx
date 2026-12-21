import React, { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useScroll,
  useSpring,
} from 'motion/react';
import {
  ArrowRight,
  ArrowUp,
  BrainCircuit,
  Check,
  ChevronDown,
  Code2,
  Download,
  FileCode2,
  FolderKanban,
  Globe,
  Layers,
  Menu,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { EasyMark } from './EasyMark';
import { PLAN_CATALOG } from '../utils/storage';
import { SubscriptionPlanId } from '../types/chat';

export type LandingLang = 'en' | 'nl' | 'de' | 'fr' | 'es';
type PreviewTab = 'artifact' | 'search' | 'reasoning';
type NavSection = 'features' | 'pricing' | 'download' | 'faq';

interface LandingPageProps {
  initialLanguage?: LandingLang;
  onLanguageChange?: (lang: LandingLang) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onSubmitPrompt: (prompt: string) => void;
  onOpenDownloads: () => void;
}

interface DesktopInfo {
  loading: boolean;
  available: boolean;
  url: string | null;
  filename: string;
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

const LANGUAGE_OPTIONS: Array<{ id: LandingLang; code: string; label: string }> = [
  { id: 'en', code: 'EN', label: 'English' },
  { id: 'nl', code: 'NL', label: 'Nederlands' },
  { id: 'de', code: 'DE', label: 'Deutsch' },
  { id: 'fr', code: 'FR', label: 'Français' },
  { id: 'es', code: 'ES', label: 'Español' },
];

const FEATURE_ICONS = [BrainCircuit, Layers, Globe, FolderKanban] as const;

interface LandingCopy {
  nav: { features: string; pricing: string; download: string; faq: string };
  login: string;
  startFree: string;
  kicker: string;
  headline: string;
  subtitle: string;
  promptPlaceholder: string;
  sendAria: string;
  quickPrompts: string[];
  previewTabs: { artifact: string; search: string; reasoning: string };
  previewCaption: string;
  preview: {
    artifactPrompt: string;
    artifactReply: string;
    resetLabel: string;
    searchPrompt: string;
    searchReply: string;
    searchSource1: string;
    searchSource2: string;
    reasoningPrompt: string;
    reasoningLabel: string;
    reasoningSteps: string;
    reasoningReply: string;
  };
  featuresLabel: string;
  featuresTitle: string;
  features: Array<{ title: string; body: string; detail: string }>;
  pricingLabel: string;
  pricingTitle: string;
  pricingSubtitle: string;
  monthly: string;
  annual: string;
  perMonth: string;
  tokensMonth: string;
  getStarted: string;
  recommended: string;
  downloadLabel: string;
  downloadTitle: string;
  downloadBody: string;
  downloadReady: string;
  downloadFallback: string;
  downloadMeta: string;
  faqLabel: string;
  faqTitle: string;
  faqs: Array<{ q: string; a: string }>;
  footerNote: string;
  switchLanguageAria: string;
}

const COPY: Record<LandingLang, LandingCopy> = {
  en: {
    nav: { features: 'Features', pricing: 'Pricing', download: 'Windows', faq: 'FAQ' },
    login: 'Log in',
    startFree: 'Start free',
    kicker: 'EasyAI Free · 100,000 tokens included every month',
    headline: 'Write, reason, and build in one calm workspace.',
    subtitle:
      'Ask a question, debug code, or generate live HTML and React Artifacts without clutter. Runs in your browser and as a synced desktop app for Windows.',
    promptPlaceholder: 'Ask EasyAI anything…',
    sendAria: 'Continue with prompt',
    quickPrompts: [
      'Build a responsive pricing page in React',
      'Explain a TypeScript generic error',
      'Draft a crisp release note',
    ],
    previewTabs: { artifact: 'Artifact', search: 'Web Search', reasoning: 'Reasoning' },
    previewCaption: 'Actual workspace view — switch tabs to preview modes',
    preview: {
      artifactPrompt: 'Build a compact React counter component',
      artifactReply:
        'Here is a clean component rendered live beside the chat. Click the button below to test it.',
      resetLabel: 'Reset',
      searchPrompt: 'What are the key updates in Vite 8?',
      searchReply:
        'Current answers are summarized directly with clickable source references listed below the reply.',
      searchSource1: 'Official release notes · vite.dev',
      searchSource2: 'Migration guide & bundler changelog',
      reasoningPrompt: 'Why does my API route intermittently return 503?',
      reasoningLabel: 'Reasoning · High',
      reasoningSteps:
        '1. Check upstream timeouts before assuming rate limits. 2. Separate 429 quota exhaustion from temporary 503 capacity spikes. 3. Add ordered fallback per request.',
      reasoningReply:
        'Add a first-token timeout and automatically retry on an available model before showing an error.',
    },
    featuresLabel: 'What you get',
    featuresTitle: 'Focused tools that stay out of your way.',
    features: [
      {
        title: 'High reasoning across every preset',
        body: 'Balanced, Deep Think, Max Reason, and Swift all run with High reasoning and automatic fallback protection if a model hits heavy traffic.',
        detail: 'Gemini Helium · High',
      },
      {
        title: 'Live Artifacts and ZIP downloads',
        body: 'Generate self-contained HTML pages, React components, SVG diagrams, and multi-file projects rendered right next to your conversation.',
        detail: 'HTML · React · SVG · ZIP',
      },
      {
        title: 'Grounded web answers with sources',
        body: 'Turn on web search when you need current information and inspect every source link directly below the reply.',
        detail: 'Verified citations',
      },
      {
        title: 'Projects, custom instructions, and sync',
        body: 'Organize long-running work with dedicated instructions, attached PDFs or code files, and live account sync between web and Windows.',
        detail: 'Web & Windows .exe',
      },
    ],
    pricingLabel: 'Plans',
    pricingTitle: 'Straightforward monthly token limits.',
    pricingSubtitle: 'No card needed to start. Upgrade only when you need more monthly tokens.',
    monthly: 'Monthly',
    annual: 'Annual',
    perMonth: '/ mo',
    tokensMonth: 'tokens / mo',
    getStarted: 'Start with this plan',
    recommended: 'Popular',
    downloadLabel: 'Desktop app',
    downloadTitle: 'Take EasyAI out of the browser tab.',
    downloadBody:
      'Use the exact same chat workspace, Artifacts panel, and account balance in a standalone Windows window.',
    downloadReady: 'Download EasyAI.exe',
    downloadFallback: 'View install options',
    downloadMeta: 'Windows 10 / 11 · Syncs with easyaicode.nl',
    faqLabel: 'FAQ',
    faqTitle: 'Straight answers.',
    faqs: [
      {
        q: 'Do I need a credit card to create an account?',
        a: 'No. EasyAI Free includes 100,000 tokens every month with immediate access to chat, Artifacts, and Projects.',
      },
      {
        q: 'What happens to the prompt I type above?',
        a: 'After you log in or finish creating your account, EasyAI takes that prompt straight into the workspace and replies to it automatically.',
      },
      {
        q: 'Is the dashboard changing too?',
        a: 'No. Once signed in, you land directly inside the exact same clean EasyAI workspace you already use.',
      },
      {
        q: 'Does my plan carry over to the Windows app?',
        a: 'Yes. Your account profile, plan, and token balance stay synced between easyaicode.nl and EasyAI.exe.',
      },
    ],
    footerNote: 'Calm AI workspace for web and Windows.',
    switchLanguageAria: 'Switch language',
  },
  nl: {
    nav: { features: 'Functies', pricing: 'Prijzen', download: 'Windows', faq: 'FAQ' },
    login: 'Inloggen',
    startFree: 'Gratis starten',
    kicker: 'EasyAI Free · Elke maand 100.000 tokens inbegrepen',
    headline: 'Schrijven, denken en bouwen in één rustige workspace.',
    subtitle:
      'Stel een vraag, los code op of maak live HTML- en React-Artifacts zonder ruis. Werkt in je browser en als gesynchroniseerde Windows desktopapp.',
    promptPlaceholder: 'Vraag EasyAI alles…',
    sendAria: 'Verdergaan met prompt',
    quickPrompts: [
      'Bouw een strakke prijspagina in React',
      'Leg deze TypeScript-fout uit',
      'Schrijf een korte release note',
    ],
    previewTabs: { artifact: 'Artifact', search: 'Web Search', reasoning: 'Reasoning' },
    previewCaption: 'Echte workspace-weergave — klik om modi te bekijken',
    preview: {
      artifactPrompt: 'Maak een compacte React counter component',
      artifactReply:
        'Ik heb een live preview gemaakt naast je chat. Klik op de knop hieronder om hem direct te testen.',
      resetLabel: 'Reset',
      searchPrompt: 'Wat is nieuw in Vite 8?',
      searchReply:
        'Actuele antwoorden worden direct samengevat met klikbare bronvermeldingen onder het bericht.',
      searchSource1: 'Officiële release notes · vite.dev',
      searchSource2: 'Migratiegids & bundler changelog',
      reasoningPrompt: 'Waarom geeft mijn API route soms een 503?',
      reasoningLabel: 'Denkstappen · High',
      reasoningSteps:
        '1. Controleer eerst upstream timeouts en retries. 2. Scheid 429 quota-fouten van tijdelijke 503 pieken. 3. Voeg fallback per request toe.',
      reasoningReply:
        'Gebruik een korte eerste-token timeout en val automatisch terug op een beschikbaar model.',
    },
    featuresLabel: 'Wat je krijgt',
    featuresTitle: 'Duidelijke tools die niet in de weg zitten.',
    features: [
      {
        title: 'High reasoning bij elke preset',
        body: 'Balanced, Deep Think, Max Reason en Swift draaien allemaal op High reasoning met automatische fallback als een model druk bezet is.',
        detail: 'Gemini Helium · High',
      },
      {
        title: 'Live Artifacts en ZIP-downloads',
        body: 'Maak complete HTML-pagina’s, React-componenten, SVG’s en multi-file projecten die direct naast je chat worden getoond.',
        detail: 'HTML · React · SVG · ZIP',
      },
      {
        title: 'Actuele webantwoorden met bronnen',
        body: 'Zet web search aan voor actuele informatie en bekijk de directe bronlinks onder elk antwoord.',
        detail: 'Directe bronvermelding',
      },
      {
        title: 'Projecten, instructies en sync',
        body: 'Houd langere projecten bij elkaar met eigen instructies, bijgevoegde PDF’s of codebestanden en sync tussen web en Windows.',
        detail: 'Web & Windows .exe',
      },
    ],
    pricingLabel: 'Abonnementen',
    pricingTitle: 'Heldere grenzen per maand.',
    pricingSubtitle: 'Geen creditcard nodig om te starten. Upgrade alleen wanneer je meer tokens gebruikt.',
    monthly: 'Maandelijks',
    annual: 'Jaarlijks',
    perMonth: '/ mnd',
    tokensMonth: 'tokens / mnd',
    getStarted: 'Start met dit plan',
    recommended: 'Populair',
    downloadLabel: 'Desktopapp',
    downloadTitle: 'Gebruik EasyAI buiten je browser.',
    downloadBody:
      'Open precies dezelfde chat-workspace, Artifacts-weergave en je accountbalans in een eigen Windows-venster.',
    downloadReady: 'Download EasyAI.exe',
    downloadFallback: 'Bekijk installatie-opties',
    downloadMeta: 'Windows 10 / 11 · Synchroniseert met easyaicode.nl',
    faqLabel: 'Veelgestelde vragen',
    faqTitle: 'Kort en duidelijk.',
    faqs: [
      {
        q: 'Heb ik een creditcard nodig om te starten?',
        a: 'Nee. Met EasyAI Free krijg je elke maand 100.000 tokens en direct toegang tot chat, Artifacts en Projecten.',
      },
      {
        q: 'Wat gebeurt er met de vraag die ik hierboven typ?',
        a: 'Zodra je inlogt of een account aanmaakt, neemt EasyAI je vraag automatisch mee naar de workspace en beantwoordt die direct.',
      },
      {
        q: 'Verandert het dashboard zelf ook?',
        a: 'Nee. Na het inloggen kom je gewoon in precies hetzelfde strakke EasyAI-dashboard terecht.',
      },
      {
        q: 'Werkt mijn abonnement ook in de Windows app?',
        a: 'Ja. Je profiel, abonnement en tokenverbruik blijven synchroon tussen easyaicode.nl en EasyAI.exe.',
      },
    ],
    footerNote: 'Rustige AI-workspace voor web en Windows.',
    switchLanguageAria: 'Taal wisselen',
  },
  de: {
    nav: { features: 'Funktionen', pricing: 'Preise', download: 'Windows', faq: 'FAQ' },
    login: 'Anmelden',
    startFree: 'Kostenlos starten',
    kicker: 'EasyAI Free · 100.000 Tokens jeden Monat inklusive',
    headline: 'Schreiben, denken und bauen in einem ruhigen Workspace.',
    subtitle:
      'Stelle Fragen, debugge Code oder erstelle Live-HTML- und React-Artifacts ohne Ablenkung. Läuft im Browser und als synchronisierte Windows-App.',
    promptPlaceholder: 'Frag EasyAI etwas…',
    sendAria: 'Mit Prompt fortfahren',
    quickPrompts: [
      'Erstelle eine responsive Preisseite in React',
      'Erkläre diesen TypeScript-Generic-Fehler',
      'Formuliere eine kurze Release Note',
    ],
    previewTabs: { artifact: 'Artifact', search: 'Websuche', reasoning: 'Reasoning' },
    previewCaption: 'Echte Workspace-Ansicht — Tabs zum Testen wechseln',
    preview: {
      artifactPrompt: 'Erstelle eine kompakte React-Counter-Komponente',
      artifactReply:
        'Hier ist eine saubere Komponente mit Live-Vorschau neben dem Chat. Klicke unten, um sie zu testen.',
      resetLabel: 'Zurücksetzen',
      searchPrompt: 'Was ist neu in Vite 8?',
      searchReply:
        'Aktuelle Antworten werden direkt zusammengefasst — inklusive klickbarer Quellen unter der Antwort.',
      searchSource1: 'Offizielle Release Notes · vite.dev',
      searchSource2: 'Migrationsleitfaden & Bundler-Changelog',
      reasoningPrompt: 'Warum liefert meine API-Route manchmal 503?',
      reasoningLabel: 'Denkschritte · High',
      reasoningSteps:
        '1. Upstream-Timeouts vor Rate-Limits prüfen. 2. 429-Kontingentfehler von temporären 503-Lastspitzen trennen. 3. Geordneten Fallback pro Anfrage ergänzen.',
      reasoningReply:
        'Nutze ein kurzes First-Token-Timeout und wiederhole die Anfrage automatisch über ein verfügbares Modell.',
    },
    featuresLabel: 'Was du bekommst',
    featuresTitle: 'Fokussierte Werkzeuge, die nicht stören.',
    features: [
      {
        title: 'High Reasoning in jedem Preset',
        body: 'Balanced, Deep Think, Max Reason und Swift laufen alle mit High Reasoning und automatischem Fallback bei hoher Auslastung.',
        detail: 'Gemini Helium · High',
      },
      {
        title: 'Live-Artifacts und ZIP-Downloads',
        body: 'Erstelle eigenständige HTML-Seiten, React-Komponenten, SVG-Diagramme und Multi-File-Projekte direkt neben deinem Chat.',
        detail: 'HTML · React · SVG · ZIP',
      },
      {
        title: 'Aktuelle Web-Antworten mit Quellen',
        body: 'Aktiviere die Websuche für aktuelle Informationen und prüfe jeden Quellenlink direkt unter der Antwort.',
        detail: 'Geprüfte Quellen',
      },
      {
        title: 'Projekte, eigene Anweisungen & Sync',
        body: 'Organisiere größere Aufgaben mit eigenen Anweisungen, angehängten PDFs oder Code-Dateien und Live-Sync zwischen Web und Windows.',
        detail: 'Web & Windows .exe',
      },
    ],
    pricingLabel: 'Tarife',
    pricingTitle: 'Klare monatliche Token-Limits.',
    pricingSubtitle: 'Keine Kreditkarte zum Start nötig. Upgrade nur, wenn du mehr Tokens brauchst.',
    monthly: 'Monatlich',
    annual: 'Jährlich',
    perMonth: '/ Mon.',
    tokensMonth: 'Tokens / Mon.',
    getStarted: 'Mit diesem Tarif starten',
    recommended: 'Beliebt',
    downloadLabel: 'Desktop-App',
    downloadTitle: 'Nutze EasyAI außerhalb des Browser-Tabs.',
    downloadBody:
      'Öffne denselben Chat-Workspace, das Artifacts-Panel und dein Guthaben in einem eigenen Windows-Fenster.',
    downloadReady: 'EasyAI.exe herunterladen',
    downloadFallback: 'Installationsoptionen ansehen',
    downloadMeta: 'Windows 10 / 11 · Synchronisiert mit easyaicode.nl',
    faqLabel: 'FAQ',
    faqTitle: 'Klare Antworten.',
    faqs: [
      {
        q: 'Brauche ich eine Kreditkarte für die Registrierung?',
        a: 'Nein. EasyAI Free enthält 100.000 Tokens pro Monat mit direktem Zugriff auf Chat, Artifacts und Projekte.',
      },
      {
        q: 'Was passiert mit der Frage, die ich oben eingebe?',
        a: 'Nach dem Login oder der Registrierung übernimmt EasyAI deinen Prompt direkt in den Workspace und antwortet automatisch.',
      },
      {
        q: 'Ändert sich das Dashboard ebenfalls?',
        a: 'Nein. Nach dem Anmelden landest du direkt im gewohnten, aufgeräumten EasyAI-Dashboard.',
      },
      {
        q: 'Gilt mein Tarif auch in der Windows-App?',
        a: 'Ja. Dein Profil, dein Tarif und dein Token-Stand bleiben zwischen easyaicode.nl und EasyAI.exe synchron.',
      },
    ],
    footerNote: 'Ruhiger KI-Workspace für Web und Windows.',
    switchLanguageAria: 'Sprache wechseln',
  },
  fr: {
    nav: { features: 'Fonctions', pricing: 'Tarifs', download: 'Windows', faq: 'FAQ' },
    login: 'Connexion',
    startFree: 'Commencer',
    kicker: 'EasyAI Free · 100 000 tokens offerts chaque mois',
    headline: 'Écrire, réfléchir et créer dans un espace serein.',
    subtitle:
      'Posez une question, déboguez du code ou générez des Artifacts HTML et React en direct sans superflu. Disponible dans le navigateur et sur Windows.',
    promptPlaceholder: 'Demandez n’importe quoi à EasyAI…',
    sendAria: 'Continuer avec ce prompt',
    quickPrompts: [
      'Créer une page de tarifs responsive en React',
      'Expliquer cette erreur générique TypeScript',
      'Rédiger une note de version claire',
    ],
    previewTabs: { artifact: 'Artifact', search: 'Recherche web', reasoning: 'Raisonnement' },
    previewCaption: 'Aperçu réel de l’espace — changez d’onglet pour explorer',
    preview: {
      artifactPrompt: 'Crée un composant compteur React compact',
      artifactReply:
        'Voici un composant propre affiché en direct à côté du chat. Cliquez ci-dessous pour le tester.',
      resetLabel: 'Réinitialiser',
      searchPrompt: 'Quelles sont les nouveautés de Vite 8 ?',
      searchReply:
        'Les réponses récentes sont résumées directement avec des sources cliquables sous le message.',
      searchSource1: 'Notes de version officielles · vite.dev',
      searchSource2: 'Guide de migration & changelog',
      reasoningPrompt: 'Pourquoi mon API renvoie-t-elle parfois une 503 ?',
      reasoningLabel: 'Raisonnement · High',
      reasoningSteps:
        '1. Vérifiez d’abord les délais d’attente amont. 2. Séparez les erreurs de quota 429 des pics 503 temporaires. 3. Ajoutez un repli ordonné par requête.',
      reasoningReply:
        'Ajoutez un timeout au premier token et réessayez automatiquement sur un modèle disponible.',
    },
    featuresLabel: 'Inclus',
    featuresTitle: 'Des outils précis qui savent rester discrets.',
    features: [
      {
        title: 'Raisonnement High sur chaque profil',
        body: 'Balanced, Deep Think, Max Reason et Swift tournent tous en raisonnement High avec bascule automatique en cas de forte charge.',
        detail: 'Gemini Helium · High',
      },
      {
        title: 'Artifacts en direct et exports ZIP',
        body: 'Générez des pages HTML, composants React, schémas SVG et projets multi-fichiers affichés juste à côté de la discussion.',
        detail: 'HTML · React · SVG · ZIP',
      },
      {
        title: 'Réponses web vérifiées avec sources',
        body: 'Activez la recherche web lorsque vous avez besoin d’infos récentes et consultez chaque source sous la réponse.',
        detail: 'Sources vérifiées',
      },
      {
        title: 'Projets, instructions et synchro',
        body: 'Organisez vos projets longs avec des instructions dédiées, des PDF ou fichiers de code joints et une synchro web et Windows.',
        detail: 'Web & Windows .exe',
      },
    ],
    pricingLabel: 'Offres',
    pricingTitle: 'Des limites mensuelles simples et claires.',
    pricingSubtitle: 'Aucune carte bancaire requise. Passez au niveau supérieur quand vous en avez besoin.',
    monthly: 'Mensuel',
    annual: 'Annuel',
    perMonth: '/ mois',
    tokensMonth: 'tokens / mois',
    getStarted: 'Choisir cette offre',
    recommended: 'Populaire',
    downloadLabel: 'Application bureau',
    downloadTitle: 'Sortez EasyAI de votre onglet navigateur.',
    downloadBody:
      'Retrouvez exactement le même espace de discussion, le panneau Artifacts et votre solde dans une fenêtre Windows dédiée.',
    downloadReady: 'Télécharger EasyAI.exe',
    downloadFallback: 'Voir les options d’installation',
    downloadMeta: 'Windows 10 / 11 · Synchronisé avec easyaicode.nl',
    faqLabel: 'FAQ',
    faqTitle: 'Des réponses directes.',
    faqs: [
      {
        q: 'Faut-il une carte bancaire pour créer un compte ?',
        a: 'Non. EasyAI Free inclut 100 000 tokens chaque mois avec un accès immédiat au chat, aux Artifacts et aux Projets.',
      },
      {
        q: 'Que devient le prompt saisi ci-dessus ?',
        a: 'Une fois connecté ou inscrit, EasyAI envoie automatiquement votre prompt dans l’espace de travail et y répond.',
      },
      {
        q: 'Le tableau de bord change-t-il aussi ?',
        a: 'Non. Une fois connecté, vous retrouvez exactement le même tableau de bord EasyAI épuré.',
      },
      {
        q: 'Mon offre fonctionne-t-elle aussi sur Windows ?',
        a: 'Oui. Votre profil, votre offre et votre solde de tokens restent synchronisés entre easyaicode.nl et EasyAI.exe.',
      },
    ],
    footerNote: 'Espace IA apaisé pour le web et Windows.',
    switchLanguageAria: 'Changer de langue',
  },
  es: {
    nav: { features: 'Funciones', pricing: 'Precios', download: 'Windows', faq: 'FAQ' },
    login: 'Entrar',
    startFree: 'Empezar gratis',
    kicker: 'EasyAI Free · 100.000 tokens incluidos cada mes',
    headline: 'Escribe, razona y construye en un espacio tranquilo.',
    subtitle:
      'Haz preguntas, depura código o genera Artifacts HTML y React en vivo sin distracciones. Funciona en tu navegador y como app sincronizada para Windows.',
    promptPlaceholder: 'Pregúntale lo que quieras a EasyAI…',
    sendAria: 'Continuar con el prompt',
    quickPrompts: [
      'Crea una página de precios adaptable en React',
      'Explica este error genérico de TypeScript',
      'Redacta una nota de versión clara',
    ],
    previewTabs: { artifact: 'Artifact', search: 'Búsqueda web', reasoning: 'Razonamiento' },
    previewCaption: 'Vista real del espacio — cambia de pestaña para probar',
    preview: {
      artifactPrompt: 'Crea un componente contador compacto en React',
      artifactReply:
        'Aquí tienes un componente limpio en vivo junto al chat. Pulsa el botón de abajo para probarlo.',
      resetLabel: 'Reiniciar',
      searchPrompt: '¿Qué novedades trae Vite 8?',
      searchReply:
        'Las respuestas actuales se resumen directamente con enlaces a fuentes verificables bajo el mensaje.',
      searchSource1: 'Notas oficiales de versión · vite.dev',
      searchSource2: 'Guía de migración y changelog',
      reasoningPrompt: '¿Por qué mi ruta API devuelve 503 a veces?',
      reasoningLabel: 'Razonamiento · High',
      reasoningSteps:
        '1. Revisa los timeouts del servidor antes de asumir límites de tasa. 2. Separa errores 429 de cuota de picos 503 temporales. 3. Añade respaldo ordenado por petición.',
      reasoningReply:
        'Añade un timeout al primer token y reintenta automáticamente en un modelo disponible antes de mostrar un error.',
    },
    featuresLabel: 'Qué incluye',
    featuresTitle: 'Herramientas precisas que no estorban.',
    features: [
      {
        title: 'Razonamiento High en cada modo',
        body: 'Balanced, Deep Think, Max Reason y Swift funcionan siempre con razonamiento High y respaldo automático si hay alta demanda.',
        detail: 'Gemini Helium · High',
      },
      {
        title: 'Artifacts en vivo y descargas ZIP',
        body: 'Genera páginas HTML completas, componentes React, diagramas SVG y proyectos de varios archivos junto a tu conversación.',
        detail: 'HTML · React · SVG · ZIP',
      },
      {
        title: 'Respuestas web con fuentes reales',
        body: 'Activa la búsqueda web cuando necesites información reciente y revisa cada enlace de fuente bajo la respuesta.',
        detail: 'Citas verificadas',
      },
      {
        title: 'Proyectos, instrucciones y sincronización',
        body: 'Organiza trabajos largos con instrucciones propias, PDFs o archivos de código adjuntos y sincronización entre web y Windows.',
        detail: 'Web y Windows .exe',
      },
    ],
    pricingLabel: 'Planes',
    pricingTitle: 'Límites mensuales claros y directos.',
    pricingSubtitle: 'Sin tarjeta para empezar. Mejora solo cuando necesites más tokens al mes.',
    monthly: 'Mensual',
    annual: 'Anual',
    perMonth: '/ mes',
    tokensMonth: 'tokens / mes',
    getStarted: 'Empezar con este plan',
    recommended: 'Popular',
    downloadLabel: 'App de escritorio',
    downloadTitle: 'Lleva EasyAI fuera de la pestaña del navegador.',
    downloadBody:
      'Usa exactamente el mismo espacio de chat, panel de Artifacts y saldo de cuenta en una ventana independiente de Windows.',
    downloadReady: 'Descargar EasyAI.exe',
    downloadFallback: 'Ver opciones de instalación',
    downloadMeta: 'Windows 10 / 11 · Sincronizado con easyaicode.nl',
    faqLabel: 'FAQ',
    faqTitle: 'Respuestas directas.',
    faqs: [
      {
        q: '¿Necesito tarjeta de crédito para crear una cuenta?',
        a: 'No. EasyAI Free incluye 100.000 tokens cada mes con acceso inmediato al chat, Artifacts y Proyectos.',
      },
      {
        q: '¿Qué pasa con el prompt que escribo arriba?',
        a: 'Cuando inicies sesión o termines de crear tu cuenta, EasyAI llevará ese mensaje directo al espacio de trabajo y responderá automáticamente.',
      },
      {
        q: '¿Cambia también el panel interno?',
        a: 'No. Al iniciar sesión entras directamente al mismo espacio limpio de EasyAI que ya usas.',
      },
      {
        q: '¿Mi plan sirve también en la app de Windows?',
        a: 'Sí. Tu perfil, plan y saldo de tokens se mantienen sincronizados entre easyaicode.nl y EasyAI.exe.',
      },
    ],
    footerNote: 'Espacio de IA tranquilo para web y Windows.',
    switchLanguageAria: 'Cambiar idioma',
  },
};

export const LandingPage: React.FC<LandingPageProps> = ({
  initialLanguage = 'en',
  onLanguageChange,
  onOpenAuth,
  onSubmitPrompt,
  onOpenDownloads,
}) => {
  const [lang, setLang] = useState<LandingLang>(initialLanguage);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement | null>(null);
  const [prompt, setPrompt] = useState('');
  const [previewTab, setPreviewTab] = useState<PreviewTab>('artifact');
  const [demoCount, setDemoCount] = useState(0);
  const [billing, setBilling] = useState<'monthly' | 'annual'>('monthly');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeNav, setActiveNav] = useState<NavSection>('features');
  const [desktopInfo, setDesktopInfo] = useState<DesktopInfo>({
    loading: true,
    available: false,
    url: null,
    filename: 'EasyAI.exe',
  });

  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 34,
    restDelta: 0.001,
  });

  useEffect(() => {
    setLang(initialLanguage);
  }, [initialLanguage]);

  useEffect(() => {
    if (!langMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLangMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [langMenuOpen]);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 24);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const sectionIds: NavSection[] = ['features', 'pricing', 'download', 'faq'];
    const handleScrollSpy = () => {
      const marker = window.scrollY + 220;
      let current: NavSection = 'features';
      for (const id of sectionIds) {
        const el = document.getElementById(id);
        if (el && el.offsetTop <= marker) {
          current = id;
        }
      }
      setActiveNav(current);
    };
    handleScrollSpy();
    window.addEventListener('scroll', handleScrollSpy, { passive: true });
    return () => window.removeEventListener('scroll', handleScrollSpy);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/desktop-download/info')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { available?: boolean; url?: string | null; filename?: string } | null) => {
        if (cancelled) return;
        setDesktopInfo({
          loading: false,
          available: Boolean(data?.available && data?.url),
          url: data?.url || null,
          filename: data?.filename || 'EasyAI.exe',
        });
      })
      .catch(() => {
        if (cancelled) return;
        setDesktopInfo((prev) => ({ ...prev, loading: false, available: false }));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const t = COPY[lang];

  const handleSelectLang = (next: LandingLang) => {
    setLang(next);
    setLangMenuOpen(false);
    onLanguageChange?.(next);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = prompt.trim();
    if (!cleaned) {
      onOpenAuth('signup');
      return;
    }
    onSubmitPrompt(cleaned);
  };

  const navItems: Array<{ id: NavSection; label: string }> = [
    { id: 'features', label: t.nav.features },
    { id: 'pricing', label: t.nav.pricing },
    { id: 'download', label: t.nav.download },
    { id: 'faq', label: t.nav.faq },
  ];

  const previewTabs: Array<{ id: PreviewTab; label: string }> = [
    { id: 'artifact', label: t.previewTabs.artifact },
    { id: 'search', label: t.previewTabs.search },
    { id: 'reasoning', label: t.previewTabs.reasoning },
  ];

  const plans: SubscriptionPlanId[] = ['free', 'pro', 'max'];

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen w-full bg-[#111317] text-[#F4F3EF] overflow-x-clip scroll-smooth">
        {/* Top Bar — calm floating capsule on scroll with sliding active nav pill */}
        <header
          className={`sticky top-0 z-30 transition-[padding,background-color] duration-300 ${
            scrolled ? 'px-3 sm:px-6 pt-3' : 'px-0 pt-0'
          }`}
        >
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
            className={`relative mx-auto overflow-visible transition-[max-width,border-radius,border-color,background-color,box-shadow] duration-300 ${
              scrolled
                ? 'max-w-[1140px] rounded-2xl border border-white/[0.11] bg-[#16181D]/92 backdrop-blur-md shadow-[0_14px_40px_-20px_rgba(0,0,0,0.9)]'
                : 'max-w-full rounded-none border-b border-white/[0.08] bg-[#111317]/95 backdrop-blur-sm'
            }`}
          >
            <div className="max-w-[1200px] mx-auto px-5 sm:px-7 h-16 flex items-center justify-between gap-4">
              {/* Left: Brand */}
              <a
                href="#top"
                className="group flex items-center gap-2.5 text-[16.5px] font-semibold tracking-tight text-[#F4F3EF] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-lg pr-1"
              >
                <span className="transition-transform duration-200 group-hover:scale-105">
                  <EasyMark size={26} />
                </span>
                <span>EasyAI</span>
              </a>

              {/* Center: Recessed Navigation Rail with sliding active pill */}
              <nav
                aria-label="Primary navigation"
                className="hidden md:flex items-center gap-0.5 p-1 rounded-full border border-white/[0.07] bg-white/[0.025]"
              >
                {navItems.map((item) => {
                  const isActive = activeNav === item.id;
                  return (
                    <a
                      key={item.id}
                      href={`#${item.id}`}
                      onClick={() => setActiveNav(item.id)}
                      className={`relative px-4 py-1.5 rounded-full text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                        isActive ? 'text-[#F4F3EF]' : 'text-[#9CA3AF] hover:text-[#E5E7EB]'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="landingNavPill"
                          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                          className="absolute inset-0 rounded-full bg-white/[0.08] border border-white/[0.08]"
                        />
                      )}
                      <span className="relative z-10">{item.label}</span>
                    </a>
                  );
                })}
              </nav>

              {/* Right: Clean balanced action controls + 5-language picker */}
              <div className="hidden md:flex items-center gap-2 shrink-0">
                <div ref={langMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setLangMenuOpen((v) => !v)}
                    className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      langMenuOpen
                        ? 'border-white/[0.18] bg-white/[0.07] text-[#F4F3EF]'
                        : 'border-white/[0.08] bg-white/[0.02] text-[#9CA3AF] hover:text-[#F4F3EF] hover:border-white/[0.15] hover:bg-white/[0.05]'
                    }`}
                    aria-label={t.switchLanguageAria}
                    aria-expanded={langMenuOpen}
                    aria-haspopup="listbox"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>{lang.toUpperCase()}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        langMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  <AnimatePresence>
                    {langMenuOpen && (
                      <motion.div
                        role="listbox"
                        aria-label={t.switchLanguageAria}
                        initial={{ opacity: 0, y: 6, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 4, scale: 0.97 }}
                        transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
                        className="absolute right-0 mt-2 w-44 rounded-xl border border-white/[0.12] bg-[#16181D] p-1.5 shadow-[0_18px_44px_-16px_rgba(0,0,0,0.9)] z-50"
                      >
                        {LANGUAGE_OPTIONS.map((option) => {
                          const isSelected = option.id === lang;
                          return (
                            <button
                              key={option.id}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => handleSelectLang(option.id)}
                              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-[#2563EB]/15 text-[#F4F3EF]'
                                  : 'text-[#C5C7CE] hover:bg-white/[0.06] hover:text-[#F4F3EF]'
                              }`}
                            >
                              <span className="flex items-center gap-2">
                                <span className="font-mono-tabular text-[10.5px] text-[#8B8F9A] w-5 text-left">
                                  {option.code}
                                </span>
                                <span className="font-medium">{option.label}</span>
                              </span>
                              {isSelected && <Check className="w-3.5 h-3.5 text-[#60A5FA]" />}
                            </button>
                          );
                        })}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <span className="w-px h-4 bg-white/[0.09] mx-0.5" aria-hidden="true" />

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => onOpenAuth('login')}
                  className="h-9 px-3.5 rounded-lg text-[13.5px] font-medium text-[#E5E7EB] hover:text-white hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t.login}
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => onOpenAuth('signup')}
                  className="group inline-flex items-center gap-1.5 h-9 px-4 rounded-lg text-[13.5px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{t.startFree}</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                </motion.button>
              </div>

              {/* Mobile Menu Button */}
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-white/[0.1] text-[#F4F3EF] hover:bg-white/[0.05] transition-colors cursor-pointer"
                aria-label="Toggle menu"
                aria-expanded={mobileMenuOpen}
              >
                <AnimatePresence mode="wait" initial={false}>
                  {mobileMenuOpen ? (
                    <motion.span
                      key="close"
                      initial={{ opacity: 0, rotate: -90 }}
                      animate={{ opacity: 1, rotate: 0 }}
                      exit={{ opacity: 0, rotate: 90 }}
                      transition={{ duration: 0.16 }}
                    >
                      <X className="w-5 h-5" />
                    </motion.span>
                  ) : (
                    <motion.span
                      key="menu"
                      initial={{ opacity: 0, rotate: 90 }}
                      animate={{ opacity: 1, rotate: 0 }}
                      exit={{ opacity: 0, rotate: -90 }}
                      transition={{ duration: 0.16 }}
                    >
                      <Menu className="w-5 h-5" />
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>
            </div>

            {/* Subtle scroll progress hairline clipped cleanly to bottom corners */}
            <div
              className={`overflow-hidden ${
                scrolled ? 'rounded-b-2xl' : 'rounded-none'
              }`}
            >
              <motion.div
                aria-hidden="true"
                style={{ scaleX: smoothProgress, transformOrigin: '0% 50%' }}
                className={`h-[2px] w-full bg-[#2563EB]/80 transition-opacity duration-300 ${
                  scrolled ? 'opacity-100' : 'opacity-0'
                }`}
              />
            </div>

            {/* Animated Mobile Drawer */}
            <AnimatePresence initial={false}>
              {mobileMenuOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                  className="md:hidden overflow-hidden border-t border-white/[0.08] bg-[#16181D] rounded-b-2xl"
                >
                  <div className="px-5 py-4 space-y-3.5">
                    <div className="flex flex-col gap-1 text-sm text-[#D1D5DB]">
                      {navItems.map((item, idx) => (
                        <motion.a
                          key={item.id}
                          href={`#${item.id}`}
                          initial={{ opacity: 0, x: -8 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: idx * 0.04, duration: 0.2 }}
                          onClick={() => {
                            setActiveNav(item.id);
                            setMobileMenuOpen(false);
                          }}
                          className={`px-3 py-2 rounded-lg transition-colors ${
                            activeNav === item.id
                              ? 'bg-white/[0.06] text-[#F4F3EF]'
                              : 'hover:bg-white/[0.04]'
                          }`}
                        >
                          {item.label}
                        </motion.a>
                      ))}
                    </div>

                    <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
                      <div className="grid grid-cols-5 gap-1.5">
                        {LANGUAGE_OPTIONS.map((option) => {
                          const isSelected = option.id === lang;
                          return (
                            <button
                              key={option.id}
                              type="button"
                              onClick={() => handleSelectLang(option.id)}
                              className={`h-8 rounded-lg text-[11px] font-mono-tabular font-medium border transition-colors cursor-pointer ${
                                isSelected
                                  ? 'border-[#2563EB]/60 bg-[#2563EB]/15 text-[#F4F3EF]'
                                  : 'border-white/[0.08] bg-white/[0.02] text-[#9CA3AF]'
                              }`}
                              title={option.label}
                            >
                              {option.code}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setMobileMenuOpen(false);
                            onOpenAuth('login');
                          }}
                          className="flex-1 h-10 rounded-lg border border-white/[0.12] text-sm font-medium text-[#F4F3EF] cursor-pointer"
                        >
                          {t.login}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMobileMenuOpen(false);
                            onOpenAuth('signup');
                          }}
                          className="flex-1 h-10 rounded-lg text-sm font-medium text-white bg-[#2563EB] cursor-pointer"
                        >
                          {t.startFree}
                        </button>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </header>

        <main id="top">
          {/* Hero — authentic matte editorial split with staggered motion & interactive preview */}
          <section className="max-w-[1200px] mx-auto px-5 sm:px-8 pt-14 pb-20 lg:pt-20 lg:pb-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
              {/* Left column: editorial copy + real composer */}
              <div className="lg:col-span-6 space-y-6">
                <motion.p
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
                  className="text-[13px] text-[#9CA3AF]"
                >
                  {t.kicker}
                </motion.p>

                <motion.h1
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.55, delay: 0.06, ease: EASE_OUT_EXPO }}
                  className="font-editorial font-medium text-[#F4F3EF] tracking-[-0.025em] leading-[1.08] max-w-xl"
                  style={{
                    fontSize: 'clamp(2.4rem, 4.5vw, 3.85rem)',
                    textWrap: 'balance',
                  }}
                >
                  {t.headline}
                </motion.h1>

                <motion.p
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.14, ease: EASE_OUT_EXPO }}
                  className="text-[15.5px] sm:text-[16.5px] leading-[1.65] text-[#9CA3AF] max-w-[52ch]"
                >
                  {t.subtitle}
                </motion.p>

                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.22, ease: EASE_OUT_EXPO }}
                  className="pt-1 space-y-3 max-w-[520px]"
                >
                  <form
                    onSubmit={handleSubmit}
                    className="rounded-2xl border border-white/[0.12] bg-[#16181D] p-3 pl-4 focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-[#2563EB]/20 transition-[border-color,box-shadow]"
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="text"
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        placeholder={t.promptPlaceholder}
                        aria-label={t.promptPlaceholder}
                        className="flex-1 min-w-0 bg-transparent text-[15px] text-[#F4F3EF] placeholder:text-[#7A7F8B] focus:outline-none py-1.5"
                      />
                      <motion.button
                        type="submit"
                        whileHover={{ scale: 1.04 }}
                        whileTap={{ scale: 0.94 }}
                        aria-label={t.sendAria}
                        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors cursor-pointer"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </motion.button>
                    </div>
                  </form>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#8B8F9A]">
                    {t.quickPrompts.map((sample, idx) => (
                      <motion.button
                        key={sample}
                        type="button"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          delay: 0.3 + idx * 0.05,
                          duration: 0.35,
                          ease: EASE_OUT_EXPO,
                        }}
                        onClick={() => setPrompt(sample)}
                        className="hover:text-[#F4F3EF] underline decoration-white/15 underline-offset-4 hover:decoration-white/40 transition-colors cursor-pointer text-left"
                      >
                        {sample}
                      </motion.button>
                    ))}
                  </div>
                </motion.div>
              </div>

              {/* Right column: real-product interactive preview with animated mode transitions */}
              <motion.div
                initial={{ opacity: 0, y: 20, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.6, delay: 0.16, ease: EASE_OUT_EXPO }}
                className="lg:col-span-6"
              >
                <div className="rounded-2xl border border-white/[0.1] bg-[#16181D] overflow-hidden shadow-[0_24px_60px_-32px_rgba(0,0,0,0.85)]">
                  {/* Window bar with animated sliding mode tabs */}
                  <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/[0.08] bg-[#13151A]">
                    <div className="flex items-center gap-2 min-w-0">
                      <EasyMark size={18} />
                      <span className="text-xs font-medium text-[#E5E7EB] truncate">
                        EasyAI Workspace
                      </span>
                    </div>
                    <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#0E1014] border border-white/[0.06] shrink-0">
                      {previewTabs.map((tab) => {
                        const isActive = previewTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setPreviewTab(tab.id)}
                            className={`relative px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              isActive
                                ? 'text-[#F4F3EF]'
                                : 'text-[#8B8F9A] hover:text-[#D1D5DB]'
                            }`}
                          >
                            {isActive && (
                              <motion.span
                                layoutId="previewTabIndicator"
                                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                                className="absolute inset-0 rounded-md bg-[#22252C] border border-white/[0.06]"
                              />
                            )}
                            <span className="relative z-10">{tab.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Animated Preview Body */}
                  <div className="p-5 sm:p-6 min-h-[360px] flex flex-col justify-between gap-5">
                    <AnimatePresence mode="wait">
                      {previewTab === 'artifact' && (
                        <motion.div
                          key={`artifact-${lang}`}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                          className="space-y-5"
                        >
                          <div className="flex justify-end">
                            <div className="max-w-[82%] rounded-2xl bg-[#22252C] px-4 py-2.5 text-[13.5px] text-[#F4F3EF]">
                              {t.preview.artifactPrompt}
                            </div>
                          </div>

                          <div className="space-y-3">
                            <div className="flex items-start gap-3">
                              <EasyMark size={20} className="mt-0.5" />
                              <p className="text-[13.5px] leading-relaxed text-[#D1D5DB]">
                                {t.preview.artifactReply}
                              </p>
                            </div>

                            <div className="ml-8 rounded-xl border border-white/[0.1] bg-[#111317] p-4 space-y-3">
                              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/[0.08]">
                                <div className="flex items-center gap-2 text-xs font-medium text-[#E5E7EB]">
                                  <FileCode2 className="w-3.5 h-3.5 text-[#9CA3AF]" />
                                  <span>CounterCard.tsx</span>
                                </div>
                                <span className="font-mono-tabular text-[11px] text-[#8B8F9A]">
                                  React · Live
                                </span>
                              </div>
                              <pre className="font-mono-tabular text-[12px] leading-relaxed text-[#CBD5E1] overflow-x-auto">
{`export function CounterCard() {
  const [count, setCount] = useState(${demoCount});
  return (
    <button onClick={() => setCount(c => c + 1)}>
      Clicks: {count}
    </button>
  );
}`}
                              </pre>
                              <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-white/[0.08]">
                                <motion.button
                                  type="button"
                                  whileTap={{ scale: 0.95 }}
                                  onClick={() => setDemoCount((c) => c + 1)}
                                  className="px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium text-white transition-colors cursor-pointer font-mono-tabular"
                                >
                                  Clicks: {demoCount}
                                </motion.button>
                                {demoCount > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setDemoCount(0)}
                                    className="inline-flex items-center gap-1 text-[11px] text-[#8B8F9A] hover:text-[#F4F3EF] transition-colors cursor-pointer"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>{t.preview.resetLabel}</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      )}

                      {previewTab === 'search' && (
                        <motion.div
                          key={`search-${lang}`}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                          className="space-y-5"
                        >
                          <div className="flex justify-end">
                            <div className="max-w-[82%] rounded-2xl bg-[#22252C] px-4 py-2.5 text-[13.5px] text-[#F4F3EF]">
                              {t.preview.searchPrompt}
                            </div>
                          </div>

                          <div className="space-y-3">
                            <div className="flex items-start gap-3">
                              <EasyMark size={20} className="mt-0.5" />
                              <div className="space-y-3 flex-1 min-w-0">
                                <p className="text-[13.5px] leading-relaxed text-[#D1D5DB]">
                                  {t.preview.searchReply}
                                </p>
                                <div className="space-y-2 border-t border-white/[0.08] pt-3">
                                  <motion.div
                                    initial={{ opacity: 0, x: -6 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    transition={{ delay: 0.08, duration: 0.22 }}
                                    className="flex items-center gap-2.5 rounded-lg border border-white/[0.07] bg-[#111317] px-3 py-2 text-xs text-[#C5C7CE]"
                                  >
                                    <Search className="w-3.5 h-3.5 text-[#8B8F9A] shrink-0" />
                                    <span className="truncate">{t.preview.searchSource1}</span>
                                  </motion.div>
                                  <motion.div
                                    initial={{ opacity: 0, x: -6 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    transition={{ delay: 0.14, duration: 0.22 }}
                                    className="flex items-center gap-2.5 rounded-lg border border-white/[0.07] bg-[#111317] px-3 py-2 text-xs text-[#C5C7CE]"
                                  >
                                    <Code2 className="w-3.5 h-3.5 text-[#8B8F9A] shrink-0" />
                                    <span className="truncate">{t.preview.searchSource2}</span>
                                  </motion.div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      )}

                      {previewTab === 'reasoning' && (
                        <motion.div
                          key={`reasoning-${lang}`}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                          className="space-y-5"
                        >
                          <div className="flex justify-end">
                            <div className="max-w-[82%] rounded-2xl bg-[#22252C] px-4 py-2.5 text-[13.5px] text-[#F4F3EF]">
                              {t.preview.reasoningPrompt}
                            </div>
                          </div>

                          <div className="space-y-3">
                            <div className="flex items-start gap-3">
                              <EasyMark size={20} className="mt-0.5" />
                              <div className="space-y-3 flex-1 min-w-0">
                                <motion.div
                                  initial={{ opacity: 0, y: 6 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  transition={{ delay: 0.08, duration: 0.24 }}
                                  className="rounded-xl border border-white/[0.08] bg-[#111317] px-3.5 py-3 text-xs leading-relaxed text-[#9CA3AF]"
                                >
                                  <p className="font-medium text-[#D1D5DB] mb-1.5">
                                    {t.preview.reasoningLabel}
                                  </p>
                                  <p>{t.preview.reasoningSteps}</p>
                                </motion.div>
                                <motion.p
                                  initial={{ opacity: 0, y: 6 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  transition={{ delay: 0.16, duration: 0.24 }}
                                  className="text-[13.5px] leading-relaxed text-[#D1D5DB]"
                                >
                                  {t.preview.reasoningReply}
                                </motion.p>
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between gap-2 text-[11px] text-[#7A7F8B]">
                      <span>{t.previewCaption}</span>
                      <span className="font-mono-tabular whitespace-nowrap">easyaicode.nl</span>
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>
          </section>

          {/* Features — crisp icon pictograms with clean straight hairline rows */}
          <section
            id="features"
            className="max-w-[1200px] mx-auto px-5 sm:px-8 py-20 border-t border-white/[0.08]"
          >
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
              className="max-w-xl mb-12 space-y-2.5"
            >
              <p className="text-xs font-medium text-[#9CA3AF]">{t.featuresLabel}</p>
              <h2
                className="font-editorial text-3xl sm:text-4xl font-medium tracking-[-0.02em] text-[#F4F3EF]"
                style={{ textWrap: 'balance' }}
              >
                {t.featuresTitle}
              </h2>
            </motion.div>

            <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
              {t.features.map((item, idx) => {
                const Icon = FEATURE_ICONS[idx] || BrainCircuit;
                return (
                  <motion.div
                    key={`${lang}-feature-${idx}`}
                    initial={{ opacity: 0, y: 14 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.25 }}
                    transition={{
                      duration: 0.45,
                      delay: idx * 0.05,
                      ease: EASE_OUT_EXPO,
                    }}
                    className="group py-7 px-3 -mx-3 hover:bg-white/[0.022] transition-colors grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-6 items-start md:items-center"
                  >
                    <div className="md:col-span-1">
                      <div className="w-10 h-10 rounded-xl border border-white/[0.1] bg-[#16181D] text-[#C5C7CE] flex items-center justify-center transition-[border-color,background-color,color,transform] duration-200 group-hover:border-[#2563EB]/45 group-hover:bg-[#2563EB]/10 group-hover:text-[#60A5FA] group-hover:scale-[1.04]">
                        <Icon className="w-[18px] h-[18px]" strokeWidth={1.75} />
                      </div>
                    </div>
                    <div className="md:col-span-4">
                      <h3 className="text-[17px] font-semibold text-[#F4F3EF] transition-transform duration-200 group-hover:translate-x-0.5">
                        {item.title}
                      </h3>
                    </div>
                    <div className="md:col-span-5">
                      <p className="text-[15px] leading-relaxed text-[#9CA3AF]">{item.body}</p>
                    </div>
                    <div className="md:col-span-2 md:text-right text-xs font-mono-tabular text-[#7A7F8B] whitespace-nowrap">
                      {item.detail}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </section>

          {/* Pricing — real PLAN_CATALOG data with animated billing toggle & price swap */}
          <section
            id="pricing"
            className="max-w-[1200px] mx-auto px-5 sm:px-8 py-20 border-t border-white/[0.08]"
          >
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
              className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-12"
            >
              <div className="max-w-xl space-y-2.5">
                <p className="text-xs font-medium text-[#9CA3AF]">{t.pricingLabel}</p>
                <h2
                  className="font-editorial text-3xl sm:text-4xl font-medium tracking-[-0.02em] text-[#F4F3EF]"
                  style={{ textWrap: 'balance' }}
                >
                  {t.pricingTitle}
                </h2>
                <p className="text-[15px] text-[#9CA3AF]">{t.pricingSubtitle}</p>
              </div>

              <div className="inline-flex items-center gap-0.5 p-1 rounded-lg bg-[#16181D] border border-white/[0.08] shrink-0 self-start sm:self-auto">
                {(['monthly', 'annual'] as const).map((period) => {
                  const isActive = billing === period;
                  return (
                    <button
                      key={period}
                      type="button"
                      onClick={() => setBilling(period)}
                      className={`relative px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive ? 'text-[#F4F3EF]' : 'text-[#8B8F9A] hover:text-[#F4F3EF]'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="billingTogglePill"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-md bg-[#262932] border border-white/[0.06]"
                        />
                      )}
                      <span className="relative z-10">
                        {period === 'monthly' ? t.monthly : t.annual}
                      </span>
                    </button>
                  );
                })}
              </div>
            </motion.div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {plans.map((planId, idx) => {
                const plan = PLAN_CATALOG[planId];
                const price = billing === 'annual' ? plan.annualMonthlyPrice : plan.monthlyPrice;
                const isPro = planId === 'pro';
                return (
                  <motion.div
                    key={planId}
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{
                      duration: 0.48,
                      delay: idx * 0.06,
                      ease: EASE_OUT_EXPO,
                    }}
                    whileHover={{ y: -3 }}
                    className={`rounded-2xl border p-7 flex flex-col justify-between gap-7 transition-colors ${
                      isPro
                        ? 'border-[#2563EB]/60 bg-[#16181D] hover:border-[#2563EB]/85'
                        : 'border-white/[0.09] bg-[#14161B] hover:border-white/[0.16]'
                    }`}
                  >
                    <div className="space-y-4">
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-base font-semibold text-[#F4F3EF]">{plan.name}</h3>
                        {isPro && (
                          <span className="text-xs font-medium text-[#60A5FA]">{t.recommended}</span>
                        )}
                      </div>

                      <div className="flex items-baseline gap-1.5 tabular-nums h-11 overflow-hidden">
                        <AnimatePresence mode="wait" initial={false}>
                          <motion.span
                            key={`${planId}-${billing}`}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -10 }}
                            transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                            className="font-editorial text-4xl font-medium text-[#F4F3EF]"
                          >
                            ${price}
                          </motion.span>
                        </AnimatePresence>
                        {price > 0 && (
                          <span className="text-sm text-[#8B8F9A]">{t.perMonth}</span>
                        )}
                      </div>

                      <p className="font-mono-tabular text-xs text-[#8B8F9A]">
                        {plan.monthlyTokenLimit.toLocaleString()} {t.tokensMonth}
                      </p>

                      <p className="text-sm text-[#9CA3AF] leading-relaxed">{plan.tagline}</p>

                      <ul className="space-y-2.5 pt-4 border-t border-white/[0.08]">
                        {plan.features.map((feat: string) => (
                          <li
                            key={feat}
                            className="flex items-start gap-2.5 text-sm text-[#D1D5DB]"
                          >
                            <Check className="w-4 h-4 text-[#9CA3AF] shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.98 }}
                      onClick={() => onOpenAuth('signup')}
                      className={`w-full h-10 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                        isPro
                          ? 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                          : 'border border-white/[0.14] text-[#F4F3EF] hover:bg-white/[0.06]'
                      }`}
                    >
                      {t.getStarted}
                    </motion.button>
                  </motion.div>
                );
              })}
            </div>
          </section>

          {/* Windows Desktop section */}
          <section
            id="download"
            className="max-w-[1200px] mx-auto px-5 sm:px-8 py-20 border-t border-white/[0.08]"
          >
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
              className="flex flex-col lg:flex-row lg:items-center justify-between gap-8"
            >
              <div className="space-y-2.5 max-w-xl">
                <p className="text-xs font-medium text-[#9CA3AF]">{t.downloadLabel}</p>
                <h2
                  className="font-editorial text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-[#F4F3EF]"
                  style={{ textWrap: 'balance' }}
                >
                  {t.downloadTitle}
                </h2>
                <p className="text-[15px] text-[#9CA3AF] leading-relaxed">{t.downloadBody}</p>
                <p className="text-xs text-[#7A7F8B]">{t.downloadMeta}</p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                {desktopInfo.available && desktopInfo.url ? (
                  <motion.a
                    whileTap={{ scale: 0.97 }}
                    href={desktopInfo.url}
                    download={desktopInfo.filename}
                    className="inline-flex items-center gap-2 h-11 px-5 rounded-xl text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] transition-colors whitespace-nowrap shrink-0"
                  >
                    <Download className="w-4 h-4" />
                    <span>{t.downloadReady}</span>
                  </motion.a>
                ) : (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={onOpenDownloads}
                    className="inline-flex items-center gap-2 h-11 px-5 rounded-xl text-sm font-medium text-[#F4F3EF] border border-white/[0.14] hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>{t.downloadFallback}</span>
                  </motion.button>
                )}
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => onOpenAuth('signup')}
                  className="group inline-flex items-center gap-2 h-11 px-4 rounded-xl text-sm font-medium text-[#9CA3AF] hover:text-[#F4F3EF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{t.startFree}</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </motion.button>
              </div>
            </motion.div>
          </section>

          {/* FAQ with smooth accordion animation */}
          <section
            id="faq"
            className="max-w-[1200px] mx-auto px-5 sm:px-8 py-20 border-t border-white/[0.08]"
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
                className="lg:col-span-4 space-y-2"
              >
                <p className="text-xs font-medium text-[#9CA3AF]">{t.faqLabel}</p>
                <h2 className="font-editorial text-3xl font-medium tracking-[-0.02em] text-[#F4F3EF]">
                  {t.faqTitle}
                </h2>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.5, delay: 0.06, ease: EASE_OUT_EXPO }}
                className="lg:col-span-8 divide-y divide-white/[0.08] border-y border-white/[0.08]"
              >
                {t.faqs.map((item, idx) => {
                  const isOpen = openFaq === idx;
                  return (
                    <div key={`${lang}-faq-${idx}`}>
                      <button
                        type="button"
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer group"
                        aria-expanded={isOpen}
                      >
                        <span className="text-[15.5px] font-medium text-[#F4F3EF] group-hover:text-white transition-colors">
                          {item.q}
                        </span>
                        <motion.span
                          animate={{ rotate: isOpen ? 180 : 0 }}
                          transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                          className="shrink-0"
                        >
                          <ChevronDown
                            className={`w-4 h-4 transition-colors ${
                              isOpen ? 'text-[#F4F3EF]' : 'text-[#8B8F9A]'
                            }`}
                          />
                        </motion.span>
                      </button>
                      <AnimatePresence initial={false}>
                        {isOpen && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                            className="overflow-hidden"
                          >
                            <p className="pb-5 text-sm leading-relaxed text-[#9CA3AF] max-w-[65ch]">
                              {item.a}
                            </p>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </motion.div>
            </div>
          </section>
        </main>

        {/* Quiet Footer */}
        <footer className="border-t border-white/[0.08] bg-[#0E1014]">
          <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-9 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="flex items-center gap-2.5 text-sm text-[#9CA3AF]">
              <EasyMark size={20} />
              <span className="font-medium text-[#F4F3EF]">EasyAI</span>
              <span aria-hidden="true">·</span>
              <span className="text-xs">{t.footerNote}</span>
            </div>

            <div className="flex flex-wrap items-center gap-6 text-xs text-[#8B8F9A]">
              <a href="#features" className="hover:text-[#F4F3EF] transition-colors">
                {t.nav.features}
              </a>
              <a href="#pricing" className="hover:text-[#F4F3EF] transition-colors">
                {t.nav.pricing}
              </a>
              <a href="#download" className="hover:text-[#F4F3EF] transition-colors">
                {t.nav.download}
              </a>
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="hover:text-[#F4F3EF] transition-colors cursor-pointer"
              >
                {t.login}
              </button>
              <span className="text-[#6B7280]">easyaicode.nl</span>
            </div>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
};
