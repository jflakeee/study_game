import {
  monthLength,
  shapes,
  units,
  type Shape,
  type Diagram,
  type Motif,
} from "./diagrams.ts";
export const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (k) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        k
      ]!,
  );
const series = (length: number, draw: (i: number) => string) =>
  Array.from({ length }, (_, i) => draw(i)).join("");
const motifPaths: Record<Motif, string> = {
  leaf: '<path fill="#518461" d="M4 28Q1 5 29 3Q31 29 4 28"/><path fill="#9abd60" d="M4 28Q1 5 29 3Z"/><path stroke="#305747" stroke-width="1.6" d="M2 30L23 9M12 20l-1-8m6 3 7 1"/>',
  boat: '<path fill="#e39339" d="M15 2 2 21h13z"/><path fill="#b94429" d="M17 6v15h13z"/><path fill="#286c7c" d="M0 22h32l-7 8H7z"/><path fill="#4e9eac" d="M0 22h32L7 30z"/>',
  flower:
    series(
      5,
      (i) =>
        `<path transform="rotate(${72 * i} 16 16)" fill="#cf5944" d="M16 16 9 7 16 0 23 7z"/><path fill="#f38155" transform="rotate(${72 * i} 16 16)" d="M16 16V0l7 7z"/>`,
    ) + '<circle cx="16" cy="16" r="5" fill="#ffde73"/>',
  star: '<path fill="#bf6c16" d="M16 0 21 10 32 12 24 20 26 31 16 26 6 31 8 20 0 12 11 10z"/><path fill="#ffc748" d="M16 1v16L1 12l10-2zm15 11-15 5 9 13-9-5-9 5 9-13 5-7z"/>',
};
const motif = (type: Motif) =>
  '<svg aria-hidden="true" viewBox="0 0 32 32">' + motifPaths[type] + "</svg>";
