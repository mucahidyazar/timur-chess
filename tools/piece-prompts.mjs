// İki ordunun taş referanslarını tarif eder ve üretim kuyruğunu yazar.
import { writeFileSync } from "node:fs";
const STYLE = "Studio product photograph of ONE single hand-painted museum-grade resin chess miniature, the same realistic sculpting and painting style as the figures in the reference board photo: crisp sculpted folds, chipped metallic armour with real steel and bronze sheen, matte fabric, fine brush shading, slightly stocky heroic proportions, thick sturdy limbs and props suitable for a chess piece. Three-quarter front view from slightly above eye level, full figure completely visible with generous margin, centred. Feet stand directly on an invisible flat floor: NO base, NO pedestal, NO plinth, NO ground, no other figures, no text. Plain uniform light grey background, soft even shadowless lighting, sharp focus everywhere.";
const T = "Army: Timurid Central Asian empire. Palette: dark blackened steel lamellar, deep olive green and dark teal wool, brown leather, aged bronze trim, small dark red accents.";
const O = "Army: Ottoman empire. Palette: crimson red, ivory white, polished gold, small navy blue accents.";
const P = {
  timurid: {
    king: "Standing emperor Timur: tall stern bearded ruler, golden crown-helmet with white plume, heavy dark brocade coat with broad fur collar, sheathed curved sabre at the belt, one hand on the hilt.",
    prince: "Standing young beardless prince, small golden circlet helmet, short dark teal brocade coat, hands resting on a sheathed sword held point down in front of him.",
    general: "Standing veteran general in full steel lamellar armour, pointed helmet with mail aventail, short dark red cape, holding a heavy bronze mace against the shoulder.",
    vizier: "Standing elderly vizier with long grey beard, large cream turban, long dark olive robe with bronze embroidery, holding a rolled scroll against the chest.",
    giraffe: "A standing giraffe with dark brown reticulated coat, neck upright and thick, wearing a dark teal and bronze ceremonial saddle blanket and a bronze collar, legs straight and sturdy.",
    picket: "A mounted scout on a stocky brown steppe horse standing still, rider in light lamellar and fur-trimmed hat, holding a composite bow close to the body, quiver at the hip.",
    knight: "A heavy cavalry lancer on an armoured dark bay horse standing still with one foreleg raised, steel lamellar rider, pointed helmet with red tuft, upright thick lance with a small dark green swallow-tail pennant.",
    rook: "A square medieval Central Asian siege watch-tower of weathered brown timber and dark stone with crenellated top, bronze studded door, one small helmeted guard visible at the top.",
    elephant: "A grey war elephant standing still with bronze forehead armour, dark red blanket, and a square crenellated wooden war tower on its back with one archer inside.",
    camel: "A mounted warrior on a two-humped Bactrian camel standing still, camel light brown with a dark teal saddle cloth, rider in steel lamellar and pointed helmet, hands on the reins.",
    engine: "A compact medieval counterweight trebuchet siege engine of dark weathered timber with bronze fittings, thick beams, four solid wooden wheels, throwing arm folded low, one crouching engineer beside it attached to the frame.",
    pawn: "A standing foot soldier in dark lamellar armour and pointed steel helmet, round steel shield with central boss held in front, short curved sabre held low, dark red trousers and boots.",
  },
  ottoman: {
    king: "Standing sultan: tall bearded ruler with an enormous white ceremonial turban with gold bands and a feathered jewel, long crimson kaftan with white ermine trim, gold belt with curved dagger.",
    prince: "Standing young prince with a small white turban with a red top and feather, short crimson and ivory kaftan with gold buttons, one hand on a sheathed sabre.",
    general: "Standing grand commander with a white turban wrapped around a gold helmet, golden brocade kaftan over mail, dark red cloak, holding an ornate golden ceremonial mace upright close to the body.",
    vizier: "Standing elderly grand vizier with long white beard, tall white turban with red cap, crimson open robe over an ivory gown with green sash, hands folded over a closed book.",
    giraffe: "A standing giraffe with light golden reticulated coat, neck upright and thick, wearing a crimson and gold ceremonial saddle blanket and a gold collar, legs straight and sturdy.",
    picket: "A mounted light scout raider on a stocky white horse standing still, rider in crimson jacket with a tall white felt cap, small round shield, curved sabre at the hip, hands on the reins.",
    knight: "An armoured sipahi cavalryman on a chestnut horse with red and gold barding standing still with one foreleg raised, gilded turban helmet, round red shield, upright thick lance with a small red pennant.",
    rook: "A square stone castle tower of pale grey limestone blocks with crenellated battlements, small arched windows, crimson banner on the front, one small guard with a red cap visible at the top.",
    elephant: "A grey war elephant standing still with golden forehead armour, crimson and gold blanket, and a square crenellated ivory-and-red painted wooden war tower on its back with one archer inside.",
    camel: "A mounted warrior on a one-humped dromedary camel standing still, camel pale sand coloured with a crimson and gold saddle cloth with tassels, rider in mail with a white turban, hands on the reins.",
    engine: "A compact Ottoman bronze siege cannon on a thick red-painted wooden carriage with four solid wheels and gold fittings, ornate cast barrel, one crouching gunner beside it touching the carriage.",
    pawn: "A standing janissary soldier with a tall white felt bork cap with gold front plate, navy blue coat with crimson trousers, round red shield with gold rim held in front, matchlock musket held against the shoulder.",
  },
};
const out = [];
for (const [army, pieces] of Object.entries(P)) for (const [k, d] of Object.entries(pieces))
  out.push({ out: `art/pieces/${army}-${k}.png`, refs: ["art/reference-board.jpg"], prompt: `${STYLE}\n${army === "timurid" ? T : O}\nSubject: ${d}` });
const pick = process.argv[2]?.split(",");
writeFileSync("art/raw/queue.json", JSON.stringify(pick ? out.filter((j) => pick.some((p) => j.out.includes(p))) : out, null, 1));
