import React, { useState } from 'react';
import { ArrowLeft, Mail, Lock, User as UserIcon, CheckCircle2, RefreshCw } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { GlobalFooter } from '../components/GlobalFooter';
import { LanguageQuickToggle, ThemeQuickToggle } from '../components/QuickControls';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';

type AuthMode = 'login' | 'register' | 'forgot';

interface AuthPagesProps {
  initialMode: 'login' | 'register';
  onBackToLanding: () => void;
}

export function AuthPages({ initialMode, onBackToLanding }: AuthPagesProps) {
  const {
    user,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    sendPasswordReset,
    resendVerificationEmail,
    refreshVerificationStatus,
    logout,
  } = useAuth();
  const { tr } = useLanguage();
  const { showToast } = useToast();

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const mapAuthError = (err: any): string => {
    const code = err?.code || '';
    if (code === 'auth/operation-not-allowed') {
      return tr(
        'Email/Password sign-in is not yet enabled in this Firebase project console. Please use Google Sign-In below, or enable Email/Password under Firebase Console > Authentication > Sign-in method.',
        'इस Firebase प्रोजेक्ट में ईमेल/पासवर्ड साइन-इन अभी सक्षम नहीं है। कृपया नीचे Google साइन-इन का उपयोग करें।'
      );
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return tr(
        'Invalid email or password. Please verify your credentials.',
        'अमान्य ईमेल या पासवर्ड। कृपया अपना विवरण जांचें।'
      );
    }
    if (code === 'auth/email-already-in-use') {
      return tr(
        'An account with this email already exists. Try signing in instead.',
        'इस ईमेल के साथ पहले से एक खाता मौजूद है। कृपया साइन इन करें।'
      );
    }
    if (code === 'auth/weak-password') {
      return tr(
        'Password must be at least 6 characters long.',
        'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।'
      );
    }
    if (code === 'auth/unauthorized-domain') {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      return tr(
        `Domain "${host}" is not authorized in Firebase Authentication yet. Add "${host}" under Firebase Console > Authentication > Settings > Authorized domains.`,
        `डोमेन "${host}" अभी Firebase Authentication में अधिकृत नहीं है। कृपया इसे Firebase Console > Authentication > Settings > Authorized domains में जोड़ें।`
      );
    }
    if (code === 'auth/popup-blocked') {
      return tr(
        'Sign-in popup was blocked by your browser. Please allow popups for this site and try again.',
        'ब्राउज़र ने साइन-इन पॉपअप को ब्लॉक कर दिया। कृपया इस साइट के लिए पॉपअप की अनुमति दें।'
      );
    }
    if (code === 'auth/popup-closed-by-user') {
      return tr(
        'Google sign-in window was closed before completing.',
        'पूरा होने से पहले Google साइन-इन विंडो बंद कर दी गई।'
      );
    }
    return err instanceof Error
      ? err.message
      : tr('Authentication failed. Please try again.', 'प्रमाणीकरण विफल रहा। कृपया पुनः प्रयास करें।');
  };

  const handleGoogle = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      await signInWithGoogle();
      showToast(tr('Signed in to Nexus Evaluator', 'नेक्सस इवैल्यूएटर में साइन इन हो गया'), 'success');
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
        showToast(tr('Welcome back to Nexus Evaluator', 'नेक्सस इवैल्यूएटर में पुनः स्वागत है'), 'success');
      } else if (mode === 'register') {
        if (!displayName.trim()) {
          setErrorMsg(tr('Please enter your full name.', 'कृपया अपना पूरा नाम दर्ज करें।'));
          setSubmitting(false);
          return;
        }
        await registerWithEmail(email, password, displayName);
        setInfoMsg(
          tr(
            'Account created! A verification link has been sent to your email.',
            'खाता बन गया! आपके ईमेल पर एक सत्यापन लिंक भेजा गया है।'
          )
        );
        showToast(tr('Verification email sent', 'सत्यापन ईमेल भेजा गया'), 'info');
      } else {
        await sendPasswordReset(email);
        setInfoMsg(
          tr(
            'Password recovery instructions sent. Please check your inbox.',
            'पासवर्ड रीसेट निर्देश भेजे गए। कृपया अपना इनबॉक्स जांचें।'
          )
        );
        showToast(tr('Reset email sent', 'रीसेट ईमेल भेजा गया'), 'success');
      }
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  // Unverified email gate screen
  if (user && !user.emailVerified) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F5FAF9] dark:bg-[#071D22] text-[#183238] dark:text-[#F0F7F6]">
        <div className="p-4 sm:px-8 flex items-center justify-end gap-2">
          <ThemeQuickToggle compact />
          <LanguageQuickToggle />
        </div>
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-7 shadow-sm space-y-5">
            <BrandLogo />
            <div className="space-y-2">
              <h1 className="text-xl font-bold text-[#075B66] dark:text-[#F0F7F6]">
                {tr('Verify your email address', 'अपना ईमेल पता सत्यापित करें')}
              </h1>
              <p className="text-sm text-[#637C80] dark:text-[#A2B9B8] leading-relaxed">
                {tr(
                  'We sent a verification link to ',
                  'हमने आपके ईमेल '
                )}
                <strong className="text-[#183238] dark:text-[#F0F7F6]">{user.email}</strong>
                {tr(
                  '. Open the link in your inbox, then click below to enter your workspace.',
                  ' पर एक सत्यापन लिंक भेजा है। इनबॉक्स में लिंक खोलें और फिर नीचे क्लिक करें।'
                )}
              </p>
            </div>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={async () => {
                  const ok = await refreshVerificationStatus();
                  if (ok) {
                    showToast(tr('Email verified! Welcome.', 'ईमेल सत्यापित! स्वागत है।'), 'success');
                  } else {
                    showToast(
                      tr('Email not verified yet. Please check your inbox.', 'ईमेल अभी सत्यापित नहीं हुआ है। कृपया इनबॉक्स जांचें।'),
                      'info'
                    );
                  }
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#087F8C] hover:bg-[#075B66] dark:bg-[#25A6A0] text-white py-2.5 px-4 text-sm font-medium transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" />
                {tr("I've Verified My Email", 'मैंने अपना ईमेल सत्यापित कर लिया है')}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await resendVerificationEmail();
                  showToast(tr('Verification email resent', 'सत्यापन ईमेल पुनः भेजा गया'), 'success');
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#DCEBE9] dark:border-[#245058] py-2.5 px-4 text-sm font-medium hover:bg-[#F5FAF9] dark:hover:bg-[#16434A] transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                {tr('Resend Verification Email', 'सत्यापन ईमेल पुनः भेजें')}
              </button>
              <button
                type="button"
                onClick={logout}
                className="text-xs text-[#637C80] dark:text-[#A2B9B8] hover:underline pt-1"
              >
                {tr('Sign out or use another account', 'साइन आउट करें या दूसरा खाता उपयोग करें')}
              </button>
            </div>
          </div>
        </div>
        <GlobalFooter />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F5FAF9] dark:bg-[#071D22] text-[#183238] dark:text-[#F0F7F6]">
      <div className="p-4 sm:px-8 flex items-center justify-between gap-3 flex-wrap">
        <button
          type="button"
          onClick={onBackToLanding}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#637C80] dark:text-[#A2B9B8] hover:text-[#087F8C] dark:hover:text-[#8BD8CE] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          {tr('Back to Overview', 'मुख्य पृष्ठ पर वापस जाएं')}
        </button>
        <div className="flex items-center gap-2.5">
          <ThemeQuickToggle compact />
          <LanguageQuickToggle />
          <BrandLogo />
        </div>
      </div>

      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="max-w-md w-full rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-7 sm:p-8 shadow-sm">
          <div className="mb-6">
            <h1 className="text-2xl font-bold text-[#075B66] dark:text-[#F0F7F6]">
              {mode === 'login'
                ? tr('Sign in to Nexus Evaluator', 'नेक्सस इवैल्यूएटर में साइन इन करें')
                : mode === 'register'
                ? tr('Create your workspace', 'अपना कार्यक्षेत्र बनाएं')
                : tr('Reset your password', 'अपना पासवर्ड रीसेट करें')}
            </h1>
            <p className="text-sm text-[#637C80] dark:text-[#A2B9B8] mt-1">
              {mode === 'login'
                ? tr('Access your subjective evaluations, OMR scans, and reports.', 'अपने सब्जेक्टिव मूल्यांकन, OMR स्कैन और रिपोर्ट देखें।')
                : mode === 'register'
                ? tr('Evaluate unlimited subjective answer sheets and OMR scans completely free.', 'असीमित सब्जेक्टिव उत्तर पुस्तिकाओं और OMR शीट का बिल्कुल मुफ्त मूल्यांकन करें।')
                : tr('Enter your registered email to receive a recovery link.', 'रीसेट लिंक प्राप्त करने के लिए अपना पंजीकृत ईमेल दर्ज करें।')}
            </p>
          </div>

          {errorMsg && (
            <div className="mb-4 rounded-xl border border-[#D96C64]/40 bg-[#FFF5F4] dark:bg-[#3A1F21] px-3.5 py-2.5 text-xs text-[#A3423B] dark:text-[#F08A80] leading-relaxed">
              {errorMsg}
            </div>
          )}

          {infoMsg && (
            <div className="mb-4 rounded-xl border border-[#299D78]/40 bg-[#EFFAF6] dark:bg-[#143931] px-3.5 py-2.5 text-xs text-[#1E7A5D] dark:text-[#55C99A] leading-relaxed">
              {infoMsg}
            </div>
          )}

          {mode !== 'forgot' && (
            <>
              <button
                type="button"
                disabled={submitting}
                onClick={handleGoogle}
                className="w-full flex items-center justify-center gap-2.5 rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D] hover:bg-[#F5FAF9] dark:hover:bg-[#16434A] py-2.5 px-4 text-sm font-medium transition-colors disabled:opacity-60"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                {tr('Continue with Google', 'Google के साथ जारी रखें')}
              </button>

              <div className="relative my-5 flex items-center">
                <div className="flex-grow border-t border-[#DCEBE9] dark:border-[#245058]" />
                <span className="px-3 text-xs text-[#637C80] dark:text-[#A2B9B8]">
                  {tr('or with email', 'या ईमेल से')}
                </span>
                <div className="flex-grow border-t border-[#DCEBE9] dark:border-[#245058]" />
              </div>
            </>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-[#183238] dark:text-[#F0F7F6] mb-1.5">
                  {tr('Full Name', 'पूरा नाम')}
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-[#637C80] dark:text-[#A2B9B8] absolute left-3 top-3" />
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder={tr('Dr. Ananya Sharma', 'डॉ. अनन्या शर्मा')}
                    className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D] focus:outline-none focus:ring-2 focus:ring-[#087F8C]/40"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#183238] dark:text-[#F0F7F6] mb-1.5">
                {tr('Email Address', 'ईमेल पता')}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#637C80] dark:text-[#A2B9B8] absolute left-3 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@school.edu"
                  className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D] focus:outline-none focus:ring-2 focus:ring-[#087F8C]/40"
                />
              </div>
            </div>

            {mode !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-[#183238] dark:text-[#F0F7F6]">
                    {tr('Password', 'पासवर्ड')}
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot');
                        setErrorMsg(null);
                        setInfoMsg(null);
                      }}
                      className="text-xs text-[#087F8C] dark:text-[#8BD8CE] hover:underline"
                    >
                      {tr('Forgot password?', 'पासवर्ड भूल गए?')}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#637C80] dark:text-[#A2B9B8] absolute left-3 top-3" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D] focus:outline-none focus:ring-2 focus:ring-[#087F8C]/40"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#087F8C] hover:bg-[#075B66] dark:bg-[#25A6A0] dark:hover:bg-[#1E8D88] text-white py-2.5 px-4 text-sm font-medium transition-colors disabled:opacity-60"
            >
              {submitting
                ? tr('Please wait...', 'कृपया प्रतीक्षा करें...')
                : mode === 'login'
                ? tr('Sign In', 'साइन इन करें')
                : mode === 'register'
                ? tr('Create Account', 'खाता बनाएं')
                : tr('Send Recovery Link', 'रीसेट लिंक भेजें')}
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-[#DCEBE9] dark:border-[#245058] text-center text-xs text-[#637C80] dark:text-[#A2B9B8]">
            {mode === 'login' ? (
              <>
                {tr('New to Nexus Evaluator?', 'नेक्सस इवैल्यूएटर पर नए हैं?')}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className="font-semibold text-[#087F8C] dark:text-[#8BD8CE] hover:underline"
                >
                  {tr('Create an account', 'नया खाता बनाएं')}
                </button>
              </>
            ) : (
              <>
                {tr('Already have an account?', 'पहले से खाता है?')}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className="font-semibold text-[#087F8C] dark:text-[#8BD8CE] hover:underline"
                >
                  {tr('Sign in', 'साइन इन करें')}
                </button>
              </>
            )}
          </div>
        </div>
      </main>

      <GlobalFooter />
    </div>
  );
}
