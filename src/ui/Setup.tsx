import { useState, type FormEvent } from "react";
import type { Level } from "../engine/bot.ts";
import type { Side } from "../engine/board.ts";
import { useTranslations } from "next-intl";
import { portrait, RULERS } from "../game/names.ts";
import { levelOf } from "../game/profile.ts";
import { go, joinRoom, setProfile, startGame, useStore, type Mode, type Setup as Options } from "../game/store.ts";

export function Choice<V extends string | number>({ label, value, options, onChange }: { label: string; value: V; options: [V, string][]; onChange: (v: V) => void }) {
  return <fieldset className="choice"><legend>{label}</legend><div>{options.map(([v, n]) => <label key={v}><input type="radio" name={label} checked={v === value} onChange={() => onChange(v)} /><span>{n}</span></label>)}</div></fieldset>;
}
export function Setup() {
  const t = useTranslations(), open = useStore((s) => !!s.game && !s.game.result), o = useStore((s) => s.setup), profile = useStore((s) => s.profile), [code, setCode] = useState(""), level = levelOf(profile.xp);
  const set = (p: Partial<Options>) => useStore.setState({ setup: { ...o, ...p } });
  const join = (e: FormEvent) => { e.preventDefault(); if (code.length === 6) joinRoom(code); };
  return <main className="panel-screen"><div className="panel">
    <button className="back" onClick={() => go("home")}>{t("common.home")}</button><h1>{t("setup.title")}</h1>
    {open && <button className="ghost" onClick={() => go("match")}>{t("setup.resume")}</button>}
    <Choice<Mode> label={t("setup.opponent")} value={o.mode} options={[["bot", t("common.bot")], ["online", t("menu.online")], ["local", t("setup.local")]]} onChange={(mode) => set({ mode })} />
    {o.mode === "bot" && <Choice<Level> label={t("setup.strength")} value={o.level} options={[[1, t("botLevel.1")], [2, t("botLevel.2")], [3, t("botLevel.3")], [4, t("botLevel.4")]]} onChange={(l) => set({ level: l })} />}
    <Choice<Side> label={t("setup.army")} value={o.side} options={[[0, t("setup.timuridsFirst")], [1, t("army.ottoman")]]} onChange={(side) => set({ side })} />
    <fieldset className="rulers"><legend>{t("setup.commander")}</legend><div>{RULERS.filter((r) => r.side === o.side).map((r) => { const locked = r.level > level;
      return <label key={r.id} data-locked={locked}><input type="radio" name="ruler" disabled={locked} checked={profile.rulers[o.side] === r.id} onChange={() => setProfile({ rulers: (o.side ? [profile.rulers[0], r.id] : [r.id, profile.rulers[1]]) })} /><img src={portrait(r)} alt="" /><b>{t(`ruler.${r.id}`)}</b><small>{locked ? t("setup.unlocks", { n: r.level }) : t(`rulerTitle.${r.id}`)}</small></label>; })}</div></fieldset>
    <Choice<number> label={t("setup.time")} value={o.minutes} options={[[0, t("setup.noLimit")], [10, t("setup.minutes", { n: 10 })], [20, t("setup.minutes", { n: 20 })], [30, t("setup.minutes", { n: 30 })]]} onChange={(minutes) => set({ minutes })} />
    <button className="gold wide" onClick={() => startGame(o)}>{o.mode === "online" ? t("setup.createRoom") : t("setup.start")}</button>
    {o.mode === "online" && <form className="join" onSubmit={join}><label htmlFor="code">{t("setup.roomCode")}</label><div><input id="code" value={code} maxLength={6} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="ABC234" onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} /><button className="ghost" disabled={code.length !== 6}>{t("setup.join")}</button></div></form>}
  </div></main>;
}
