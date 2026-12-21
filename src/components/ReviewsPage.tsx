import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Globe,
  Menu,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { EasyMark } from './EasyMark';
import { LandingLang } from './LandingPage';

interface ReviewsPageProps {
  initialLanguage?: LandingLang;
  isSignedIn?: boolean;
  authorName?: string;
  authorEmail?: string;
  autoOpenComposer?: boolean;
  onComposerOpened?: () => void;
  onLanguageChange?: (lang: LandingLang) => void;
  onBackHome: (sectionId?: 'features' | 'pricing' | 'download' | 'faq') => void;
  onOpenAuth: (mode: 'login' | 'signup', forReview?: boolean) => void;
  onOpenWorkspace?: () => void;
}

interface SavedReview {
  id: string;
  name: string;
  role: string;
  rating: number;
  text: string;
  createdAt: string;
  authorEmail?: string;
}

const REVIEWS_STORAGE_KEY = 'easyai_reviews_v1';
const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

const LANGUAGE_OPTIONS: Array<{ id: LandingLang; code: string; label: string }> = [
  { id: 'en', code: 'EN', label: 'English' },
  { id: 'nl', code: 'NL', label: 'Nederlands' },
  { id: 'de', code: 'DE', label: 'Deutsch' },
  { id: 'fr', code: 'FR', label: 'Français' },
  { id: 'es', code: 'ES', label: 'Español' },
];

interface ReviewsCopy {
  nav: { features: string; pricing: string; reviews: string; download: string; faq: string };
  login: string;
  startFree: string;
  openWorkspace: string;
  backToHome: string;
  switchLanguageAria: string;
  kicker: string;
  title: string;
  subtitle: string;
  writeBtn: string;
  cancelBtn: string;
  emptyTitle: string;
  emptyBody: string;
  averageLabel: string;
  countSingular: string;
  countPlural: string;
  nameLabel: string;
  namePlaceholder: string;
  roleLabel: string;
  rolePlaceholder: string;
  ratingLabel: string;
  textLabel: string;
  textPlaceholder: string;
  submitBtn: string;
  errorRequired: string;
  deleteAria: string;
  authGateTitle: string;
  authGateBody: string;
  createAccountBtn: string;
  postingAs: string;
  footerNote: string;
  footerProductLabel: string;
  footerAccountLabel: string;
  copyright: string;
}

