import { useLayoutEffect, useRef } from "react";
import { useLocale, useTranslations } from "next-intl";
import { getPathname } from "../i18n/navigation.ts";
import { LANGUAGES, routing } from "../i18n/routing.ts";
import { go, useStore } from "../game/store.ts";
import { hasWebGL } from "../game/webgl.ts";
import { useChooseLanguage } from "./Root.tsx";
import { SettingsButton } from "./Settings.tsx";
import { DayToggle, SoundToggle, WatchOpening } from "./Sound.tsx";

/** Oyunun adı. Menüde büyük durur, başka her yerde sol üste yerleşir; aynı iki sözcük arada yürür, hiç kaybolmaz. */
function Brand() {
  const t = useTranslations(), lang = useLocale(), screen = useStore((s) => s.screen), hero = useStore((s) => s.screen === "home" && s.top && !s.tour), box = useRef<HTMLAnchorElement>(null);
  useLayoutEffect(() => {
    const el = box.current!, [a, b] = el.querySelectorAll("span") as unknown as [HTMLElement, HTMLElement];
    const place = (jump: boolean) => {
      const at = document.querySelectorAll(".hero-title span"), o = el.getBoundingClientRect(), k = parseFloat(getComputedStyle(el).fontSize) / parseFloat(getComputedStyle(a).fontSize), w = a.offsetWidth * k, gap = parseFloat(getComputedStyle(el).fontSize) * .3;
      el.dataset.jump = String(jump); el.style.width = `${w + gap + b.offsetWidth * k}px`;
      [a, b].forEach((x, i) => { const r = at[i]?.getBoundingClientRect(); x.style.transform = hero && r ? `translate(${r.left - o.left}px, ${r.top - o.top}px)` : `translate(${i ? w + gap : 0}px, 0) scale(${k})`; });
      if (jump) { a.getBoundingClientRect(); el.dataset.jump = "false"; }
    };
    let alive = true; const again = () => place(true);
    place(!el.style.width); void document.fonts.ready.then(() => alive && place(false)); addEventListener("resize", again);
    return () => { alive = false; removeEventListener("resize", again); };
  }, [hero, lang]);
  return <a ref={box} className="brand" href={getPathname({ href: "/", locale: lang })} aria-label={t("brand.full")} onClick={(e) => { e.preventDefault(); if (screen === "home") dispatchEvent(new Event("basa-don")); else go("home"); }}><span>{t("brand.first")}</span><span>{t("brand.second")}</span></a>;
}
export function Bar() {
  const t = useTranslations(), lang = useLocale(), choose = useChooseLanguage(), hero = useStore((s) => s.screen === "home" && s.top), play = useStore((s) => s.screen === "home" && !s.top);
  const small = useStore((s) => s.screen !== "home" || !s.top || s.tour);
  return <header className="bar" data-play={play} data-small={small}><Brand /><div className="bar-tools">
    {play && <button className="gold" onClick={() => go("setup")}>{t("menu.play")}</button>}
    {hero && <WatchOpening />}
    <SoundToggle />
    <div className="langs" role="group" aria-label={t("bar.language")}>{routing.locales.map((l) => <button key={l} lang={l} aria-label={LANGUAGES[l]} title={LANGUAGES[l]} aria-pressed={l === lang} onClick={() => choose(l)}>{l.toUpperCase()}</button>)}</div>
    {hasWebGL && <DayToggle />}<SettingsButton /></div></header>;
}
