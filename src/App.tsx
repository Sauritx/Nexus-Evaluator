import React, { useCallback, useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ThemeProvider } from './contexts/ThemeContext';
import { LanguageProvider, useLanguage } from './contexts/LanguageContext';
import { ToastProvider } from './contexts/ToastContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { AppShell, type AppRoute } from './components/AppShell';
import { LandingPage } from './pages/LandingPage';
import { AuthPages } from './pages/AuthPages';
import { DashboardPage } from './pages/DashboardPage';
import { NewSubjectiveEvaluationPage } from './pages/NewSubjectiveEvaluationPage';
import { OmrEvaluationPage } from './pages/OmrEvaluationPage';
import { OmrGeneratorPage } from './pages/OmrGeneratorPage';
import { DetailedReportPage } from './pages/DetailedReportPage';
import { EvaluationHistoryPage } from './pages/EvaluationHistoryPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { UsageCreditsPage } from './pages/UsageCreditsPage';
import { SettingsPage } from './pages/SettingsPage';
import {
  getFirestoreUsagePeriod,
  listOmrTemplates,
  listUserEvaluations,
} from './lib/firestoreService';
import type { EvaluationRecord, OmrTemplate, UsageSummary } from './shared/types';

const DEFAULT_USAGE: UsageSummary = {
  monthKey: new Date().toISOString().slice(0, 7),
  subjectiveUsed: 0,
  omrUsed: 0,
  limits: {
    subjectiveMonthlyLimit: null,
    omrMonthlyLimit: null,
    unlimited: true,
    maxSubjectivePages: 50,
    maxOmrPages: 5,
    maxFileSizeBytes: 20 * 1024 * 1024,
  },
};

