"use client";
import { useEffect, useState } from "react";
import { usePreferences } from "./preferences";

const STORAGE_KEY = "hookcapsule:onboarding:v1";
const SHOW_EVENT = "hookcapsule:show-onboarding";
const COMPLETE_EVENT = "hookcapsule:complete-onboarding";

export function completeOnboarding() {
  localStorage.setItem(STORAGE_KEY, "completed");
  window.dispatchEvent(new Event(COMPLETE_EVENT));
}

export function OnboardingGuide({
  current,
  title,
  detail,
  action,
  onAction,
}: {
  current: 1 | 2 | 3 | 4;
  title: string;
  detail: string;
  action?: string;
  onAction?: () => void;
}) {
  const { language, tr } = usePreferences();
  const [visible, setVisible] = useState(false);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    setVisible(stored !== "dismissed" && stored !== "completed");
    const show = () => { setCompleted(false); setVisible(true); };
    const complete = () => { setCompleted(true); setVisible(true); };
    window.addEventListener(SHOW_EVENT, show);
    window.addEventListener(COMPLETE_EVENT, complete);
    return () => {
      window.removeEventListener(SHOW_EVENT, show);
      window.removeEventListener(COMPLETE_EVENT, complete);
    };
  }, []);

  if (!visible) return null;
  const labels = language === "ru"
    ? ["Поймать", "Выбрать", "Проверить", "Скачать"]
    : ["Capture", "Select", "Replay", "Export"];

  function dismiss() {
    localStorage.setItem(STORAGE_KEY, completed ? "completed" : "dismissed");
    setVisible(false);
  }

  return <section className={`onboardingGuide ${completed ? "completed" : ""}`} aria-label={tr("Первый сценарий", "First scenario")}>
    <div className="onboardingProgress" aria-label={`${tr("Шаг", "Step")} ${completed ? 4 : current} ${tr("из", "of")} 4`}>
      {labels.map((label, index) => <span className={index < (completed ? 4 : current) ? "active" : ""} key={label}><i>{index + 1}</i><b>{label}</b></span>)}
    </div>
    <div className="onboardingCopy">
      <small>{completed ? tr("Сценарий готов", "Scenario complete") : `${tr("Шаг", "Step")} ${current} / 4`}</small>
      <strong>{completed ? tr("Инцидент превратился в автотест", "The incident is now a regression test") : title}</strong>
      <p>{completed ? tr("ZIP можно положить в проект и запускать после каждого исправления.", "Add the ZIP fixture to your project and run it after every fix.") : detail}</p>
    </div>
    <div className="onboardingActions">
      {!completed && action && onAction && <button className="onboardingAction" onClick={onAction}>{action}</button>}
      <button className="onboardingDismiss" onClick={dismiss}>{completed ? tr("Готово", "Done") : tr("Скрыть подсказки", "Hide guide")}</button>
    </div>
  </section>;
}
