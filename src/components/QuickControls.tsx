import React from 'react';
import { Sun, Moon, Monitor, Languages } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';

export function ThemeQuickToggle({ compact = false }: { compact?: boolean }) {
  const { themePreference } = useTheme();
  const { updateThemePreference } = useAuth();
  const { tr } = useLanguage();

  const options = [
    { id: 'light', label: tr('Light', 'लाइट'), icon: Sun },
    { id: 'dark', label: tr('Dark', 'डार्क'), icon: Moon },
    { id: 'system', label: tr('Auto', 'ऑटो'), icon: Monitor },
  ] as const;

  return (
    <div
      role="group"
      aria-label={tr('Theme mode', 'थीम मोड')}
      className="inline-flex items-center p-0.5 rounded-lg border border-[#DCEBE9] dark:border-[#245058] bg-[#F5FAF9] dark:bg-[#0B272D]"
    >
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = themePreference === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            title={opt.label}
            aria-label={opt.label}
            aria-pressed={active}
            onClick={() => updateThemePreference(opt.id)}
            className={`inline-flex items-center justify-center gap-1 rounded-md text-xs font-medium transition-colors ${
              compact ? 'px-2 py-1' : 'px-2.5 py-1'
            } ${
              active
                ? 'bg-white dark:bg-[#16434A] text-[#075B66] dark:text-[#8BD8CE] shadow-xs'
                : 'text-[#637C80] dark:text-[#A2B9B8] hover:text-[#183238] dark:hover:text-[#F0F7F6]'
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            {!compact && <span>{opt.label}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function LanguageQuickToggle() {
  const { language, setLanguage } = useLanguage();

  return (
    <div
      role="group"
      aria-label="Website language"
      className="inline-flex items-center p-0.5 rounded-lg border border-[#DCEBE9] dark:border-[#245058] bg-[#F5FAF9] dark:bg-[#0B272D]"
    >
      <span className="px-1.5 text-[#637C80] dark:text-[#A2B9B8] hidden sm:inline-flex" aria-hidden="true">
        <Languages className="w-3.5 h-3.5" />
      </span>
      <button
        type="button"
        aria-pressed={language === 'en'}
        onClick={() => setLanguage('en')}
        className={`px-2 py-1 rounded-md text-xs font-medium transition-colors ${
          language === 'en'
            ? 'bg-white dark:bg-[#16434A] text-[#075B66] dark:text-[#8BD8CE] shadow-xs'
            : 'text-[#637C80] dark:text-[#A2B9B8] hover:text-[#183238] dark:hover:text-[#F0F7F6]'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        aria-pressed={language === 'hi'}
        onClick={() => setLanguage('hi')}
        className={`px-2 py-1 rounded-md text-xs font-medium transition-colors ${
          language === 'hi'
            ? 'bg-white dark:bg-[#16434A] text-[#075B66] dark:text-[#8BD8CE] shadow-xs'
            : 'text-[#637C80] dark:text-[#A2B9B8] hover:text-[#183238] dark:hover:text-[#F0F7F6]'
        }`}
      >
        हिं
      </button>
    </div>
  );
}