const REVIEWS_COPY: Record<LandingLang, ReviewsCopy> = {
  en: {
    nav: { features: 'Features', pricing: 'Pricing', reviews: 'Reviews', download: 'Windows', faq: 'FAQ' },
    login: 'Log in',
    startFree: 'Start free',
    openWorkspace: 'Open workspace',
    backToHome: 'Back to home',
    switchLanguageAria: 'Switch language',
    kicker: 'Reviews',
    title: 'What people say about EasyAI.',
    subtitle: 'Honest notes shared by people using EasyAI across web and Windows.',
    writeBtn: 'Write a review',
    cancelBtn: 'Cancel',
    emptyTitle: 'No reviews yet.',
    emptyBody: 'Be the first to share how you use EasyAI day to day.',
    averageLabel: 'Average rating',
    countSingular: 'review',
    countPlural: 'reviews',
    nameLabel: 'Name',
    namePlaceholder: 'Your name',
    roleLabel: 'Role (optional)',
    rolePlaceholder: 'Developer, designer, student…',
    ratingLabel: 'Rating',
    textLabel: 'Your review',
    textPlaceholder: 'Share what works well for you in EasyAI…',
    submitBtn: 'Publish review',
    errorRequired: 'Please enter your name and a short review.',
    deleteAria: 'Remove review',
    authGateTitle: 'Account required to post a review.',
    authGateBody: 'Log in to your EasyAI account or create a free one to share your experience.',
    createAccountBtn: 'Create account',
    postingAs: 'Posting as',
    footerNote: 'Calm AI workspace for web and Windows.',
    footerProductLabel: 'Product',
    footerAccountLabel: 'Account',
    copyright: '© 2026 EasyAI',
  },
  nl: {
    nav: { features: 'Functies', pricing: 'Prijzen', reviews: 'Reviews', download: 'Windows', faq: 'FAQ' },
    login: 'Inloggen',
    startFree: 'Gratis starten',
    openWorkspace: 'Open workspace',
    backToHome: 'Terug naar home',
    switchLanguageAria: 'Taal wisselen',
    kicker: 'Reviews',
    title: 'Wat mensen vinden van EasyAI.',
    subtitle: 'Eerlijke ervaringen van gebruikers van EasyAI op web en Windows.',
    writeBtn: 'Schrijf een review',
    cancelBtn: 'Annuleren',
    emptyTitle: 'Nog geen reviews.',
    emptyBody: 'Wees de eerste die deelt hoe je EasyAI gebruikt.',
    averageLabel: 'Gemiddelde score',
    countSingular: 'review',
    countPlural: 'reviews',
    nameLabel: 'Naam',
    namePlaceholder: 'Je naam',
    roleLabel: 'Rol (optioneel)',
    rolePlaceholder: 'Developer, designer, student…',
    ratingLabel: 'Beoordeling',
    textLabel: 'Je review',
    textPlaceholder: 'Vertel kort wat je van EasyAI vindt…',
    submitBtn: 'Review plaatsen',
    errorRequired: 'Vul je naam en een korte review in.',
    deleteAria: 'Review verwijderen',
    authGateTitle: 'Account vereist om een review te plaatsen.',
    authGateBody: 'Log in op je EasyAI-account of maak gratis een account aan om je ervaring te delen.',
    createAccountBtn: 'Account aanmaken',
    postingAs: 'Geplaatst als',
    footerNote: 'Rustige AI-workspace voor web en Windows.',
    footerProductLabel: 'Product',
    footerAccountLabel: 'Account',
    copyright: '© 2026 EasyAI',
  },
  de: {
    nav: { features: 'Funktionen', pricing: 'Preise', reviews: 'Reviews', download: 'Windows', faq: 'FAQ' },
    login: 'Anmelden',
    startFree: 'Kostenlos starten',
    openWorkspace: 'Workspace öffnen',
    backToHome: 'Zurück zur Startseite',
    switchLanguageAria: 'Sprache wechseln',
    kicker: 'Reviews',
    title: 'Was Nutzer über EasyAI sagen.',
    subtitle: 'Ehrliche Eindrücke von Menschen, die EasyAI im Web und unter Windows nutzen.',
    writeBtn: 'Bewertung schreiben',
    cancelBtn: 'Abbrechen',
    emptyTitle: 'Noch keine Bewertungen.',
    emptyBody: 'Teile als Erster, wie du EasyAI im Alltag einsetzt.',
    averageLabel: 'Durchschnitt',
    countSingular: 'Bewertung',
    countPlural: 'Bewertungen',
    nameLabel: 'Name',
    namePlaceholder: 'Dein Name',
    roleLabel: 'Rolle (optional)',
    rolePlaceholder: 'Entwickler, Designer, Student…',
    ratingLabel: 'Bewertung',
    textLabel: 'Deine Bewertung',
    textPlaceholder: 'Erzähle kurz, was dir an EasyAI gefällt…',
    submitBtn: 'Bewertung veröffentlichen',
    errorRequired: 'Bitte gib deinen Namen und eine kurze Bewertung ein.',
    deleteAria: 'Bewertung entfernen',
    authGateTitle: 'Konto erforderlich, um eine Bewertung zu schreiben.',
    authGateBody: 'Melde dich mit deinem EasyAI-Konto an oder erstelle kostenlos eines, um deine Erfahrung zu teilen.',
    createAccountBtn: 'Konto erstellen',
    postingAs: 'Veröffentlicht als',
    footerNote: 'Ruhiger KI-Workspace für Web und Windows.',
    footerProductLabel: 'Produkt',
    footerAccountLabel: 'Konto',
    copyright: '© 2026 EasyAI',
  },
  fr: {
    nav: { features: 'Fonctions', pricing: 'Tarifs', reviews: 'Avis', download: 'Windows', faq: 'FAQ' },
    login: 'Connexion',
    startFree: 'Commencer',
    openWorkspace: 'Ouvrir l’espace',
    backToHome: 'Retour à l’accueil',
    switchLanguageAria: 'Changer de langue',
    kicker: 'Avis',
    title: 'Ce que pensent les utilisateurs.',
    subtitle: 'Des retours sincères de personnes qui utilisent EasyAI sur le web et Windows.',
    writeBtn: 'Écrire un avis',
    cancelBtn: 'Annuler',
    emptyTitle: 'Aucun avis pour le moment.',
    emptyBody: 'Soyez le premier à partager votre expérience avec EasyAI.',
    averageLabel: 'Note moyenne',
    countSingular: 'avis',
    countPlural: 'avis',
    nameLabel: 'Nom',
    namePlaceholder: 'Votre nom',
    roleLabel: 'Rôle (optionnel)',
    rolePlaceholder: 'Développeur, designer, étudiant…',
    ratingLabel: 'Note',
    textLabel: 'Votre avis',
    textPlaceholder: 'Partagez ce que vous appréciez dans EasyAI…',
    submitBtn: 'Publier l’avis',
    errorRequired: 'Veuillez saisir votre nom et un court avis.',
    deleteAria: 'Supprimer l’avis',
    authGateTitle: 'Compte requis pour publier un avis.',
    authGateBody: 'Connectez-vous à votre compte EasyAI ou créez-en un gratuitement pour partager votre expérience.',
    createAccountBtn: 'Créer un compte',
    postingAs: 'Publié en tant que',
    footerNote: 'Espace IA apaisé pour le web et Windows.',
    footerProductLabel: 'Produit',
    footerAccountLabel: 'Compte',
    copyright: '© 2026 EasyAI',
  },
  es: {
    nav: { features: 'Funciones', pricing: 'Precios', reviews: 'Reseñas', download: 'Windows', faq: 'FAQ' },
    login: 'Entrar',
    startFree: 'Empezar gratis',
    openWorkspace: 'Abrir espacio',
    backToHome: 'Volver al inicio',
    switchLanguageAria: 'Cambiar idioma',
    kicker: 'Reseñas',
    title: 'Lo que dicen quienes usan EasyAI.',
    subtitle: 'Opiniones honestas de personas que trabajan con EasyAI en web y Windows.',
    writeBtn: 'Escribir reseña',
    cancelBtn: 'Cancelar',
    emptyTitle: 'Todavía no hay reseñas.',
    emptyBody: 'Sé el primero en contar cómo usas EasyAI en tu día a día.',
    averageLabel: 'Puntuación media',
    countSingular: 'reseña',
    countPlural: 'reseñas',
    nameLabel: 'Nombre',
    namePlaceholder: 'Tu nombre',
    roleLabel: 'Rol (opcional)',
    rolePlaceholder: 'Desarrollador, diseñador, estudiante…',
    ratingLabel: 'Valoración',
    textLabel: 'Tu reseña',
    textPlaceholder: 'Comparte qué es lo que más te ayuda en EasyAI…',
    submitBtn: 'Publicar reseña',
    errorRequired: 'Por favor escribe tu nombre y una breve reseña.',
    deleteAria: 'Eliminar reseña',
    authGateTitle: 'Necesitas una cuenta para publicar una reseña.',
    authGateBody: 'Inicia sesión en tu cuenta de EasyAI o crea una gratis para compartir tu experiencia.',
    createAccountBtn: 'Crear cuenta',
    postingAs: 'Publicando como',
    footerNote: 'Espacio de IA tranquilo para web y Windows.',
    footerProductLabel: 'Producto',
    footerAccountLabel: 'Cuenta',
    copyright: '© 2026 EasyAI',
  },
};

