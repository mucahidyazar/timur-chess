import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { useStore } from "../game/store.ts";
import { Bar } from "./Bar.tsx";
import { Home } from "./Home.tsx";
import { Match } from "./Match.tsx";
import { ProfileScreen } from "./Profile.tsx";
import { Rules } from "./Rules.tsx";
import { Setup } from "./Setup.tsx";
import { useSound } from "./Sound.tsx";
import { StageHost } from "./StageHost.tsx";

/** Ekran değişince eskisi bir anda silinmez: görüntüsü yerinde kalıp söner, yenisi onun üstünde belirir. */
function fadeOld() {
  const old = document.querySelector("main"); if (!old || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const copy = old.cloneNode(true) as HTMLElement; copy.inert = true; copy.setAttribute("aria-hidden", "true"); copy.classList.add("leaving"); copy.style.top = `${old.getBoundingClientRect().top}px`;
  copy.querySelectorAll("dialog").forEach((d) => d.remove()); copy.querySelectorAll("[id],[name]").forEach((e) => { e.removeAttribute("id"); e.removeAttribute("name"); });
  document.body.append(copy); void copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, easing: "ease-out", fill: "forwards" }).finished.finally(() => copy.remove());
}
export function App() {
  const screen = useStore((s) => s.screen), notice = useStore((s) => s.notice), t = useTranslations(), day = useStore((s) => s.day);
  useSound();
  useEffect(() => useStore.subscribe((s, p) => { if (s.screen !== p.screen) fadeOld(); }), []);
  useEffect(() => { document.documentElement.dataset.screen = screen; }, [screen]);
  useEffect(() => { document.documentElement.dataset.day = String(day); }, [day]);
  useEffect(() => { document.title = t("brand.full"); }, [t]);
  return <>
    <StageHost />
    {screen === "home" ? <Home /> : screen === "setup" ? <Setup /> : screen === "match" ? <Match /> : screen === "profile" ? <ProfileScreen /> : <Rules />}
    <Bar />
    <div className="notice" role="status" aria-live="polite">{notice && <p>{t(`notice.${notice.id}`, notice.values)}</p>}</div>
  </>;
}
