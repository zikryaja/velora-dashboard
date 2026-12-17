import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/500.css';
import '@fontsource/dm-sans/600.css';
import '@fontsource/dm-sans/700.css';
import '@fontsource/cormorant-garamond/400.css';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/600.css';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import id from './locales/id';
import en from './locales/en';
import { Staff } from './Staff';
import './styles.css';
import './staff.css';
import './staff-refined.css';
import './admin-dashboard.css';
import './velora-luxe.css';
import './room-thumbnails.css';
import './staff-sidebar.css';
import './guest-table.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing application root');

type Preferences = { theme: 'light' | 'dark'; locale: 'id' | 'en' };

function App() {
  const documentRoot = document.documentElement;
  const [preferences, setPreferences] = useState<Preferences>(() => ({
    theme: documentRoot.dataset.theme === 'dark' ? 'dark' : 'light',
    locale: documentRoot.lang === 'en' ? 'en' : 'id',
  }));
  const messages = preferences.locale === 'en' ? en : id;

  function updatePreferences(next: Preferences) {
    documentRoot.dataset.theme = next.theme;
    documentRoot.lang = next.locale;
    setPreferences(next);
    try {
      localStorage.setItem('velora.preferences', JSON.stringify(next));
    } catch {
      // Preferences still apply for the current page when storage is unavailable.
    }
  }

  const controls = (
    <>
        <label className="grid gap-1">
          {messages.theme}
          <select
            className="min-h-11 rounded-lg border border-velora-border bg-velora-surface px-3"
            value={preferences.theme}
            onChange={(event) => updatePreferences({
              ...preferences, theme: event.target.value === 'dark' ? 'dark' : 'light',
            })}
          >
            <option value="light">{messages.light}</option>
            <option value="dark">{messages.dark}</option>
          </select>
        </label>
        <label className="grid gap-1">
          {messages.language}
          <select
            className="min-h-11 rounded-lg border border-velora-border bg-velora-surface px-3"
            value={preferences.locale}
            onChange={(event) => updatePreferences({
              ...preferences, locale: event.target.value === 'en' ? 'en' : 'id',
            })}
          >
            <option value="id" lang="id">Indonesia</option>
            <option value="en" lang="en">English</option>
          </select>
        </label>
    </>
  );

  return <Staff english={preferences.locale === 'en'} preferences={controls} />;
}

createRoot(root).render(<App />);
