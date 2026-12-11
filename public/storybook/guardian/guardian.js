import { studyBackendReady, config, connectStudy, displayError, emulator, linkQuery } from "../connected-client.js";

const login = document.querySelector("#login");
const dashboard = document.querySelector("#dashboard");
const verification = document.querySelector("#verification");
const profileSelect = document.querySelector("#profiles");
const decisions = document.querySelector("#decisions");
const requestStatus = document.querySelector("#approval");
const message = document.querySelector("#message");
const devices = document.querySelector("#devices");
const pushEnable = document.querySelector("#push-enable");
const pushDisable = document.querySelector("#push-disable");
let client;
let approval;
const refreshing = new Set();
let pendingProfile;
let pushClient;
let stopForegroundNotifications;

const statusText = {
  pending: "추가 학습을 요청했어요.", approved: "추가 시간을 승인했어요.", declined: "오늘은 여기까지 학습해요.",
};
document.querySelector("#connection-link").href += linkQuery;

function lockControls(locked) {
  for (const button of decisions.querySelectorAll("button")) button.disabled = locked;
}

async function refreshRequest() {
  const profileId = profileSelect.value;
  if (!profileId || !client.auth.currentUser || refreshing.has(profileId)) return;
  refreshing.add(profileId);
  try {
    const request = await client.call("guardianRequest", { profileId });
    if (profileId !== profileSelect.value) return;
    approval = request;
    const text = request
      ? `오늘 수학 · ${Math.floor(request.usedMs / 60000)}분 사용. ${statusText[request.status]}`
      : "오늘 도착한 요청이 없어요.";
    if (requestStatus.textContent !== text) requestStatus.textContent = text;
    decisions.hidden = request?.status !== "pending";
  } catch (error) {
    message.textContent = displayError(error);
  } finally {
    refreshing.delete(profileId);
  }
}

async function refreshDevices() {
  devices.replaceChildren();
  const profileId = profileSelect.value;
  if (!profileId) return;
  const list = await client.call("linkedDevices", { profileId });
  if (profileId !== profileSelect.value) return;
  list.forEach((device, index) => {
    const button = document.createElement("button");
    button.textContent = `기기 ${index + 1} 연결 해제`;
    button.type = "button";
    button.onclick = () => perform(async () => {
      await client.call("revokeChildDevice", { deviceUid: device.id });
      await refreshDevices();
      message.textContent = "선택한 기기의 연결을 해제했어요.";
    });
    devices.append(button);
  });
}

async function loadProfiles() {
  const selected = profileSelect.value;
  const profiles = await client.call("guardianProfiles");
  profileSelect.replaceChildren(...profiles.map(profile => new Option(profile.label, profile.id)));
  if (profiles.some(profile => profile.id === selected)) profileSelect.value = selected;
  await Promise.all([refreshRequest(), refreshDevices()]);
}

async function perform(action) {
  try {
    message.textContent = "";
    await action();
  } catch (error) {
    message.textContent = displayError(error);
  }
}

function pushKey() {
  return `storybook-fcm:${config.projectId}:${client.auth.currentUser.uid}`;
}

async function pushSDK() {
  pushClient ??= await import("https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging.js");
  return pushClient;
}

async function removePush() {
  const key = pushKey();
  const id = localStorage.getItem(key);
  if (!id) return;
  await client.call("removePushDevice", { installationId: id });
  localStorage.removeItem(key);
  stopForegroundNotifications?.();
  if (pushClient) await pushClient.deleteToken(pushClient.getMessaging(client.app)).catch(() => {});
  pushDisable.hidden = true;
}

