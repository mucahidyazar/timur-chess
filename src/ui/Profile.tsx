import { BADGES, GUEST, progressOf } from "../game/profile.ts";
import { useTranslations } from "next-intl";
import { portrait, RULERS } from "../game/names.ts";
import { go, setProfile, useStore } from "../game/store.ts";
export function ProfileScreen() {
  const t = useTranslations(), p = useStore((s) => s.profile), { level, k, need } = progressOf(p.xp);
  return <main className="panel-screen"><div className="panel"><button className="back" onClick={() => go("home")}>{t("common.home")}</button><h1>{t("menu.profile")}</h1>
    <label className="field">{t("profile.name")}<input value={p.name === GUEST ? t("common.guest") : p.name} maxLength={24} onChange={(e) => setProfile({ name: e.target.value })} onBlur={(e) => !e.target.value.trim() && setProfile({ name: GUEST })} /></label>
    <section className="xp"><b>{t("common.level", { n: level })}</b><small>{t("profile.nextLevel", { n: need })}</small><i><u style={{ transform: `scaleX(${k})` }} /></i></section>
    <dl className="stats"><div><dt>{t("profile.played")}</dt><dd>{p.played}</dd></div><div><dt>{t("profile.won")}</dt><dd>{p.won}</dd></div><div><dt>{t("common.draw")}</dt><dd>{p.drawn}</dd></div><div><dt>{t("profile.captures")}</dt><dd>{p.captures}</dd></div></dl>
    <h2>{t("profile.commanders")}</h2><ul className="gallery">{RULERS.map((r) => <li key={r.id} data-locked={r.level > level}><img src={portrait(r)} alt="" /><b>{t(`ruler.${r.id}`)}</b><small>{r.level > level ? t("common.level", { n: r.level }) : t(`rulerTitle.${r.id}`)}</small></li>)}</ul>
    <h2>{t("profile.badges")}</h2><ul className="badges">{BADGES.map((id) => <li key={id} data-locked={!p.badges.includes(id)}><b>{t(`badge.${id}.name`)}</b><small>{t(`badge.${id}.how`)}</small></li>)}</ul>
    <button className="gold wide" onClick={() => go("setup")}>{t("menu.play")}</button></div></main>;
}
