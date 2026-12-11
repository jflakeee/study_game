"use strict";

(() => {
  const base = new URL(".", document.currentScript.src);
  const install = document.querySelector("[data-storybook-install]");
  const fullscreen = document.querySelector("[data-storybook-fullscreen]");
  const note = document.querySelector("[data-storybook-app-note]");
  const appDisplay = matchMedia("(display-mode: fullscreen), (display-mode: standalone), (display-mode: minimal-ui), (display-mode: window-controls-overlay)");
  const fullscreenDisplay = matchMedia("(display-mode: fullscreen)");
  let promptEvent = null;
  let installed = false;

  function status(text) {
    note.hidden = !text;
    note.textContent = text;
  }

  function updateControls() {
    if (install) install.hidden = installed || appDisplay.matches || navigator.standalone === true;
    if (fullscreen) {
      const active = Boolean(document.fullscreenElement);
      fullscreen.hidden = !active && (!document.fullscreenEnabled || fullscreenDisplay.matches);
      fullscreen.textContent = active ? "전체화면 해제" : "전체화면";
    }
  }

  if (install) {
    window.addEventListener("beforeinstallprompt", event => {
      event.preventDefault();
      promptEvent = event;
      updateControls();
    });
    window.addEventListener("appinstalled", () => {
      promptEvent = null;
      installed = true;
      status("");
      updateControls();
    });
    install.addEventListener("click", async () => {
      const pending = promptEvent;
      if (!pending) {
        status("브라우저 메뉴에서 ‘앱 설치’ 또는 ‘홈 화면에 추가’를 선택해 주세요.");
        return;
      }
      promptEvent = null;
      install.disabled = true;
      status("");
      try {
        await pending.prompt();
        const { outcome } = await pending.userChoice;
        if (outcome === "accepted") installed = true;
        updateControls();
      } catch {
        status("브라우저 메뉴에서 ‘앱 설치’ 또는 ‘홈 화면에 추가’를 선택해 주세요.");
      } finally {
        install.disabled = false;
      }
    });
  }

  if (fullscreen) {
    fullscreen.addEventListener("click", async () => {
      status("");
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch {
        status("이 화면에서는 전체화면을 열 수 없어요.");
      }
    });
    document.addEventListener("fullscreenchange", updateControls);
    fullscreenDisplay.addEventListener("change", updateControls);
  }
  if (install || fullscreen) {
    appDisplay.addEventListener("change", updateControls);
    updateControls();
  }

  if ("serviceWorker" in navigator) {
    void navigator.serviceWorker.register(new URL("pwa-sw.js", base), { scope: base.pathname }).catch(() => {});
  }
})();
