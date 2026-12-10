"use strict";

const paperMathObjects = {
  "종이등": "lantern", "편지": "letter", "초대장": "letter", "이름표": "badge",
  "안내표": "ticket", "표": "ticket", "종이배": "boat", "종이 별": "star", "종이 조각": "fold",
};

const paperPictureKinds = {
  "🌳": "tree", "🧢": "hat", "🦋": "butterfly", "🚪": "door", "🌙": "moon",
  "⭐": "star", "✏️": "pencil", "🚩": "flag", "✉️": "letter", "💃": "dance",
  "👏": "clap", "🎣": "fishing", "📖": "book", "🎤": "sing", "🌊": "wave",
  "🧼": "soap", "✂️": "scissors", "🦐": "shrimp", "🥛": "milk",
};

const paperActionKinds = {
  "무대 오르기": "stairs", "모자 쓰기": "hat", "박수 치기": "clap",
  "자리에 앉기": "chair", "표 받기": "ticket", "문 열기": "door",
};

function makePaperPiece(kind) {
  const piece = document.createElement("span");
  piece.className = "paper-object";
  piece.dataset.piece = kind;
  piece.setAttribute("aria-hidden", "true");
  if (kind === "lantern") piece.classList.add("paper-lantern");
  if (kind === "letter") piece.classList.add("paper-invitation");
  return piece;
}
