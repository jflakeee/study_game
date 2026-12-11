const homeworkStatus = document.querySelector("#homework-status");

for (const checkbox of document.querySelectorAll("[data-homework]")) {
  const key = `storybook:homework:${checkbox.dataset.homework}`;

  try {
    checkbox.checked = localStorage.getItem(key) === "done";
  } catch {
    checkbox.disabled = true;
    homeworkStatus.textContent = "이 브라우저에서는 완료 표시를 저장할 수 없어요.";
    continue;
  }

  checkbox.addEventListener("change", () => {
    try {
      if (checkbox.checked) {
        localStorage.setItem(key, "done");
      } else {
        localStorage.removeItem(key);
      }
      homeworkStatus.textContent = checkbox.checked ? "완료 표시를 저장했어요." : "완료 표시를 지웠어요.";
    } catch {
      checkbox.checked = !checkbox.checked;
      homeworkStatus.textContent = "완료 표시를 저장하지 못했어요.";
    }
  });

  window.addEventListener("storage", (event) => {
    if (event.key === key || event.key === null) {
      checkbox.checked = event.key === key && event.newValue === "done";
    }
  });
}

const offlineStatus = document.querySelector("#homework-offline-status");

if ("serviceWorker" in navigator) {
  const workers = navigator.serviceWorker;
  const homeworkScript = new URL("homework-offline.js", location.href).href;
  const homeworkControlled = () => workers.controller?.scriptURL === homeworkScript;
  const showReady = () => {
    offlineStatus.textContent = "오프라인 준비가 됐어요. 이 페이지 주소를 북마크해 두세요.";
  };

  if (homeworkControlled()) showReady();
  workers.addEventListener("controllerchange", () => {
    if (homeworkControlled()) showReady();
  });

  workers.register("homework-offline.js", { scope: "./homework.html" })
    .then(registration => {
      const watchInstall = worker => {
        if (!worker) return;
        worker.addEventListener("statechange", () => {
          if (worker.state === "redundant" && !homeworkControlled()) {
            offlineStatus.textContent = "오프라인 준비에 실패했어요. 연결을 확인하고 새로고침해 주세요.";
          }
        });
      };
      watchInstall(registration.installing);
      registration.addEventListener("updatefound", () => watchInstall(registration.installing));
    })
    .catch(() => {
      if (!homeworkControlled()) offlineStatus.textContent = "오프라인 목록을 준비할 수 없어요. PDF를 먼저 저장해 주세요.";
    });

  for (const link of document.querySelectorAll("a[download]")) {
    link.addEventListener("click", async event => {
      if (!homeworkControlled() || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      try {
        const response = await fetch(link.href);
        if (!response.ok) throw new Error("PDF unavailable");
        const url = URL.createObjectURL(await response.blob());
        const download = document.createElement("a");
        download.href = url;
        download.download = new URL(link.href).pathname.split("/").pop();
        download.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch {
        homeworkStatus.textContent = "학습지를 열지 못했어요. 연결을 확인하고 다시 시도해 주세요.";
      }
    });
  }
}