const nouns = { leaf: "나뭇잎", boat: "종이배", star: "별", flower: "꽃" };
const shapePaths: Record<Shape, string> = {
  circle:
    '<circle cx="16" cy="16" r="14" fill="#236b85"/><path d="M6 26A14 14 0 0 1 26 6Z" fill="#64afbd"/>',
  triangle:
    '<path fill="#c15832" d="M16 1 1 29h30z"/><path fill="#ef9361" d="M16 1v28H1z"/>',
  square:
    '<path fill="#427457" d="M2 2h28v28H2z"/><path fill="#90b86c" d="M2 30V2h28z"/>',
};
function shapeImage(shape: Shape) {
  return (
    '<svg aria-hidden="true" viewBox="0 0 32 32">' +
    shapePaths[shape] +
    "</svg>"
  );
}
export function shapeOption(text: string) {
  const shape = (Object.keys(shapes) as Shape[]).find(
    (k) => shapes[k] === text,
  );
  return (shape ? shapeImage(shape) : "") + esc(text);
}
function clock(hour: number, minute: number, solution: boolean) {
  const long = minute / 5 || 12;
  const small = minute
    ? hour + "~" + ((hour % 12) + 1) + " 사이"
    : String(hour);
  const alt = `짧은바늘 위치는 ${small}, 긴바늘은 숫자 ${long}을 가리켜요.`;
  const ticks = series(
    60,
    (i) =>
      `<path transform="rotate(${6 * i} 110 110)" d="M110 15v${i % 5 ? 3 : 7}" stroke="${i % 5 ? "#ab9670" : "#355c51"}" stroke-width="${i % 5 ? 1 : 2.8}" stroke-linecap="round"/>`,
  );
  const numerals = series(12, (i) => {
    const angle = (i * Math.PI) / 6;
    const x = (110 + 73 * Math.sin(angle)).toFixed(2),
      y = (110 - 73 * Math.cos(angle)).toFixed(2);
    return `<text x="${x}" y="${y}" dy=".34em">${i || 12}</text>`;
  });
  const arc = minute
    ? `<circle class="minute-arc" cx="110" cy="110" r="99" fill="none" stroke="#d85c2c" stroke-width="5" pathLength="60" stroke-dasharray="${minute} 60" transform="rotate(-90 110 110)"/>`
    : "";
  return `<div class="dial${solution ? " explained" : ""}"><svg role="img" aria-label="${alt}" viewBox="0 0 220 222">
 <circle cx="110" cy="112" r="107" fill="#123932"/>
 <circle cx="110" cy="109" r="107" fill="#397160"/>
 <circle cx="110" cy="110" r="100" fill="#fffdf4" stroke="#1e5347" stroke-width="2"/>
 ${arc}${ticks}${numerals}
 <path class="hour" fill="#1e5049" transform="rotate(${(hour % 12) * 30 + minute / 2} 110 110)" d="M104 117V78l6-12 6 12v39z"/>
 <path class="minute" fill="#c24c24" transform="rotate(${minute * 6} 110 110)" d="M107 121V58l3-9 3 9v63z"/>
 <circle cx="110" cy="110" r="7" fill="#fff6d4" stroke="#1f4c43" stroke-width="3"/>
 </svg><div class="dial-key"><span>짧은바늘</span><span>긴바늘</span></div></div>`;
}
function calendar(s: Extract<Diagram, { type: "calendar" }>, solved: boolean) {
  const start = new Date(Date.UTC(s.year, s.month - 1, 1)).getUTCDay();
  const length = monthLength(s.year, s.month);
  const goal = s.day + s.weeks * 7;
  const cell = (i: number) => {
    const day = i - start + 1;
    if (day < 1 || day > length) return "<td></td>";
    const mark =
      day === s.day
        ? "start-date"
        : solved && day === goal
          ? "end-date"
          : solved && day > s.day && day < goal && (day - s.day) % 7 === 0
            ? "through-date"
            : "";
    const name =
      mark === "start-date" ? "시작일 " : mark === "end-date" ? "도착일 " : "";
    return `<td><span class="${mark}" aria-label="${name}${day}일">${day}</span></td>`;
  };
  const rows = series(
    Math.ceil((start + length) / 7),
    (r) => "<tr>" + series(7, (col) => cell(7 * r + col)) + "</tr>",
  );
  return `<table class="month"><caption>${s.year}년 ${s.month}월</caption><thead><tr>${Array.from("일월화수목금토", (w) => '<th scope="col">' + w + "</th>").join("")}</tr></thead><tbody>${rows}</tbody></table>`;
}
function pattern(s: Extract<Diagram, { type: "pattern" }>, solved: boolean) {
  const shapesText = series(
    s.shown,
    (i) => shapes[s.cycle[i % s.cycle.length]] + ", ",
  );
  const answer = s.cycle[s.shown % s.cycle.length];
  const row = series(s.shown + 1, (i) => {
    const blank = i === s.shown;
    const begin = i % s.cycle.length === 0;
    return `<span class="${blank ? "gap-tile " : ""}${begin ? "cycle-start" : ""}">${blank && !solved ? "?" : shapeImage(s.cycle[i % s.cycle.length])}</span>`;
  });
  return `<div class="strip${solved ? " explained" : ""}" role="img" aria-label="${shapesText}${solved ? shapes[answer] : "빈칸"}">${row}</div>`;
}
export function illustrate(s: Diagram, solved: boolean) {
  switch (s.type) {
    case "clock":
      return clock(s.hour, s.minute, solved);
    case "calendar":
      return calendar(s, solved);
    case "pattern":
      return pattern(s, solved);
    case "passage":
      return (
        '<div class="reading"><b>' +
        esc(s.heading) +
        "</b>" +
        s.lines
          .map(
            (line, i) =>
              "<p>" +
              (solved && i === s.keyLine
                ? "<mark>" + esc(line) + "</mark>"
                : esc(line)) +
              "</p>",
          )
          .join("") +
        "</div>"
      );
    case "trio": {
      const ten = s.amounts.map((a, i) =>
        s.amounts.some((b, j) => j !== i && a + b === 10),
      );
      return (
        '<div class="trio">' +
        s.amounts
          .map(
            (n, i) =>
              `<div class="cup${solved && ten[i] ? " make-ten" : ""}" role="img" aria-label="${nouns[s.motif]} ${n}${units[s.motif]}"><div>${motif(s.motif).repeat(n)}</div><b>${n}${units[s.motif]}</b></div>`,
          )
          .join("") +
        "</div>"
      );
    }
    case "array":
      return `<div class="rows${solved ? " explained" : ""}" aria-label="${nouns[s.motif]} 한 줄에 ${s.across}${units[s.motif]}씩 ${s.down}줄" role="img">${series(s.down, () => "<div>" + motif(s.motif).repeat(s.across) + "</div>")}</div>`;
  }
}
