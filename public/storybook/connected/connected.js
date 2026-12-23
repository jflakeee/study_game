import { studyBackendReady, connectStudy, displayError, linkQuery } from "../connected-client.js";

const $ = id => document.getElementById(id);
const login = $("device-login");
const select = $("select-profile");
const panel = $("study-panel");
const message = $("connection-message");
const card = $("question");
const choices = $("choices");
const ball = $("paper-ball");
const spin = $("spin");
const resume = $("resume");
const request = $("request");
const automaticAdvance = createQuestionAdvance();
const storageKey = "storybook-connected-operation";
let client;
let temporary;
let session;
let info;
let busy = false;
let animation;
let displayedNumber = 1;
let revision;
let lastSync = -Infinity;
let resumedApproval;
let pendingAnswer;

$("guardian-link").href += linkQuery;

function writeMessage(text) {
  if (message.textContent !== text) message.textContent = text;
}

function lanternSet(label, count) {
  const set = document.createElement("div");
  set.className = "paper-group";
  set.setAttribute("role", "group");
  set.setAttribute("aria-label", label);
  const heading = document.createElement("span");
  heading.className = "paper-group-label";
  heading.setAttribute("aria-hidden", "true");
  heading.textContent = label;
  set.append(heading);
  for (let i = 0; i < count; i++) {
    const piece = document.createElement("span");
    piece.className = "paper-lantern";
    piece.setAttribute("role", "img");
    piece.setAttribute("aria-label", "종이등");
    set.append(piece);
  }
  return set;
}

// A given question keeps its order across retries, reloading and paired devices.
function connectedChoices({ instance, options }) {
  let seed = 0;
  for (const character of String(instance)) seed = (31 * seed + character.charCodeAt(0)) >>> 0;
  const order = [...options];
  for (let i = order.length - 1; i > 0; i--) {
    const j = seed % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
    seed = Math.floor(seed / (i + 1));
  }
  return order;
}

function render() {
  if (!info) return;
  const { question, remainingMs, request: approval } = info;
  $("time").textContent = `오늘 수학 · 약 ${Math.ceil(remainingMs / 60000)}분 남았어요`;
  card.hidden = !session || !remainingMs || !question;
  request.hidden = remainingMs > 0 || ["pending", "declined"].includes(approval?.status) || !info.subject;
  resume.hidden = Boolean(session) || remainingMs === 0 || approval?.status !== "approved";
  if (card.hidden) return;

  const picking = question.moved === null;
  spin.hidden = !picking || matchMedia("(prefers-reduced-motion: reduce)").matches;
  const key = `${question.instance}:${question.version}`;
  if (revision !== key) {
    revision = key;
    ball.replaceChildren();
    choices.replaceChildren();
    if (picking) {
      ball.setAttribute("aria-hidden", "true");
      ball.textContent = "–";
      $("prompt").textContent = "공을 멈추거나 숫자 카드를 골라 옮길 종이등 수를 정해요.";
    } else {
      ball.removeAttribute("aria-hidden");
      ball.append(lanternSet("남은 종이등", 9 - question.moved), lanternSet("옮긴 종이등", question.moved));
      $("prompt").textContent = `종이등 9개 중 ${question.moved}개를 옮겼어요. 몇 개가 남았나요?`;
    }
    const values = picking ? [1, 2, 3, 4] : connectedChoices(question);
    if (!question.solved) for (const value of values) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = value;
      button.setAttribute("aria-label", picking ? `숫자 카드 ${value}` : `보기 ${value}`);
      button.onclick = () => void interact(() => picking ? choose(value) : answer(value));
      choices.append(button);
    }
  }
}

function stopSpin() {
  clearInterval(animation);
  animation = null;
  spin.textContent = "공 돌리기";
}

function received(data) {
  info = { ...info, ...data };
  lastSync = performance.now();
  if (data.expired || !info.remainingMs) {
    session = null;
    sessionStorage.removeItem(storageKey);
  }
  render();
}

async function choose(number) {
  stopSpin();
  if (!session) return;
  const { instance, version } = info.question;
  const result = await client.call("setBallNumber", { sessionId: session, instance, version, number });
  received(result);
  if (!result.expired) choices.querySelector("button")?.focus();
}

async function answer(value) {
  if (!session) return;
  const { instance, version } = info.question;
  if (pendingAnswer && pendingAnswer.value !== value) {
    writeMessage("앞서 고른 답을 다시 눌러 접수 결과를 확인해 주세요.");
    return;
  }
  pendingAnswer ??= { submissionId: crypto.randomUUID(), value, instance, version };
  const result = await client.call("submitAnswer", { ...pendingAnswer, sessionId: session });
  pendingAnswer = null;
  received(result);
  if (result.expired) writeMessage("오늘 학습 시간이 끝났어요.");
  else if (result.correct) {
    writeMessage("맞았어요! 남아 있는 종이등을 모두 셌어요.");
    const answeredSession = session;
    if (!answeredSession) return;
    automaticAdvance.play(message, "correct", "정답이에요!", "남아 있는 종이등을 모두 셌어요.", () =>
      interact(async () => {
        if (session !== answeredSession || info.question?.instance !== instance) return;
        await stop();
        await start();
        writeMessage("");
        choices.querySelector("button")?.focus();
      }));
  } else {
    writeMessage("상자에 남은 종이등을 다시 세어 보세요.");
    automaticAdvance.play(message, "guide", "한 번 더 해 볼까요?", message.textContent);
  }
}

