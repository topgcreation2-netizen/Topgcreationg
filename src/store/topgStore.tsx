import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError } from '../firebase';
import {
  OperationType,
  type ActiveCallSession,
  type CallAlertRecord,
  type CallRecord,
  type CallType,
  type CountryCode,
  type CurrencyCode,
  type FriendRequestRecord,
  type Gender,
  type HostDirectoryItem,
  type KycStatus,
  type LedgerRecord,
  type PaymentRequestRecord,
  type PaymentRequestStatus,
  type PayoutRecord,
  type PricingConfig,
  type UserAccount,
} from '../types';
import {
  calculateMinuteEconomics,
  COUNTRIES,
  DEFAULT_PRICING,
  formatLocalPrice,
  getCountryPackPrice,
  getCountryPackSize,
} from '../utils/pricing';
import {
  playCallAlertSound,
  registerFcmMessagingToken,
  requestBrowserNotificationPermission,
  showHostSystemNotification,
  subscribeForegroundFcmMessages,
  triggerDeviceVibration,
} from '../utils/notifications';
import { extractTimestampIso } from '../utils/time';

export const SUPER_ADMIN_MOBILE = '8709913752';
export const SUPER_ADMIN_EMAIL = 'a24976150@gmail.com';
const LEGACY_STORAGE_KEYS = ['topg_platform_state_v1', 'topg_platform_state_v2'];
const SESSION_UID_KEY = 'topg_session_uid';

function normalizeMobile(raw: string): string {
  return raw.replace(/\D/g, '').slice(-10);
}

export function isSuperAdminAccount(user: UserAccount | null | undefined): boolean {
  if (!user || user.isGuest) return false;
  return Boolean(user.isAdmin) || normalizeMobile(user.mobile) === SUPER_ADMIN_MOBILE;
}

function getMobileKey(countryCode: CountryCode, normalizedMobile: string): string {
  return `${countryCode}_${normalizedMobile}`;
}

