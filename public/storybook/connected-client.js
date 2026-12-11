const links = {
  app: "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js",
  auth: "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js",
  functions: "https://www.gstatic.com/firebasejs/11.10.0/firebase-functions.js",
};
const loopback = ["localhost", "127.0.0.1"].includes(location.hostname);
export const emulator = loopback && new URLSearchParams(location.search).get("emulator") === "1";
export const linkQuery = emulator ? "?emulator=1" : "";
export const config = emulator
  ? { apiKey: "demo-key", projectId: "demo-storybook", appId: "1:123:web:storybook" }
  : globalThis.storybookFirebase;
const region = "asia-northeast3";

export async function studyBackendReady() {
  if (!config?.apiKey || !config.projectId || !config.appId) return false;
  if (emulator) return true;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const endpoint = `https://${region}-${config.projectId}.cloudfunctions.net/guardianProfiles`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: {} }),
      signal: controller.signal,
    });
    if (response.status !== 403) return false;
    const payload = await response.json();
    return payload.error?.status === "PERMISSION_DENIED";
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

export async function connectStudy(name, persistence) {
  const [appModule, authModule, functionModule] = await Promise.all(Object.values(links).map(url => import(url)));
  const app = appModule.initializeApp(config, name);
  const auth = authModule.getAuth(app);
  const functions = functionModule.getFunctions(app, region);
  if (emulator) {
    authModule.connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    functionModule.connectFunctionsEmulator(functions, "127.0.0.1", 5001);
  }
  await authModule.setPersistence(auth, authModule[persistence]);
  return {
    app, auth,
    ready: () => auth.authStateReady(),
    login: (email, password) => authModule.signInWithEmailAndPassword(auth, email, password),
    customLogin: token => authModule.signInWithCustomToken(auth, token),
    logout: () => authModule.signOut(auth),
    sendVerification: () => authModule.sendEmailVerification(auth.currentUser),
    refreshIdentity: async () => {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
    },
    dispose: () => appModule.deleteApp(app),
    call: async (name, data) => (await functionModule.httpsCallable(functions, name, { timeout: 8500 })(data)).data,
  };
}

export function displayError(error) {
  if (error.code?.startsWith("functions/") && !["functions/internal", "functions/unknown"].includes(error.code)) return error.message;
  if (error.code?.startsWith("auth/")) return "이메일과 비밀번호를 확인해 주세요.";
  return "연결할 수 없어요. 인터넷 연결을 확인해 주세요.";
}
