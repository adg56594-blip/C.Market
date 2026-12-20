/* Service worker Firebase Messaging — CÉLESTE MARKET */
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyCr6YVWlqwm7HEi6nwMcgi9Lwa0yPWMlRA",
  authDomain: "gen-lang-client-0923372859.firebaseapp.com",
  projectId: "gen-lang-client-0923372859",
  storageBucket: "gen-lang-client-0923372859.firebasestorage.app",
  messagingSenderId: "638062121990",
  appId: "1:638062121990:web:c1a4beb5ed8b8e9d311f87"
});

const messaging = firebase.messaging();
messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title || "CÉLESTE MARKET";
  const options = {
    body: payload.notification?.body || "Une nouvelle commande vient d’être reçue.",
    icon: "./icon-192.png",
    badge: "./icon-192.png",
    tag: payload.data?.tag || "celeste-new-order",
    renotify: true,
    vibrate: [250, 120, 250, 120, 350],
    data: { url: payload.data?.url || "./#admin" }
  };
  return self.registration.showNotification(title, options);
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "./#admin", self.location.origin).href;
  event.waitUntil((async () => {
    const clientsList = await clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of clientsList) {
      if (client.url.startsWith(self.location.origin) && "focus" in client) {
        await client.navigate(target);
        return client.focus();
      }
    }
    return clients.openWindow(target);
  })());
});
