import { BADGES, progressOf } from "../game/profile.ts";
import { useFormatter, useTranslations } from "next-intl";
import { portrait, RULERS } from "../game/names.ts";
import { go, setProfile, useStore } from "../game/store.ts";
export function ProfileScreen() {
  const t = useTranslations(), f = useFormatter(), p = useStore((s) => s.profile), { level, k, need } = progressOf(p.xp);
  return <main className="panel-screen"><div className="panel"><button className="back" onClick={() => go("home")}>{t("common.home")}</button><h1>{t("menu.profile")}</h1>
    <label className="field">{t("profile.name")}<input value={p.name} placeholder={t("common.guest")} autoComplete="off" maxLength={24} onChange={(e) => setProfile({ name: e.target.value })} onBlur={(e) => setProfile({ name: e.target.value.trim() })} /></label>
    <section className="xp"><b>{t("common.level", { n: level })}</b><small>{t("profile.nextLevel", { n: need })}</small><i><u style={{ transform: `scaleX(${k})` }} /></i></section>
    <dl className="stats"><div><dt>{t("profile.played")}</dt><dd>{f.number(p.played)}</dd></div><div><dt>{t("profile.won")}</dt><dd>{f.number(p.won)}</dd></div><div><dt>{t("common.draw")}</dt><dd>{f.number(p.drawn)}</dd></div><div><dt>{t("profile.captures")}</dt><dd>{f.number(p.captures)}</dd></div></dl>
    <h2>{t("profile.commanders")}</h2><ul className="gallery">{RULERS.map((r) => <li key={r.id} data-locked={r.level > level}><img src={portrait(r)} alt="" /><b>{t(`ruler.${r.id}`)}</b><small>{r.level > level ? t("common.level", { n: r.level }) : t(`rulerTitle.${r.id}`)}</small></li>)}</ul>
    <h2>{t("profile.badges")}</h2><ul className="badges">{BADGES.map((id) => <li key={id} data-locked={!p.badges.includes(id)}><b>{t(`badge.${id}.name`)}</b><small>{t(`badge.${id}.how`)}</small></li>)}</ul>
    <button className="gold wide" onClick={() => go("setup")}>{t("menu.play")}</button></div></main>;
}
