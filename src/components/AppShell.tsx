import React, { useState } from 'react';
import {
  LayoutDashboard,
  FilePlus2,
  ScanLine,
  Grid2x2Plus,
  History,
  TrendingUp,
  Gauge,
  Settings,
  Search,
  Bell,
  HelpCircle,
  Menu,
  X,
  LogOut,
  ChevronDown,
  AlertCircle,
  Sun,
  Moon,
  Monitor,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { GlobalFooter } from './GlobalFooter';
import { LanguageQuickToggle } from './QuickControls';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useLanguage } from '../contexts/LanguageContext';
import type { EvaluationRecord } from '../shared/types';

export type AppRoute =
  | 'dashboard'
  | 'new-evaluation'
  | 'omr-evaluation'
  | 'omr-generator'
  | 'history'
  | 'analytics'
  | 'usage'
  | 'settings'
  | 'report';

interface AppShellProps {
  activeRoute: AppRoute;
  pageTitle: string;
  breadcrumb?: string;
  onNavigate: (route: AppRoute, evalId?: string) => void;
  evaluations: EvaluationRecord[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: AppRoute;
  en: string;
  hi: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', en: 'Dashboard', hi: 'डैशबोर्ड', icon: LayoutDashboard },
  { id: 'new-evaluation', en: 'New Evaluation', hi: 'नया मूल्यांकन', icon: FilePlus2 },
  { id: 'omr-evaluation', en: 'OMR Evaluation', hi: 'OMR मूल्यांकन', icon: ScanLine },
  { id: 'omr-generator', en: 'OMR Sheet Generator', hi: 'OMR शीट जनरेटर', icon: Grid2x2Plus },
  { id: 'history', en: 'Evaluation History', hi: 'मूल्यांकन इतिहास', icon: History },
  { id: 'analytics', en: 'Performance Analytics', hi: 'प्रदर्शन विश्लेषण', icon: TrendingUp },
  { id: 'usage', en: 'Usage & Access', hi: 'उपयोग और पहुंच', icon: Gauge },
  { id: 'settings', en: 'Settings', hi: 'सेटिंग्स', icon: Settings },
];

export function AppShell({
  activeRoute,
  pageTitle,
  breadcrumb,
  onNavigate,
  evaluations,
  searchQuery,
  onSearchChange,
  children,
}: AppShellProps) {
  const { user, profile, logout, updateThemePreference } = useAuth();
  const { themePreference } = useTheme();
  const { language, setLanguage, tr } = useLanguage();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const reviewItems = evaluations.filter((e) => e.status === 'needs_review' || e.flaggedCount > 0);
  const displayName = profile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'Educator';
  const initials = displayName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleNav = (route: AppRoute) => {
    onNavigate(route);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[#F5FAF9] dark:bg-[#071D22] text-[#183238] dark:text-[#F0F7F6] transition-colors duration-150">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[252px] lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#071D22] no-print z-30">
        <div className="h-16 flex items-center px-5 border-b border-[#DCEBE9] dark:border-[#245058]">
          <button
            type="button"
            onClick={() => handleNav('dashboard')}
            className="focus-visible:outline-2 focus-visible:outline-[#087F8C] rounded-lg"
          >
            <BrandLogo />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              activeRoute === item.id || (activeRoute === 'report' && item.id === 'history');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#E3F5F2] text-[#075B66] dark:bg-[#16434A] dark:text-[#8BD8CE]'
                    : 'text-[#637C80] hover:bg-[#F5FAF9] hover:text-[#183238] dark:text-[#A2B9B8] dark:hover:bg-[#0B272D] dark:hover:text-[#F0F7F6]'
                }`}
              >
                <Icon
                  className={`w-[18px] h-[18px] shrink-0 ${
                    isActive
                      ? 'text-[#087F8C] dark:text-[#25A6A0]'
                      : 'text-[#087F8C]/80 dark:text-[#8BD8CE]/75'
                  }`}
                />
                <span className="truncate">{tr(item.en, item.hi)}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#DCEBE9] dark:border-[#245058]">
          <div className="rounded-xl bg-[#FFF8E7] dark:bg-[#3B3320] border border-[#F4C95D]/40 px-3.5 py-3">
            <p className="text-xs font-semibold text-[#183238] dark:text-[#F4C95D]">
              {tr('CBSE & BSEB Ready', 'CBSE और BSEB के लिए तैयार')}
            </p>
            <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] mt-1 leading-relaxed">
              {tr(
                'Classes 9–12 rubrics & custom OMR fiducial grading active.',
                'कक्षा 9–12 रूब्रिक और कस्टम OMR ग्रेडिंग सक्रिय है।'
              )}
            </p>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden no-print">
          <div
            className="fixed inset-0 bg-[#071D22]/50 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 w-72 bg-white dark:bg-[#071D22] border-r border-[#DCEBE9] dark:border-[#245058] flex flex-col z-10">
            <div className="h-16 flex items-center justify-between px-5 border-b border-[#DCEBE9] dark:border-[#245058]">
              <BrandLogo />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 rounded-lg text-[#637C80] hover:bg-[#F5FAF9] dark:text-[#A2B9B8] dark:hover:bg-[#10343B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeRoute === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNav(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[#E3F5F2] text-[#075B66] dark:bg-[#16434A] dark:text-[#8BD8CE]'
                        : 'text-[#637C80] hover:bg-[#F5FAF9] dark:text-[#A2B9B8] dark:hover:bg-[#0B272D]'
                    }`}
                  >
                    <Icon className="w-[18px] h-[18px] shrink-0 text-[#087F8C] dark:text-[#25A6A0]" />
                    <span>{tr(item.en, item.hi)}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Wrapper */}
      <div className="flex-1 lg:pl-[252px] flex flex-col min-h-screen min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 h-16 bg-white/95 dark:bg-[#0B272D]/95 backdrop-blur-sm border-b border-[#DCEBE9] dark:border-[#245058] px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-1 rounded-lg text-[#183238] dark:text-[#F0F7F6] hover:bg-[#F5FAF9] dark:hover:bg-[#10343B]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              {breadcrumb && (
                <p className="text-[11px] font-medium text-[#637C80] dark:text-[#A2B9B8] truncate">
                  {breadcrumb}
                </p>
              )}
              <h1 className="text-base sm:text-lg font-semibold text-[#183238] dark:text-[#F0F7F6] truncate">
                {pageTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Language Switch */}
            <LanguageQuickToggle />

            {/* Search */}
            <div className="hidden md:flex items-center relative w-52 lg:w-60">
              <Search className="w-4 h-4 text-[#637C80] dark:text-[#A2B9B8] absolute left-3 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  onSearchChange(e.target.value);
                  if (activeRoute !== 'history' && e.target.value.trim().length > 0) {
                    onNavigate('history');
                  }
                }}
                placeholder={tr('Search exams or subjects...', 'परीक्षा या विषय खोजें...')}
                aria-label={tr('Search evaluations', 'मूल्यांकन खोजें')}
                className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg border border-[#DCEBE9] dark:border-[#245058] bg-[#F5FAF9] dark:bg-[#10343B] text-[#183238] dark:text-[#F0F7F6] placeholder:text-[#637C80] dark:placeholder:text-[#A2B9B8] focus:outline-none focus:ring-2 focus:ring-[#087F8C]/40"
              />
            </div>

            {/* Review Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setHelpOpen(false);
                  setProfileOpen(false);
                }}
                aria-label="Flagged evaluations requiring review"
                className="relative p-2 rounded-lg text-[#637C80] hover:text-[#183238] hover:bg-[#F5FAF9] dark:text-[#A2B9B8] dark:hover:text-[#F0F7F6] dark:hover:bg-[#10343B] transition-colors"
              >
                <Bell className="w-[18px] h-[18px]" />
                {reviewItems.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#F4C95D]" />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] shadow-lg p-3 z-40">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#DCEBE9] dark:border-[#245058]">
                    <span className="text-xs font-semibold text-[#183238] dark:text-[#F0F7F6]">
                      {tr('Manual Review Queue', 'मैनुअल समीक्षा कतार')}
                    </span>
                    <span className="text-xs text-[#637C80] dark:text-[#A2B9B8] tabular-nums">
                      {reviewItems.length} {tr('pending', 'लंबित')}
                    </span>
                  </div>
                  {reviewItems.length === 0 ? (
                    <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] py-3 text-center">
                      {tr(
                        'All evaluated papers are verified with no flagged items.',
                        'सभी मूल्यांकित उत्तर पुस्तिकाएं सत्यापित हैं।'
                      )}
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-60 overflow-y-auto">
                      {reviewItems.slice(0, 5).map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            onNavigate('report', ev.id);
                          }}
                          className="w-full text-left flex items-start gap-2.5 p-2 rounded-lg hover:bg-[#F5FAF9] dark:hover:bg-[#16434A] transition-colors"
                        >
                          <AlertCircle className="w-4 h-4 text-[#D99B26] shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-[#183238] dark:text-[#F0F7F6] truncate">
                              {ev.examName}
                            </p>
                            <p className="text-[11px] text-[#637C80] dark:text-[#A2B9B8]">
                              {ev.flaggedCount} flagged question(s) · {ev.subject}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Help */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setHelpOpen((v) => !v);
                  setNotifOpen(false);
                  setProfileOpen(false);
                }}
                aria-label="Evaluation guidelines and help"
                className="p-2 rounded-lg text-[#637C80] hover:text-[#183238] hover:bg-[#F5FAF9] dark:text-[#A2B9B8] dark:hover:text-[#F0F7F6] dark:hover:bg-[#10343B] transition-colors"
              >
                <HelpCircle className="w-[18px] h-[18px]" />
              </button>

              {helpOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] shadow-lg p-4 z-40">
                  <h3 className="text-sm font-semibold text-[#183238] dark:text-[#F0F7F6] mb-2">
                    {tr('Evaluation Guidelines', 'मूल्यांकन दिशानिर्देश')}
                  </h3>
                  <ul className="text-xs text-[#637C80] dark:text-[#A2B9B8] space-y-2 leading-relaxed">
                    <li>• {tr('Upload PDF, JPG, JPEG, or PNG files up to 20 MB.', '20 MB तक PDF, JPG, JPEG या PNG फ़ाइलें अपलोड करें।')}</li>
                    <li>• {tr('Attach an official marking scheme when available for strict step-wise grading.', 'सटीक चरण-वार अंकन के लिए उपलब्ध होने पर आधिकारिक अंक योजना संलग्न करें।')}</li>
                    <li>• {tr('Unclear handwriting or double-marked OMR bubbles are flagged for manual review rather than guessed.', 'अस्पष्ट लिखावट या दोहरे OMR बबल को अनुमान लगाने के बजाय मैनुअल समीक्षा के लिए चिह्नित किया जाता है।')}</li>
                    <li>• {tr('You can override any AI-assigned score from the Detailed Report view.', 'आप विस्तृत रिपोर्ट दृश्य से किसी भी AI-दिए गए अंक को बदल सकते हैं।')}</li>
                  </ul>
                </div>
              )}
            </div>

            {/* User Profile Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                  setHelpOpen(false);
                }}
                className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl border border-[#DCEBE9] dark:border-[#245058] hover:bg-[#F5FAF9] dark:hover:bg-[#10343B] transition-colors"
              >
                <span className="w-7 h-7 rounded-lg bg-[#087F8C] dark:bg-[#25A6A0] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                  {initials}
                </span>
                <span className="hidden sm:inline text-xs font-medium text-[#183238] dark:text-[#F0F7F6] max-w-[120px] truncate">
                  {displayName}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[#637C80] dark:text-[#A2B9B8]" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] shadow-lg p-2 z-40">
                  <div className="px-3 py-2 border-b border-[#DCEBE9] dark:border-[#245058] mb-1.5">
                    <p className="text-sm font-medium text-[#183238] dark:text-[#F0F7F6] truncate">
                      {displayName}
                    </p>
                    <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] truncate">
                      {user?.email}
                    </p>
                  </div>

                  <div className="px-3 py-2">
                    <p className="text-[11px] font-medium text-[#637C80] dark:text-[#A2B9B8] mb-1.5">
                      {tr('Appearance', 'थीम (दिखावट)')}
                    </p>
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#F5FAF9] dark:bg-[#0B272D]">
                      {(
                        [
                          { id: 'light', label: tr('Light', 'लाइट'), icon: Sun },
                          { id: 'dark', label: tr('Dark', 'डार्क'), icon: Moon },
                          { id: 'system', label: tr('Auto', 'ऑटो'), icon: Monitor },
                        ] as const
                      ).map((opt) => {
                        const Icon = opt.icon;
                        const active = themePreference === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateThemePreference(opt.id)}
                            className={`flex items-center justify-center gap-1 py-1 rounded-md text-xs font-medium transition-colors ${
                              active
                                ? 'bg-white dark:bg-[#16434A] text-[#075B66] dark:text-[#8BD8CE] shadow-xs'
                                : 'text-[#637C80] dark:text-[#A2B9B8]'
                            }`}
                          >
                            <Icon className="w-3 h-3" />
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="px-3 py-2">
                    <p className="text-[11px] font-medium text-[#637C80] dark:text-[#A2B9B8] mb-1.5">
                      {tr('Language / भाषा', 'भाषा / Language')}
                    </p>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#F5FAF9] dark:bg-[#0B272D]">
                      <button
                        type="button"
                        onClick={() => setLanguage('en')}
                        className={`py-1 rounded-md text-xs font-medium transition-colors ${
                          language === 'en'
                            ? 'bg-white dark:bg-[#16434A] text-[#075B66] dark:text-[#8BD8CE] shadow-xs'
                            : 'text-[#637C80] dark:text-[#A2B9B8]'
                        }`}
                      >
                        English
                      </button>
                      <button
                        type="button"
                        onClick={() => setLanguage('hi')}
                        className={`py-1 rounded-md text-xs font-medium transition-colors ${
                          language === 'hi'
                            ? 'bg-white dark:bg-[#16434A] text-[#075B66] dark:text-[#8BD8CE] shadow-xs'
                            : 'text-[#637C80] dark:text-[#A2B9B8]'
                        }`}
                      >
                        हिन्दी
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      onNavigate('settings');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-[#183238] dark:text-[#F0F7F6] hover:bg-[#F5FAF9] dark:hover:bg-[#16434A] transition-colors"
                  >
                    <Settings className="w-4 h-4 text-[#087F8C] dark:text-[#8BD8CE]" />
                    <span>{tr('Profile & Settings', 'प्रोफ़ाइल और सेटिंग्स')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      setProfileOpen(false);
                      await logout();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-[#D96C64] dark:text-[#F08A80] hover:bg-[#FFF5F4] dark:hover:bg-[#3A1F21] transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>{tr('Sign Out', 'साइन आउट')}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1280px] w-full mx-auto">
          {children}
        </main>

        <GlobalFooter />
      </div>
    </div>
  );
}
