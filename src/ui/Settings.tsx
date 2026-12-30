import { useLocale, useTranslations } from "next-intl";
import { useRef } from "react";
import { RELEASE } from "../app/version.ts";
import { sfx } from "../game/audio.ts";
import { isCalm, setSettings, useSettings, VOLUMES } from "../game/settings.ts";
import { getPathname } from "../i18n/navigation.ts";

/** Bağlantılar yeni sekmede açılır; süren maç yerinde kalır. */
export function SettingsButton() {
  const t = useTranslations(), locale = useLocale(), box = useRef<HTMLDialogElement>(null), s = useSettings(), label = t("settings.title");
  return <><button className="icon" aria-label={label} title={label} onClick={() => box.current!.showModal()}><svg viewBox="0 0 24 24" aria-hidden><path d="M4 7.5h9m5 0h2M4 16.5h2m5 0h9" /><circle cx="15.5" cy="7.5" r="2.4" /><circle cx="8.5" cy="16.5" r="2.4" /></svg></button>
    <dialog ref={box} className="settings" aria-labelledby="ayarlar" {...{ closedby: "any" }}><h2 id="ayarlar">{label}</h2>
      {VOLUMES.map((v) => <label key={v}>{t(`settings.${v}`)}<input type="range" min={0} max={1} step={.05} value={s[v]} onChange={(e) => setSettings({ [v]: e.target.valueAsNumber })} onPointerUp={() => v === "effects" && sfx("place-1", .85)} /></label>)}
      <label className="switch"><span>{t("settings.calm")}<small>{t("settings.calmHow")}</small></span><input type="checkbox" checked={isCalm(s)} onChange={(e) => setSettings({ calm: e.target.checked })} /></label>
      <button className="ghost" onClick={() => box.current!.close()}>{t("settings.done")}</button>
      <nav>{(["about", "privacy"] as const).map((p) => <a key={p} href={getPathname({ href: `/${p}`, locale })} target="_blank">{t(`settings.${p}`)}</a>)}</nav><small>{t("settings.version", { x: RELEASE })}</small></dialog></>;
}
