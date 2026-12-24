// Synthetic course data only. No curriculum documents are used by public CI.
export const rule = {
  code: "math-test",
  band: "1-2",
  subject: "math",
  scope: "unit",
  termExamples: ["1-1", "1-2"],
  schoolExamples: [],
  supplement: false,
};
const card = {
  id: "letters",
  version: 1,
  approvedVersion: 1,
  placementApprovedVersion: null,
  status: "published",
  code: rule.code,
  subject: "math",
  grade: 1,
  term: "1-1",
  skillId: "course.demo.count",
  context: "post",
  route: "practice",
  phase: "R1",
  usage: "start",
  task: "편지 나누기",
  prompt: "편지 5장을 2장씩 넣을 때 봉투는 몇 개 필요해?",
  hint: "남은 편지도 넣어야 해.",
  feedback: "2개를 채우고 1장이 남아서 3개가 필요해.",
  followUp: "모두 4장이라면?",
  kind: "choice",
  scene: { type: "capacity", total: 5, capacity: 2, unit: "장", needs: [] },
  options: [
    { id: "one", text: "1개" },
    { id: "two", text: "2개" },
    { id: "three", text: "3개" },
  ],
  answer: "three",
};
export const choice = card;
export const other = {
  ...card,
  id: "meals",
  context: "kitchen",
  usage: "transfer",
  task: "도시락 나누기",
  prompt: "도시락 5개를 2개씩 넣으면 상자가 몇 개 필요해?",
};
const { answer, options, ...common } = card;
const pieces = [
  { id: "a", color: "red", shape: "triangle", pattern: "dot" },
  { id: "b", color: "blue", shape: "circle", pattern: "stripe" },
  { id: "c", color: "blue", shape: "triangle", pattern: "stripe" },
];
export const split = {
  ...common,
  id: "beads",
  skillId: "course.demo.beads",
  task: "구슬 섞기",
  prompt: "두 색을 섞어 나눠 봐.",
  kind: "split",
  scene: { type: "beads", needs: [], objects: pieces },
  bins: ["A", "B"],
  rule: "nonemptyMixed",
  phase: "R2",
};
export const sort = {
  ...common,
  id: "sort",
  skillId: "course.demo.sort",
  task: "조각 모으기",
  prompt: "색과 모양을 나눠 봐.",
  kind: "sort",
  scene: { type: "tokens", needs: [], objects: pieces },
  passes: [
    {
      by: "color",
      bins: ["red", "blue"],
      expected: { a: "red", b: "blue", c: "blue" },
    },
    {
      by: "shape",
      bins: ["circle", "triangle"],
      expected: { a: "triangle", b: "circle", c: "triangle" },
    },
  ],
  phase: "R2",
};
export const partner = {
  ...common,
  id: "listen",
  skillId: "course.demo.observe",
  route: "partner",
  kind: "observe",
  task: "함께 듣기",
  prompt: "부탁을 들어 봐.",
  scene: { type: "partner", adultOnly: "어른 전용 문장", needs: [] },
  rubric: "부탁을 듣고 선택했는지 확인해요.",
};
export const cards = [choice, other, split, sort, partner];
export function catalog(list = cards) {
  return { enabled: true, cards: list, rules: [rule] };
}