async function hashPassword(password: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(`topg_v1:${password}`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `s256_${hex}`;
  }
  let h1 = 2166136261;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < password.length; i++) {
    const c = password.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = Math.imul(h2 ^ (c + i), 2246822507);
  }
  return `fb_${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

function mapDocToUserAccount(
  id: string,
  v: Record<string, unknown>,
  fallback?: { mobile?: string; isAdmin?: boolean; upiId?: string }
): UserAccount {
  const rawCountry = String(v.countryCode ?? v.country ?? 'IN') as CountryCode;
  const safeCountry: CountryCode = rawCountry in COUNTRIES ? rawCountry : 'IN';
  const meta = COUNTRIES[safeCountry];
  const mobile = fallback?.mobile ?? String(v.mobile ?? '');
  const isGuest = Boolean(v.isGuest);
  const isAdmin = Boolean(fallback?.isAdmin) || (!isGuest && normalizeMobile(mobile) === SUPER_ADMIN_MOBILE);
  const gender: Gender = v.gender === 'Female' ? 'Female' : 'Male';
  const role: UserAccount['role'] = isAdmin
    ? 'admin'
    : v.role === 'host' || gender === 'Female'
      ? 'host'
      : 'user';

  return {
    uid: String(v.uid ?? id),
    mobile,
    guestId: String(v.guestId ?? ''),
    isGuest,
    isAdmin,
    name: String(v.name ?? ''),
    age: Number(v.age ?? 23),
    gender,
    role,
    specialId: String(v.specialId ?? ''),
    photoUrl: String(v.photoUrl ?? ''),
    city: String(v.city ?? ''),
    languages: String(v.languages ?? 'English'),
    countryCode: safeCountry,
    country: safeCountry,
    dialCode: String(v.dialCode ?? meta.dialCode),
    currency: (String(v.currency ?? meta.currency) as CurrencyCode),
    authProvider: (v.authProvider === 'google' || v.authProvider === 'guest' || v.authProvider === 'mobile'
      ? v.authProvider
      : isGuest
        ? 'guest'
        : 'mobile'),
    fcmToken: typeof v.fcmToken === 'string' ? v.fcmToken : undefined,
    diamondBalance: Number(v.diamondBalance ?? 0),
    freeMinutesUsed: Boolean(v.freeMinutesUsed ?? false),
    earningsInr: Number(v.earningsInr ?? 0),
    upiId: fallback?.upiId ?? String(v.upiId ?? ''),
    isOnline: Boolean(v.isOnline ?? false),
    kycStatus: (v.kycStatus === 'verified' || v.kycStatus === 'rejected' ? v.kycStatus : 'pending') as KycStatus,
    isBanned: Boolean(v.isBanned ?? false),
    totalCalls: Number(v.totalCalls ?? 0),
    profileCompleted: Boolean(v.profileCompleted ?? Boolean(v.name)),
    createdAt: extractTimestampIso(v.createdAt),
    updatedAt: extractTimestampIso(v.updatedAt),
  };
}

function userAccountToHostItem(acc: UserAccount, overrides?: Partial<HostDirectoryItem>): HostDirectoryItem {
  return {
    uid: acc.uid,
    name: overrides?.name || acc.name || 'Host',
    age: overrides?.age ?? acc.age,
    gender: 'Female',
    specialId: overrides?.specialId ?? acc.specialId ?? '',
    mobile: overrides?.mobile || acc.mobile || acc.guestId || '',
    photoUrl: overrides?.photoUrl ?? acc.photoUrl ?? '',
    city: overrides?.city ?? acc.city ?? '',
    languages: overrides?.languages ?? acc.languages ?? '',
    isOnline: overrides?.isOnline ?? acc.isOnline,
    kycStatus: overrides?.kycStatus ?? acc.kycStatus,
    isBanned: overrides?.isBanned ?? acc.isBanned,
    earningsInr: overrides?.earningsInr ?? acc.earningsInr,
    totalCalls: overrides?.totalCalls ?? acc.totalCalls,
    rating: overrides?.rating ?? 5.0,
    countryCode: overrides?.countryCode ?? acc.countryCode,
    dialCode: overrides?.dialCode ?? acc.dialCode ?? COUNTRIES[acc.countryCode]?.dialCode,
    authProvider: overrides?.authProvider ?? acc.authProvider,
  };
}

function getNextSpecialHostId(existingHosts: Array<{ specialId?: string }>): string {
  let maxNum = 1000;
  for (const h of existingHosts) {
    const match = /^TG-(\d{4,8})$/.exec(String(h.specialId ?? '').trim());
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }
  return `TG-${maxNum + 1}`;
}

function buildCloudErrorMessage(error: unknown, fallback: string): string {
  const code = String((error as { code?: string })?.code ?? '');
  if (code === 'permission-denied') {
    return `${fallback} (Firestore permission denied. Verify rules are deployed.)`;
  }
  if (code === 'unavailable') {
    return 'Cloud Firestore is temporarily unavailable. Check your internet connection.';
  }
  const msg = error instanceof Error ? error.message : '';
  return msg ? `${fallback}: ${msg}` : fallback;
}

interface TopGContextValue {
  authReady: boolean;
  loadingSession: boolean;
  firebaseUser: FirebaseUser | null;
  cloudSynced: boolean;
  cloudError: string | null;
  currentUser: UserAccount | null;
  allUsers: UserAccount[];
  boys: UserAccount[];
  hosts: HostDirectoryItem[];
  friendRequests: FriendRequestRecord[];
  incomingPendingRequests: FriendRequestRecord[];
  acceptedFriends: HostDirectoryItem[];
  callHistory: CallRecord[];
  payouts: PayoutRecord[];
  paymentRequests: PaymentRequestRecord[];
  ledger: LedgerRecord[];
  pricing: PricingConfig;
  activeCall: ActiveCallSession | null;
  callAlerts: CallAlertRecord[];
  incomingCallAlert: CallAlertRecord | null;
  notificationPermission: NotificationPermission | 'unsupported';
  toastMessage: string | null;
  clearToast: () => void;
  showToast: (msg: string) => void;

  // Auth actions (100% Cloud Firestore backed)
  registerWithMobile: (
    mobile: string,
    password: string,
    countryCode: CountryCode
  ) => Promise<{ ok: boolean; error?: string }>;
  loginWithMobile: (
    mobile: string,
    password: string,
    countryCode: CountryCode
  ) => Promise<{ ok: boolean; error?: string }>;
  loginAsGuest: (countryCode: CountryCode) => Promise<{ ok: boolean; error?: string }>;
  loginWithGoogle: (preferredCountry?: CountryCode) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;

  // Profile & User actions
  completeProfileSetup: (input: {
    name: string;
    age: number;
    gender: Gender;
    city?: string;
    languages?: string;
  }) => Promise<void>;
  updateCountry: (countryCode: CountryCode) => Promise<void>;
  toggleHostDuty: () => Promise<void>;
  rechargeDiamonds: (packMultiplier: number, countryCode: CountryCode) => Promise<void>;
  submitPaymentRequest: (input: {
    packMultiplier: number;
    countryCode: CountryCode;
    utr: string;
    paymentTimeNote?: string;
  }) => Promise<{ ok: boolean; error?: string; record?: PaymentRequestRecord }>;

  // Friend & Permission actions
  getFriendStatusWith: (targetUid: string) => 'none' | 'pending_sent' | 'pending_received' | 'accepted';
  sendFriendRequest: (host: HostDirectoryItem) => Promise<void>;
  respondFriendRequest: (requestId: string, decision: 'accepted' | 'rejected') => Promise<void>;

  // Live Call Alert & Push Notification actions
  requestNotificationPermission: () => Promise<NotificationPermission | 'unsupported'>;
  sendCallAlert: (
    host: HostDirectoryItem,
    alertType: 'notification' | 'call'
  ) => Promise<{ ok: boolean; error?: string }>;
  sendInviteToBoy: (boy: UserAccount) => Promise<{ ok: boolean; error?: string }>;
  dismissIncomingAlert: (alertId: string) => Promise<void>;

  // Calling & Live Billing actions
  startCall: (host: HostDirectoryItem, callType: CallType) => { ok: boolean; reason?: 'insufficient_diamonds' | 'banned' };
  recordCallMinuteTick: () => { endedDueToZeroBalance: boolean; remainingDiamonds: number };
  endActiveCall: (durationSeconds: number) => Promise<void>;

  // Host actions
  requestUpiPayout: (
    payoutDetails: string,
    amountInr: number,
    payoutMethod?: 'upi' | 'bank'
  ) => Promise<{ ok: boolean; error?: string }>;

  // Super-Admin actions (strictly locked to authorized admin)
  adminUpdatePricing: (nextPricing: Omit<PricingConfig, 'updatedAt'>) => Promise<void>;
  adminSetVideoCalling: (enabled: boolean) => Promise<void>;
  adminSaveCountryPricing: (
    countryCode: CountryCode,
    input: { packSize: number; price: number }
  ) => Promise<void>;
  adminUpdateHostStatus: (hostUid: string, updates: { kycStatus?: KycStatus; isBanned?: boolean; isOnline?: boolean }) => Promise<void>;
  adminResolvePayout: (payoutId: string, decision: 'paid' | 'approved' | 'rejected') => Promise<void>;
  adminResolvePaymentRequest: (utrId: string, decision: 'verified' | 'rejected') => Promise<void>;
  adminResetAllTestData: () => Promise<{ ok: boolean; deletedCount: number; error?: string }>;
}

const TopGContext = createContext<TopGContextValue | null>(null);

export const TopGProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [sessionUid, setSessionUid] = useState<string | null>(() => {
    try {
      for (const legacyKey of LEGACY_STORAGE_KEYS) {
        localStorage.removeItem(legacyKey);
      }
      return localStorage.getItem(SESSION_UID_KEY);
    } catch {
      return null;
    }
  });
  const [loadingSession, setLoadingSession] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem(SESSION_UID_KEY));
    } catch {
      return false;
    }
  });
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [cloudError, setCloudError] = useState<string | null>(null);

  const [cloudUsers, setCloudUsers] = useState<UserAccount[]>([]);
  const [cloudBoys, setCloudBoys] = useState<UserAccount[]>([]);
  const [cloudHosts, setCloudHosts] = useState<HostDirectoryItem[]>([]);
  const [legacyPublicHosts, setLegacyPublicHosts] = useState<HostDirectoryItem[]>([]);
  const [adminMobileMap, setAdminMobileMap] = useState<Record<string, { mobile: string; dialCode: string; countryCode: CountryCode }>>({});
  const [hostOverrides, setHostOverrides] = useState<Record<string, Partial<HostDirectoryItem>>>({});
  const [friendRequests, setFriendRequests] = useState<FriendRequestRecord[]>([]);
  const [callHistory, setCallHistory] = useState<CallRecord[]>([]);
  const [payouts, setPayouts] = useState<PayoutRecord[]>([]);
  const [paymentRequests, setPaymentRequests] = useState<PaymentRequestRecord[]>([]);
  const [ledger, setLedger] = useState<LedgerRecord[]>([]);
  const [pricing, setPricing] = useState<PricingConfig>(DEFAULT_PRICING);

  const [activeCall, setActiveCall] = useState<ActiveCallSession | null>(null);
  const [callAlerts, setCallAlerts] = useState<CallAlertRecord[]>([]);
  const [incomingCallAlert, setIncomingCallAlert] = useState<CallAlertRecord | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const seenAlertIdsRef = useRef<Set<string>>(new Set());
  const alertsInitializedRef = useRef<boolean>(false);
  const mobileCacheRef = useRef<string>('');
  const adminFlagRef = useRef<boolean>(false);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  const clearToast = useCallback(() => {
    setToastMessage(null);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 3600);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  const persistSessionUid = useCallback((uid: string | null) => {
    setSessionUid(uid);
    try {
      if (uid) {
        localStorage.setItem(SESSION_UID_KEY, uid);
      } else {
        localStorage.removeItem(SESSION_UID_KEY);
      }
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const isFirebaseAdmin = Boolean(
    firebaseUser?.emailVerified && firebaseUser.email === SUPER_ADMIN_EMAIL
  );
  const cloudSynced = Boolean(firebaseUser && firebaseUser.emailVerified);
  const latestBalanceRef = useRef<number>(currentUser?.diamondBalance ?? 0);
  const latestFreeUsedRef = useRef<boolean>(currentUser?.freeMinutesUsed ?? false);

  useEffect(() => {
    latestBalanceRef.current = currentUser?.diamondBalance ?? 0;
    latestFreeUsedRef.current = currentUser?.freeMinutesUsed ?? false;
    if (currentUser?.mobile) {
      mobileCacheRef.current = currentUser.mobile;
    }
    adminFlagRef.current = Boolean(currentUser?.isAdmin);
  }, [currentUser]);

  // Restore active session UID directly from Cloud Firestore (zero local-only state fallback)
  useEffect(() => {
    if (!authReady) return;
    const targetUid = firebaseUser?.emailVerified ? firebaseUser.uid : sessionUid;
    if (!targetUid) {
      setLoadingSession(false);
      return;
    }

    let cancelled = false;
    setLoadingSession(true);
    const unsubSelf = onSnapshot(
      doc(db, 'users', targetUid),
      (snap) => {
        if (cancelled) return;
        setLoadingSession(false);
        if (!snap.exists()) {
          // If this is a brand-new verified Google user whose /users doc is being created, don't wipe mid-login
          if (firebaseUser?.emailVerified && firebaseUser.uid === targetUid) {
            return;
          }
          setCurrentUser(null);
          persistSessionUid(null);
          return;
        }
        setCloudError(null);
        const data = snap.data();
        const isSelfGoogleAdmin = Boolean(
          firebaseUser?.emailVerified &&
            firebaseUser.uid === targetUid &&
            firebaseUser.email === SUPER_ADMIN_EMAIL
        );
        const mapped = mapDocToUserAccount(snap.id, data, {
          mobile: mobileCacheRef.current || undefined,
          isAdmin: isSelfGoogleAdmin || adminFlagRef.current,
        });
        setCurrentUser((prev) => ({
          ...mapped,
          mobile: prev?.uid === mapped.uid ? prev.mobile || mapped.mobile : mapped.mobile,
          upiId: prev?.uid === mapped.uid ? prev.upiId || mapped.upiId : mapped.upiId,
          isAdmin:
            isSelfGoogleAdmin ||
            (prev?.uid === mapped.uid ? prev.isAdmin : false) ||
            mapped.isAdmin,
          role:
            isSelfGoogleAdmin ||
            (prev?.uid === mapped.uid && prev.isAdmin) ||
            mapped.isAdmin
              ? 'admin'
              : mapped.role,
        }));
      },
      (error) => {
        if (cancelled) return;
        setLoadingSession(false);
        setCloudError(buildCloudErrorMessage(error, 'Failed to sync your account from Cloud Firestore'));
      }
    );

    return () => {
      cancelled = true;
      unsubSelf();
    };
  }, [authReady, firebaseUser, sessionUid, persistSessionUid]);

  const syncHostFcmToken = useCallback(async (uid: string) => {
    const token = await registerFcmMessagingToken();
    if (!token) return null;
    try {
      await updateDoc(doc(db, 'users', uid), {
        fcmToken: token,
        updatedAt: serverTimestamp(),
      });
      setCurrentUser((prev) =>
        prev && prev.uid === uid ? { ...prev, fcmToken: token } : prev
      );
    } catch (error) {
      console.warn('FCM token save note:', error);
    }
    return token;
  }, []);

  const requestNotificationPermission = useCallback(async () => {
    const res = await requestBrowserNotificationPermission();
    setNotificationPermission(res);
    if (res === 'granted' && currentUser?.uid) {
      void syncHostFcmToken(currentUser.uid);
    }
    return res;
  }, [currentUser?.uid, syncHostFcmToken]);

  // Automatically prompt all logged-in users (Female Hosts & Male Callers) to allow push alerts & save FCM token
  useEffect(() => {
    if (!currentUser?.uid) return;
    let cancelled = false;
    void requestBrowserNotificationPermission().then((perm) => {
      if (cancelled) return;
      setNotificationPermission(perm);
      if (perm === 'granted') {
        void syncHostFcmToken(currentUser.uid);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [currentUser?.uid, syncHostFcmToken]);

  // Subscribe to foreground FCM push messages while the app is open (for both Hosts & Male callers)
  useEffect(() => {
    if (!currentUser?.uid) return;
    let unsubscribe: (() => void) | null = null;
    let active = true;
    void subscribeForegroundFcmMessages((payload) => {
      if (!active) return;
      const data = payload.data ?? {};
      const isCall = data.alertType === 'call' || data.callType === 'voice' || data.callType === 'video';
      const alertId = String(data.alertId || `fcm_${Date.now().toString(36)}`);
      const incoming: CallAlertRecord = {
        id: alertId,
        callerUid: String(data.callerUid || 'caller'),
        callerName: String(data.callerName || payload.notification?.title || 'TopG Member'),
        callerGender: data.callerGender === 'Female' ? 'Female' : 'Male',
        callerCountryCode: (data.callerCountryCode as CountryCode) || undefined,
        hostUid: currentUser.uid,
        hostName: currentUser.name || 'Member',
        hostSpecialId: currentUser.specialId || '',
        alertType: isCall ? 'call' : 'notification',
        callType:
          data.callType === 'video' ? 'video' : isCall ? 'voice' : 'notification',
        roomId: data.roomId || undefined,
        message: String(
          payload.notification?.body ||
            data.message ||
            'Someone wants to talk with you on TopG.'
        ),
        seen: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setIncomingCallAlert(incoming);
      setCallAlerts((prev) => [incoming, ...prev.filter((a) => a.id !== alertId)]);
      playCallAlertSound();
      triggerDeviceVibration();
    }).then((unsub) => {
      unsubscribe = unsub;
    });
    return () => {
      active = false;
      if (unsubscribe) unsubscribe();
    };
  }, [currentUser?.uid, currentUser?.name, currentUser?.specialId]);

  // =========================================================
  // Always-On Public Cloud Listeners (Pricing + Female Hosts from /users)
  // =========================================================
  useEffect(() => {
    const pricingRef = doc(db, 'appConfig', 'pricing');

    const unsubPricing = onSnapshot(
      pricingRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        setPricing((prev) => ({
          ...prev,
          diamondPackSize: Number(data.diamondPackSize ?? 10),
          indiaPriceInr: Number(data.indiaPriceInr ?? 35),
          saudiPriceSar: Number(data.saudiPriceSar ?? 3),
          uaePriceAed: Number(data.uaePriceAed ?? 3),
          qatarPriceQar: Number(data.qatarPriceQar ?? 3),
          canadaPriceCad: Number(data.canadaPriceCad ?? prev.canadaPriceCad ?? 1.49),
          canadaPackSize: Number(data.canadaPackSize ?? prev.canadaPackSize ?? 10),
          philippinesPricePhp: Number(data.philippinesPricePhp ?? prev.philippinesPricePhp ?? 55),
          philippinesPackSize: Number(data.philippinesPackSize ?? prev.philippinesPackSize ?? 10),
          americaPriceUsd: Number(data.americaPriceUsd ?? prev.americaPriceUsd ?? 0.99),
          americaPackSize: Number(data.americaPackSize ?? prev.americaPackSize ?? 10),
          egyptPriceEgp: Number(data.egyptPriceEgp ?? prev.egyptPriceEgp ?? 49),
          egyptPackSize: Number(data.egyptPackSize ?? prev.egyptPackSize ?? 10),
          germanyPriceEur: Number(data.germanyPriceEur ?? prev.germanyPriceEur ?? 0.99),
          germanyPackSize: Number(data.germanyPackSize ?? prev.germanyPackSize ?? 10),
          ukPriceGbp: Number(data.ukPriceGbp ?? prev.ukPriceGbp ?? 0.79),
          ukPackSize: Number(data.ukPackSize ?? prev.ukPackSize ?? 10),
          francePriceEur: Number(data.francePriceEur ?? prev.francePriceEur ?? 0.99),
          francePackSize: Number(data.francePackSize ?? prev.francePackSize ?? 10),
          brazilPriceBrl: Number(data.brazilPriceBrl ?? prev.brazilPriceBrl ?? 4.99),
          brazilPackSize: Number(data.brazilPackSize ?? prev.brazilPackSize ?? 10),
          nigeriaPriceNgn: Number(data.nigeriaPriceNgn ?? prev.nigeriaPriceNgn ?? 1490),
          nigeriaPackSize: Number(data.nigeriaPackSize ?? prev.nigeriaPackSize ?? 10),
          tanzaniaPriceTzs: Number(data.tanzaniaPriceTzs ?? prev.tanzaniaPriceTzs ?? 2490),
          tanzaniaPackSize: Number(data.tanzaniaPackSize ?? prev.tanzaniaPackSize ?? 10),
          hostRateInrPerMin: Number(data.hostRateInrPerMin ?? 3),
          videoCallingEnabled: Boolean(data.videoCallingEnabled ?? false),
          updatedAt: extractTimestampIso(data.updatedAt),
        }));
      },
      (error) => {
        if (!String(error).includes('permission-denied')) {
          console.warn('Pricing listener note:', error);
        }
      }
    );

    const unsubCountryPricing = onSnapshot(
      collection(db, 'country_pricing'),
      (snap) => {
        if (snap.empty) return;
        setPricing((prev) => {
          const nextPricing: PricingConfig = { ...prev };
          snap.docs.forEach((d) => {
            const data = d.data();
            const code = String(data.countryCode ?? d.id) as CountryCode;
            const packSize = Number(data.packSize);
            const price = Number(data.price);
            if (!Number.isFinite(price) || price <= 0) return;
            if (code === 'CA') {
              nextPricing.canadaPriceCad = price;
              if (Number.isFinite(packSize) && packSize >= 1) nextPricing.canadaPackSize = Math.round(packSize);
            } else if (code === 'PH') {
              nextPricing.philippinesPricePhp = price;
              if (Number.isFinite(packSize) && packSize >= 1) nextPricing.philippinesPackSize = Math.round(packSize);
            } else if (code === 'US') {
              nextPricing.americaPriceUsd = price;
              if (Number.isFinite(packSize) && packSize >= 1) nextPricing.americaPackSize = Math.round(packSize);
            } else if (code === 'EG') {
              nextPricing.egyptPriceEgp = price;
              if (Number.isFinite(packSize) && packSize >= 1) nextPricing.egyptPackSize = Math.round(packSize);
            } else if (code === 'DE') {
              nextPricing.germanyPriceEur = price;
              if (Number.isFinite(packSize) && packSize >= 1) nextPricing.germanyPackSize = Math.round(packSize);
            } else if (code === 'GB') {
              nextPricing.ukPriceGbp = price;
              if (Number.isFinite(packSize) && packSize >= 1) nextPricing.ukPackSize = Math.round(packSize);
            } else if (code === 'FR') {
              nextPricing.francePriceEur = price;
              if (Number.isFinite(packSize) && packSize >= 1) nextPricing.francePackSize = Math.round(packSize);
            } else if (code === 'BR') {
              nextPricing.brazilPriceBrl = price;
              if (Number.isFinite(packSize) && packSize >= 1) nextPricing.brazilPackSize = Math.round(packSize);
            } else if (code === 'NG') {
              nextPricing.nigeriaPriceNgn = price;
              if (Number.isFinite(packSize) && packSize >= 1) nextPricing.nigeriaPackSize = Math.round(packSize);
            } else if (code === 'TZ') {
              nextPricing.tanzaniaPriceTzs = price;
              if (Number.isFinite(packSize) && packSize >= 1) nextPricing.tanzaniaPackSize = Math.round(packSize);
            } else if (code === 'IN') {
              nextPricing.indiaPriceInr = price;
            } else if (code === 'SA') {
              nextPricing.saudiPriceSar = price;
            } else if (code === 'AE') {
              nextPricing.uaePriceAed = price;
            } else if (code === 'QA') {
              nextPricing.qatarPriceQar = price;
            }
          });
          nextPricing.updatedAt = new Date().toISOString();
          return nextPricing;
        });
      },
      (error) => {
        if (!String(error).includes('permission-denied')) {
          console.warn('country_pricing listener note:', error);
        }
      }
    );

    // Global real-time Female Hosts listener from Cloud Firestore `users` (NO country filter).
    // Works for Mobile, Guest, and Google users across ALL devices & countries!
    const usersQuery = isFirebaseAdmin
      ? query(collection(db, 'users'), limit(500))
      : query(
          collection(db, 'users'),
          where('gender', '==', 'Female'),
          where('isBanned', '==', false),
          limit(300)
        );

    const unsubUsers = onSnapshot(
      usersQuery,
      (snap) => {
        setCloudError(null);
        const mappedUsers = snap.docs
          .map((d) => mapDocToUserAccount(d.id, d.data()))
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

        setCloudUsers(mappedUsers);

        const remoteHosts = mappedUsers
          .filter((u) => u.gender === 'Female')
          .map((u) => userAccountToHostItem(u));
        setCloudHosts(remoteHosts);
      },
      (error) => {
        setCloudError(buildCloudErrorMessage(error, 'Could not sync live users from Cloud Firestore'));
        console.warn('users listener note:', error);
      }
    );

    // Optional union listener for older Female Hosts stored in `publicProfiles` (Google auth only)
    let unsubLegacyPublic = () => {};
    if (auth.currentUser?.emailVerified) {
      const pubQuery = isFirebaseAdmin
        ? query(collection(db, 'publicProfiles'), where('gender', '==', 'Female'), limit(500))
        : query(
            collection(db, 'publicProfiles'),
            where('role', '==', 'host'),
            where('isBanned', '==', false),
            limit(200)
          );
      unsubLegacyPublic = onSnapshot(
        pubQuery,
        (snap) => {
          const items: HostDirectoryItem[] = snap.docs.map((d) => {
            const v = d.data();
            return {
              uid: String(v.uid ?? d.id),
              name: String(v.name ?? 'Host'),
              age: Number(v.age ?? 23),
              gender: 'Female',
              specialId: String(v.specialId ?? ''),
              mobile: '',
              photoUrl: String(v.photoUrl ?? ''),
              city: String(v.city ?? ''),
              languages: String(v.languages ?? ''),
              isOnline: Boolean(v.isOnline),
              kycStatus: (v.kycStatus as KycStatus) ?? 'pending',
              isBanned: Boolean(v.isBanned),
              earningsInr: 0,
              totalCalls: Number(v.totalCalls ?? 0),
              rating: 5.0,
            };
          });
          setLegacyPublicHosts(items);
        },
        () => {
          // Silently ignore if publicProfiles isn't readable for this auth state
        }
      );
    }

    return () => {
      unsubPricing();
      unsubCountryPricing();
      unsubUsers();
      unsubLegacyPublic();
    };
  }, [isFirebaseAdmin, firebaseUser?.uid, firebaseUser?.emailVerified]);

  // Global real-time Male Callers listener for Female Hosts (so she can invite boys from any country)
  useEffect(() => {
    if (!currentUser || (currentUser.gender !== 'Female' && !isFirebaseAdmin)) {
      if (!isFirebaseAdmin) setCloudBoys([]);
      return;
    }

    const boysQuery = query(
      collection(db, 'users'),
      where('gender', '==', 'Male'),
      where('isBanned', '==', false),
      limit(300)
    );

    const unsubBoys = onSnapshot(
      boysQuery,
      (snap) => {
        const remoteBoys = snap.docs
          .map((d) => mapDocToUserAccount(d.id, d.data()))
          .filter((u) => !u.isBanned && u.gender === 'Male')
          .sort((a, b) => Number(b.isOnline) - Number(a.isOnline) || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setCloudBoys(remoteBoys);
      },
      (error) => {
        if (!String(error).includes('permission-denied')) {
          console.warn('boys listener note:', error);
        }
      }
    );

    return () => {
      unsubBoys();
    };
  }, [currentUser?.uid, currentUser?.gender, isFirebaseAdmin]);

  // Global real-time `call_alerts` listener for ALL logged-in users (Female Hosts & Male Callers)
  useEffect(() => {
    const activeUid = currentUser?.uid;
    if (!activeUid) return;

    alertsInitializedRef.current = false;
    seenAlertIdsRef.current = new Set();

    const globalAlertsQuery = query(
      collection(db, 'call_alerts'),
      where('hostUid', '==', activeUid),
      limit(30)
    );

    const unsubGlobalAlerts = onSnapshot(
      globalAlertsQuery,
      (snap) => {
        const remoteAlerts: CallAlertRecord[] = snap.docs
          .map((d) => {
            const v = d.data();
            return {
              id: d.id,
              callerUid: String(v.callerUid ?? ''),
              callerName: String(v.callerName ?? 'TopG Caller'),
              callerGender: (v.callerGender === 'Female' ? 'Female' : 'Male') as Gender,
              callerCountryCode:
                typeof v.callerCountryCode === 'string' && v.callerCountryCode in COUNTRIES
                  ? (v.callerCountryCode as CountryCode)
                  : undefined,
              hostUid: String(v.hostUid ?? activeUid),
              hostName: String(v.hostName ?? 'Host'),
              hostSpecialId: String(v.hostSpecialId ?? ''),
              alertType: (v.alertType === 'call' ? 'call' : 'notification') as 'notification' | 'call',
              callType:
                v.callType === 'video' || v.callType === 'voice' || v.callType === 'notification'
                  ? v.callType
                  : v.alertType === 'call'
                    ? 'voice'
                    : 'notification',
              roomId: typeof v.roomId === 'string' ? v.roomId : undefined,
              message: String(v.message ?? 'wants to connect with you on TopG.'),
              seen: Boolean(v.seen),
              createdAt: extractTimestampIso(v.createdAt),
              updatedAt: extractTimestampIso(v.updatedAt),
            };
          })
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

        setCallAlerts((prev) => {
          const remoteIds = new Set(remoteAlerts.map((a) => a.id));
          return [...remoteAlerts, ...prev.filter((a) => !remoteIds.has(a.id))].sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        });

        const unseen = remoteAlerts.filter((a) => !a.seen);
        if (!alertsInitializedRef.current) {
          alertsInitializedRef.current = true;
          remoteAlerts.forEach((a) => seenAlertIdsRef.current.add(a.id));
          if (unseen.length > 0) {
            setIncomingCallAlert(unseen[0]);
          }
          return;
        }

        const freshUnseen = unseen.filter((a) => !seenAlertIdsRef.current.has(a.id));
        if (freshUnseen.length > 0) {
          const newest = freshUnseen[0];
          freshUnseen.forEach((a) => seenAlertIdsRef.current.add(a.id));
          setIncomingCallAlert(newest);
          const isCall = newest.alertType === 'call';
          if (!isCall) {
            playCallAlertSound();
            triggerDeviceVibration();
          }
          const title = isCall
            ? `Incoming ${newest.callType === 'video' ? 'Video' : 'Voice'} Call · ${newest.callerName}`
            : `Notification from ${newest.callerName}`;
          void showHostSystemNotification(title, newest.message, newest.id, isCall);
        } else if (unseen.length === 0) {
          setIncomingCallAlert(null);
        }
      },
      (error) => {
        if (!String(error).includes('permission-denied')) {
          console.warn('call_alerts listener note:', error);
        }
      }
    );

    return () => {
      unsubGlobalAlerts();
    };
  }, [currentUser?.uid]);

  // =========================================================
  // Verified Google Auth Listeners (Private vault, Payments, Friends, Alerts, Admin)
  // =========================================================
  useEffect(() => {
    if (!authReady || !firebaseUser || !firebaseUser.emailVerified) return;

    const uid = firebaseUser.uid;

    const incomingReqQuery = query(
      collection(db, 'friendRequests'),
      where('toUid', '==', uid),
      limit(50)
    );
    const unsubIncoming = onSnapshot(
      incomingReqQuery,
      (snap) => {
        const remoteReqs: FriendRequestRecord[] = snap.docs.map((d) => {
          const v = d.data();
          return {
            id: d.id,
            fromUid: String(v.fromUid),
            fromName: String(v.fromName),
            fromAge: Number(v.fromAge ?? 24),
            fromGender: (v.fromGender as Gender) ?? 'Male',
            fromSpecialId: String(v.fromSpecialId ?? ''),
            fromPhotoUrl: '',
            toUid: String(v.toUid),
            toName: String(v.toName),
            toAge: 24,
            toGender: 'Female',
            toSpecialId: String(v.toSpecialId ?? ''),
            toPhotoUrl: '',
            status: v.status as FriendRequestRecord['status'],
            createdAt: extractTimestampIso(v.createdAt),
            updatedAt: extractTimestampIso(v.updatedAt),
          };
        });
        setFriendRequests((prev) => {
          const ids = new Set(remoteReqs.map((r) => r.id));
          return [...remoteReqs, ...prev.filter((r) => !ids.has(r.id))];
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'friendRequests');
      }
    );

    const userPaymentsQuery = query(
      collection(db, 'payment_requests'),
      where('userUid', '==', uid),
      limit(50)
    );
    const unsubUserPayments = onSnapshot(
      userPaymentsQuery,
      (snap) => {
        const remotePayments: PaymentRequestRecord[] = snap.docs.map((d) => {
          const v = d.data();
          return {
            id: d.id,
            utr: String(v.utr ?? d.id),
            userUid: String(v.userUid ?? uid),
            userName: String(v.userName ?? 'TopG User'),
            userMobile: String(v.userMobile ?? ''),
            countryCode: (v.countryCode as CountryCode) ?? 'IN',
            currency: (v.currency as PaymentRequestRecord['currency']) ?? 'INR',
            amountLocal: Number(v.amountLocal ?? 0),
            amountInr: Number(v.amountInr ?? 0),
            diamonds: Number(v.diamonds ?? 0),
            paymentTimeNote: String(v.paymentTimeNote ?? ''),
            status: (v.status as PaymentRequestStatus) ?? 'pending',
            createdAt: extractTimestampIso(v.createdAt),
            updatedAt: extractTimestampIso(v.updatedAt),
          };
        });
        setPaymentRequests((prev) => {
          const remoteMap = new Map(remotePayments.map((r) => [r.id, r]));
          return [
            ...remotePayments,
            ...prev.filter((r) => !remoteMap.has(r.id)),
          ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'payment_requests');
      }
    );

    const unsubPrivate = onSnapshot(
      doc(db, 'userPrivate', uid),
      (snap) => {
        if (!snap.exists()) return;
        const v = snap.data();
        const storedMobile = normalizeMobile(String(v.mobile ?? ''));
        if (storedMobile) mobileCacheRef.current = storedMobile;
        setCurrentUser((prev) => {
          if (!prev || prev.uid !== uid) return prev;
          const nextDiamonds = Number(v.diamondBalance ?? prev.diamondBalance);
          const nextEarnings = Number(v.earningsInr ?? prev.earningsInr);
          const lockedCountry = (v.country ?? v.countryCode ?? prev.countryCode) as CountryCode;
          const nextFreeUsed = Boolean(v.freeMinutesUsed ?? prev.freeMinutesUsed);
          const nextIsAdmin =
            prev.isAdmin ||
            firebaseUser.email === SUPER_ADMIN_EMAIL ||
            storedMobile === SUPER_ADMIN_MOBILE;
          return {
            ...prev,
            mobile: storedMobile || prev.mobile,
            isAdmin: nextIsAdmin,
            role: nextIsAdmin ? 'admin' : prev.role,
            countryCode: lockedCountry,
            country: lockedCountry,
            diamondBalance: nextDiamonds,
            freeMinutesUsed: nextFreeUsed,
            earningsInr: nextEarnings,
            upiId: String(v.upiId ?? prev.upiId),
          };
        });
      },
      (error) => {
        if (!String(error).includes('permission-denied')) {
          console.warn('userPrivate listener note:', error);
        }
      }
    );

    const myHostPayoutsQuery = query(
      collection(db, 'host_payouts'),
      where('hostUid', '==', uid),
      limit(50)
    );
    const unsubMyHostPayouts = onSnapshot(
      myHostPayoutsQuery,
      (snap) => {
        const remotePayouts: PayoutRecord[] = snap.docs.map((d) => {
          const v = d.data();
          return {
            id: d.id,
            hostUid: String(v.hostUid ?? uid),
            hostName: String(v.hostName ?? 'Host'),
            hostSpecialId: String(v.hostSpecialId ?? ''),
            mobile: String(v.mobile ?? ''),
            payoutMethod: (v.payoutMethod as 'upi' | 'bank') ?? 'upi',
            upiId: String(v.upiId ?? ''),
            amountInr: Number(v.amountInr ?? 0),
            status: (v.status as PayoutRecord['status']) ?? 'pending',
            paidAt: v.paidAt ? extractTimestampIso(v.paidAt) : undefined,
            createdAt: extractTimestampIso(v.createdAt),
            updatedAt: extractTimestampIso(v.updatedAt),
          };
        });
        setPayouts((prev) => {
          const remoteMap = new Map(remotePayouts.map((p) => [p.id, p]));
          return [
            ...remotePayouts,
            ...prev.filter((p) => !remoteMap.has(p.id)),
          ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        });
      },
      (error) => {
        if (!String(error).includes('permission-denied')) {
          console.warn('host_payouts listener note:', error);
        }
      }
    );

    const myHostCallsQuery = query(
      collection(db, 'callSessions'),
      where('hostUid', '==', uid),
      limit(100)
    );
    const unsubMyHostCalls = onSnapshot(
      myHostCallsQuery,
      (snap) => {
        const remoteCalls: CallRecord[] = snap.docs.map((d) => {
          const v = d.data();
          return {
            id: d.id,
            roomId: String(v.roomId ?? ''),
            callerUid: String(v.callerUid ?? ''),
            callerName: String(v.callerName ?? 'Caller'),
            callerAge: 24,
            callerGender: 'Male',
            hostUid: String(v.hostUid ?? uid),
            hostName: String(v.hostName ?? 'Host'),
            hostSpecialId: String(v.hostSpecialId ?? ''),
            hostPhotoUrl: '',
            callType: (v.callType as CallType) ?? 'voice',
            countryCode: (v.countryCode as CountryCode) ?? 'IN',
            durationSeconds: Number(v.durationSeconds ?? 0),
            diamondsDeducted: Number(v.diamondsDeducted ?? 0),
            hostEarnedInr: Number(v.hostEarnedInr ?? 0),
            adminProfitInr: Number(v.adminProfitInr ?? 0),
            status: (v.status as 'active' | 'ended') ?? 'ended',
            createdAt: extractTimestampIso(v.createdAt),
            updatedAt: extractTimestampIso(v.updatedAt),
          };
        });
        setCallHistory((prev) => {
          const remoteMap = new Map(remoteCalls.map((c) => [c.id, c]));
          return [
            ...remoteCalls,
            ...prev.filter((c) => !remoteMap.has(c.id)),
          ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        });
      },
      (error) => {
        if (!String(error).includes('permission-denied')) {
          console.warn('callSessions listener note:', error);
        }
      }
    );

    alertsInitializedRef.current = false;
    seenAlertIdsRef.current = new Set();
    const myAlertsQuery = query(
      collection(db, 'callAlerts'),
      where('hostUid', '==', uid),
      limit(30)
    );
    const unsubAlerts = onSnapshot(
      myAlertsQuery,
      (snap) => {
        const remoteAlerts: CallAlertRecord[] = snap.docs
          .map((d) => {
            const v = d.data();
            return {
              id: d.id,
              callerUid: String(v.callerUid ?? ''),
              callerName: String(v.callerName ?? 'TopG Member'),
              callerGender: (v.callerGender as Gender) ?? 'Male',
              hostUid: String(v.hostUid ?? uid),
              hostName: String(v.hostName ?? 'Host'),
              hostSpecialId: String(v.hostSpecialId ?? ''),
              alertType: (v.alertType === 'call' ? 'call' : 'notification') as 'notification' | 'call',
              message: String(v.message ?? 'wants to connect with you on TopG.'),
              seen: Boolean(v.seen),
              createdAt: extractTimestampIso(v.createdAt),
              updatedAt: extractTimestampIso(v.updatedAt),
            };
          })
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

        setCallAlerts(remoteAlerts);

        const unseen = remoteAlerts.filter((a) => !a.seen);
        if (!alertsInitializedRef.current) {
          alertsInitializedRef.current = true;
          remoteAlerts.forEach((a) => seenAlertIdsRef.current.add(a.id));
          if (unseen.length > 0) setIncomingCallAlert(unseen[0]);
          return;
        }

        const freshUnseen = unseen.filter((a) => !seenAlertIdsRef.current.has(a.id));
        if (freshUnseen.length > 0) {
          const newest = freshUnseen[0];
          freshUnseen.forEach((a) => seenAlertIdsRef.current.add(a.id));
          setIncomingCallAlert(newest);
          playCallAlertSound();
          triggerDeviceVibration();
          const title =
            newest.alertType === 'call'
              ? `Incoming Call Alert · ${newest.callerName}`
              : `Notification from ${newest.callerName}`;
          void showHostSystemNotification(title, newest.message, newest.id);
        } else if (unseen.length === 0) {
          setIncomingCallAlert(null);
        }
      },
      (error) => {
        if (!String(error).includes('permission-denied')) {
          console.warn('callAlerts listener note:', error);
        }
      }
    );

    return () => {
      unsubIncoming();
      unsubUserPayments();
      unsubPrivate();
      unsubMyHostPayouts();
      unsubMyHostCalls();
      unsubAlerts();
    };
  }, [authReady, firebaseUser]);

  // Verified Google Admin private collections sync
  useEffect(() => {
    if (!authReady || !isFirebaseAdmin) return;

    void Promise.all([
      getDocs(query(collection(db, 'payoutRequests'), limit(50))),
      getDocs(query(collection(db, 'ledgerTransactions'), limit(50))),
      getDocs(query(collection(db, 'userPrivate'), limit(200))),
      getDocs(query(collection(db, 'userAuth'), limit(500))),
      getDocs(query(collection(db, 'callSessions'), limit(200))),
    ])
      .then(([payoutSnap, ledgerSnap, privateSnap, userAuthSnap, callSnap]) => {
        const privateMap = new Map<string, { mobile: string; earningsInr: number }>();
        const nextMobileMap: Record<string, { mobile: string; dialCode: string; countryCode: CountryCode }> = {};

        privateSnap.docs.forEach((d) => {
          const v = d.data();
          const mob = String(v.mobile ?? '').trim();
          const ccRaw = String(v.countryCode ?? v.country ?? 'IN') as CountryCode;
          const cc: CountryCode = ccRaw in COUNTRIES ? ccRaw : 'IN';
          privateMap.set(d.id, {
            mobile: mob,
            earningsInr: Number(v.earningsInr ?? 0),
          });
          if (mob) {
            nextMobileMap[d.id] = {
              mobile: mob,
              countryCode: cc,
              dialCode: COUNTRIES[cc].dialCode,
            };
          }
        });

        // Parse exact registered mobile numbers from admin-only `userAuth` collection
        userAuthSnap.docs.forEach((d) => {
          const v = d.data();
          const targetUid = String(v.uid ?? '');
          if (!targetUid) return;
          const key = String(v.mobileKey ?? d.id);
          const sepIdx = key.indexOf('_');
          const ccRaw = String(v.countryCode ?? (sepIdx > 0 ? key.slice(0, sepIdx) : 'IN')) as CountryCode;
          const cc: CountryCode = ccRaw in COUNTRIES ? ccRaw : 'IN';
          const mobileFromKey = sepIdx > 0 ? key.slice(sepIdx + 1) : '';
          if (mobileFromKey) {
            nextMobileMap[targetUid] = {
              mobile: mobileFromKey,
              countryCode: cc,
              dialCode: COUNTRIES[cc].dialCode,
            };
          }
        });

        setAdminMobileMap(nextMobileMap);

        setHostOverrides((prev) => {
          const next = { ...prev };
          privateMap.forEach((info, uid) => {
            next[uid] = {
              ...(next[uid] ?? {}),
              ...(info.mobile ? { mobile: info.mobile } : {}),
              earningsInr: info.earningsInr,
            };
          });
          Object.entries(nextMobileMap).forEach(([uid, info]) => {
            next[uid] = {
              ...(next[uid] ?? {}),
              mobile: info.mobile,
              dialCode: info.dialCode,
              countryCode: info.countryCode,
            };
          });
          return next;
        });

        const remotePayouts: PayoutRecord[] = payoutSnap.docs.map((d) => {
          const v = d.data();
          const priv = privateMap.get(String(v.hostUid));
          return {
            id: d.id,
            hostUid: String(v.hostUid),
            hostName: String(v.hostName),
            hostSpecialId: String(v.hostSpecialId),
            mobile: priv?.mobile ?? '',
            payoutMethod: 'upi',
            upiId: String(v.upiId),
            amountInr: Number(v.amountInr),
            status: v.status as PayoutRecord['status'],
            createdAt: extractTimestampIso(v.createdAt),
            updatedAt: extractTimestampIso(v.updatedAt),
          };
        });
        setPayouts((prev) => {
          const ids = new Set(remotePayouts.map((p) => p.id));
          return [...remotePayouts, ...prev.filter((p) => !ids.has(p.id))];
        });

        const remoteCalls: CallRecord[] = callSnap.docs.map((d) => {
          const v = d.data();
          return {
            id: d.id,
            roomId: String(v.roomId ?? ''),
            callerUid: String(v.callerUid ?? ''),
            callerName: String(v.callerName ?? 'Caller'),
            callerAge: 24,
            callerGender: 'Male',
            hostUid: String(v.hostUid ?? ''),
            hostName: String(v.hostName ?? 'Host'),
            hostSpecialId: String(v.hostSpecialId ?? ''),
            hostPhotoUrl: '',
            callType: (v.callType as CallType) ?? 'voice',
            countryCode: (v.countryCode as CountryCode) ?? 'IN',
            durationSeconds: Number(v.durationSeconds ?? 0),
            diamondsDeducted: Number(v.diamondsDeducted ?? 0),
            hostEarnedInr: Number(v.hostEarnedInr ?? 0),
            adminProfitInr: Number(v.adminProfitInr ?? 0),
            status: (v.status as 'active' | 'ended') ?? 'ended',
            createdAt: extractTimestampIso(v.createdAt),
            updatedAt: extractTimestampIso(v.updatedAt),
          };
        });
        setCallHistory((prev) => {
          const ids = new Set(remoteCalls.map((c) => c.id));
          return [...remoteCalls, ...prev.filter((c) => !ids.has(c.id))];
        });

        const remoteLedger: LedgerRecord[] = ledgerSnap.docs.map((d) => {
          const v = d.data();
          return {
            id: d.id,
            userUid: String(v.userUid),
            userName: String(v.userName),
            type: v.type as LedgerRecord['type'],
            countryCode: (v.countryCode as CountryCode) ?? 'IN',
            currency: (v.currency as LedgerRecord['currency']) ?? 'INR',
            amountLocal: Number(v.amountLocal ?? 0),
            amountInr: Number(v.amountInr ?? 0),
            diamonds: Number(v.diamonds ?? 0),
            hostEarnedInr: Number(v.hostEarnedInr ?? 0),
            adminProfitInr: Number(v.adminProfitInr ?? 0),
            note: `${v.type} · ${v.diamonds} Diamonds`,
            createdAt: extractTimestampIso(v.createdAt),
          };
        });
        setLedger((prev) => {
          const ids = new Set(remoteLedger.map((l) => l.id));
          return [...remoteLedger, ...prev.filter((l) => !ids.has(l.id))];
        });
      })
      .catch((error) => {
        handleFirestoreError(error, OperationType.LIST, 'payoutRequests');
      });

    const unsubAdminHostPayouts = onSnapshot(
      query(collection(db, 'host_payouts'), limit(100)),
      (snap) => {
        const remoteHostPayouts: PayoutRecord[] = snap.docs.map((d) => {
          const v = d.data();
          return {
            id: d.id,
            hostUid: String(v.hostUid ?? ''),
            hostName: String(v.hostName ?? 'Host'),
            hostSpecialId: String(v.hostSpecialId ?? ''),
            mobile: String(v.mobile ?? ''),
            payoutMethod: (v.payoutMethod as 'upi' | 'bank') ?? 'upi',
            upiId: String(v.upiId ?? ''),
            amountInr: Number(v.amountInr ?? 0),
            status: (v.status as PayoutRecord['status']) ?? 'pending',
            paidAt: v.paidAt ? extractTimestampIso(v.paidAt) : undefined,
            createdAt: extractTimestampIso(v.createdAt),
            updatedAt: extractTimestampIso(v.updatedAt),
          };
        });
        setPayouts((prev) => {
          const remoteMap = new Map(remoteHostPayouts.map((p) => [p.id, p]));
          return [
            ...remoteHostPayouts,
            ...prev.filter((p) => !remoteMap.has(p.id)),
          ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        });
      },
      (error) => {
        if (!String(error).includes('permission-denied')) {
          console.warn('host_payouts admin listener note:', error);
        }
      }
    );

    const unsubAdminPayments = onSnapshot(
      query(collection(db, 'payment_requests'), limit(100)),
      (snap) => {
        const remotePayments: PaymentRequestRecord[] = snap.docs.map((d) => {
          const v = d.data();
          return {
            id: d.id,
            utr: String(v.utr ?? d.id),
            userUid: String(v.userUid ?? ''),
            userName: String(v.userName ?? 'TopG User'),
            userMobile: String(v.userMobile ?? ''),
            countryCode: (v.countryCode as CountryCode) ?? 'IN',
            currency: (v.currency as PaymentRequestRecord['currency']) ?? 'INR',
            amountLocal: Number(v.amountLocal ?? 0),
            amountInr: Number(v.amountInr ?? 0),
            diamonds: Number(v.diamonds ?? 0),
            paymentTimeNote: String(v.paymentTimeNote ?? ''),
            status: (v.status as PaymentRequestStatus) ?? 'pending',
            createdAt: extractTimestampIso(v.createdAt),
            updatedAt: extractTimestampIso(v.updatedAt),
          };
        });
        setPaymentRequests((prev) => {
          const remoteMap = new Map(remotePayments.map((r) => [r.id, r]));
          return [
            ...remotePayments,
            ...prev.filter((r) => !remoteMap.has(r.id)),
          ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'payment_requests');
      }
    );

    return () => {
      unsubAdminHostPayouts();
      unsubAdminPayments();
    };
  }, [authReady, isFirebaseAdmin]);

  // Real-time live userAuth mobile sync for verified Admin so newly registered users immediately show mobile numbers
  useEffect(() => {
    if (!authReady || !isFirebaseAdmin) return;
    const unsubUserAuth = onSnapshot(
      query(collection(db, 'userAuth'), limit(500)),
      (snap) => {
        const updates: Record<string, { mobile: string; dialCode: string; countryCode: CountryCode }> = {};
        snap.docs.forEach((d) => {
          const v = d.data();
          const targetUid = String(v.uid ?? '');
          if (!targetUid) return;
          const key = String(v.mobileKey ?? d.id);
          const sepIdx = key.indexOf('_');
          const ccRaw = String(v.countryCode ?? (sepIdx > 0 ? key.slice(0, sepIdx) : 'IN')) as CountryCode;
          const cc: CountryCode = ccRaw in COUNTRIES ? ccRaw : 'IN';
          const mobileFromKey = sepIdx > 0 ? key.slice(sepIdx + 1) : '';
          if (mobileFromKey) {
            updates[targetUid] = {
              mobile: mobileFromKey,
              countryCode: cc,
              dialCode: COUNTRIES[cc].dialCode,
            };
          }
        });
        setAdminMobileMap((prev) => ({ ...prev, ...updates }));
        setHostOverrides((prev) => {
          const next = { ...prev };
          Object.entries(updates).forEach(([uid, info]) => {
            next[uid] = {
              ...(next[uid] ?? {}),
              mobile: info.mobile,
              dialCode: info.dialCode,
              countryCode: info.countryCode,
            };
          });
          return next;
        });
      },
      () => {
        // Ignore transient permission note if Admin not yet verified
      }
    );
    return () => unsubUserAuth();
  }, [authReady, isFirebaseAdmin]);

  // Enrich allUsers with exact registered mobile numbers (Admin-only via userAuth + userPrivate)
  const enrichedAllUsers = useMemo<UserAccount[]>(() => {
    return cloudUsers.map((u) => {
      const mobileInfo = adminMobileMap[u.uid];
      if (!mobileInfo) return u;
      return {
        ...u,
        mobile: u.mobile || mobileInfo.mobile,
        dialCode: u.dialCode || mobileInfo.dialCode,
      };
    });
  }, [cloudUsers, adminMobileMap]);

  // 100% Global Cloud Firestore Hosts (union of `users` + legacy `publicProfiles`, zero country filter)
  const hosts = useMemo<HostDirectoryItem[]>(() => {
    const map = new Map<string, HostDirectoryItem>();
    for (const h of legacyPublicHosts) {
      map.set(h.uid, { ...h, ...(hostOverrides[h.uid] ?? {}) });
    }
    for (const h of cloudHosts) {
      map.set(h.uid, { ...h, ...(hostOverrides[h.uid] ?? {}) });
    }
    if (currentUser && currentUser.gender === 'Female' && !currentUser.isAdmin) {
      const existing = map.get(currentUser.uid);
      if (existing) {
        map.set(currentUser.uid, {
          ...existing,
          ...(hostOverrides[currentUser.uid] ?? {}),
          isOnline: currentUser.isOnline,
        });
      }
    }
    return Array.from(map.values());
  }, [legacyPublicHosts, cloudHosts, hostOverrides, currentUser]);

  const resolvedFriendRequests = useMemo<FriendRequestRecord[]>(() => {
    if (!currentUser) return [];
    return friendRequests.filter(
      (req) => req.fromUid === currentUser.uid || req.toUid === currentUser.uid
    );
  }, [friendRequests, currentUser]);

  const incomingPendingRequests = useMemo(
    () =>
      resolvedFriendRequests.filter(
        (r) => currentUser && r.toUid === currentUser.uid && r.status === 'pending'
      ),
    [resolvedFriendRequests, currentUser]
  );

  const acceptedFriends = useMemo<HostDirectoryItem[]>(() => {
    if (!currentUser) return [];
    const friendUids = new Set<string>();
    const fallbackProfiles = new Map<string, HostDirectoryItem>();

    for (const req of resolvedFriendRequests) {
      if (req.status !== 'accepted') continue;
      if (req.fromUid === currentUser.uid) {
        friendUids.add(req.toUid);
        fallbackProfiles.set(req.toUid, {
          uid: req.toUid,
          name: req.toName,
          age: req.toAge,
          gender: 'Female',
          specialId: req.toSpecialId || '',
          mobile: '',
          photoUrl: req.toPhotoUrl,
          city: '',
          languages: '',
          isOnline: true,
          kycStatus: 'pending',
          isBanned: false,
          earningsInr: 0,
          totalCalls: 0,
          rating: 5.0,
        });
      } else if (req.toUid === currentUser.uid) {
        friendUids.add(req.fromUid);
        fallbackProfiles.set(req.fromUid, {
          uid: req.fromUid,
          name: req.fromName,
          age: req.fromAge,
          gender: 'Female',
          specialId: req.fromSpecialId || '',
          mobile: '',
          photoUrl: req.fromPhotoUrl,
          city: '',
          languages: '',
          isOnline: true,
          kycStatus: 'pending',
          isBanned: false,
          earningsInr: 0,
          totalCalls: 0,
          rating: 5.0,
        });
      }
    }

    const hostIndex = new Map(hosts.map((h) => [h.uid, h]));
    const result: HostDirectoryItem[] = [];
    friendUids.forEach((uid) => {
      const found = hostIndex.get(uid) ?? fallbackProfiles.get(uid);
      if (found) result.push(found);
    });
    return result;
  }, [resolvedFriendRequests, currentUser, hosts]);

  // =========================================================
  // 100% Cloud Firestore Authentication Methods
  // =========================================================
  const registerWithMobile = useCallback(
    async (
      rawMobile: string,
      password: string,
      countryCode: CountryCode
    ): Promise<{ ok: boolean; error?: string }> => {
      const mobile = normalizeMobile(rawMobile);
      if (mobile.length < 8) {
        return { ok: false, error: 'Enter a valid mobile number (8–10 digits).' };
      }
      if (password.trim().length < 4) {
        return { ok: false, error: 'Password must be at least 4 characters.' };
      }

      const meta = COUNTRIES[countryCode];
      const mobileKey = getMobileKey(countryCode, mobile);

      try {
        const authRef = doc(db, 'userAuth', mobileKey);
        const existingAuth = await getDoc(authRef);
        if (existingAuth.exists()) {
          return {
            ok: false,
            error: `This ${meta.name} (${meta.dialCode}) number is already registered. Switch to Login.`,
          };
        }

        const uid = `usr_${countryCode.toLowerCase()}_${mobile}_${Date.now().toString(36)}`;
        const passwordHash = await hashPassword(password);
        const isAdminMobile = mobile === SUPER_ADMIN_MOBILE;

        const batch = writeBatch(db);
        batch.set(doc(db, 'users', uid), {
          uid,
          name: isAdminMobile ? 'Super Admin' : '',
          age: isAdminMobile ? 28 : 24,
          gender: 'Male',
          role: 'user',
          specialId: '',
          photoUrl: '',
          city: meta.name,
          languages: 'English',
          countryCode,
          country: countryCode,
          dialCode: meta.dialCode,
          currency: meta.currency,
          isGuest: false,
          guestId: '',
          isOnline: true,
          kycStatus: 'pending',
          isBanned: false,
          diamondBalance: 5,
          freeMinutesUsed: false,
          earningsInr: 0,
          totalCalls: 0,
          profileCompleted: isAdminMobile,
          authProvider: 'mobile',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(authRef, {
          mobileKey,
          uid,
          countryCode,
          passwordHash,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();

        const nowIso = new Date().toISOString();
        mobileCacheRef.current = mobile;
        adminFlagRef.current = isAdminMobile;
        const createdAccount: UserAccount = {
          uid,
          mobile,
          guestId: '',
          isGuest: false,
          isAdmin: isAdminMobile,
          name: isAdminMobile ? 'Super Admin' : '',
          age: isAdminMobile ? 28 : 24,
          gender: 'Male',
          role: isAdminMobile ? 'admin' : 'user',
          specialId: '',
          photoUrl: '',
          city: meta.name,
          languages: 'English',
          countryCode,
          country: countryCode,
          dialCode: meta.dialCode,
          currency: meta.currency,
          authProvider: 'mobile',
          diamondBalance: 5,
          freeMinutesUsed: false,
          earningsInr: 0,
          upiId: '',
          isOnline: true,
          kycStatus: 'pending',
          isBanned: false,
          totalCalls: 0,
          profileCompleted: isAdminMobile,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setCurrentUser(createdAccount);
        persistSessionUid(uid);
        setCloudError(null);
        showToast(
          isAdminMobile
            ? 'Signed in to Admin Console.'
            : `${meta.flag} Account saved to Cloud! 5 Free Diamonds added.`
        );
        return { ok: true };
      } catch (error) {
        const msg = buildCloudErrorMessage(error, 'Could not register account in Cloud Firestore');
        setCloudError(msg);
        return { ok: false, error: msg };
      }
    },
    [persistSessionUid, showToast]
  );

  const loginWithMobile = useCallback(
    async (
      rawMobile: string,
      password: string,
      countryCode: CountryCode
    ): Promise<{ ok: boolean; error?: string }> => {
      const mobile = normalizeMobile(rawMobile);
      if (mobile.length < 8) {
        return { ok: false, error: 'Enter a valid mobile number.' };
      }
      if (password.trim().length < 4) {
        return { ok: false, error: 'Enter your password (at least 4 characters).' };
      }

      const meta = COUNTRIES[countryCode];
      const mobileKey = getMobileKey(countryCode, mobile);

      try {
        const authSnap = await getDoc(doc(db, 'userAuth', mobileKey));
        if (!authSnap.exists()) {
          return {
            ok: false,
            error: `No account found for ${meta.flag} ${meta.dialCode} ${mobile}. Please register first.`,
          };
        }
        const authData = authSnap.data();
        const expectedHash = await hashPassword(password);
        if (String(authData.passwordHash ?? '') !== expectedHash) {
          return { ok: false, error: 'Incorrect password. Please try again.' };
        }

        const uid = String(authData.uid);
        const userSnap = await getDoc(doc(db, 'users', uid));
        if (!userSnap.exists()) {
          return { ok: false, error: 'Account profile was removed from Cloud Firestore.' };
        }

        const isAdminMobile = mobile === SUPER_ADMIN_MOBILE;
        mobileCacheRef.current = mobile;
        adminFlagRef.current = isAdminMobile;
        const account = mapDocToUserAccount(userSnap.id, userSnap.data(), {
          mobile,
          isAdmin: isAdminMobile,
        });
        setCurrentUser(account);
        persistSessionUid(uid);
        setCloudError(null);
        showToast(`Welcome back, ${account.name || 'User'}`);
        return { ok: true };
      } catch (error) {
        const msg = buildCloudErrorMessage(error, 'Could not sign in via Cloud Firestore');
        setCloudError(msg);
        return { ok: false, error: msg };
      }
    },
    [persistSessionUid, showToast]
  );

  const loginAsGuest = useCallback(
    async (countryCode: CountryCode): Promise<{ ok: boolean; error?: string }> => {
      const meta = COUNTRIES[countryCode];
      const guestNum = Math.floor(1000 + Math.random() * 9000);
      const guestId = `GUEST-${guestNum}`;
      const uid = `guest_${countryCode.toLowerCase()}_${guestNum}_${Date.now().toString(36)}`;

      try {
        await setDoc(doc(db, 'users', uid), {
          uid,
          name: '',
          age: 23,
          gender: 'Male',
          role: 'user',
          specialId: '',
          photoUrl: '',
          city: meta.name,
          languages: 'English',
          countryCode,
          country: countryCode,
          dialCode: meta.dialCode,
          currency: meta.currency,
          isGuest: true,
          guestId,
          isOnline: true,
          kycStatus: 'pending',
          isBanned: false,
          diamondBalance: 5,
          freeMinutesUsed: false,
          earningsInr: 0,
          totalCalls: 0,
          profileCompleted: false,
          authProvider: 'guest',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const nowIso = new Date().toISOString();
        mobileCacheRef.current = '';
        adminFlagRef.current = false;
        const guestAccount: UserAccount = {
          uid,
          mobile: '',
          guestId,
          isGuest: true,
          isAdmin: false,
          name: '',
          age: 23,
          gender: 'Male',
          role: 'user',
          specialId: '',
          photoUrl: '',
          city: meta.name,
          languages: 'English',
          countryCode,
          country: countryCode,
          dialCode: meta.dialCode,
          currency: meta.currency,
          authProvider: 'guest',
          diamondBalance: 5,
          freeMinutesUsed: false,
          earningsInr: 0,
          upiId: '',
          isOnline: true,
          kycStatus: 'pending',
          isBanned: false,
          totalCalls: 0,
          profileCompleted: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setCurrentUser(guestAccount);
        persistSessionUid(uid);
        setCloudError(null);
        showToast(`Entered as ${guestId} (${meta.flag}). 5 Free Diamonds added.`);
        return { ok: true };
      } catch (error) {
        const msg = buildCloudErrorMessage(error, 'Could not create Guest account in Cloud Firestore');
        setCloudError(msg);
        return { ok: false, error: msg };
      }
    },
    [persistSessionUid, showToast]
  );

  const loginWithGoogle = useCallback(
    async (preferredCountry: CountryCode = 'IN') => {
      try {
        const result = await signInWithPopup(auth, googleProvider);
        const fbUser = result.user;
        const uid = fbUser.uid;
        const isGoogleAdmin = Boolean(fbUser.emailVerified && fbUser.email === SUPER_ADMIN_EMAIL);

        const [userSnap, pubSnap, privSnap] = await Promise.all([
          getDoc(doc(db, 'users', uid)),
          getDoc(doc(db, 'publicProfiles', uid)),
          getDoc(doc(db, 'userPrivate', uid)),
        ]);

        const existingUser = userSnap.exists() ? userSnap.data() : null;
        const existingPublic = pubSnap.exists() ? pubSnap.data() : null;
        const existingPrivate = privSnap.exists() ? privSnap.data() : null;

        const storedMobile = normalizeMobile(String(existingPrivate?.mobile ?? ''));
        const hasAdmin = isGoogleAdmin || storedMobile === SUPER_ADMIN_MOBILE;
        const rawLocked = (existingUser?.countryCode ??
          existingPrivate?.country ??
          existingPrivate?.countryCode ??
          preferredCountry) as CountryCode;
        const lockedCountry: CountryCode = rawLocked in COUNTRIES ? rawLocked : 'IN';
        const meta = COUNTRIES[lockedCountry];
        const isNewUser = !existingUser && !existingPrivate;
        const resolvedName = String(existingUser?.name ?? existingPublic?.name ?? fbUser.displayName ?? '');
        const resolvedGender: Gender =
          (existingUser?.gender ?? existingPublic?.gender) === 'Female' ? 'Female' : 'Male';
        const resolvedRole: 'user' | 'host' = resolvedGender === 'Female' ? 'host' : 'user';
        const resolvedDiamonds = isNewUser
          ? 5
          : Number(existingUser?.diamondBalance ?? existingPrivate?.diamondBalance ?? 0);
        const resolvedFreeUsed = isNewUser
          ? false
          : Boolean(existingUser?.freeMinutesUsed ?? existingPrivate?.freeMinutesUsed ?? resolvedDiamonds <= 0);
        const resolvedProfileCompleted = Boolean(existingUser?.profileCompleted ?? existingPublic?.name);

        if (!existingUser) {
          await setDoc(doc(db, 'users', uid), {
            uid,
            name: resolvedName.slice(0, 60),
            age: Number(existingPublic?.age ?? 24),
            gender: resolvedGender,
            role: resolvedRole,
            specialId: String(existingPublic?.specialId ?? ''),
            photoUrl: String(existingPublic?.photoUrl ?? fbUser.photoURL ?? '').slice(0, 300),
            city: String(existingPublic?.city ?? meta.name).slice(0, 60),
            languages: String(existingPublic?.languages ?? 'English').slice(0, 80),
            countryCode: lockedCountry,
            country: lockedCountry,
            dialCode: meta.dialCode,
            currency: meta.currency,
            isGuest: false,
            guestId: '',
            isOnline: true,
            kycStatus: 'pending',
            isBanned: false,
            diamondBalance: Math.min(isGoogleAdmin ? 1000000 : 5, resolvedDiamonds),
            freeMinutesUsed: resolvedFreeUsed,
            earningsInr: 0,
            totalCalls: 0,
            profileCompleted: resolvedProfileCompleted,
            authProvider: 'google',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (!existingPrivate) {
          await setDoc(doc(db, 'userPrivate', uid), {
            uid,
            mobile: storedMobile,
            countryCode: lockedCountry,
            country: lockedCountry,
            diamondBalance: resolvedDiamonds,
            freeMinutesUsed: resolvedFreeUsed,
            earningsInr: 0,
            upiId: '',
            guestId: '',
            specialId: String(existingPublic?.specialId ?? ''),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        const nowIso = new Date().toISOString();
        mobileCacheRef.current = storedMobile;
        adminFlagRef.current = hasAdmin;
        const mergedAccount: UserAccount = {
          uid,
          mobile: storedMobile,
          guestId: '',
          isGuest: false,
          isAdmin: hasAdmin,
          name: resolvedName,
          age: Number(existingUser?.age ?? existingPublic?.age ?? 24),
          gender: resolvedGender,
          role: hasAdmin ? 'admin' : resolvedRole,
          specialId: String(existingUser?.specialId ?? existingPublic?.specialId ?? ''),
          photoUrl: String(existingUser?.photoUrl ?? existingPublic?.photoUrl ?? fbUser.photoURL ?? ''),
          city: String(existingUser?.city ?? existingPublic?.city ?? meta.name),
          languages: String(existingUser?.languages ?? existingPublic?.languages ?? 'English'),
          countryCode: lockedCountry,
          country: lockedCountry,
          dialCode: meta.dialCode,
          currency: meta.currency,
          authProvider: 'google',
          diamondBalance: resolvedDiamonds,
          freeMinutesUsed: resolvedFreeUsed,
          earningsInr: Number(existingUser?.earningsInr ?? existingPrivate?.earningsInr ?? 0),
          upiId: String(existingPrivate?.upiId ?? ''),
          isOnline: Boolean(existingUser?.isOnline ?? existingPublic?.isOnline ?? true),
          kycStatus: (existingUser?.kycStatus ?? existingPublic?.kycStatus ?? 'pending') as KycStatus,
          isBanned: Boolean(existingUser?.isBanned ?? existingPublic?.isBanned ?? false),
          totalCalls: Number(existingUser?.totalCalls ?? existingPublic?.totalCalls ?? 0),
          profileCompleted: resolvedProfileCompleted,
          createdAt: existingUser ? extractTimestampIso(existingUser.createdAt) : nowIso,
          updatedAt: nowIso,
        };

        setCurrentUser(mergedAccount);
        persistSessionUid(uid);
        setCloudError(null);
        showToast(
          hasAdmin
            ? 'Signed in as verified Cloud Super-Admin.'
            : isNewUser
              ? 'Connected to Cloud! 5 Free Diamonds added.'
              : 'Connected with Firebase Cloud Sync.'
        );
        return { ok: true };
      } catch (error) {
        const msg = buildCloudErrorMessage(error, 'Google Sign-In failed');
        return { ok: false, error: msg };
      }
    },
    [persistSessionUid, showToast]
  );

  const logout = useCallback(async () => {
    setActiveCall(null);
    mobileCacheRef.current = '';
    adminFlagRef.current = false;
    persistSessionUid(null);
    setCurrentUser(null);
    setFriendRequests([]);
    setCallAlerts([]);
    setIncomingCallAlert(null);
    setPaymentRequests([]);
    setPayouts([]);
    setLedger([]);
    setCallHistory([]);
    if (auth.currentUser) {
      try {
        await signOut(auth);
      } catch {
        // Ignore signOut error
      }
    }
    showToast('Signed out.');
  }, [persistSessionUid, showToast]);

  // =========================================================
  // Mandatory Profile Setup -> Direct Cloud Firestore Write
  // =========================================================
  const completeProfileSetup = useCallback(
    async (input: { name: string; age: number; gender: Gender; city?: string; languages?: string }) => {
      if (!currentUser) return;
      const meta = COUNTRIES[currentUser.countryCode];
      const cleanName = input.name.trim().slice(0, 60);
      const cleanAge = Math.min(99, Math.max(18, Math.round(input.age)));
      const cleanCity = (input.city?.trim() || currentUser.city || meta.name).slice(0, 60);
      const cleanLanguages = (input.languages?.trim() || 'English').slice(0, 80);

      let assignedSpecialId = currentUser.specialId;
      if (input.gender === 'Female' && !assignedSpecialId) {
        assignedSpecialId = getNextSpecialHostId(cloudHosts);
      }

      const nextRole: 'user' | 'host' = input.gender === 'Female' ? 'host' : 'user';
      const isAdmin = isSuperAdminAccount(currentUser);

      // Write directly to Cloud Firestore `users/{uid}` first (fail loudly on error — no fake local save!)
      await updateDoc(doc(db, 'users', currentUser.uid), {
        name: cleanName,
        age: cleanAge,
        gender: input.gender,
        role: nextRole,
        specialId: input.gender === 'Female' ? assignedSpecialId : '',
        city: cleanCity,
        languages: cleanLanguages,
        isOnline: true,
        profileCompleted: true,
        updatedAt: serverTimestamp(),
      });

      // Also keep publicProfiles / userPrivate mirrored for verified Google sessions
      if (auth.currentUser && auth.currentUser.uid === currentUser.uid && auth.currentUser.emailVerified) {
        const pubRef = doc(db, 'publicProfiles', currentUser.uid);
        const pubSnap = await getDoc(pubRef);
        if (pubSnap.exists()) {
          await updateDoc(pubRef, {
            name: cleanName,
            age: cleanAge,
            gender: input.gender,
            role: nextRole,
            specialId: input.gender === 'Female' ? assignedSpecialId : '',
            photoUrl: currentUser.photoUrl.slice(0, 300),
            city: cleanCity,
            languages: cleanLanguages,
            isOnline: true,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(pubRef, {
            uid: currentUser.uid,
            name: cleanName,
            age: cleanAge,
            gender: input.gender,
            role: nextRole,
            specialId: input.gender === 'Female' ? assignedSpecialId : '',
            photoUrl: currentUser.photoUrl.slice(0, 300),
            city: cleanCity,
            languages: cleanLanguages,
            isOnline: true,
            kycStatus: 'pending',
            isBanned: false,
            totalCalls: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      const updatedUser: UserAccount = {
        ...currentUser,
        name: cleanName,
        age: cleanAge,
        gender: input.gender,
        role: isAdmin ? 'admin' : nextRole,
        specialId: input.gender === 'Female' ? assignedSpecialId : '',
        city: cleanCity,
        languages: cleanLanguages,
        profileCompleted: true,
        isOnline: true,
        updatedAt: new Date().toISOString(),
      };
      setCurrentUser(updatedUser);

      if (input.gender === 'Female') {
        showToast(`Host profile saved to Cloud! Special Host ID: ${assignedSpecialId}`);
      } else {
        showToast(`Profile saved to Cloud, ${cleanName}.`);
      }
    },
    [currentUser, cloudHosts, showToast]
  );

  // Country is permanently locked to the user's registration country after login
  const updateCountry = useCallback(
    async (_countryCode: CountryCode) => {
      if (!currentUser) return;
      const meta = COUNTRIES[currentUser.countryCode];
      showToast(`Your billing country is permanently locked to ${meta.name} (${meta.currency}).`);
    },
    [currentUser, showToast]
  );

  const toggleHostDuty = useCallback(async () => {
    if (!currentUser) return;
    const nextOnline = !currentUser.isOnline;
    try {
      await updateDoc(doc(db, 'users', currentUser.uid), {
        isOnline: nextOnline,
        updatedAt: serverTimestamp(),
      });
      if (auth.currentUser && auth.currentUser.uid === currentUser.uid && auth.currentUser.emailVerified) {
        const pubRef = doc(db, 'publicProfiles', currentUser.uid);
        const pubSnap = await getDoc(pubRef);
        if (pubSnap.exists()) {
          await updateDoc(pubRef, {
            isOnline: nextOnline,
            updatedAt: serverTimestamp(),
          });
        }
      }
      setCurrentUser((prev) =>
        prev ? { ...prev, isOnline: nextOnline, updatedAt: new Date().toISOString() } : prev
      );
      showToast(nextOnline ? 'You are now Online.' : 'You are now Offline.');
    } catch (error) {
      showToast(buildCloudErrorMessage(error, 'Could not update duty status in Cloud Firestore'));
    }
  }, [currentUser, showToast]);

  const rechargeDiamonds = useCallback(
    async (packMultiplier: number, _countryCode: CountryCode) => {
      if (!currentUser) return;
      if (!cloudSynced) {
        showToast('Sign in with Google to record verified recharges.');
        return;
      }
      const lockedCountry = currentUser.countryCode;
      const diamondsToAdd = getCountryPackSize(lockedCountry, pricing) * packMultiplier;
      const localPrice = getCountryPackPrice(lockedCountry, pricing) * packMultiplier;
      const countryMeta = COUNTRIES[lockedCountry];
      const amountInr = Number((localPrice * countryMeta.inrExchangeRate).toFixed(2));
      const estimatedAdminShare = Number(
        Math.max(0, amountInr - diamondsToAdd * pricing.hostRateInrPerMin).toFixed(2)
      );
      const txId = `tx_${Date.now().toString(36)}_${Math.floor(Math.random() * 999)}`;
      const userName = (currentUser.name || currentUser.guestId || currentUser.mobile || 'TopG User').slice(0, 60);

      try {
        await Promise.all([
          updateDoc(doc(db, 'userPrivate', currentUser.uid), {
            diamondBalance: increment(diamondsToAdd),
            updatedAt: serverTimestamp(),
          }),
          setDoc(doc(db, 'ledgerTransactions', txId), {
            userUid: currentUser.uid,
            userName,
            type: 'recharge',
            countryCode: lockedCountry,
            currency: countryMeta.currency,
            amountLocal: localPrice,
            amountInr,
            diamonds: diamondsToAdd,
            hostEarnedInr: 0,
            adminProfitInr: estimatedAdminShare,
            createdAt: serverTimestamp(),
          }),
        ]);
        showToast(`Added ${diamondsToAdd} Diamonds.`);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `ledgerTransactions/${txId}`);
      }
    },
    [currentUser, cloudSynced, pricing, showToast]
  );

  // =========================================================
  // Anti-Fraud UPI Payment Request Submission (12-Digit UTR)
  // =========================================================
  const submitPaymentRequest = useCallback(
    async (input: {
      packMultiplier: number;
      countryCode: CountryCode;
      utr: string;
      paymentTimeNote?: string;
    }): Promise<{ ok: boolean; error?: string; record?: PaymentRequestRecord }> => {
      if (!currentUser) {
        return { ok: false, error: 'Please sign in first.' };
      }
      if (!auth.currentUser || !auth.currentUser.emailVerified) {
        return {
          ok: false,
          error: 'Please continue with Google sign-in to submit verified UPI UTR payments.',
        };
      }

      const cleanUtr = input.utr.replace(/\D/g, '').trim();
      if (!/^\d{12}$/.test(cleanUtr)) {
        return { ok: false, error: 'Please enter a valid 12-digit numeric UPI UTR / Reference Number.' };
      }

      const lockedCountry = currentUser.countryCode;
      const diamonds = getCountryPackSize(lockedCountry, pricing) * input.packMultiplier;
      const localPrice = getCountryPackPrice(lockedCountry, pricing) * input.packMultiplier;
      const countryMeta = COUNTRIES[lockedCountry];
      const amountInr = Number((localPrice * countryMeta.inrExchangeRate).toFixed(2));
      const cleanNote = (input.paymentTimeNote ?? '').trim().slice(0, 80);
      const userName = (currentUser.name || currentUser.guestId || currentUser.mobile || 'TopG User').slice(0, 60);
      const userMobile = (currentUser.mobile || currentUser.guestId || 'Unlinked').slice(0, 32);

      try {
        const [usedSnap, ownDupSnap] = await Promise.all([
          getDoc(doc(db, 'usedUtrs', cleanUtr)),
          getDocs(
            query(
              collection(db, 'payment_requests'),
              where('userUid', '==', currentUser.uid),
              where('utr', '==', cleanUtr),
              limit(1)
            )
          ),
        ]);

        if (usedSnap.exists() || !ownDupSnap.empty) {
          return { ok: false, error: 'This UTR number has already been used.' };
        }

        const batch = writeBatch(db);
        batch.set(doc(db, 'payment_requests', cleanUtr), {
          utr: cleanUtr,
          userUid: currentUser.uid,
          userName,
          userMobile,
          countryCode: lockedCountry,
          currency: countryMeta.currency,
          amountLocal: localPrice,
          amountInr,
          diamonds,
          paymentTimeNote: cleanNote,
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'usedUtrs', cleanUtr), {
          utr: cleanUtr,
          createdAt: serverTimestamp(),
        });
        await batch.commit();
      } catch (error) {
        const code = String((error as { code?: string })?.code ?? '');
        const msg = String(error);
        if (code === 'already-exists' || code === 'permission-denied' || msg.includes('already-exists')) {
          return { ok: false, error: 'This UTR number has already been used.' };
        }
        handleFirestoreError(error, OperationType.CREATE, `payment_requests/${cleanUtr}`);
        return { ok: false, error: 'Could not verify UTR right now. Please try again.' };
      }

      const nowIso = new Date().toISOString();
      const record: PaymentRequestRecord = {
        id: cleanUtr,
        utr: cleanUtr,
        userUid: currentUser.uid,
        userName,
        userMobile,
        countryCode: lockedCountry,
        currency: countryMeta.currency,
        amountLocal: localPrice,
        amountInr,
        diamonds,
        paymentTimeNote: cleanNote,
        status: 'pending',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      showToast(`UTR ${cleanUtr} submitted for verification.`);
      return { ok: true, record };
    },
    [currentUser, pricing, showToast]
  );

  // =========================================================
  // Friends & Permission-Based Voice Calling System
  // =========================================================
  const getFriendStatusWith = useCallback(
    (targetUid: string): 'none' | 'pending_sent' | 'pending_received' | 'accepted' => {
      if (!currentUser) return 'none';
      const rel = resolvedFriendRequests.find(
        (r) =>
          (r.fromUid === currentUser.uid && r.toUid === targetUid) ||
          (r.toUid === currentUser.uid && r.fromUid === targetUid)
      );
      if (!rel || rel.status === 'rejected') return 'none';
      if (rel.status === 'accepted') return 'accepted';
      return rel.fromUid === currentUser.uid ? 'pending_sent' : 'pending_received';
    },
    [currentUser, resolvedFriendRequests]
  );

  const sendFriendRequest = useCallback(
    async (host: HostDirectoryItem) => {
      if (!currentUser || host.uid === currentUser.uid) return;
      const currentStatus = getFriendStatusWith(host.uid);
      if (currentStatus === 'accepted') {
        showToast(`You and ${host.name} are already friends.`);
        return;
      }
      if (currentStatus === 'pending_sent') {
        showToast(`Friend request already sent to ${host.name}.`);
        return;
      }
      if (!auth.currentUser || !auth.currentUser.emailVerified) {
        showToast('Sign in with Google to send cross-device friend requests.');
        return;
      }

      const reqId = `fr_${Date.now().toString(36)}_${Math.floor(Math.random() * 9999)}`;
      try {
        await setDoc(doc(db, 'friendRequests', reqId), {
          fromUid: currentUser.uid,
          fromName: (currentUser.name || currentUser.guestId || 'Member').slice(0, 60),
          fromAge: currentUser.age,
          fromGender: currentUser.gender,
          fromSpecialId: currentUser.specialId || '',
          toUid: host.uid,
          toName: host.name.slice(0, 60),
          toSpecialId: host.specialId || '',
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast(`Friend request sent to ${host.name}.`);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `friendRequests/${reqId}`);
      }
    },
    [currentUser, getFriendStatusWith, showToast]
  );

  const respondFriendRequest = useCallback(
    async (requestId: string, decision: 'accepted' | 'rejected') => {
      if (!currentUser || !auth.currentUser?.emailVerified) return;
      try {
        await updateDoc(doc(db, 'friendRequests', requestId), {
          status: decision,
          updatedAt: serverTimestamp(),
        });
        showToast(decision === 'accepted' ? 'Friend request accepted.' : 'Friend request declined.');
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `friendRequests/${requestId}`);
      }
    },
    [currentUser, showToast]
  );

  // =========================================================
  // Host Notification / Incoming Call Ring Alert System (Global `call_alerts`)
  // =========================================================
  const sendCallAlert = useCallback(
    async (
      host: HostDirectoryItem,
      alertType: 'notification' | 'call'
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!currentUser) return { ok: false, error: 'Please sign in first.' };
      if (host.uid === currentUser.uid) return { ok: false, error: 'Cannot send an alert to yourself.' };
      if (host.isBanned) return { ok: false, error: 'This Host is currently unavailable.' };

      const callerName = (currentUser.name || currentUser.guestId || 'TopG Member').slice(0, 60);
      const alertId = `alert_${Date.now().toString(36)}_${Math.floor(Math.random() * 9999)}`;
      const callKind: 'voice' | 'video' | 'notification' =
        alertType === 'call' ? 'voice' : 'notification';
      const message = (
        alertType === 'call'
          ? `${callerName} is ringing you for a live call on TopG.`
          : `${callerName} sent you a notification to come online on TopG.`
      ).slice(0, 180);

      try {
        // Primary global real-time alert collection (works for Mobile, Guest, and Google users!)
        await setDoc(doc(db, 'call_alerts', alertId), {
          callerUid: currentUser.uid,
          callerName,
          callerGender: currentUser.gender,
          callerCountryCode: currentUser.countryCode,
          hostUid: host.uid,
          hostName: host.name.slice(0, 60),
          hostSpecialId: host.specialId || '',
          alertType,
          callType: callKind,
          roomId: '',
          message,
          seen: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        // Mirror to legacy `callAlerts` when verified Google auth is active
        if (auth.currentUser && auth.currentUser.uid === currentUser.uid && auth.currentUser.emailVerified) {
          void setDoc(doc(db, 'callAlerts', alertId), {
            callerUid: currentUser.uid,
            callerName,
            callerGender: currentUser.gender,
            hostUid: host.uid,
            hostName: host.name.slice(0, 60),
            hostSpecialId: host.specialId || '',
            alertType,
            message: message.slice(0, 160),
            seen: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch(() => undefined);
        }
      } catch (error) {
        console.warn('call_alerts write error:', error);
        return {
          ok: false,
          error: buildCloudErrorMessage(error, 'Could not deliver alert right now'),
        };
      }

      showToast(
        alertType === 'call'
          ? `Ringing ${host.name}...`
          : `Notification sent to ${host.name}.`
      );
      return { ok: true };
    },
    [currentUser, showToast]
  );

  // Female Host -> Male Caller Invite Notification (writes to `call_alerts` for live alert + FCM push)
  const sendInviteToBoy = useCallback(
    async (boy: UserAccount): Promise<{ ok: boolean; error?: string }> => {
      if (!currentUser) return { ok: false, error: 'Please sign in first.' };
      if (currentUser.gender !== 'Female') {
        return { ok: false, error: 'Only Female Hosts can send caller invites.' };
      }
      if (boy.uid === currentUser.uid) {
        return { ok: false, error: 'Cannot send an invite to yourself.' };
      }

      const hostName = (currentUser.name || 'A TopG Host').slice(0, 60);
      const boyName = (boy.name || boy.guestId || 'Member').slice(0, 60);
      const alertId = `invite_${Date.now().toString(36)}_${Math.floor(Math.random() * 9999)}`;
      const message = `${hostName} is online and inviting you to talk on TopG!`.slice(0, 180);

      try {
        await setDoc(doc(db, 'call_alerts', alertId), {
          callerUid: currentUser.uid,
          callerName: hostName,
          callerGender: 'Female',
          callerCountryCode: currentUser.countryCode,
          hostUid: boy.uid,
          hostName: boyName,
          hostSpecialId: currentUser.specialId || '',
          alertType: 'notification',
          callType: 'notification',
          roomId: '',
          message,
          seen: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast(`Invite sent to ${boyName}!`);
        return { ok: true };
      } catch (error) {
        console.warn('sendInviteToBoy error:', error);
        return {
          ok: false,
          error: buildCloudErrorMessage(error, 'Could not send invite right now'),
        };
      }
    },
    [currentUser, showToast]
  );

  const dismissIncomingAlert = useCallback(async (alertId: string) => {
    setCallAlerts((prev) => prev.map((a) => (a.id === alertId ? { ...a, seen: true } : a)));
    setIncomingCallAlert((curr) => (curr?.id === alertId ? null : curr));

    try {
      await updateDoc(doc(db, 'call_alerts', alertId), {
        seen: true,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Ignore if alert came strictly from legacy callAlerts or was already dismissed
    }

    if (auth.currentUser && auth.currentUser.emailVerified) {
      try {
        await updateDoc(doc(db, 'callAlerts', alertId), {
          seen: true,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        if (!String(error).includes('not-found') && !String(error).includes('permission-denied')) {
          console.warn('callAlert dismiss note:', error);
        }
      }
    }
  }, []);

  // =========================================================
  // Live Voice & Video Calling + Per-Minute Diamond Engine
  // =========================================================
  const startCall = useCallback(
    (host: HostDirectoryItem, callType: CallType): { ok: boolean; reason?: 'insufficient_diamonds' | 'banned' } => {
      if (!currentUser) return { ok: false, reason: 'insufficient_diamonds' };
      if (host.isBanned) return { ok: false, reason: 'banned' };
      const isFemaleHost = currentUser.gender === 'Female';
      if (!isFemaleHost && currentUser.diamondBalance < 1) {
        return { ok: false, reason: 'insufficient_diamonds' };
      }

      const callId = `call_${Date.now().toString(36)}_${Math.floor(Math.random() * 999)}`;
      const alertId = `ring_${callId}`;
      const roomId = `topg_${(host.specialId || 'HOST').replace(/[^a-zA-Z0-9]/g, '')}_${Math.floor(100000 + Math.random() * 900000)}`;
      const effectiveCallType: CallType = pricing.videoCallingEnabled ? callType : 'voice';

      setActiveCall({
        callId,
        roomId,
        host,
        callType: effectiveCallType,
        startedAt: Date.now(),
        diamondsUsed: 0,
        hostEarnedInr: 0,
        adminProfitInr: 0,
      });

      // Immediately dispatch a real-time Incoming Call ring alert to the Host globally
      const callerName = (currentUser.name || currentUser.guestId || 'TopG Caller').slice(0, 60);
      const callLabel = effectiveCallType === 'video' ? 'Video Call' : 'Voice Call';
      void setDoc(doc(db, 'call_alerts', alertId), {
        callerUid: currentUser.uid,
        callerName,
        callerGender: currentUser.gender,
        callerCountryCode: currentUser.countryCode,
        hostUid: host.uid,
        hostName: host.name.slice(0, 60),
        hostSpecialId: host.specialId || '',
        alertType: 'call',
        callType: effectiveCallType,
        roomId,
        message: `${callerName} is starting a live ${callLabel} with you on TopG.`.slice(0, 180),
        seen: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((error) => {
        console.warn('call_alerts ring dispatch note:', error);
      });

      if (auth.currentUser && auth.currentUser.uid === currentUser.uid && auth.currentUser.emailVerified) {
        void setDoc(doc(db, 'callSessions', callId), {
          roomId,
          callerUid: currentUser.uid,
          callerName: (currentUser.name || 'User').slice(0, 60),
          hostUid: host.uid,
          hostName: host.name.slice(0, 60),
          hostSpecialId: host.specialId,
          callType: effectiveCallType,
          countryCode: currentUser.countryCode,
          durationSeconds: 0,
          diamondsDeducted: 0,
          hostEarnedInr: 0,
          adminProfitInr: 0,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch((error) => {
          handleFirestoreError(error, OperationType.CREATE, `callSessions/${callId}`);
        });
      }

      return { ok: true };
    },
    [currentUser, pricing.videoCallingEnabled]
  );

  const recordCallMinuteTick = useCallback((): { endedDueToZeroBalance: boolean; remainingDiamonds: number } => {
    if (!currentUser || !activeCall) {
      return { endedDueToZeroBalance: true, remainingDiamonds: 0 };
    }
    if (currentUser.gender === 'Female') {
      return {
        endedDueToZeroBalance: false,
        remainingDiamonds: latestBalanceRef.current,
      };
    }

    const econ = calculateMinuteEconomics(currentUser.countryCode, pricing);
    const nextDiamonds = Math.max(0, latestBalanceRef.current - 1);
    const nextFreeMinutesUsed = latestFreeUsedRef.current || nextDiamonds <= 0;
    latestBalanceRef.current = nextDiamonds;
    latestFreeUsedRef.current = nextFreeMinutesUsed;

    setCurrentUser((prev) =>
      prev
        ? {
            ...prev,
            diamondBalance: nextDiamonds,
            freeMinutesUsed: nextFreeMinutesUsed,
            updatedAt: new Date().toISOString(),
          }
        : prev
    );

    void updateDoc(doc(db, 'users', currentUser.uid), {
      diamondBalance: nextDiamonds,
      freeMinutesUsed: nextFreeMinutesUsed,
      updatedAt: serverTimestamp(),
    }).catch((error) => {
      console.warn('users balance tick sync note:', error);
    });

    if (auth.currentUser && auth.currentUser.uid === currentUser.uid && auth.currentUser.emailVerified) {
      void updateDoc(doc(db, 'userPrivate', currentUser.uid), {
        diamondBalance: nextDiamonds,
        freeMinutesUsed: nextFreeMinutesUsed,
        updatedAt: serverTimestamp(),
      }).catch((error) => {
        if (!String(error).includes('not-found')) {
          console.warn('Balance tick sync note:', error);
        }
      });
    }

    setActiveCall((prev) =>
      prev
        ? {
            ...prev,
            diamondsUsed: prev.diamondsUsed + 1,
            hostEarnedInr: Number((prev.hostEarnedInr + econ.hostEarnedInr).toFixed(2)),
            adminProfitInr: Number((prev.adminProfitInr + econ.adminProfitInr).toFixed(2)),
          }
        : null
    );

    return {
      endedDueToZeroBalance: nextDiamonds <= 0,
      remainingDiamonds: nextDiamonds,
    };
  }, [currentUser, activeCall, pricing]);

  const endActiveCall = useCallback(
    async (durationSeconds: number) => {
      if (!currentUser || !activeCall) {
        setActiveCall(null);
        return;
      }

      const endedCallCopy = activeCall;
      setActiveCall(null);

      try {
        await updateDoc(doc(db, 'users', currentUser.uid), {
          totalCalls: increment(1),
          ...(currentUser.gender !== 'Female'
            ? {
                diamondBalance: latestBalanceRef.current,
                freeMinutesUsed: latestFreeUsedRef.current,
              }
            : {}),
          updatedAt: serverTimestamp(),
        });

        if (auth.currentUser && auth.currentUser.uid === currentUser.uid && auth.currentUser.emailVerified) {
          const writes: Promise<unknown>[] = [
            updateDoc(doc(db, 'callSessions', endedCallCopy.callId), {
              durationSeconds,
              diamondsDeducted: endedCallCopy.diamondsUsed,
              hostEarnedInr: endedCallCopy.hostEarnedInr,
              adminProfitInr: endedCallCopy.adminProfitInr,
              status: 'ended',
              updatedAt: serverTimestamp(),
            }),
          ];
          if (currentUser.gender !== 'Female') {
            writes.push(
              updateDoc(doc(db, 'userPrivate', currentUser.uid), {
                diamondBalance: latestBalanceRef.current,
                freeMinutesUsed: latestFreeUsedRef.current,
                updatedAt: serverTimestamp(),
              })
            );
          }
          await Promise.all(writes);
        }
      } catch (error) {
        console.warn('endActiveCall sync note:', error);
      }
    },
    [currentUser, activeCall]
  );

  // =========================================================
  // Host Withdrawal Request (UPI or Bank Account / IFSC -> host_payouts)
  // =========================================================
  const requestUpiPayout = useCallback(
    async (
      payoutDetails: string,
      amountInr: number,
      payoutMethod: 'upi' | 'bank' = 'upi'
    ) => {
      if (!currentUser) return { ok: false, error: 'Please sign in first.' };
      if (!auth.currentUser || !auth.currentUser.emailVerified) {
        return { ok: false, error: 'Please verify with Google to submit a Cloud payout request.' };
      }

      const cleanDetails = payoutDetails.trim().slice(0, 160);
      if (payoutMethod === 'upi') {
        if (!cleanDetails.includes('@') || cleanDetails.length < 5) {
          return { ok: false, error: 'Enter a valid UPI ID (e.g., name@upi or name@okaxis).' };
        }
      } else if (cleanDetails.length < 8) {
        return { ok: false, error: 'Enter valid Bank Account Number & IFSC details.' };
      }

      const pendingTotal = payouts
        .filter(
          (p) =>
            p.status === 'pending' &&
            (p.hostUid === currentUser.uid ||
              (currentUser.specialId && p.hostSpecialId === currentUser.specialId))
        )
        .reduce((sum, p) => sum + p.amountInr, 0);
      const availableToRequest = Math.max(0, Number((currentUser.earningsInr - pendingTotal).toFixed(2)));

      if (amountInr < 10) {
        return { ok: false, error: 'Minimum payout request amount is ₹10.' };
      }
      if (amountInr > availableToRequest) {
        return {
          ok: false,
          error: `Amount exceeds your available balance (₹${availableToRequest.toFixed(2)} available after pending requests).`,
        };
      }

      const payoutId = `hp_${Date.now().toString(36)}_${Math.floor(Math.random() * 999)}`;
      const mobile = (currentUser.mobile || currentUser.guestId || 'Unlinked').slice(0, 32);

      try {
        await setDoc(doc(db, 'host_payouts', payoutId), {
          hostUid: currentUser.uid,
          hostName: (currentUser.name || 'Host').slice(0, 60),
          hostSpecialId: currentUser.specialId || '',
          mobile,
          payoutMethod,
          upiId: cleanDetails,
          amountInr,
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast(`Payout request of ₹${amountInr} submitted.`);
        return { ok: true };
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `host_payouts/${payoutId}`);
        return { ok: false, error: 'Could not submit payout request. Please try again.' };
      }
    },
    [currentUser, payouts, showToast]
  );

  // =========================================================
  // Super-Admin Controllers (Strictly authorized Cloud Admin)
  // =========================================================
  const requireVerifiedAdmin = useCallback(() => {
    if (!isFirebaseAdmin) {
      showToast('Click "Verify Admin with Google" above to save changes to Cloud Firestore.');
      return false;
    }
    return true;
  }, [isFirebaseAdmin, showToast]);

  const adminUpdatePricing = useCallback(
    async (nextPricing: Omit<PricingConfig, 'updatedAt'>) => {
      if (!isSuperAdminAccount(currentUser) || !requireVerifiedAdmin()) return;

      const payload = {
        ...nextPricing,
        canadaPriceCad: Number(nextPricing.canadaPriceCad ?? pricing.canadaPriceCad ?? 1.49),
        canadaPackSize: Math.max(1, Math.round(Number(nextPricing.canadaPackSize ?? pricing.canadaPackSize ?? 10))),
        philippinesPricePhp: Number(nextPricing.philippinesPricePhp ?? pricing.philippinesPricePhp ?? 55),
        philippinesPackSize: Math.max(1, Math.round(Number(nextPricing.philippinesPackSize ?? pricing.philippinesPackSize ?? 10))),
        americaPriceUsd: Number(nextPricing.americaPriceUsd ?? pricing.americaPriceUsd ?? 0.99),
        americaPackSize: Math.max(1, Math.round(Number(nextPricing.americaPackSize ?? pricing.americaPackSize ?? 10))),
        egyptPriceEgp: Number(nextPricing.egyptPriceEgp ?? pricing.egyptPriceEgp ?? 49),
        egyptPackSize: Math.max(1, Math.round(Number(nextPricing.egyptPackSize ?? pricing.egyptPackSize ?? 10))),
        germanyPriceEur: Number(nextPricing.germanyPriceEur ?? pricing.germanyPriceEur ?? 0.99),
        germanyPackSize: Math.max(1, Math.round(Number(nextPricing.germanyPackSize ?? pricing.germanyPackSize ?? 10))),
        ukPriceGbp: Number(nextPricing.ukPriceGbp ?? pricing.ukPriceGbp ?? 0.79),
        ukPackSize: Math.max(1, Math.round(Number(nextPricing.ukPackSize ?? pricing.ukPackSize ?? 10))),
        francePriceEur: Number(nextPricing.francePriceEur ?? pricing.francePriceEur ?? 0.99),
        francePackSize: Math.max(1, Math.round(Number(nextPricing.francePackSize ?? pricing.francePackSize ?? 10))),
        brazilPriceBrl: Number(nextPricing.brazilPriceBrl ?? pricing.brazilPriceBrl ?? 4.99),
        brazilPackSize: Math.max(1, Math.round(Number(nextPricing.brazilPackSize ?? pricing.brazilPackSize ?? 10))),
        nigeriaPriceNgn: Number(nextPricing.nigeriaPriceNgn ?? pricing.nigeriaPriceNgn ?? 1490),
        nigeriaPackSize: Math.max(1, Math.round(Number(nextPricing.nigeriaPackSize ?? pricing.nigeriaPackSize ?? 10))),
        tanzaniaPriceTzs: Number(nextPricing.tanzaniaPriceTzs ?? pricing.tanzaniaPriceTzs ?? 2490),
        tanzaniaPackSize: Math.max(1, Math.round(Number(nextPricing.tanzaniaPackSize ?? pricing.tanzaniaPackSize ?? 10))),
        videoCallingEnabled: Boolean(nextPricing.videoCallingEnabled ?? pricing.videoCallingEnabled ?? false),
      };

      try {
        await Promise.all([
          setDoc(doc(db, 'appConfig', 'pricing'), { ...payload, updatedAt: serverTimestamp() }),
          setDoc(doc(db, 'country_pricing', 'CA'), { countryCode: 'CA', currency: 'CAD', packSize: payload.canadaPackSize, price: payload.canadaPriceCad, updatedAt: serverTimestamp() }),
          setDoc(doc(db, 'country_pricing', 'PH'), { countryCode: 'PH', currency: 'PHP', packSize: payload.philippinesPackSize, price: payload.philippinesPricePhp, updatedAt: serverTimestamp() }),
          setDoc(doc(db, 'country_pricing', 'US'), { countryCode: 'US', currency: 'USD', packSize: payload.americaPackSize, price: payload.americaPriceUsd, updatedAt: serverTimestamp() }),
          setDoc(doc(db, 'country_pricing', 'EG'), { countryCode: 'EG', currency: 'EGP', packSize: payload.egyptPackSize, price: payload.egyptPriceEgp, updatedAt: serverTimestamp() }),
          setDoc(doc(db, 'country_pricing', 'DE'), { countryCode: 'DE', currency: 'EUR', packSize: payload.germanyPackSize, price: payload.germanyPriceEur, updatedAt: serverTimestamp() }),
          setDoc(doc(db, 'country_pricing', 'GB'), { countryCode: 'GB', currency: 'GBP', packSize: payload.ukPackSize, price: payload.ukPriceGbp, updatedAt: serverTimestamp() }),
          setDoc(doc(db, 'country_pricing', 'FR'), { countryCode: 'FR', currency: 'EUR', packSize: payload.francePackSize, price: payload.francePriceEur, updatedAt: serverTimestamp() }),
          setDoc(doc(db, 'country_pricing', 'BR'), { countryCode: 'BR', currency: 'BRL', packSize: payload.brazilPackSize, price: payload.brazilPriceBrl, updatedAt: serverTimestamp() }),
          setDoc(doc(db, 'country_pricing', 'NG'), { countryCode: 'NG', currency: 'NGN', packSize: payload.nigeriaPackSize, price: payload.nigeriaPriceNgn, updatedAt: serverTimestamp() }),
          setDoc(doc(db, 'country_pricing', 'TZ'), { countryCode: 'TZ', currency: 'TZS', packSize: payload.tanzaniaPackSize, price: payload.tanzaniaPriceTzs, updatedAt: serverTimestamp() }),
        ]);
        showToast('Live Diamond pack & multi-country prices updated in Cloud Firestore.');
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'appConfig/pricing');
      }
    },
    [currentUser, requireVerifiedAdmin, pricing, showToast]
  );

  const adminSetVideoCalling = useCallback(
    async (enabled: boolean) => {
      if (!isSuperAdminAccount(currentUser) || !requireVerifiedAdmin()) return;
      const payload = {
        diamondPackSize: Math.max(1, Number(pricing.diamondPackSize) || 10),
        indiaPriceInr: Math.max(1, Number(pricing.indiaPriceInr) || 35),
        saudiPriceSar: Math.max(1, Number(pricing.saudiPriceSar) || 3),
        uaePriceAed: Math.max(1, Number(pricing.uaePriceAed) || 3),
        qatarPriceQar: Math.max(1, Number(pricing.qatarPriceQar) || 3),
        canadaPriceCad: Number(pricing.canadaPriceCad ?? 1.49),
        canadaPackSize: Math.max(1, Math.round(Number(pricing.canadaPackSize ?? 10))),
        philippinesPricePhp: Number(pricing.philippinesPricePhp ?? 55),
        philippinesPackSize: Math.max(1, Math.round(Number(pricing.philippinesPackSize ?? 10))),
        americaPriceUsd: Number(pricing.americaPriceUsd ?? 0.99),
        americaPackSize: Math.max(1, Math.round(Number(pricing.americaPackSize ?? 10))),
        egyptPriceEgp: Number(pricing.egyptPriceEgp ?? 49),
        egyptPackSize: Math.max(1, Math.round(Number(pricing.egyptPackSize ?? 10))),
        germanyPriceEur: Number(pricing.germanyPriceEur ?? 0.99),
        germanyPackSize: Math.max(1, Math.round(Number(pricing.germanyPackSize ?? 10))),
        ukPriceGbp: Number(pricing.ukPriceGbp ?? 0.79),
        ukPackSize: Math.max(1, Math.round(Number(pricing.ukPackSize ?? 10))),
        francePriceEur: Number(pricing.francePriceEur ?? 0.99),
        francePackSize: Math.max(1, Math.round(Number(pricing.francePackSize ?? 10))),
        brazilPriceBrl: Number(pricing.brazilPriceBrl ?? 4.99),
        brazilPackSize: Math.max(1, Math.round(Number(pricing.brazilPackSize ?? 10))),
        nigeriaPriceNgn: Number(pricing.nigeriaPriceNgn ?? 1490),
        nigeriaPackSize: Math.max(1, Math.round(Number(pricing.nigeriaPackSize ?? 10))),
        tanzaniaPriceTzs: Number(pricing.tanzaniaPriceTzs ?? 2490),
        tanzaniaPackSize: Math.max(1, Math.round(Number(pricing.tanzaniaPackSize ?? 10))),
        hostRateInrPerMin: Math.max(0.5, Number(pricing.hostRateInrPerMin) || 3),
        videoCallingEnabled: Boolean(enabled),
      };

      try {
        await setDoc(doc(db, 'appConfig', 'pricing'), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        showToast(
          enabled
            ? 'Video calling turned ON and is now visible in the app.'
            : 'Video calling turned OFF and is now hidden in the app.'
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'appConfig/pricing');
      }
    },
    [currentUser, requireVerifiedAdmin, pricing, showToast]
  );

  const adminSaveCountryPricing = useCallback(
    async (countryCode: CountryCode, input: { packSize: number; price: number }) => {
      if (!isSuperAdminAccount(currentUser) || !requireVerifiedAdmin()) return;
      const meta = COUNTRIES[countryCode];
      const cleanPack = Math.max(1, Math.min(10000, Math.round(Number(input.packSize) || 10)));
      const cleanPrice = Number(Math.max(0.01, Math.min(100000, Number(input.price) || 0.01)).toFixed(2));
      try {
        await setDoc(doc(db, 'country_pricing', countryCode), {
          countryCode,
          currency: meta.currency,
          packSize: cleanPack,
          price: cleanPrice,
          updatedAt: serverTimestamp(),
        });
        showToast(
          `${meta.flag} ${meta.name} pricing saved: ${cleanPack} 💎 = ${formatLocalPrice(countryCode, cleanPrice)}`
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `country_pricing/${countryCode}`);
      }
    },
    [currentUser, requireVerifiedAdmin, showToast]
  );

  const adminUpdateHostStatus = useCallback(
    async (hostUid: string, updates: { kycStatus?: KycStatus; isBanned?: boolean; isOnline?: boolean }) => {
      if (!isSuperAdminAccount(currentUser) || !requireVerifiedAdmin()) return;
      try {
        const userRef = doc(db, 'users', hostUid);
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          await updateDoc(userRef, {
            ...updates,
            updatedAt: serverTimestamp(),
          });
        }
        const pubRef = doc(db, 'publicProfiles', hostUid);
        const pubSnap = await getDoc(pubRef);
        if (pubSnap.exists()) {
          await updateDoc(pubRef, {
            ...updates,
            updatedAt: serverTimestamp(),
          });
        }
        showToast('Host status updated in Cloud Firestore.');
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${hostUid}`);
      }
    },
    [currentUser, requireVerifiedAdmin, showToast]
  );

  const adminResolvePayout = useCallback(
    async (payoutId: string, decision: 'paid' | 'approved' | 'rejected') => {
      if (!isSuperAdminAccount(currentUser) || !requireVerifiedAdmin()) return;
      const target = payouts.find((p) => p.id === payoutId);
      if (!target || target.status !== 'pending') return;

      const isPaid = decision === 'paid' || decision === 'approved';
      const nextStatus: PayoutRecord['status'] = isPaid ? 'paid' : 'rejected';
      const txId = `tx_pay_${Date.now().toString(36)}`;

      try {
        const hpRef = doc(db, 'host_payouts', payoutId);
        const hpSnap = await getDoc(hpRef);
        if (hpSnap.exists()) {
          await updateDoc(hpRef, {
            status: nextStatus,
            ...(isPaid ? { paidAt: serverTimestamp() } : {}),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(doc(db, 'payoutRequests', payoutId), {
            status: isPaid ? 'approved' : 'rejected',
            updatedAt: serverTimestamp(),
          });
        }

        if (isPaid) {
          const userRef = doc(db, 'users', target.hostUid);
          const userSnap = await getDoc(userRef);
          if (userSnap.exists()) {
            const currBal = Number(userSnap.data().earningsInr ?? 0);
            await updateDoc(userRef, {
              earningsInr: Number(Math.max(0, currBal - target.amountInr).toFixed(2)),
              updatedAt: serverTimestamp(),
            });
          }
          const hostPrivRef = doc(db, 'userPrivate', target.hostUid);
          const hostPrivSnap = await getDoc(hostPrivRef);
          if (hostPrivSnap.exists()) {
            const currBal = Number(hostPrivSnap.data().earningsInr ?? 0);
            await updateDoc(hostPrivRef, {
              earningsInr: Number(Math.max(0, currBal - target.amountInr).toFixed(2)),
              updatedAt: serverTimestamp(),
            });
          }
          await setDoc(doc(db, 'ledgerTransactions', txId), {
            userUid: target.hostUid,
            userName: `${target.hostName} (${target.hostSpecialId})`.slice(0, 60),
            type: 'payout',
            countryCode: 'IN',
            currency: 'INR',
            amountLocal: target.amountInr,
            amountInr: target.amountInr,
            diamonds: 0,
            hostEarnedInr: target.amountInr,
            adminProfitInr: 0,
            createdAt: serverTimestamp(),
          });
        }

        showToast(
          isPaid
            ? `Marked Paid! ₹${target.amountInr} deducted from ${target.hostName}'s earnings.`
            : 'Payout request rejected.'
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `host_payouts/${payoutId}`);
      }
    },
    [currentUser, requireVerifiedAdmin, payouts, showToast]
  );

  const adminResolvePaymentRequest = useCallback(
    async (utrId: string, decision: 'verified' | 'rejected') => {
      if (!isSuperAdminAccount(currentUser) || !requireVerifiedAdmin()) return;
      const target = paymentRequests.find((r) => r.id === utrId);
      if (!target || target.status !== 'pending') return;

      const txId = `tx_utr_${target.utr}`;
      const estimatedAdminShare = Number(
        Math.max(0, target.amountInr - target.diamonds * pricing.hostRateInrPerMin).toFixed(2)
      );

      try {
        await updateDoc(doc(db, 'payment_requests', utrId), {
          status: decision,
          updatedAt: serverTimestamp(),
        });

        if (decision === 'verified') {
          const userRef = doc(db, 'users', target.userUid);
          const userSnap = await getDoc(userRef);
          if (userSnap.exists()) {
            await updateDoc(userRef, {
              diamondBalance: increment(target.diamonds),
              updatedAt: serverTimestamp(),
            });
          }
          const userPrivRef = doc(db, 'userPrivate', target.userUid);
          const userPrivSnap = await getDoc(userPrivRef);
          if (userPrivSnap.exists()) {
            await updateDoc(userPrivRef, {
              diamondBalance: increment(target.diamonds),
              updatedAt: serverTimestamp(),
            });
          }
          await setDoc(doc(db, 'ledgerTransactions', txId), {
            userUid: target.userUid,
            userName: target.userName.slice(0, 60),
            type: 'recharge',
            countryCode: target.countryCode,
            currency: target.currency,
            amountLocal: target.amountLocal,
            amountInr: target.amountInr,
            diamonds: target.diamonds,
            hostEarnedInr: 0,
            adminProfitInr: estimatedAdminShare,
            createdAt: serverTimestamp(),
          });
        }

        showToast(
          decision === 'verified'
            ? `Verified UTR ${target.utr} & credited ${target.diamonds} Diamonds to ${target.userName}.`
            : `Rejected payment UTR ${target.utr}.`
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `payment_requests/${utrId}`);
      }
    },
    [currentUser, requireVerifiedAdmin, paymentRequests, pricing.hostRateInrPerMin, showToast]
  );

  const adminResetAllTestData = useCallback(async (): Promise<{
    ok: boolean;
    deletedCount: number;
    error?: string;
  }> => {
    if (!isSuperAdminAccount(currentUser) || !requireVerifiedAdmin()) {
      return { ok: false, deletedCount: 0, error: 'Verified Admin session required.' };
    }

    const collectionsToReset = [
      'users',
      'userAuth',
      'call_alerts',
      'payment_requests',
      'host_payouts',
      'publicProfiles',
      'userPrivate',
      'callAlerts',
      'payoutRequests',
      'friendRequests',
      'callSessions',
    ];

    let totalDeleted = 0;
    try {
      for (const colName of collectionsToReset) {
        let keepGoing = true;
        let safetyRounds = 0;
        while (keepGoing && safetyRounds < 10) {
          safetyRounds += 1;
          const snap = await getDocs(query(collection(db, colName), limit(400)));
          if (snap.empty) {
            keepGoing = false;
            break;
          }
          const batch = writeBatch(db);
          snap.docs.forEach((d) => batch.delete(d.ref));
          await batch.commit();
          totalDeleted += snap.size;
          if (snap.size < 400) {
            keepGoing = false;
          }
        }
      }

      setCloudUsers([]);
      setCloudBoys([]);
      setCloudHosts([]);
      setLegacyPublicHosts([]);
      setAdminMobileMap({});
      setHostOverrides({});
      setCallAlerts([]);
      setIncomingCallAlert(null);
      setPaymentRequests([]);
      setPayouts([]);
      setFriendRequests([]);
      setCallHistory([]);
      showToast(`Reset complete! Deleted ${totalDeleted} old records from Cloud Firestore.`);
      return { ok: true, deletedCount: totalDeleted };
    } catch (error) {
      const msg = buildCloudErrorMessage(error, 'Could not complete reset');
      showToast(msg);
      return { ok: false, deletedCount: totalDeleted, error: msg };
    }
  }, [currentUser, requireVerifiedAdmin, showToast]);

  const value: TopGContextValue = {
    authReady,
    loadingSession,
    firebaseUser,
    cloudSynced,
    cloudError,
    currentUser,
    allUsers: enrichedAllUsers,
    boys: cloudBoys,
    hosts,
    friendRequests: resolvedFriendRequests,
    incomingPendingRequests,
    acceptedFriends,
    callHistory,
    payouts,
    paymentRequests,
    ledger,
    pricing,
    activeCall,
    callAlerts,
    incomingCallAlert,
    notificationPermission,
    toastMessage,
    clearToast,
    showToast,
    registerWithMobile,
    loginWithMobile,
    loginAsGuest,
    loginWithGoogle,
    logout,
    completeProfileSetup,
    updateCountry,
    toggleHostDuty,
    rechargeDiamonds,
    submitPaymentRequest,
    getFriendStatusWith,
    sendFriendRequest,
    respondFriendRequest,
    requestNotificationPermission,
    sendCallAlert,
    sendInviteToBoy,
    dismissIncomingAlert,
    startCall,
    recordCallMinuteTick,
    endActiveCall,
    requestUpiPayout,
    adminUpdatePricing,
    adminSetVideoCalling,
    adminSaveCountryPricing,
    adminUpdateHostStatus,
    adminResolvePayout,
    adminResolvePaymentRequest,
    adminResetAllTestData,
  };

  return <TopGContext.Provider value={value}>{children}</TopGContext.Provider>;
};

export function useTopG(): TopGContextValue {
  const ctx = useContext(TopGContext);
  if (!ctx) throw new Error('useTopG must be used within TopGProvider');
  return ctx;
}
