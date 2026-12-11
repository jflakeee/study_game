importScripts("../firebase-config.js");

if (self.storybookFirebase) {
  importScripts("https://www.gstatic.com/firebasejs/11.10.0/firebase-app-compat.js",
    "https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging-compat.js");
  firebase.initializeApp(self.storybookFirebase);
  firebase.messaging().onBackgroundMessage(({ data }) => {
    if (data?.kind !== "study-approval") return;
    return self.registration.showNotification("추가 학습 요청이 있어요", { tag: data.tag });
  });
}

self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil(clients.openWindow(new URL("index.html", self.registration.scope)));
});