async function start(allowSolvedRecovery = true) {
  if (document.hidden) return;
  const operationId = sessionStorage.getItem(storageKey) || crypto.randomUUID();
  sessionStorage.setItem(storageKey, operationId);
  try {
    const result = await client.call("startStudy", { operationId });
    session = result.sessionId;
    if (document.hidden || !navigator.onLine) {
      await stop();
      return;
    }
    if (allowSolvedRecovery && result.question?.solved) {
      await stop();
      return start(false);
    }
    resumedApproval = info?.request?.id;
    received(result);
  } catch (error) {
    if (error.code === "functions/failed-precondition") sessionStorage.removeItem(storageKey);
    throw error;
  }
}

async function stop() {
  automaticAdvance.cancel();
  const id = session;
  session = null;
  stopSpin();
  card.hidden = true;
  if (!id) return;
  sessionStorage.removeItem(storageKey);
  await client.call("checkpointStudy", { sessionId: id, release: true }).catch(() => {});
}

async function sync() {
  if (document.hidden || !navigator.onLine || busy || automaticAdvance.playing || !client?.auth.currentUser || panel.hidden) return;
  await interact(async () => {
    if (session) {
      if (performance.now() - lastSync >= 15_000) {
        try {
          received(await client.call("checkpointStudy", { sessionId: session }));
        } catch (error) {
          await stop();
          throw error;
        }
      }
      if (session) return;
    }
    received(await client.call("studyToday"));
    if (info.request?.status === "pending") writeMessage("보호자에게 요청했어요.");
    else if (info.remainingMs > 0 && (info.request?.status !== "approved" || resumedApproval === info.request.id
      || sessionStorage.getItem(storageKey))) await start();
    else if (info.request?.status === "approved" && info.remainingMs > 0) writeMessage("보호자가 추가 시간을 승인했어요.");
    else if (!info.remainingMs && info.request?.status !== "declined") writeMessage("오늘 학습 시간이 끝났어요.");
    else if (info.request?.status === "declined") writeMessage("오늘은 여기까지 학습해요.");
  });
}

async function interact(action) {
  if (busy) return;
  busy = true;
  try {
    await action();
  } catch (error) {
    writeMessage(displayError(error));
    if (error.code === "functions/permission-denied" && !panel.hidden) {
      await stop();
      panel.hidden = true;
      await client.logout();
      login.hidden = false;
    }
  } finally {
    busy = false;
  }
}

async function showChild() {
  login.hidden = true;
  select.hidden = true;
  panel.hidden = false;
  info = await client.call("studyToday");
  render();
  if (info.remainingMs > 0 && (info.request?.status !== "approved" || sessionStorage.getItem(storageKey))) await start();
}

async function disposeLink() {
  const attempt = temporary;
  temporary = null;
  if (attempt) {
    try {
      await attempt.logout();
    } finally {
      await attempt.dispose();
    }
  }
}

login.addEventListener("submit", event => {
  event.preventDefault();
  void interact(async () => {
    const form = new FormData(login);
    await disposeLink();
    temporary = await connectStudy("storybook-link", "inMemoryPersistence");
    try {
      await temporary.login(form.get("email"), form.get("password"));
      const profiles = await temporary.call("guardianProfiles");
      $("child-profile").replaceChildren(...profiles.map(profile => new Option(profile.label, profile.id)));
      if (!profiles.length) {
        await disposeLink();
        writeMessage("보호자 화면에서 아동 프로필을 먼저 추가해 주세요.");
        return;
      }
      login.hidden = true;
      select.hidden = false;
    } catch (error) {
      await disposeLink();
      throw error;
    } finally {
      login.reset();
    }
  });
});
$("pair-device").onclick = () => interact(async () => {
  let token;
  try {
    ({ token } = await temporary.call("linkChildDevice", { profileId: $("child-profile").value }));
  } finally {
    await disposeLink();
    select.hidden = true;
    login.hidden = false;
  }
  await client.customLogin(token);
  await showChild();
});
$("cancel-pair").onclick = () => interact(async () => {
  await disposeLink();
  select.hidden = true;
  login.hidden = false;
});

spin.onclick = () => {
  if (!session || busy) return;
  if (animation) {
    void interact(() => choose(displayedNumber));
    return;
  }
  displayedNumber = 1;
  ball.textContent = displayedNumber;
  spin.textContent = "공 멈추기";
  animation = setInterval(() => {
    displayedNumber = displayedNumber % 4 + 1;
    ball.textContent = displayedNumber;
  }, 130);
};
resume.onclick = () => interact(async () => {
  await start();
  writeMessage("");
});
request.onclick = () => interact(async () => {
  const approval = await client.call("requestExtension");
  received({ request: approval });
  writeMessage("보호자에게 요청했어요.");
});
$("disconnect").onclick = () => interact(async () => {
  await stop();
  await client.logout();
  panel.hidden = true;
  login.hidden = false;
});

void interact(async () => {
  writeMessage("아동 연결 서버를 확인하고 있어요.");
  if (!await studyBackendReady()) {
    writeMessage("아동 기기 연결 서비스를 준비 중이에요.");
    return;
  }
  writeMessage("");
  client = await connectStudy("storybook-child", "browserLocalPersistence");
  await client.ready();
  if (client.auth.currentUser) await showChild();
  else login.hidden = false;
  setInterval(() => void sync(), 4000);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) void stop();
    else void sync();
  });
  window.addEventListener("pagehide", () => { void stop(); });
  window.addEventListener("offline", () => {
    void stop();
    writeMessage("인터넷 연결이 끊겼어요. 다시 연결되면 학습을 이어 갈 수 있어요.");
  });
  window.addEventListener("online", () => { void sync(); });
});
