"use strict";

/*
  Festival book: cream stock and terracotta cut edges over moss and honey grounds.
  A folded book, hinged village pieces, and printed example trays share a warm left key.
  Keep the demonstration clear at 320px, with ~100ms stagger and a settled pose around 1s.
*/
const paperStoryScenes = {
  library: ["gate", ["book", "letter"], ["star", "drum"], ["pencil", "hat"]],
  summary: ["school", ["clock"], ["paper-sheet", "check"], ["star", "book"]],
  post: ["post", ["letter", "letter"], ["pointer", "letter"], ["letter-box"]],
  festival: ["festival", ["teacher", "lantern"], ["lantern", "flag"], ["star", "gate-fold"]],
  clinic: ["clinic", ["doctor", "person", "person"], ["person", "door"], ["chair"]],
  ball: ["festival", ["ball-fold", "spin"], ["pointer", "ball-fold"], ["lantern", "lantern"]],
  matching: ["square", ["lantern", "lantern"], ["pointer", "link-fold"], ["lantern", "lantern", "check"]],
  order: ["gate", ["lantern", "lantern"], ["lantern", "lantern", "lantern"], ["lantern", "lantern", "lantern", "lantern"]],
  placement: ["square", ["lantern"], ["pointer", "empty-slot"], ["filled-slot"]],
  route: ["gate", ["friend"], ["sign-right", "steps"], ["gate-fold", "flag"]],
  differences: ["festival", ["tree", "triangle"], ["lens"], ["tree", "square"]],
  collect: ["festival", ["diamond"], ["diamond", "diamond", "diamond"], ["diamond-flag"]],
  rhythm: ["stage", ["drum", "beat"], ["rest"], ["drum", "beat"]],
  timing: ["festival", ["clock", "flag-square"], ["flag", "beat"], ["filled-slot", "check"]],
  house: ["square", ["lantern"], ["pointer", "window-fold"], ["house-lit"]],
  clothes: ["stage", ["hat", "shirt", "shoes"], ["pointer", "shirt"], ["dressed"]],
  makeup: ["stage", ["star", "circle"], ["pointer", "face"], ["face-decorated"]],
  writing: ["school", ["printer", "paper-sheet"], ["pencil", "paper-sheet"], ["check", "paper-sheet"]],
  homework: ["school", ["paper-sheet", "down-fold"], ["pencil", "paper-sheet"], ["paper-sheet", "check"]],
  camera: ["school", ["pencil", "paper-sheet"], ["camera-fold"], ["paper-sheet", "lens"]],
  guardian: ["school", ["friend", "clock"], ["letter", "adult"], ["clock", "check"]],
  connected: ["school", ["adult", "lock-fold"], ["link-fold", "phone"], ["phone", "friend"]],
  audit: ["school", ["paper-sheet", "lens"], ["camera-fold"], ["paper-sheet", "check"]],
  counting: ["post", ["boat", "boat"], ["pointer", "boat"], ["dots-fold"]],
  comparison: ["square", ["star", "star"], ["lens"], ["star", "star", "star"]],
  addition: ["post", ["boat"], ["plus-fold", "boat"], ["boat", "boat"]],
  subtraction: ["post", ["boat", "boat", "boat"], ["pointer", "boat"], ["boat", "boat"]],
  tens: ["school", ["filled-slot"], ["plus-fold", "star"], ["filled-slot", "star"]],
  zero: ["post", ["letter"], ["sign-right", "letter"], ["letter-box"]],
  word: ["school", ["tree"], ["lens", "book"], ["pointer", "paper-sheet"]],
  correction: ["stage", ["paper-sheet", "lens"], ["pointer", "pencil"], ["paper-sheet", "check"]],
  sentence: ["stage", ["door"], ["friend", "steps"], ["clap"]],
};

const paperSceneEntries = new WeakMap();
const paperSceneActions = {
  post: ["letter", "translateX(35%) rotateY(-35deg)"],
  clinic: ["person", "translateX(45%) rotate(7deg)"],
  ball: ["ball-fold", "rotate(195deg)"],
  route: ["friend", "translateX(48%) rotate(8deg)"],
  differences: ["lens", "translateX(28%) rotate(-15deg)"],
  collect: ["diamond", "translateY(-22%) rotate(-18deg)"],
  rhythm: ["drum", "rotateX(-28deg)"],
  timing: ["flag", "rotate(-34deg)"],
  house: ["lantern", "translate(42%,-24%) rotateY(-24deg)"],
  clothes: ["shirt", "translate(40%,-14%) rotateY(-24deg)"],
  makeup: ["star", "translate(36%,-15%) rotate(32deg)"],
  writing: ["pencil", "translateX(30%) rotate(-14deg)"],
  homework: ["pencil", "translateX(30%) rotate(-14deg)"],
  correction: ["pencil", "translateX(30%) rotate(-14deg)"],
  sentence: ["door", "rotateY(-54deg)"],
};

