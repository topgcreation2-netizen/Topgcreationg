import { getToken, onMessage, type MessagePayload } from 'firebase/messaging';
import { FCM_VAPID_KEY, getFirebaseMessaging } from '../firebase';

/**
 * Browser Notification, FCM token registration, Web Audio ringtone,
 * and mobile vibration helpers for TopG Call Alerts.
 */

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted' || Notification.permission === 'denied') {
    return Notification.permission;
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return 'default';
  }
}

export async function registerFcmMessagingToken(): Promise<string | null> {
  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) {
    return null;
  }
  if (Notification.permission !== 'granted') {
    return null;
  }
  try {
    const messaging = await getFirebaseMessaging();
    if (!messaging) return null;

    const swReg = await navigator.serviceWorker.register('/firebase-messaging-sw.js', {
      scope: '/firebase-cloud-messaging-push-scope',
    });

    const token = await getToken(messaging, {
      vapidKey: FCM_VAPID_KEY,
      serviceWorkerRegistration: swReg,
    });
    return token || null;
  } catch (error) {
    // Graceful fallback inside restricted preview iframes or browsers without PushManager
    console.warn('FCM token registration note:', error);
    return null;
  }
}

export async function subscribeForegroundFcmMessages(
  handler: (payload: MessagePayload) => void
): Promise<(() => void) | null> {
  try {
    const messaging = await getFirebaseMessaging();
    if (!messaging) return null;
    return onMessage(messaging, handler);
  } catch {
    return null;
  }
}

export function playCallAlertSound(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // Short pleasant two-note mobile alert chime
    const notes = [880, 1174.66];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.2, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.3);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 900);
  } catch {
    // Autoplay policy may block Web Audio until user interacts
  }
}

/**
 * Plays a repeating incoming phone ringtone + mobile vibration until stopped.
 */
export function startIncomingCallRingtone(): () => void {
  if (typeof window === 'undefined') return () => undefined;
  let stopped = false;

  const ringBurst = () => {
    if (stopped) return;
    playCallAlertSound();
    triggerDeviceVibration();
  };

  ringBurst();
  const intervalId = window.setInterval(ringBurst, 2200);

  return () => {
    stopped = true;
    window.clearInterval(intervalId);
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(0);
      } catch {
        // Ignore vibration cancel restriction
      }
    }
  };
}

export function triggerDeviceVibration(): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate([300, 140, 300, 140, 350]);
    } catch {
      // Ignore vibration restrictions
    }
  }
}

export async function showHostSystemNotification(
  title: string,
  body: string,
  tag: string,
  isCall = false
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }
  const options: NotificationOptions & {
    vibrate?: number[];
    renotify?: boolean;
    requireInteraction?: boolean;
  } = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag,
    renotify: true,
    requireInteraction: isCall,
    vibrate: isCall ? [400, 150, 400, 150, 400] : [250, 120, 250],
  };

  try {
    if ('serviceWorker' in navigator) {
      const fcmReg = await navigator.serviceWorker.getRegistration('/firebase-cloud-messaging-push-scope');
      const reg = fcmReg || (await navigator.serviceWorker.getRegistration());
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return true;
      }
    }
    new Notification(title, options);
    return true;
  } catch {
    try {
      new Notification(title, { body, icon: '/pwa-192x192.png', tag });
      return true;
    } catch {
      return false;
    }
  }
}
