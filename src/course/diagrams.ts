export const shapes = { circle: "동그라미", triangle: "세모", square: "네모" };
export type Shape = keyof typeof shapes;
export type Motif = "leaf" | "boat" | "flower" | "star";
export const units = {
  leaf: "장",
  boat: "척",
  flower: "송이",
  star: "개",
} as const;
export type Diagram =
  | { type: "clock"; hour: number; minute: number }
  | {
      type: "calendar";
      year: number;
      month: number;
      day: number;
      weeks: number;
    }
  | { type: "pattern"; cycle: Shape[]; shown: number }
  | { type: "array"; motif: Motif; across: number; down: number }
  | { type: "trio"; motif: Motif; amounts: number[] }
  | { type: "passage"; heading: string; lines: string[]; keyLine: number };

const between = (value: number, low: number, high: number) =>
  Number.isSafeInteger(value) && value >= low && value <= high;
const words = (value: string) => typeof value === "string" && !!value.trim();
export const monthLength = (year: number, month: number) =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();

// Reject a misprinted diagram before it can reach a learner. Text comprehension
// still requires an educator to check the chosen answer.
export function validDiagram(
  s: Diagram,
  grade: number,
  answers: string[],
  key: string,
): boolean {
  switch (s.type) {
    case "clock":
      return (
        between(s.hour, 1, 12) &&
        between(s.minute, 0, 59) &&
        s.minute % 5 === 0 &&
        (grade !== 1 || s.minute % 30 === 0) &&
        key === s.hour + "시" + (s.minute ? " " + s.minute + "분" : "")
      );
    case "calendar":
      return (
        between(s.year, 1900, 2099) &&
        between(s.month, 1, 12) &&
        between(s.weeks, 1, 4) &&
        between(s.day, 1, monthLength(s.year, s.month) - 7 * s.weeks) &&
        key === s.day + 7 * s.weeks + "일"
      );
    case "pattern":
      return (
        Array.isArray(s.cycle) &&
        between(s.cycle.length, 2, 4) &&
        s.cycle.every(
          (shape) => typeof shape === "string" && Object.hasOwn(shapes, shape),
        ) &&
        new Set(s.cycle).size > 1 &&
        between(s.shown, s.cycle.length * 2, 8) &&
        answers.every((a) => Object.values(shapes).includes(a)) &&
        key === shapes[s.cycle[s.shown % s.cycle.length]]
      );
    case "trio":
      return (
        typeof s.motif === "string" &&
        Object.hasOwn(units, s.motif) &&
        Array.isArray(s.amounts) &&
        s.amounts.length === 3 &&
        s.amounts.every((n) => between(n, 1, 9)) &&
        s.amounts.some((a, i) =>
          s.amounts.some((b, j) => i !== j && a + b === 10),
        ) &&
        key === s.amounts.reduce((a, b) => a + b, 0) + units[s.motif]
      );
    case "array":
      return (
        typeof s.motif === "string" &&
        Object.hasOwn(units, s.motif) &&
        between(s.across, 2, 9) &&
        between(s.down, 2, 9) &&
        key === s.across * s.down + units[s.motif]
      );
    case "passage":
      return (
        words(s.heading) &&
        Array.isArray(s.lines) &&
        between(s.lines.length, 2, 5) &&
        s.lines.every(words) &&
        between(s.keyLine, 0, s.lines.length - 1)
      );
    default:
      return false;
  }
}
