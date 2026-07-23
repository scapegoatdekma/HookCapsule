"use client";
import { usePreferences } from "./preferences";

export function StatusPulse({ state = "listening", label }: { state?: "listening" | "working" | "success" | "failed"; label?: string }) {
  return <div className={`statusPulse ${state}`} role="status" aria-label={label ?? state}><svg viewBox="0 0 72 72" aria-hidden="true"><circle className="statusTrack" cx="36" cy="36" r="27"/><circle className="statusCore" cx="36" cy="36" r="18"/>{state === "success" ? <path className="statusGlyph" d="m27 36 6 6 12-14"/> : state === "failed" ? <path className="statusGlyph" d="m30 30 12 12m0-12L30 42"/> : <path className="statusGlyph signal" d="M27 38h5l3-9 4 14 3-5h4"/>}</svg></div>;
}

export function ProductFlow({ active = 0 }: { active?: number }) {
  const { language, tr } = usePreferences();
  const steps = language === "ru"
    ? [["Ловим", "Принимаем два webhook"], ["Скрываем", "Заменяем секреты"], ["Проверяем", "Повторяем их порядок"], ["Сохраняем", "Скачиваем автотест"]]
    : [["Capture", "Receive two webhooks"], ["Redact", "Replace secrets"], ["Replay", "Test their order"], ["Export", "Download the test"]];
  return <ol className="productFlow" aria-label={tr("Как работает HookCapsule", "How HookCapsule works")}>{steps.map(([title, detail], index) => <li className={index <= active ? "active" : ""} key={title}><span className="flowIndex">0{index + 1}</span><div><b>{title}</b><small>{detail}</small></div></li>)}</ol>;
}

export function Icon({ name }: { name: "copy" | "play" | "download" | "search" | "trash" | "code" | "back" | "spark" }) {
  const paths = { copy: <><rect x="8" y="8" width="10" height="10" rx="2"/><path d="M6 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v1"/></>, play: <path d="m8 5 9 7-9 7V5Z"/>, download: <><path d="M12 3v12m-4-4 4 4 4-4"/><path d="M4 19h16"/></>, search: <><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></>, trash: <><path d="M4 7h16M9 7V4h6v3m3 0-1 14H7L6 7"/><path d="M10 11v6m4-6v6"/></>, code: <><path d="m8 7-5 5 5 5m8-10 5 5-5 5M14 4l-4 16"/></>, back: <><path d="m15 18-6-6 6-6"/><path d="M9 12h11"/></>, spark: <><path d="M12 3c.7 4.3 2.7 6.3 7 7-4.3.7-6.3 2.7-7 7-.7-4.3-2.7-6.3-7-7 4.3-.7 6.3-2.7 7-7Z"/><path d="M19 16c.25 1.5 1 2.25 2.5 2.5-1.5.25-2.25 1-2.5 2.5-.25-1.5-1-2.25-2.5-2.5 1.5-.25 2.25-1 2.5-2.5Z"/></> };
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>;
}