export const ReviewsPage: React.FC<ReviewsPageProps> = ({
  initialLanguage = 'en',
  isSignedIn = false,
  authorName = '',
  authorEmail = '',
  autoOpenComposer = false,
  onComposerOpened,
  onLanguageChange,
  onBackHome,
  onOpenAuth,
  onOpenWorkspace,
}) => {
  const [lang, setLang] = useState<LandingLang>(initialLanguage);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const [reviews, setReviews] = useState<SavedReview[]>(() => {
    try {
      const raw = window.localStorage.getItem(REVIEWS_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [formOpen, setFormOpen] = useState(false);
  const [authGateOpen, setAuthGateOpen] = useState(false);
  const [name, setName] = useState(authorName);
  const [role, setRole] = useState('');
  const [rating, setRating] = useState(5);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLang(initialLanguage);
  }, [initialLanguage]);

  useEffect(() => {
    if (isSignedIn) {
      setAuthGateOpen(false);
      if (authorName) {
        setName((prev) => prev.trim() ? prev : authorName);
      }
    } else {
      setFormOpen(false);
    }
  }, [isSignedIn, authorName]);

  useEffect(() => {
    if (isSignedIn && autoOpenComposer) {
      setFormOpen(true);
      setAuthGateOpen(false);
      setError(null);
      if (authorName) {
        setName((prev) => prev.trim() ? prev : authorName);
      }
      onComposerOpened?.();
    }
  }, [isSignedIn, autoOpenComposer, authorName, onComposerOpened]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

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

  const t = REVIEWS_COPY[lang];

  const handleSelectLang = (next: LandingLang) => {
    setLang(next);
    setLangMenuOpen(false);
    onLanguageChange?.(next);
  };

  const persistReviews = (next: SavedReview[]) => {
    setReviews(next);
    try {
      window.localStorage.setItem(REVIEWS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      setFormOpen(false);
      setAuthGateOpen(true);
      onOpenAuth('signup', true);
      return;
    }
    const cleanedName = (name.trim() || authorName.trim());
    const cleanedText = text.trim();
    if (!cleanedName || !cleanedText) {
      setError(t.errorRequired);
      return;
    }
    const locale =
      lang === 'nl'
        ? 'nl-NL'
        : lang === 'de'
          ? 'de-DE'
          : lang === 'fr'
            ? 'fr-FR'
            : lang === 'es'
              ? 'es-ES'
              : 'en-US';
    const created: SavedReview = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: cleanedName,
      role: role.trim(),
      rating,
      text: cleanedText,
      createdAt: new Date().toLocaleDateString(locale, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      authorEmail: authorEmail || undefined,
    };
    persistReviews([created, ...reviews]);
    setName(authorName);
    setRole('');
    setRating(5);
    setText('');
    setError(null);
    setFormOpen(false);
  };

  const handleDelete = (id: string) => {
    if (!isSignedIn || !authorEmail) return;
    persistReviews(
      reviews.filter((item) => !(item.id === id && item.authorEmail === authorEmail))
    );
  };

  const averageRating =
    reviews.length > 0
      ? (reviews.reduce((sum, item) => sum + item.rating, 0) / reviews.length).toFixed(1)
      : null;

  const navItems: Array<{
    id: 'features' | 'pricing' | 'reviews' | 'download' | 'faq';
    label: string;
  }> = [
    { id: 'features', label: t.nav.features },
    { id: 'pricing', label: t.nav.pricing },
    { id: 'reviews', label: t.nav.reviews },
    { id: 'download', label: t.nav.download },
    { id: 'faq', label: t.nav.faq },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen w-full bg-[#111317] text-[#F4F3EF] flex flex-col overflow-x-clip">
        {/* Top Bar — matches homepage capsule with Reviews active */}
        <header
          className={`sticky top-0 z-30 transition-[padding,background-color] duration-300 ${
            scrolled ? 'px-3 sm:px-6 pt-3' : 'px-0 pt-0'
          }`}
        >
          <div
            className={`relative mx-auto overflow-visible transition-[max-width,border-radius,border-color,background-color,box-shadow] duration-300 ${
              scrolled
                ? 'max-w-[1140px] rounded-2xl border border-white/[0.11] bg-[#16181D]/92 backdrop-blur-md shadow-[0_14px_40px_-20px_rgba(0,0,0,0.9)]'
                : 'max-w-full rounded-none border-b border-white/[0.08] bg-[#111317]/95 backdrop-blur-sm'
            }`}
          >
            <div className="max-w-[1200px] mx-auto px-5 sm:px-7 h-16 flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => onBackHome()}
                className="group flex items-center gap-2.5 text-[16.5px] font-semibold tracking-tight text-[#F4F3EF] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-lg pr-1"
              >
                <span className="transition-transform duration-200 group-hover:scale-105">
                  <EasyMark size={26} />
                </span>
                <span>EasyAI</span>
              </button>

              <nav
                aria-label="Primary navigation"
                className="hidden md:flex items-center gap-0.5 p-1 rounded-full border border-white/[0.07] bg-white/[0.025]"
              >
                {navItems.map((item) => {
                  const isActive = item.id === 'reviews';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (item.id === 'reviews') {
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                          return;
                        }
                        onBackHome(item.id);
                      }}
                      className={`relative px-4 py-1.5 rounded-full text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive ? 'text-[#F4F3EF]' : 'text-[#9CA3AF] hover:text-[#E5E7EB]'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="reviewsNavPill"
                          className="absolute inset-0 rounded-full bg-white/[0.08] border border-white/[0.08]"
                        />
                      )}
                      <span className="relative z-10">{item.label}</span>
                    </button>
                  );
                })}
              </nav>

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

                {isSignedIn && onOpenWorkspace ? (
                  <button
                    type="button"
                    onClick={onOpenWorkspace}
                    className="group inline-flex items-center gap-1.5 h-9 px-4 rounded-lg text-[13.5px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>{t.openWorkspace}</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onOpenAuth('login')}
                      className="h-9 px-3.5 rounded-lg text-[13.5px] font-medium text-[#E5E7EB] hover:text-white hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {t.login}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenAuth('signup')}
                      className="group inline-flex items-center gap-1.5 h-9 px-4 rounded-lg text-[13.5px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>{t.startFree}</span>
                      <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                    </button>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-white/[0.1] text-[#F4F3EF] hover:bg-white/[0.05] transition-colors cursor-pointer"
                aria-label="Toggle menu"
                aria-expanded={mobileMenuOpen}
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>

            <AnimatePresence initial={false}>
              {mobileMenuOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                  className="md:hidden overflow-hidden border-t border-white/[0.08] bg-[#16181D]"
                >
                  <div className="px-5 py-4 space-y-3.5">
                    <div className="flex flex-col gap-1 text-sm text-[#D1D5DB]">
                      {navItems.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setMobileMenuOpen(false);
                            if (item.id === 'reviews') return;
                            onBackHome(item.id);
                          }}
                          className={`text-left px-3 py-2 rounded-lg transition-colors cursor-pointer ${
                            item.id === 'reviews'
                              ? 'bg-white/[0.06] text-[#F4F3EF]'
                              : 'hover:bg-white/[0.04]'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 max-w-[1200px] w-full mx-auto px-5 sm:px-8 pt-12 pb-24 lg:pt-16">
          <button
            type="button"
            onClick={() => onBackHome()}
            className="group inline-flex items-center gap-1.5 text-xs font-medium text-[#8B8F9A] hover:text-[#F4F3EF] transition-colors mb-10 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 transition-transform duration-150 group-hover:-translate-x-0.5" />
            <span>{t.backToHome}</span>
          </button>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
            className="flex flex-col md:flex-row md:items-end justify-between gap-8 pb-12 border-b border-white/[0.08]"
          >
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-medium text-[#9CA3AF]">{t.kicker}</p>
              <h1
                className="font-editorial font-medium text-[#F4F3EF] tracking-[-0.025em] leading-[1.08]"
                style={{ fontSize: 'clamp(2.2rem, 4vw, 3.35rem)', textWrap: 'balance' }}
              >
                {t.title}
              </h1>
              <p className="text-[15.5px] leading-[1.65] text-[#9CA3AF] max-w-[54ch]">
                {t.subtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 shrink-0">
              {averageRating && (
                <div className="pr-4 border-r border-white/[0.08] text-left">
                  <p className="text-[22px] font-semibold text-[#F4F3EF] tabular-nums leading-none">
                    {averageRating}
                    <span className="text-sm font-normal text-[#8B8F9A]"> / 5</span>
                  </p>
                  <p className="text-xs text-[#8B8F9A] mt-1 font-mono-tabular">
                    {reviews.length}{' '}
                    {reviews.length === 1 ? t.countSingular : t.countPlural}
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setError(null);
                  if (!isSignedIn) {
                    setAuthGateOpen((v) => !v);
                    return;
                  }
                  setFormOpen((v) => !v);
                }}
                className="inline-flex items-center justify-center h-11 px-5 rounded-xl text-sm font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors whitespace-nowrap cursor-pointer"
              >
                {(isSignedIn ? formOpen : authGateOpen) ? t.cancelBtn : t.writeBtn}
              </button>
            </div>
          </motion.div>

          {/* Account Required Gate for Signed-Out Visitors */}
          <AnimatePresence initial={false}>
            {!isSignedIn && authGateOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                className="overflow-hidden"
              >
                <div className="py-9 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                  <div className="space-y-1.5 max-w-xl">
                    <p className="text-[15.5px] font-medium text-[#F4F3EF]">
                      {t.authGateTitle}
                    </p>
                    <p className="text-sm text-[#9CA3AF] leading-relaxed">
                      {t.authGateBody}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenAuth('login', true)}
                      className="h-10 px-4 rounded-xl border border-white/[0.1] bg-white/[0.02] hover:bg-white/[0.06] text-sm font-medium text-[#E5E7EB] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {t.login}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenAuth('signup', true)}
                      className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-sm font-medium text-white transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <span>{t.createAccountBtn}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Inline Review Composer (Signed-In Accounts Only) */}
          <AnimatePresence initial={false}>
            {isSignedIn && formOpen && (
              <motion.form
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.25, ease: EASE_OUT_EXPO }}
                onSubmit={handleSubmit}
                className="overflow-hidden"
              >
                <div className="py-10 border-b border-white/[0.08] max-w-2xl space-y-4">
                  {authorEmail && (
                    <p className="text-xs text-[#8B8F9A]">
                      {t.postingAs}{' '}
                      <span className="text-[#E5E7EB] font-medium">{authorName || authorEmail}</span>
                    </p>
                  )}
                  {error && <p className="text-xs text-[#FCA5A5]">{error}</p>}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        htmlFor="reviews-page-name"
                        className="block text-xs font-medium text-[#C5C7CE] mb-1.5"
                      >
                        {t.nameLabel}
                      </label>
                      <input
                        id="reviews-page-name"
                        type="text"
                        required
                        maxLength={60}
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder={t.namePlaceholder}
                        className="w-full h-11 px-3.5 rounded-xl border border-white/[0.09] bg-[#16181D] text-sm text-[#F4F3EF] placeholder:text-[#6B7280] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 transition-[border-color,box-shadow]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="reviews-page-role"
                        className="block text-xs font-medium text-[#C5C7CE] mb-1.5"
                      >
                        {t.roleLabel}
                      </label>
                      <input
                        id="reviews-page-role"
                        type="text"
                        maxLength={60}
                        value={role}
                        onChange={(e) => setRole(e.target.value)}
                        placeholder={t.rolePlaceholder}
                        className="w-full h-11 px-3.5 rounded-xl border border-white/[0.09] bg-[#16181D] text-sm text-[#F4F3EF] placeholder:text-[#6B7280] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 transition-[border-color,box-shadow]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-[#C5C7CE]">
                      {t.ratingLabel}
                    </span>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((value) => {
                        const filled = value <= rating;
                        return (
                          <button
                            key={value}
                            type="button"
                            onClick={() => setRating(value)}
                            aria-label={`${value} / 5`}
                            className="p-1.5 rounded-lg hover:bg-white/[0.05] transition-colors cursor-pointer"
                          >
                            <Star
                              className={`w-5 h-5 transition-colors ${
                                filled
                                  ? 'fill-[#F4F3EF] text-[#F4F3EF]'
                                  : 'text-[#6B7280]'
                              }`}
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="reviews-page-text"
                      className="block text-xs font-medium text-[#C5C7CE] mb-1.5"
                    >
                      {t.textLabel}
                    </label>
                    <textarea
                      id="reviews-page-text"
                      rows={4}
                      required
                      maxLength={500}
                      value={text}
                      onChange={(e) => {
                        setText(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder={t.textPlaceholder}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-white/[0.09] bg-[#16181D] text-sm text-[#F4F3EF] placeholder:text-[#6B7280] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 transition-[border-color,box-shadow] resize-none"
                    />
                  </div>

                  <div className="flex items-center gap-3 pt-1">
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center h-10 px-5 rounded-xl text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] transition-colors cursor-pointer"
                    >
                      {t.submitBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFormOpen(false);
                        setError(null);
                      }}
                      className="h-10 px-3 text-sm font-medium text-[#8B8F9A] hover:text-[#F4F3EF] transition-colors cursor-pointer"
                    >
                      {t.cancelBtn}
                    </button>
                  </div>
                </div>
              </motion.form>
            )}
          </AnimatePresence>

          {/* Reviews List or Quiet Empty State */}
          {reviews.length === 0 ? (
            <div className="py-20 text-center space-y-3">
              <p className="font-editorial text-2xl font-medium text-[#F4F3EF]">
                {t.emptyTitle}
              </p>
              <p className="text-[15px] text-[#8B8F9A] max-w-md mx-auto">
                {t.emptyBody}
              </p>
            </div>
          ) : (
            <div className="pt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-12">
              {reviews.map((item) => (
                <article
                  key={item.id}
                  className="pt-6 border-t border-white/[0.09] flex flex-col justify-between gap-6"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-0.5" aria-label={`${item.rating} / 5`}>
                        {[1, 2, 3, 4, 5].map((value) => (
                          <Star
                            key={value}
                            className={`w-3.5 h-3.5 ${
                              value <= item.rating
                                ? 'fill-[#F4F3EF] text-[#F4F3EF]'
                                : 'text-[#4B5563]'
                            }`}
                          />
                        ))}
                      </div>
                      {isSignedIn && authorEmail && item.authorEmail === authorEmail && (
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          aria-label={t.deleteAria}
                          className="p-1 rounded-md text-[#6B7280] hover:text-[#F4F3EF] hover:bg-white/[0.05] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="text-[15.5px] leading-relaxed text-[#E5E7EB]">
                      “{item.text}”
                    </p>
                  </div>

                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-[#F4F3EF] truncate">{item.name}</p>
                      {item.role && (
                        <p className="text-[#8B8F9A] truncate mt-0.5">{item.role}</p>
                      )}
                    </div>
                    <span className="font-mono-tabular text-[#6B7280] whitespace-nowrap shrink-0">
                      {item.createdAt}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </main>

        {/* Quiet 2-Row Editorial Footer */}
        <footer className="border-t border-white/[0.08] bg-[#0C0E12]">
          <div className="max-w-[1200px] mx-auto px-5 sm:px-8 pt-12 pb-8 space-y-10">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
              <div className="md:col-span-6 space-y-3">
                <button
                  type="button"
                  onClick={() => onBackHome()}
                  className="inline-flex items-center gap-2.5 text-[16px] font-semibold tracking-tight text-[#F4F3EF] cursor-pointer"
                >
                  <EasyMark size={22} />
                  <span>EasyAI</span>
                </button>
                <p className="text-sm text-[#8B8F9A] max-w-[36ch] leading-relaxed">
                  {t.footerNote}
                </p>
              </div>

              <div className="md:col-span-3 space-y-3">
                <p className="text-xs font-medium text-[#C5C7CE]">{t.footerProductLabel}</p>
                <ul className="space-y-2 text-[13.5px] text-[#8B8F9A]">
                  <li>
                    <button
                      type="button"
                      onClick={() => onBackHome('features')}
                      className="hover:text-[#F4F3EF] transition-colors cursor-pointer"
                    >
                      {t.nav.features}
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => onBackHome('pricing')}
                      className="hover:text-[#F4F3EF] transition-colors cursor-pointer"
                    >
                      {t.nav.pricing}
                    </button>
                  </li>
                  <li>
                    <span className="text-[#F4F3EF]">{t.nav.reviews}</span>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => onBackHome('download')}
                      className="hover:text-[#F4F3EF] transition-colors cursor-pointer"
                    >
                      {t.nav.download}
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => onBackHome('faq')}
                      className="hover:text-[#F4F3EF] transition-colors cursor-pointer"
                    >
                      {t.nav.faq}
                    </button>
                  </li>
                </ul>
              </div>

              <div className="md:col-span-3 space-y-3">
                <p className="text-xs font-medium text-[#C5C7CE]">{t.footerAccountLabel}</p>
                <ul className="space-y-2 text-[13.5px] text-[#8B8F9A]">
                  <li>
                    <button
                      type="button"
                      onClick={() => {
                        if (isSignedIn && onOpenWorkspace) {
                          onOpenWorkspace();
                        } else {
                          onOpenAuth('login');
                        }
                      }}
                      className="hover:text-[#F4F3EF] transition-colors cursor-pointer"
                    >
                      {isSignedIn ? t.openWorkspace : t.login}
                    </button>
                  </li>
                  {!isSignedIn && (
                    <li>
                      <button
                        type="button"
                        onClick={() => onOpenAuth('signup')}
                        className="hover:text-[#F4F3EF] transition-colors cursor-pointer"
                      >
                        {t.startFree}
                      </button>
                    </li>
                  )}
                </ul>
              </div>
            </div>

            <div className="pt-6 border-t border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-[#6B7280]">
              <div className="flex items-center gap-2.5">
                <span>{t.copyright}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">easyaicode.nl</span>
              </div>

              <div
                className="flex flex-wrap items-center gap-x-3 gap-y-1"
                aria-label={t.switchLanguageAria}
              >
                {LANGUAGE_OPTIONS.map((option) => {
                  const isSelected = option.id === lang;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => handleSelectLang(option.id)}
                      className={`font-mono-tabular transition-colors cursor-pointer ${
                        isSelected
                          ? 'text-[#F4F3EF] font-medium'
                          : 'text-[#6B7280] hover:text-[#C5C7CE]'
                      }`}
                      title={option.label}
                    >
                      {option.code}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
};
