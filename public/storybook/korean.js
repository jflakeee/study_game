"use strict";

const time = document.querySelector("#korean-time");
const message = document.querySelector("#korean-message");
const start = document.querySelector("#korean-start");
const finishWriting = document.querySelector("#korean-finish");
const pause = document.querySelector("#korean-break");
const photo = document.querySelector("#korean-photo");
const preview = document.querySelector("#korean-preview");
const removePhoto = document.querySelector("#korean-remove-photo");
const photoMessage = document.querySelector("#korean-photo-message");
let database;
let paperToken;
let queue = Promise.resolve();
let previewUrl;

function updateKoreanTime(action = "read") {
  const requestedToken = paperToken;
  queue = queue.then(async () => {
    let result;
    if (database) {
      try {
        result = await changePaperStudy(database, action, requestedToken);
      } catch {
        database.close();
        database = undefined;
      }
    }
    const localState = result?.day ?? freshStudyDay(studyDay(Date.now()));
    const mathDay = localState.subject === "math";
    const writing = localState.active?.kind === "paper";
    const blocked = localState.active?.kind === "screen";
    const wrongDate = localState.day > studyDay(result?.now ?? Date.now());
    const remaining = studyRemaining(localState, result?.now ?? Date.now());
    paperToken = writing ? { day: localState.day, id: localState.active.id } : undefined;
    time.textContent = mathDay ? "오늘의 과목 · 수학" : `국어 · 약 ${Math.ceil(remaining / 60000)}분 남았어요`;
    start.textContent = localState.subject === "korean" ? "이어서 쓰기" : "쓰기 시작";
    start.disabled = !database || wrongDate || mathDay || writing || blocked || remaining === 0;
    pause.hidden = !writing;
    finishWriting.hidden = !writing;
    photo.disabled = !localState.paperAvailable;
    const status = clockMessage({
      remaining, wrongSubject: mathDay, blocked, wrongDate, persistenceFailed: !database,
    }, "korean") || (writing ? "쓰는 동안 화면이 꺼져도 시간이 계속 흘러요." : "");
    if (message.textContent !== status) message.textContent = status;
    showStudyEndLink(message.parentElement, remaining === 0 && !mathDay);
  });
  return queue;
}

function closePreview() {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = undefined;
  preview.removeAttribute("src");
  preview.hidden = true;
  removePhoto.hidden = true;
  photo.value = "";
  photoMessage.textContent = "";
}

start.addEventListener("click", () => void updateKoreanTime("start"));
pause.addEventListener("click", () => void updateKoreanTime("stop"));
finishWriting.addEventListener("click", async () => {
  await updateKoreanTime("finish");
  location.assign("index.html?view=summary");
});
removePhoto.addEventListener("click", closePreview);
photo.addEventListener("change", () => {
  const [file] = photo.files;
  closePreview();
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    photoMessage.textContent = "학습지 사진 파일을 골라 주세요.";
    return;
  }
  previewUrl = URL.createObjectURL(file);
  preview.src = previewUrl;
  preview.hidden = false;
  removePhoto.hidden = false;
});
preview.addEventListener("error", () => {
  closePreview();
  photoMessage.textContent = "이 사진을 열 수 없어요. JPG 또는 PNG 사진을 골라 주세요.";
});
window.addEventListener("pagehide", closePreview);

async function initKorean() {
  try {
    database = await openPracticeStore();
  } catch {
    // A storage error keeps formal study input locked.
  }
  bindStudySummary(null, message.parentElement, () => updateKoreanTime("stop"));
  await updateKoreanTime();
  setInterval(() => void updateKoreanTime(), 1000);
}
void initKorean();

connectStudyLinks("paper", "nav a");