function paperSceneKind(key, params) {
  const mode = params.get("mode");
  if (key === "practice") return { festival: "festival", ball: "ball", "doctor-review": "clinic" }[mode] ?? "post";
  if (key === "decorate") return ["clothes", "makeup"].includes(mode) ? mode : "house";
  if (key === "matching") return ["order", "placement"].includes(mode) ? mode : key;
  if (key === "differences") return mode === "collect" ? "collect" : key;
  if (key === "lesson") {
    return {
      "count-small": "counting", quantity: "counting", zero: "zero", "count-nine": "comparison",
      "add-small": "addition", "subtract-small": "subtraction", tens: "tens",
      "letter-correction": "correction", sentence: "sentence",
    }[params.get("concept")] ?? "word";
  }
  return key;
}

function createPaperCover() {
  const book = document.createElement("div");
  book.className = "paper-cover-book";
  const ground = document.createElement("span");
  ground.className = "paper-cover-ground";
  book.append(ground);
  const scenery = [
    ["moon", 76, 9, .7], ["tree", 14, 22, .9], ["gate-fold", 62, 23, 1.36],
    ["house-lit", 38, 28, 1.15], ["tree", 88, 37, 1.08], ["lantern", 72, 54, .67],
    ["flower", 17, 65, .53], ["letter", 25, 58, .89], ["teacher", 42, 53, .85],
    ["friend", 56, 58, 1.12], ["star", 82, 11, .51], ["flower", 91, 67, .62],
  ];
  for (const [kind, x, y, size] of scenery) {
    const holder = document.createElement("span");
    holder.className = "paper-cover-prop";
    holder.style.setProperty("--x", x + "%");
    holder.style.setProperty("--y", y + "%");
    holder.style.setProperty("--size", size);
    if (kind === "friend") holder.dataset.coverCharacter = "";
    holder.append(makePaperPiece(kind));
    book.append(holder);
  }
  return book;
}

function createPaperStrip(kind) {
  const [place, ...steps] = paperStoryScenes[kind];
  const strip = document.createElement("div");
  strip.className = "paper-scenes-strip paper-place";
  strip.dataset.paperPlace = place;
  for (const [index, objects] of steps.entries()) {
    if (index > 0) {
      const arrow = document.createElement("span");
      arrow.className = "paper-scenes-arrow";
      strip.append(arrow);
    }
    const tray = document.createElement("div");
    tray.className = "paper-scenes-step";
    tray.append(...objects.map(makePaperPiece));
    strip.append(tray);
  }
  return strip;
}

function mountPaperScene(element, key = element.dataset.paperScene) {
  const kind = paperSceneKind(key, new URLSearchParams(location.search));
  if (element.dataset.paperRendered === kind || (kind !== "cover" && !Object.hasOwn(paperStoryScenes, kind))) return;
  element.dataset.paperRendered = kind;
  element.setAttribute("aria-hidden", "true");
  const artwork = kind === "cover" ? createPaperCover() : createPaperStrip(kind);
  element.replaceChildren(artwork);
  const pieces = [...artwork.querySelectorAll(".paper-object")];
  const show = paperSceneEntries.get(element) ?? createPaperSceneEntry();
  paperSceneEntries.set(element, show);
  const [prop, gesture] = paperSceneActions[kind] ?? [];
  const actor = pieces.find(piece => piece.dataset.piece === prop);
  show(artwork, () => pieces.forEach((piece, index) => {
    if (piece !== actor) {
      playPaperFold(piece, index * 85);
      return;
    }
    playPaperMotion(piece, [
      { transform: "perspective(260px) rotateX(-70deg)" },
      { transform: "perspective(260px) rotateX(0)", offset: .36 },
      { transform: `perspective(260px) ${gesture}`, offset: .73 },
      { transform: "perspective(260px) rotateX(0)" },
    ], { duration: 1340, delay: index * 85, fill: "backwards", easing: "ease-in-out" });
  }));
}

for (const element of document.querySelectorAll("[data-paper-scene]")) mountPaperScene(element);
