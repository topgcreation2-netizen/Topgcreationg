/* eslint-disable no-undef */
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyBtvZN7qPNkDoXG9W0EsV4Z3AXLvFisfA0',
  authDomain: 'graphical-altar-fdrm3.firebaseapp.com',
  projectId: 'graphical-altar-fdrm3',
  storageBucket: 'graphical-altar-fdrm3.firebasestorage.app',
  messagingSenderId: '345689903372',
  appId: '1:345689903372:web:75ec9ff8ee6f7bffddb929',
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const data = payload.data || {};
  const notification = payload.notification || {};
  const isCall = data.alertType === 'call' || data.callType === 'voice' || data.callType === 'video';
  const title =
    notification.title ||
    (isCall
      ? `Incoming ${data.callType === 'video' ? 'Video' : 'Voice'} Call · TopG`
      : 'TopG Notification');
  const body =
    notification.body ||
    data.message ||
    'Someone is trying to reach you on TopG. Tap to open.';

  const options = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: data.alertId || (isCall ? 'topg-incoming-call' : 'topg-notification'),
    renotify: true,
    requireInteraction: isCall,
    vibrate: isCall ? [400, 150, 400, 150, 400, 150, 400] : [250, 120, 250],
    data: {
      url: data.url || '/',
      alertId: data.alertId || '',
      alertType: data.alertType || 'notification',
      callType: data.callType || 'voice',
    },
    actions: isCall
      ? [
          { action: 'open', title: 'Answer Call' },
          { action: 'dismiss', title: 'Dismiss' },
        ]
      : [{ action: 'open', title: 'Open TopG' }],
  };

  return self.registration.showNotification(title, options);
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'dismiss') return;

  const targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (let i = 0; i < windowClients.length; i += 1) {
        const client = windowClients[i];
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