pushEnable.onclick = () => perform(async () => {
  if (emulator || !config.vapidKey || !("Notification" in window)) {
    message.textContent = "이 환경에서는 요청함에서 승인 상태를 확인할 수 있어요.";
    return;
  }
  if (await Notification.requestPermission() !== "granted") {
    message.textContent = "브라우저 알림이 꺼져 있어요. 요청함은 자동으로 갱신돼요.";
    return;
  }
  const sdk = await pushSDK();
  if (!await sdk.isSupported()) throw new Error("Push unavailable");
  const registration = await navigator.serviceWorker.register("./firebase-messaging-sw.js");
  const token = await sdk.getToken(sdk.getMessaging(client.app), { serviceWorkerRegistration: registration, vapidKey: config.vapidKey });
  const key = pushKey();
  const id = localStorage.getItem(key) || crypto.randomUUID();
  await client.call("registerPushDevice", { installationId: id, token });
  localStorage.setItem(key, id);
  stopForegroundNotifications?.();
  stopForegroundNotifications = sdk.onMessage(sdk.getMessaging(client.app), () => void refreshRequest());
  pushDisable.hidden = false;
  message.textContent = "추가 학습 요청 알림을 받을 수 있어요.";
});
pushDisable.onclick = () => perform(removePush);

async function showDashboard() {
  login.hidden = true;
  const verified = client.auth.currentUser.emailVerified;
  verification.hidden = verified;
  dashboard.hidden = !verified;
  if (!verified) return;
  pushDisable.hidden = !localStorage.getItem(pushKey());
  await loadProfiles();
}

login.addEventListener("submit", event => {
  event.preventDefault();
  void perform(async () => {
    const form = new FormData(login);
    await client.login(form.get("email"), form.get("password"));
    login.reset();
    await showDashboard();
  });
});
document.querySelector("#new-profile").addEventListener("submit", event => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector("button");
  if (button.disabled) return;
  const label = new FormData(form).get("label").trim();
  if (pendingProfile?.label !== label) pendingProfile = { id: crypto.randomUUID(), label };
  button.disabled = true;
  void perform(async () => {
    try {
      await client.call("createProfile", pendingProfile);
      pendingProfile = undefined;
      form.reset();
      await loadProfiles();
    } finally {
      button.disabled = false;
    }
  });
});
profileSelect.onchange = () => {
  approval = null;
  decisions.hidden = true;
  requestStatus.textContent = "";
  void perform(async () => Promise.all([refreshRequest(), refreshDevices()]));
};
decisions.addEventListener("click", event => {
  const button = event.target.closest("button[data-minutes]");
  if (!button || !approval || button.disabled) return;
  const requestId = approval.id;
  const profileId = profileSelect.value;
  lockControls(true);
  void perform(async () => {
    try {
      await client.call("decideExtension", { requestId, profileId, minutes: Number(button.dataset.minutes) });
      await refreshRequest();
    } finally {
      lockControls(false);
    }
  });
});
async function logOut() {
  await removePush();
  await client.logout();
  dashboard.hidden = true;
  verification.hidden = true;
  login.hidden = false;
}
document.querySelector("#logout").onclick = () => perform(logOut);
document.querySelector("#verification-exit").onclick = () => perform(logOut);
document.querySelector("#verification-send").onclick = () => perform(async () => {
  await client.sendVerification();
  message.textContent = "인증 메일을 보냈어요.";
});
document.querySelector("#verification-check").onclick = () => perform(async () => {
  await client.refreshIdentity();
  await showDashboard();
  if (!client.auth.currentUser.emailVerified) message.textContent = "아직 이메일 인증이 확인되지 않았어요.";
});

void perform(async () => {
  message.textContent = "보호자 연결 서버를 확인하고 있어요.";
  if (!await studyBackendReady()) {
    message.textContent = "보호자 연결 서비스를 준비 중이에요.";
    return;
  }
  message.textContent = "";
  client = await connectStudy("storybook-guardian", "browserSessionPersistence");
  await client.ready();
  if (client.auth.currentUser) await showDashboard();
  else login.hidden = false;
  setInterval(() => { if (!document.hidden) void refreshRequest(); }, 10_000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) void refreshRequest(); });
});
