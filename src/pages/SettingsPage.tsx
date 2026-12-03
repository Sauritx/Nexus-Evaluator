import React, { useState } from 'react';
import { Sun, Moon, Monitor, Save, Shield, Languages } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import type { ClassLevel, EducationBoard, ThemePreference, UserRole } from '../shared/types';

export function SettingsPage() {
  const { user, profile, updateUserProfile, updateThemePreference } = useAuth();
  const { themePreference } = useTheme();
  const { language, setLanguage, tr } = useLanguage();
  const { showToast } = useToast();

  const [displayName, setDisplayName] = useState(
    profile?.displayName || user?.displayName || ''
  );
  const [role, setRole] = useState<UserRole>(profile?.role || 'teacher');
  const [defaultBoard, setDefaultBoard] = useState<EducationBoard>(
    profile?.defaultBoard || 'CBSE'
  );
  const [defaultClass, setDefaultClass] = useState<ClassLevel>(
    profile?.defaultClass || 'Class 10'
  );
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      showToast(tr('Display name cannot be empty', 'नाम खाली नहीं हो सकता'), 'error');
      return;
    }
    setSaving(true);
    try {
      await updateUserProfile({
        displayName: displayName.trim(),
        role,
        defaultBoard,
        defaultClass,
        themePreference,
      });
      showToast(tr('Profile and preferences saved', 'प्रोफ़ाइल और प्राथमिकताएं सहेजी गईं'), 'success');
    } catch (err: any) {
      showToast(tr('Failed to save settings', 'सेटिंग्स सहेजने में विफल'), 'error', err?.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      {/* Appearance / Theme Switcher */}
      <div className="rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-[#075B66] dark:text-[#F0F7F6]">
            {tr('Appearance & Theme', 'दिखावट और थीम')}
          </h2>
          <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] mt-0.5">
            {tr(
              'Switch between Oceanic Light Mode, Deep Oceanic Dark Mode, or follow your device preference.',
              'ओशैनिक लाइट मोड, डीप ओशैनिक डार्क मोड चुनें या अपने डिवाइस की सेटिंग का पालन करें।'
            )}
          </p>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          {(
            [
              {
                id: 'light',
                label: tr('Light', 'लाइट'),
                desc: tr('Mist white & ocean teal', 'मिस्ट व्हाइट और ओशन टील'),
                icon: Sun,
              },
              {
                id: 'dark',
                label: tr('Dark', 'डार्क'),
                desc: tr('Midnight ocean & soft aqua', 'मिडनाइट ओशन और सॉफ्ट एक्वा'),
                icon: Moon,
              },
              {
                id: 'system',
                label: tr('Auto (System)', 'ऑटो (सिस्टम)'),
                desc: tr('Follow device setting', 'डिवाइस सेटिंग का पालन करें'),
                icon: Monitor,
              },
            ] as const
          ).map((opt) => {
            const Icon = opt.icon;
            const active = themePreference === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => updateThemePreference(opt.id as ThemePreference)}
                className={`text-left rounded-xl p-4 border transition-colors ${
                  active
                    ? 'border-[#087F8C] bg-[#E3F5F2]/70 dark:border-[#25A6A0] dark:bg-[#16434A]'
                    : 'border-[#DCEBE9] dark:border-[#245058] hover:bg-[#F5FAF9] dark:hover:bg-[#0B272D]'
                }`}
              >
                <Icon
                  className={`w-5 h-5 mb-2 ${
                    active
                      ? 'text-[#087F8C] dark:text-[#8BD8CE]'
                      : 'text-[#637C80] dark:text-[#A2B9B8]'
                  }`}
                />
                <p className="text-sm font-semibold">{opt.label}</p>
                <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] mt-0.5">{opt.desc}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Language Selector */}
      <div className="rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Languages className="w-5 h-5 text-[#087F8C] dark:text-[#8BD8CE]" />
          <div>
            <h2 className="text-base font-bold text-[#075B66] dark:text-[#F0F7F6]">
              {tr('Website Language', 'वेबसाइट भाषा')}
            </h2>
            <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] mt-0.5">
              {tr('Choose your preferred interface language.', 'अपनी पसंदीदा इंटरफ़ेस भाषा चुनें।')}
            </p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          {(
            [
              { id: 'en', label: 'English', sub: 'Default English interface' },
              { id: 'hi', label: 'हिन्दी (Hindi)', sub: 'सम्पूर्ण हिन्दी इंटरफ़ेस' },
            ] as const
          ).map((opt) => {
            const active = language === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => setLanguage(opt.id)}
                className={`text-left rounded-xl p-4 border transition-colors ${
                  active
                    ? 'border-[#087F8C] bg-[#E3F5F2]/70 dark:border-[#25A6A0] dark:bg-[#16434A]'
                    : 'border-[#DCEBE9] dark:border-[#245058] hover:bg-[#F5FAF9] dark:hover:bg-[#0B272D]'
                }`}
              >
                <p className="text-sm font-semibold">{opt.label}</p>
                <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] mt-0.5">{opt.sub}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Academic Profile Form */}
      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-6 space-y-4"
      >
        <h2 className="text-base font-bold text-[#075B66] dark:text-[#F0F7F6]">
          {tr('Educator / Student Profile', 'शिक्षक / छात्र प्रोफ़ाइल')}
        </h2>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">{tr('Display Name', 'प्रदर्शित नाम')}</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">{tr('Account Role', 'खाता भूमिका')}</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="w-full px-3 py-2 text-sm rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D]"
            >
              <option value="student">{tr('Student', 'छात्र')}</option>
              <option value="teacher">{tr('Teacher / Educator', 'शिक्षक / अध्यापक')}</option>
              <option value="institution">{tr('Educational Institution', 'शैक्षणिक संस्थान')}</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">{tr('Default Education Board', 'डिफ़ॉल्ट शिक्षा बोर्ड')}</label>
            <select
              value={defaultBoard}
              onChange={(e) => setDefaultBoard(e.target.value as EducationBoard)}
              className="w-full px-3 py-2 text-sm rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D]"
            >
              {(['CBSE', 'BSEB', 'ICSE', 'State Board', 'Other'] as EducationBoard[]).map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">{tr('Default Class', 'डिफ़ॉल्ट कक्षा')}</label>
            <select
              value={defaultClass}
              onChange={(e) => setDefaultClass(e.target.value as ClassLevel)}
              className="w-full px-3 py-2 text-sm rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D]"
            >
              {(['Class 9', 'Class 10', 'Class 11', 'Class 12', 'College'] as ClassLevel[]).map(
                (c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                )
              )}
            </select>
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#087F8C] hover:bg-[#075B66] dark:bg-[#25A6A0] text-white text-sm font-medium transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? tr('Saving...', 'सहेजा जा रहा है...') : tr('Save Preferences', 'प्राथमिकताएं सहेजें')}
          </button>
        </div>
      </form>

      {/* Privacy & Security */}
      <div className="rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-6 space-y-2">
        <div className="flex items-center gap-2 text-[#087F8C] dark:text-[#8BD8CE]">
          <Shield className="w-4 h-4" />
          <h3 className="text-sm font-semibold">{tr('Privacy & Data Safeguards', 'गोपनीयता और डेटा सुरक्षा')}</h3>
        </div>
        <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] leading-relaxed">
          {tr(
            `Signed in as ${user?.email || ''}. Personal email metadata is strictly isolated to your owner-only private document, and all evaluations and OMR templates are protected by verified-user security rules. You can delete any evaluation permanently from Evaluation History.`,
            `${user?.email || ''} के रूप में साइन इन हैं। व्यक्तिगत ईमेल डेटा केवल आपके निजी दस्तावेज़ तक सीमित है, और सभी मूल्यांकन तथा OMR टेम्प्लेट सत्यापित-उपयोगकर्ता सुरक्षा नियमों से सुरक्षित हैं। आप मूल्यांकन इतिहास से किसी भी मूल्यांकन को स्थायी रूप से हटा सकते हैं।`
          )}
        </p>
      </div>
    </div>
  );
}
