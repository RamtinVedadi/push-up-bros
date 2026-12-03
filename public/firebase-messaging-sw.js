importScripts('https://www.gstatic.com/firebasejs/11.10.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging-compat.js');
const params = new URL(self.location.href).searchParams;
const firebaseConfig = { apiKey: params.get('apiKey'), authDomain: params.get('authDomain'), projectId: params.get('projectId'), storageBucket: params.get('storageBucket'), messagingSenderId: params.get('messagingSenderId'), appId: params.get('appId') };
firebase.initializeApp(firebaseConfig);
const messaging = firebase.messaging();
messaging.onBackgroundMessage(payload => {
  const title = payload.notification?.title || 'Push-up Bros';
  const options = { body: payload.notification?.body || 'اعلان جدیدی از گروه دریافت کردی.', icon: '/push-up-bros/icons/icon.svg', badge: '/push-up-bros/icons/icon.svg', data: { url: payload.fcmOptions?.link || '/push-up-bros/' } };
  self.registration.showNotification(title, options);
});
self.addEventListener('notificationclick', event => { event.notification.close(); event.waitUntil(clients.openWindow(event.notification.data?.url || '/push-up-bros/')); });