function NexusWorkspace() {
  const { user, profile, loading: authLoading, getIdToken } = useAuth();
  const { tr } = useLanguage();
  const [publicView, setPublicView] = useState<'landing' | 'login' | 'register'>('landing');
  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [selectedEvalId, setSelectedEvalId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [evaluations, setEvaluations] = useState<EvaluationRecord[]>([]);
  const [templates, setTemplates] = useState<OmrTemplate[]>([]);
  const [usage, setUsage] = useState<UsageSummary>(DEFAULT_USAGE);
  const [dataLoading, setDataLoading] = useState(false);

  const loadWorkspaceData = useCallback(async () => {
    if (!user || !user.emailVerified) return;
    setDataLoading(true);
    try {
      const monthKey = new Date().toISOString().slice(0, 7);
      const [evals, tpls, fsUsage] = await Promise.all([
        listUserEvaluations(user.uid),
        listOmrTemplates(user.uid),
        getFirestoreUsagePeriod(user.uid, monthKey),
      ]);
      setEvaluations(evals);
      setTemplates(tpls);

      // Sync with backend quota store so server & Firestore stay aligned
      try {
        const token = await getIdToken();
        const syncRes = await fetch('/api/usage/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(fsUsage),
        });
        if (syncRes.ok) {
          const synced: UsageSummary = await syncRes.json();
          setUsage(synced);
        }
      } catch {
        setUsage((prev) => ({
          ...prev,
          monthKey,
          subjectiveUsed: fsUsage.subjectiveUsed,
          omrUsed: fsUsage.omrUsed,
        }));
      }
    } finally {
      setDataLoading(false);
    }
  }, [user, getIdToken]);

  useEffect(() => {
    if (user && user.emailVerified) {
      void loadWorkspaceData();
    } else {
      setEvaluations([]);
      setTemplates([]);
    }
  }, [user, loadWorkspaceData]);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5FAF9] dark:bg-[#071D22] text-[#087F8C] dark:text-[#8BD8CE]">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 rounded-full border-2 border-[#087F8C] border-t-transparent animate-spin mx-auto" />
          <p className="text-xs font-medium text-[#637C80] dark:text-[#A2B9B8]">
            Loading Nexus Evaluator...
          </p>
        </div>
      </div>
    );
  }

  // Unauthenticated or unverified email flow
  if (!user || !user.emailVerified) {
    if (user && !user.emailVerified) {
      return (
        <AuthPages
          initialMode="login"
          onBackToLanding={() => setPublicView('landing')}
        />
      );
    }
    if (publicView === 'login' || publicView === 'register') {
      return (
        <AuthPages
          initialMode={publicView}
          onBackToLanding={() => setPublicView('landing')}
        />
      );
    }
    return (
      <LandingPage
        onGetStarted={() => setPublicView('register')}
        onLogin={() => setPublicView('login')}
      />
    );
  }

  const navigate = (nextRoute: AppRoute, evalId?: string) => {
    setRoute(nextRoute);
    if (evalId) setSelectedEvalId(evalId);
  };

  const activeReport = evaluations.find((e) => e.id === selectedEvalId) || evaluations[0] || null;

  const PAGE_TITLES: Record<AppRoute, { title: string; breadcrumb?: string }> = {
    dashboard: { title: tr('Dashboard', 'डैशबोर्ड'), breadcrumb: tr('Nexus Evaluator', 'नेक्सस इवैल्यूएटर') },
    'new-evaluation': { title: tr('New Subjective Evaluation', 'नया व्यक्तिपरक मूल्यांकन'), breadcrumb: tr('Evaluations / Subjective', 'मूल्यांकन / व्यक्तिपरक') },
    'omr-evaluation': { title: tr('OMR Sheet Evaluation', 'OMR शीट मूल्यांकन'), breadcrumb: tr('Evaluations / OMR', 'मूल्यांकन / OMR') },
    'omr-generator': { title: tr('OMR Sheet Generator', 'OMR शीट जनरेटर'), breadcrumb: tr('OMR Tools / Generator', 'OMR उपकरण / जनरेटर') },
    history: { title: tr('Evaluation History', 'मूल्यांकन इतिहास'), breadcrumb: tr('Workspace / Archive', 'वर्कस्पेस / संग्रह') },
    analytics: { title: tr('Performance Analytics', 'प्रदर्शन विश्लेषण'), breadcrumb: tr('Workspace / Insights', 'वर्कस्पेस / अंतर्दृष्टि') },
    usage: { title: tr('Usage & Access', 'उपयोग और पहुंच'), breadcrumb: tr('Account / Free & Unlimited', 'खाता / निःशुल्क और असीमित') },
    settings: { title: tr('Profile & Settings', 'प्रोफ़ाइल और सेटिंग्स'), breadcrumb: tr('Account / Preferences', 'खाता / प्राथमिकताएं') },
    report: {
      title: activeReport ? activeReport.examName : tr('Evaluation Report', 'मूल्यांकन रिपोर्ट'),
      breadcrumb: tr('Evaluation History / Detailed Report', 'मूल्यांकन इतिहास / विस्तृत रिपोर्ट'),
    },
  };

  const headerMeta = PAGE_TITLES[route];

  return (
    <AppShell
      activeRoute={route}
      pageTitle={headerMeta.title}
      breadcrumb={headerMeta.breadcrumb}
      onNavigate={navigate}
      evaluations={evaluations}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
    >
      {route === 'dashboard' && (
        <DashboardPage
          profile={profile}
          evaluations={evaluations}
          usage={usage}
          loading={dataLoading}
          onNavigate={navigate}
        />
      )}

      {route === 'new-evaluation' && (
        <NewSubjectiveEvaluationPage
          usage={usage}
          onCompleted={(savedEval, nextUsage) => {
            setEvaluations((prev) => [savedEval, ...prev]);
            setUsage(nextUsage);
            setSelectedEvalId(savedEval.id);
            setRoute('report');
          }}
        />
      )}

      {route === 'omr-evaluation' && (
        <OmrEvaluationPage
          templates={templates}
          usage={usage}
          onCompleted={(savedEval, nextUsage) => {
            setEvaluations((prev) => [savedEval, ...prev]);
            setUsage(nextUsage);
            setSelectedEvalId(savedEval.id);
            setRoute('report');
          }}
        />
      )}

      {route === 'omr-generator' && (
        <OmrGeneratorPage
          templates={templates}
          onTemplateCreated={(tpl) => setTemplates((prev) => [tpl, ...prev])}
          onTemplateDeleted={(id) =>
            setTemplates((prev) => prev.filter((t) => t.id !== id))
          }
        />
      )}

      {route === 'history' && (
        <EvaluationHistoryPage
          evaluations={evaluations}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onOpenReport={(id) => navigate('report', id)}
          onDeleted={(id) => setEvaluations((prev) => prev.filter((e) => e.id !== id))}
        />
      )}

      {route === 'analytics' && <AnalyticsPage evaluations={evaluations} />}

      {route === 'usage' && <UsageCreditsPage usage={usage} />}

      {route === 'settings' && <SettingsPage />}

      {route === 'report' &&
        (activeReport ? (
          <DetailedReportPage
            evaluation={activeReport}
            onUpdated={(updated) =>
              setEvaluations((prev) =>
                prev.map((e) => (e.id === updated.id ? updated : e))
              )
            }
            onBack={() => setRoute('history')}
          />
        ) : (
          <div className="rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-10 text-center">
            <p className="text-sm font-medium">{tr('No evaluation report selected', 'कोई मूल्यांकन रिपोर्ट चयनित नहीं है')}</p>
            <button
              type="button"
              onClick={() => setRoute('dashboard')}
              className="mt-3 px-4 py-2 rounded-xl bg-[#087F8C] text-white text-xs font-medium"
            >
              {tr('Return to Dashboard', 'डैशबोर्ड पर वापस जाएं')}
            </button>
          </div>
        ))}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <LanguageProvider>
          <ToastProvider>
            <AuthProvider>
              <NexusWorkspace />
            </AuthProvider>
          </ToastProvider>
        </LanguageProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
