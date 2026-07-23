"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

type Language = "ru" | "en";
type Theme = "light" | "dark";
type Preferences = { language: Language; theme: Theme | null; tr: (ru: string, en: string) => string; toggleLanguage: () => void; toggleTheme: () => void };

const PreferencesContext = createContext<Preferences | null>(null);

function PreferenceIcon({ name }: { name: "theme" | "language" | "help" }) {
  return <svg className="preferenceIcon" viewBox="0 0 24 24" aria-hidden="true">{name === "theme" ? <path d="M20 15.2A8.2 8.2 0 0 1 8.8 4a8.2 8.2 0 1 0 11.2 11.2Z"/> : name === "language" ? <><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></> : <><circle cx="12" cy="12" r="9"/><path d="M9.8 9a2.4 2.4 0 1 1 3.1 2.3c-.9.35-.9 1.1-.9 1.7M12 17h.01"/></>}</svg>;
}

export function AppChrome({ children }: { children: React.ReactNode }) {
  const [language, setLanguage] = useState<Language>("ru");
  const [theme, setTheme] = useState<Theme | null>(null);
  useEffect(() => {
    const savedLanguage = localStorage.getItem("hookcapsule:language");
    const savedTheme = localStorage.getItem("hookcapsule:theme");
    const nextLanguage: Language = savedLanguage === "en" ? "en" : "ru";
    const nextTheme: Theme = savedTheme === "light" || savedTheme === "dark" ? savedTheme : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    setLanguage(nextLanguage); setTheme(nextTheme);
    document.documentElement.lang = nextLanguage; document.documentElement.dataset.theme = nextTheme;
  }, []);
  const toggleLanguage = useCallback(() => setLanguage((current) => { const next = current === "ru" ? "en" : "ru"; localStorage.setItem("hookcapsule:language", next); document.documentElement.lang = next; return next; }), []);
  const toggleTheme = useCallback(() => setTheme((current) => { const resolved = current ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"); const next = resolved === "dark" ? "light" : "dark"; localStorage.setItem("hookcapsule:theme", next); document.documentElement.dataset.theme = next; return next; }), []);
  const tr = useCallback((ru: string, en: string) => language === "ru" ? ru : en, [language]);
  const value = useMemo(() => ({ language, theme, tr, toggleLanguage, toggleTheme }), [language, theme, tr, toggleLanguage, toggleTheme]);
  return <PreferencesContext.Provider value={value}><header className="masthead"><a href="/" className="wordmark"><span className="brandGlyph" aria-hidden="true"><i/><i/><i/></span><span>HookCapsule</span></a><span className="productName">{tr("Лаборатория webhook-сбоев", "Webhook incident lab")}</span><span className="headerNote"><i aria-hidden="true"/>{tr("Хранение 24 часа", "Stored for 24 hours")}</span><div className="preferences"><button className="preferenceButton helpButton" onClick={() => { localStorage.removeItem("hookcapsule:onboarding:v1"); window.dispatchEvent(new Event("hookcapsule:show-onboarding")); document.querySelector(".productFlow")?.scrollIntoView({ behavior: "smooth", block: "center" }); }} aria-label={tr("Как это работает", "How it works")} title={tr("Как это работает", "How it works")}><PreferenceIcon name="help"/><span>{tr("Как это работает", "How it works")}</span></button><button className="preferenceButton" onClick={toggleTheme} aria-label={tr("Переключить тему", "Toggle theme")} title={tr("Переключить тему", "Toggle theme")}><PreferenceIcon name="theme"/><span>{theme === "dark" ? tr("Тёмная", "Dark") : tr("Светлая", "Light")}</span></button><button className="preferenceButton languageButton" onClick={toggleLanguage} aria-label={tr("Переключить язык", "Switch language")} title={tr("Переключить язык", "Switch language")}><PreferenceIcon name="language"/><span>{language.toUpperCase()}</span></button></div></header>{children}</PreferencesContext.Provider>;
}

export function usePreferences() {
  const value = useContext(PreferencesContext);
  if (!value) throw new Error("usePreferences must be used inside AppChrome");
  return value;
}
