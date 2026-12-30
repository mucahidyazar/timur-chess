import { T } from "../engine/board.ts";
import { useTranslations } from "next-intl";
import { iconOf, useNames } from "../game/names.ts";
import { go } from "../game/store.ts";
const LIST = [T.king, T.prince, T.adventitious, T.general, T.vizier, T.giraffe, T.picket, T.knight, T.rook, T.elephant, T.camel, T.engine, T.pRook, T.pPawn];
export function Rules() {
  const t = useTranslations(), names = useNames();
  return <main className="panel-screen"><div className="panel"><button className="back" onClick={() => go("home")}>{t("common.home")}</button><h1>{t("menu.rules")}</h1>
    <p>{t("rules.board")}</p>
    <ul className="pieces">{LIST.map((p, i) => <li key={p}><img src={iconOf(p, (i % 2) as 0 | 1)} alt="" /><div><b>{names.piece(p)}</b><p>{names.how(p)}</p></div></li>)}</ul>
    <h2>{t("rules.end")}</h2><ul className="plain"><li>{t("rules.mate")}</li><li>{t("rules.noMove")}</li><li>{t("rules.citadel")}</li><li>{t("rules.swap")}</li><li>{t("rules.quiet")}</li></ul>
    <button className="gold wide" onClick={() => go("setup")}>{t("setup.title")}</button></div></main>;
}
