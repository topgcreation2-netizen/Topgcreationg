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
  requestBrowserNotificationPermission,
  showHostSystemNotification,
  triggerDeviceVibration,
} from '../utils/notifications';
import { extractTimestampIso } from '../utils/time';

export const SUPER_ADMIN_MOBILE = '8709913752';
const LEGACY_STORAGE_KEY = 'topg_platform_state_v1';
const STORAGE_KEY = 'topg_platform_state_v2';

interface StoredLocalState {
  accounts: Record<string, UserAccount>;
  currentUid: string | null;
  nextHostNumber: number;
  registeredHosts: HostDirectoryItem[];
  hostOverrides: Record<string, Partial<HostDirectoryItem>>;
  friendRequests: FriendRequestRecord[];
  callHistory: CallRecord[];
  payouts: PayoutRecord[];
  paymentRequests: PaymentRequestRecord[];
  ledger: LedgerRecord[];
  pricing: PricingConfig;
}

function normalizeMobile(raw: string): string {
  return raw.replace(/\D/g, '').slice(-10);
}

export function isSuperAdminAccount(user: UserAccount | null | undefined): boolean {
  if (!user || user.isGuest) return false;
  return normalizeMobile(user.mobile) === SUPER_ADMIN_MOBILE;
}

function simpleHash(password: string): string {
  let h = 2166136261;
  for (let i = 0; i < password.length; i++) {
    h ^= password.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `h_${(h >>> 0).toString(36)}`;
}

function loadLocalState(): StoredLocalState {
  try {
    // Purge legacy v1 storage that contained seeded demo records
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredLocalState>;
      const rawAccounts = parsed.accounts ?? {};
      const normalizedAccounts: Record<string, UserAccount> = {};
      for (const [k, acc] of Object.entries(rawAccounts)) {
        normalizedAccounts[k] = {
          ...acc,
          country: acc.country ?? acc.countryCode ?? 'IN',
          countryCode: acc.countryCode ?? acc.country ?? 'IN',
          freeMinutesUsed: Boolean(acc.freeMinutesUsed ?? Number(acc.diamondBalance ?? 0) <= 0),
        };
      }
      return {
        accounts: normalizedAccounts,
        currentUid: parsed.currentUid ?? null,
        nextHostNumber: parsed.nextHostNumber ?? 1001,
        registeredHosts: parsed.registeredHosts ?? [],
        hostOverrides: parsed.hostOverrides ?? {},
        friendRequests: parsed.friendRequests ?? [],
        callHistory: parsed.callHistory ?? [],
        payouts: parsed.payouts ?? [],
        paymentRequests: parsed.paymentRequests ?? [],
        ledger: parsed.ledger ?? [],
        pricing: {
          ...DEFAULT_PRICING,
          ...(parsed.pricing ?? {}),
          videoCallingEnabled: Boolean(parsed.pricing?.videoCallingEnabled ?? false),
        },
      };
    }
  } catch {
    // Fallback cleanly if storage is unavailable
  }
  return {
    accounts: {},
    currentUid: null,
    nextHostNumber: 1001,
    registeredHosts: [],
    hostOverrides: {},
    friendRequests: [],
    callHistory: [],
    payouts: [],
    paymentRequests: [],
    ledger: [],
    pricing: DEFAULT_PRICING,
  };
}

interface TopGContextValue {
  authReady: boolean;
  firebaseUser: FirebaseUser | null;
  cloudSynced: boolean;
  currentUser: UserAccount | null;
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

  // Auth actions
  registerWithMobile: (mobile: string, password: string, countryCode: CountryCode) => { ok: boolean; error?: string };
  loginWithMobile: (mobile: string, password: string) => { ok: boolean; error?: string };
  loginAsGuest: (countryCode: CountryCode) => void;
  loginWithGoogle: (preferredCountry?: CountryCode) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;

  // Profile & User actions
  completeProfileSetup: (input: { name: string; age: number; gender: Gender; city?: string; languages?: string }) => Promise<void>;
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

  // Super-Admin actions (strictly locked to authorized admin mobile)
  adminUpdatePricing: (nextPricing: Omit<PricingConfig, 'updatedAt'>) => Promise<void>;
  adminSetVideoCalling: (enabled: boolean) => Promise<void>;
  adminSaveCountryPricing: (
    countryCode: CountryCode,
    input: { packSize: number; price: number }
  ) => Promise<void>;
  adminUpdateHostStatus: (hostUid: string, updates: { kycStatus?: KycStatus; isBanned?: boolean; isOnline?: boolean }) => Promise<void>;
  adminResolvePayout: (payoutId: string, decision: 'paid' | 'approved' | 'rejected') => Promise<void>;
  adminResolvePaymentRequest: (utrId: string, decision: 'verified' | 'rejected') => Promise<void>;
}

const TopGContext = createContext<TopGContextValue | null>(null);

export const TopGProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<StoredLocalState>(() => loadLocalState());
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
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

  // Persist real user state cleanly
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in restricted storage modes
    }
  }, [state]);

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

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const currentUser = state.currentUid ? state.accounts[state.currentUid] ?? null : null;
  const cloudSynced = Boolean(firebaseUser && firebaseUser.emailVerified);
  const latestBalanceRef = useRef<number>(currentUser?.diamondBalance ?? 0);
  const latestFreeUsedRef = useRef<boolean>(currentUser?.freeMinutesUsed ?? false);

  useEffect(() => {
    latestBalanceRef.current = currentUser?.diamondBalance ?? 0;
    latestFreeUsedRef.current = currentUser?.freeMinutesUsed ?? false;
  }, [currentUser?.uid, currentUser?.diamondBalance, currentUser?.freeMinutesUsed]);

  const requestNotificationPermission = useCallback(async () => {
    const res = await requestBrowserNotificationPermission();
    setNotificationPermission(res);
    return res;
  }, []);

  // Automatically request browser notification permission when a Female Host logs in
  useEffect(() => {
    if (currentUser?.gender === 'Female') {
      void requestNotificationPermission();
    }
  }, [currentUser?.uid, currentUser?.gender, requestNotificationPermission]);

  // Live Firestore sync for real users, female hosts, pricing, friend requests, payouts, and ledger
  useEffect(() => {
    if (!authReady || !firebaseUser || !firebaseUser.emailVerified) return;

    const uid = firebaseUser.uid;
    const pricingRef = doc(db, 'appConfig', 'pricing');

    const unsubPricing = onSnapshot(
      pricingRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setState((prev) => ({
            ...prev,
            pricing: {
              ...prev.pricing,
              diamondPackSize: Number(data.diamondPackSize ?? 10),
              indiaPriceInr: Number(data.indiaPriceInr ?? 35),
              saudiPriceSar: Number(data.saudiPriceSar ?? 3),
              uaePriceAed: Number(data.uaePriceAed ?? 3),
              qatarPriceQar: Number(data.qatarPriceQar ?? 3),
              canadaPriceCad: Number(data.canadaPriceCad ?? prev.pricing.canadaPriceCad ?? 1.49),
              canadaPackSize: Number(data.canadaPackSize ?? prev.pricing.canadaPackSize ?? 10),
              philippinesPricePhp: Number(
                data.philippinesPricePhp ?? prev.pricing.philippinesPricePhp ?? 55
              ),
              philippinesPackSize: Number(
                data.philippinesPackSize ?? prev.pricing.philippinesPackSize ?? 10
              ),
              americaPriceUsd: Number(data.americaPriceUsd ?? prev.pricing.americaPriceUsd ?? 0.99),
              americaPackSize: Number(data.americaPackSize ?? prev.pricing.americaPackSize ?? 10),
              egyptPriceEgp: Number(data.egyptPriceEgp ?? prev.pricing.egyptPriceEgp ?? 49),
              egyptPackSize: Number(data.egyptPackSize ?? prev.pricing.egyptPackSize ?? 10),
              germanyPriceEur: Number(data.germanyPriceEur ?? prev.pricing.germanyPriceEur ?? 0.99),
              germanyPackSize: Number(data.germanyPackSize ?? prev.pricing.germanyPackSize ?? 10),
              ukPriceGbp: Number(data.ukPriceGbp ?? prev.pricing.ukPriceGbp ?? 0.79),
              ukPackSize: Number(data.ukPackSize ?? prev.pricing.ukPackSize ?? 10),
              francePriceEur: Number(data.francePriceEur ?? prev.pricing.francePriceEur ?? 0.99),
              francePackSize: Number(data.francePackSize ?? prev.pricing.francePackSize ?? 10),
              brazilPriceBrl: Number(data.brazilPriceBrl ?? prev.pricing.brazilPriceBrl ?? 4.99),
              brazilPackSize: Number(data.brazilPackSize ?? prev.pricing.brazilPackSize ?? 10),
              nigeriaPriceNgn: Number(data.nigeriaPriceNgn ?? prev.pricing.nigeriaPriceNgn ?? 1490),
              nigeriaPackSize: Number(data.nigeriaPackSize ?? prev.pricing.nigeriaPackSize ?? 10),
              tanzaniaPriceTzs: Number(data.tanzaniaPriceTzs ?? prev.pricing.tanzaniaPriceTzs ?? 2490),
              tanzaniaPackSize: Number(data.tanzaniaPackSize ?? prev.pricing.tanzaniaPackSize ?? 10),
              hostRateInrPerMin: Number(data.hostRateInrPerMin ?? 3),
              videoCallingEnabled: Boolean(data.videoCallingEnabled ?? false),
              updatedAt: new Date().toISOString(),
            },
          }));
        }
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
        setState((prev) => {
          const nextPricing: PricingConfig = { ...prev.pricing };
          snap.docs.forEach((d) => {
            const data = d.data();
            const code = String(data.countryCode ?? d.id) as CountryCode;
            const packSize = Number(data.packSize);
            const price = Number(data.price);
            if (!Number.isFinite(price) || price <= 0) return;
            if (code === 'CA') {
              nextPricing.canadaPriceCad = price;
              if (Number.isFinite(packSize) && packSize >= 1) {
                nextPricing.canadaPackSize = Math.round(packSize);
              }
            } else if (code === 'PH') {
              nextPricing.philippinesPricePhp = price;
              if (Number.isFinite(packSize) && packSize >= 1) {
                nextPricing.philippinesPackSize = Math.round(packSize);
              }
            } else if (code === 'US') {
              nextPricing.americaPriceUsd = price;
              if (Number.isFinite(packSize) && packSize >= 1) {
                nextPricing.americaPackSize = Math.round(packSize);
              }
            } else if (code === 'EG') {
              nextPricing.egyptPriceEgp = price;
              if (Number.isFinite(packSize) && packSize >= 1) {
                nextPricing.egyptPackSize = Math.round(packSize);
              }
            } else if (code === 'DE') {
              nextPricing.germanyPriceEur = price;
              if (Number.isFinite(packSize) && packSize >= 1) {
                nextPricing.germanyPackSize = Math.round(packSize);
              }
            } else if (code === 'GB') {
              nextPricing.ukPriceGbp = price;
              if (Number.isFinite(packSize) && packSize >= 1) {
                nextPricing.ukPackSize = Math.round(packSize);
              }
            } else if (code === 'FR') {
              nextPricing.francePriceEur = price;
              if (Number.isFinite(packSize) && packSize >= 1) {
                nextPricing.francePackSize = Math.round(packSize);
              }
            } else if (code === 'BR') {
              nextPricing.brazilPriceBrl = price;
              if (Number.isFinite(packSize) && packSize >= 1) {
                nextPricing.brazilPackSize = Math.round(packSize);
              }
            } else if (code === 'NG') {
              nextPricing.nigeriaPriceNgn = price;
              if (Number.isFinite(packSize) && packSize >= 1) {
                nextPricing.nigeriaPackSize = Math.round(packSize);
              }
            } else if (code === 'TZ') {
              nextPricing.tanzaniaPriceTzs = price;
              if (Number.isFinite(packSize) && packSize >= 1) {
                nextPricing.tanzaniaPackSize = Math.round(packSize);
              }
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
          return { ...prev, pricing: nextPricing };
        });
      },
      (error) => {
        if (!String(error).includes('permission-denied')) {
          console.warn('country_pricing listener note:', error);
        }
      }
    );

    // Fetch real registered female hosts directly from Firestore.
    // Verified Admin fetches ALL female profiles (including banned) up to 500 so panel counts match Firestore exactly.
    const isFirebaseAdmin = firebaseUser.email === 'a24976150@gmail.com';
    const hostsQuery = isFirebaseAdmin
      ? query(
          collection(db, 'publicProfiles'),
          where('gender', '==', 'Female'),
          limit(500)
        )
      : query(
          collection(db, 'publicProfiles'),
          where('role', '==', 'host'),
          where('isBanned', '==', false),
          limit(200)
        );
    const unsubHosts = onSnapshot(
      hostsQuery,
      (snap) => {
        const remoteHosts: HostDirectoryItem[] = snap.docs.map((d) => {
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
        setState((prev) => {
          const remoteIds = new Set(remoteHosts.map((h) => h.uid));
          const localOnly = prev.registeredHosts.filter(
            (h) => !remoteIds.has(h.uid) && Boolean(prev.accounts[h.uid])
          );
          return {
            ...prev,
            registeredHosts: [...remoteHosts, ...localOnly],
          };
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'publicProfiles');
      }
    );

    // Load incoming friend requests for this authenticated user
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
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
        });
        setState((prev) => {
          const ids = new Set(remoteReqs.map((r) => r.id));
          const merged = [...remoteReqs, ...prev.friendRequests.filter((r) => !ids.has(r.id))];
          return { ...prev, friendRequests: merged };
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'friendRequests');
      }
    );

    // Load this user's own payment_requests live (updates status & serverTimestamp automatically)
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
        setState((prev) => {
          const remoteMap = new Map(remotePayments.map((r) => [r.id, r]));
          const merged = [
            ...remotePayments,
            ...prev.paymentRequests.filter((r) => !remoteMap.has(r.id)),
          ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          return { ...prev, paymentRequests: merged };
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'payment_requests');
      }
    );

    // Keep authenticated user's diamondBalance synced live when Admin verifies a payment
    const unsubPrivate = onSnapshot(
      doc(db, 'userPrivate', uid),
      (snap) => {
        if (!snap.exists()) return;
        const v = snap.data();
        setState((prev) => {
          const acc = prev.accounts[uid];
          if (!acc) return prev;
          const nextDiamonds = Number(v.diamondBalance ?? acc.diamondBalance);
          const nextEarnings = Number(v.earningsInr ?? acc.earningsInr);
          const lockedCountry = (v.country ?? v.countryCode ?? acc.countryCode) as CountryCode;
          const nextFreeUsed = Boolean(v.freeMinutesUsed ?? acc.freeMinutesUsed);
          if (
            nextDiamonds === acc.diamondBalance &&
            nextEarnings === acc.earningsInr &&
            lockedCountry === acc.countryCode &&
            nextFreeUsed === acc.freeMinutesUsed
          ) {
            return prev;
          }
          return {
            ...prev,
            accounts: {
              ...prev.accounts,
              [uid]: {
                ...acc,
                countryCode: lockedCountry,
                country: lockedCountry,
                diamondBalance: nextDiamonds,
                freeMinutesUsed: nextFreeUsed,
                earningsInr: nextEarnings,
              },
            },
          };
        });
      },
      (error) => {
        if (!String(error).includes('permission-denied')) {
          console.warn('userPrivate listener note:', error);
        }
      }
    );

    // Live host_payouts for the logged-in host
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
        setState((prev) => {
          const remoteMap = new Map(remotePayouts.map((p) => [p.id, p]));
          const merged = [
            ...remotePayouts,
            ...prev.payouts.filter((p) => !remoteMap.has(p.id)),
          ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          return { ...prev, payouts: merged };
        });
      },
      (error) => {
        if (!String(error).includes('permission-denied')) {
          console.warn('host_payouts listener note:', error);
        }
      }
    );

    // Sync call sessions received by this host for real talk-time & earnings totals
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
        setState((prev) => {
          const remoteMap = new Map(remoteCalls.map((c) => [c.id, c]));
          const merged = [
            ...remoteCalls,
            ...prev.callHistory.filter((c) => !remoteMap.has(c.id)),
          ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          return { ...prev, callHistory: merged };
        });
      },
      (error) => {
        if (!String(error).includes('permission-denied')) {
          console.warn('callSessions listener note:', error);
        }
      }
    );

    // Live Call & Push Notification Alerts received by this Female Host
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
              alertType: (v.alertType === 'call' ? 'call' : 'notification') as
                | 'notification'
                | 'call',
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
      unsubPricing();
      unsubCountryPricing();
      unsubHosts();
      unsubIncoming();
      unsubUserPayments();
      unsubPrivate();
      unsubMyHostPayouts();
      unsubMyHostCalls();
      unsubAlerts();
    };
  }, [authReady, firebaseUser]);

  // Load real admin payouts, ledger, and private host details when verified admin is authenticated in Firebase
  useEffect(() => {
    if (!authReady || !firebaseUser?.emailVerified || firebaseUser.email !== 'a24976150@gmail.com') return;

    void Promise.all([
      getDocs(query(collection(db, 'payoutRequests'), limit(50))),
      getDocs(query(collection(db, 'ledgerTransactions'), limit(50))),
      getDocs(query(collection(db, 'userPrivate'), limit(50))),
      getDocs(query(collection(db, 'callSessions'), limit(200))),
    ])
      .then(([payoutSnap, ledgerSnap, privateSnap, callSnap]) => {
        const privateMap = new Map<string, { mobile: string; earningsInr: number }>();
        privateSnap.docs.forEach((d) => {
          const v = d.data();
          privateMap.set(d.id, {
            mobile: String(v.mobile ?? ''),
            earningsInr: Number(v.earningsInr ?? 0),
          });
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

        setState((prev) => {
          const nextOverrides = { ...prev.hostOverrides };
          privateMap.forEach((info, uid) => {
            nextOverrides[uid] = {
              ...(nextOverrides[uid] ?? {}),
              ...(info.mobile ? { mobile: info.mobile } : {}),
              earningsInr: info.earningsInr,
            };
          });
          const payoutIds = new Set(remotePayouts.map((p) => p.id));
          const ledgerIds = new Set(remoteLedger.map((l) => l.id));
          const callIds = new Set(remoteCalls.map((c) => c.id));
          return {
            ...prev,
            hostOverrides: nextOverrides,
            payouts: [...remotePayouts, ...prev.payouts.filter((p) => !payoutIds.has(p.id))],
            ledger: [...remoteLedger, ...prev.ledger.filter((l) => !ledgerIds.has(l.id))],
            callHistory: [...remoteCalls, ...prev.callHistory.filter((c) => !callIds.has(c.id))],
          };
        });
      })
      .catch((error) => {
        handleFirestoreError(error, OperationType.LIST, 'payoutRequests');
      });

    // Live Host Payouts (Earning Requests) queue for Super-Admin
    const adminHostPayoutsQuery = query(collection(db, 'host_payouts'), limit(100));
    const unsubAdminHostPayouts = onSnapshot(
      adminHostPayoutsQuery,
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
        setState((prev) => {
          const remoteMap = new Map(remoteHostPayouts.map((p) => [p.id, p]));
          const merged = [
            ...remoteHostPayouts,
            ...prev.payouts.filter((p) => !remoteMap.has(p.id)),
          ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          return { ...prev, payouts: merged };
        });
      },
      (error) => {
        if (!String(error).includes('permission-denied')) {
          console.warn('host_payouts admin listener note:', error);
        }
      }
    );

    // Live Payment Verification queue for Super-Admin (bounded to 100 latest requests)
    const adminPaymentsQuery = query(collection(db, 'payment_requests'), limit(100));
    const unsubAdminPayments = onSnapshot(
      adminPaymentsQuery,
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
        setState((prev) => {
          const remoteMap = new Map(remotePayments.map((r) => [r.id, r]));
          const merged = [
            ...remotePayments,
            ...prev.paymentRequests.filter((r) => !remoteMap.has(r.id)),
          ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          return { ...prev, paymentRequests: merged };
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
  }, [authReady, firebaseUser]);

  // 100% Real Registered Hosts Only (Firestore + all completed real Female accounts, deduplicated by uid)
  const hosts = useMemo<HostDirectoryItem[]>(() => {
    const map = new Map<string, HostDirectoryItem>();
    for (const h of state.registeredHosts) {
      map.set(h.uid, { ...h, ...(state.hostOverrides[h.uid] ?? {}) });
    }
    for (const acc of Object.values(state.accounts)) {
      if (acc.gender === 'Female' && acc.profileCompleted && !acc.isAdmin) {
        const existing = map.get(acc.uid);
        const merged: HostDirectoryItem = {
          uid: acc.uid,
          name: existing?.name || acc.name || 'Host',
          age: existing?.age ?? acc.age,
          gender: 'Female',
          specialId: existing?.specialId || acc.specialId || '',
          mobile: existing?.mobile || acc.mobile || acc.guestId || '',
          photoUrl: existing?.photoUrl || acc.photoUrl || '',
          city: existing?.city || acc.city || '',
          languages: existing?.languages || acc.languages || '',
          isOnline: existing?.isOnline ?? acc.isOnline,
          kycStatus: existing?.kycStatus ?? acc.kycStatus,
          isBanned: existing?.isBanned ?? acc.isBanned,
          earningsInr: existing?.earningsInr ?? acc.earningsInr,
          totalCalls: existing?.totalCalls ?? acc.totalCalls,
          rating: existing?.rating ?? 5.0,
        };
        map.set(acc.uid, { ...merged, ...(state.hostOverrides[acc.uid] ?? {}) });
      }
    }
    return Array.from(map.values());
  }, [state.registeredHosts, state.accounts, state.hostOverrides]);

  const resolvedFriendRequests = useMemo<FriendRequestRecord[]>(() => {
    if (!currentUser) return [];
    return state.friendRequests.filter(
      (req) => req.fromUid === currentUser.uid || req.toUid === currentUser.uid
    );
  }, [state.friendRequests, currentUser]);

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
  // Authentication Methods
  // =========================================================
  const registerWithMobile = useCallback(
    (rawMobile: string, password: string, countryCode: CountryCode) => {
      const mobile = normalizeMobile(rawMobile);
      if (mobile.length < 8) {
        return { ok: false, error: 'Enter a valid mobile number (8–10 digits).' };
      }
      if (password.trim().length < 4) {
        return { ok: false, error: 'Password must be at least 4 characters.' };
      }

      const existing = Object.values(state.accounts).find((acc) => acc.mobile === mobile);
      if (existing) {
        return { ok: false, error: 'Mobile number already registered. Switch to Login.' };
      }

      const uid = `usr_${mobile}_${Date.now().toString(36)}`;
      const isAdmin = mobile === SUPER_ADMIN_MOBILE;
      const now = new Date().toISOString();
      const newAccount: UserAccount = {
        uid,
        mobile,
        passwordHash: simpleHash(password),
        isGuest: false,
        isAdmin,
        name: isAdmin ? 'Super Admin' : '',
        age: isAdmin ? 28 : 24,
        gender: 'Male',
        role: isAdmin ? 'admin' : 'user',
        specialId: '',
        photoUrl: '',
        city: '',
        languages: 'Hindi, English',
        countryCode,
        country: countryCode,
        diamondBalance: 5,
        freeMinutesUsed: false,
        earningsInr: 0,
        upiId: '',
        isOnline: true,
        kycStatus: isAdmin ? 'verified' : 'pending',
        isBanned: false,
        totalCalls: 0,
        profileCompleted: isAdmin,
        createdAt: now,
        updatedAt: now,
      };

      setState((prev) => ({
        ...prev,
        accounts: { ...prev.accounts, [uid]: newAccount },
        currentUid: uid,
      }));
      showToast(
        isAdmin
          ? 'Signed in to Admin Console.'
          : 'Account created! 5 Free Diamonds (5 mins trial) added.'
      );
      return { ok: true };
    },
    [state.accounts, showToast]
  );

  const loginWithMobile = useCallback(
    (rawMobile: string, password: string) => {
      const mobile = normalizeMobile(rawMobile);
      if (mobile.length < 8) {
        return { ok: false, error: 'Enter a valid mobile number.' };
      }
      const existing = Object.values(state.accounts).find((acc) => acc.mobile === mobile);
      if (!existing) {
        if (mobile === SUPER_ADMIN_MOBILE && password.trim().length >= 4) {
          return registerWithMobile(mobile, password, 'IN');
        }
        return { ok: false, error: 'No account found for this number. Please register first.' };
      }
      if (existing.passwordHash && existing.passwordHash !== simpleHash(password)) {
        return { ok: false, error: 'Incorrect password. Please try again.' };
      }
      setState((prev) => ({ ...prev, currentUid: existing.uid }));
      showToast(`Welcome back, ${existing.name || 'User'}`);
      return { ok: true };
    },
    [state.accounts, registerWithMobile, showToast]
  );

  const loginAsGuest = useCallback(
    (countryCode: CountryCode) => {
      const guestNum = Math.floor(1000 + Math.random() * 9000);
      const guestId = `GUEST-${guestNum}`;
      const uid = `guest_${guestNum}_${Date.now().toString(36)}`;
      const now = new Date().toISOString();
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
        city: '',
        languages: 'Hindi, English',
        countryCode,
        country: countryCode,
        diamondBalance: 5,
        freeMinutesUsed: false,
        earningsInr: 0,
        upiId: '',
        isOnline: true,
        kycStatus: 'pending',
        isBanned: false,
        totalCalls: 0,
        profileCompleted: false,
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        accounts: { ...prev.accounts, [uid]: guestAccount },
        currentUid: uid,
      }));
      showToast(`Entered as ${guestId}. 5 Free Diamonds (5 mins trial) added.`);
    },
    [showToast]
  );

  const loginWithGoogle = useCallback(async (preferredCountry: CountryCode = 'IN') => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const fbUser = result.user;
      const uid = fbUser.uid;
      const now = new Date().toISOString();

      let existingPublic: Record<string, unknown> | null = null;
      let existingPrivate: Record<string, unknown> | null = null;
      try {
        const [pubSnap, privSnap] = await Promise.all([
          getDoc(doc(db, 'publicProfiles', uid)),
          getDoc(doc(db, 'userPrivate', uid)),
        ]);
        if (pubSnap.exists()) existingPublic = pubSnap.data();
        if (privSnap.exists()) existingPrivate = privSnap.data();
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `publicProfiles/${uid}`);
      }

      const storedMobile = normalizeMobile(String(existingPrivate?.mobile ?? ''));
      const hasAdminMobile = storedMobile === SUPER_ADMIN_MOBILE;
      const lockedCountry = (
        existingPrivate?.country ?? existingPrivate?.countryCode ?? preferredCountry
      ) as CountryCode;
      const isNewPrivate = !existingPrivate;

      const mergedAccount: UserAccount = {
        uid,
        mobile: storedMobile,
        isGuest: false,
        isAdmin: hasAdminMobile,
        name: String(existingPublic?.name ?? fbUser.displayName ?? ''),
        age: Number(existingPublic?.age ?? 24),
        gender: (existingPublic?.gender as Gender) ?? 'Male',
        role: hasAdminMobile
          ? 'admin'
          : (existingPublic?.role as UserAccount['role']) ?? 'user',
        specialId: String(existingPublic?.specialId ?? ''),
        photoUrl: String(existingPublic?.photoUrl ?? fbUser.photoURL ?? ''),
        city: String(existingPublic?.city ?? ''),
        languages: String(existingPublic?.languages ?? 'Hindi, English'),
        countryCode: lockedCountry,
        country: lockedCountry,
        diamondBalance: isNewPrivate ? 5 : Number(existingPrivate?.diamondBalance ?? 0),
        freeMinutesUsed: isNewPrivate
          ? false
          : Boolean(existingPrivate?.freeMinutesUsed ?? Number(existingPrivate?.diamondBalance ?? 0) <= 0),
        earningsInr: Number(existingPrivate?.earningsInr ?? 0),
        upiId: String(existingPrivate?.upiId ?? ''),
        isOnline: Boolean(existingPublic?.isOnline ?? true),
        kycStatus: (existingPublic?.kycStatus as KycStatus) ?? 'pending',
        isBanned: Boolean(existingPublic?.isBanned ?? false),
        totalCalls: Number(existingPublic?.totalCalls ?? 0),
        profileCompleted: Boolean(existingPublic?.name),
        createdAt: now,
        updatedAt: now,
      };

      setState((prev) => {
        let nextRegisteredHosts = prev.registeredHosts;
        if (mergedAccount.gender === 'Female' && mergedAccount.profileCompleted) {
          const hostEntry: HostDirectoryItem = {
            uid: mergedAccount.uid,
            name: mergedAccount.name || 'Host',
            age: mergedAccount.age,
            gender: 'Female',
            specialId: mergedAccount.specialId,
            mobile: mergedAccount.mobile || mergedAccount.guestId || '',
            photoUrl: mergedAccount.photoUrl,
            city: mergedAccount.city,
            languages: mergedAccount.languages,
            isOnline: mergedAccount.isOnline,
            kycStatus: mergedAccount.kycStatus,
            isBanned: mergedAccount.isBanned,
            earningsInr: mergedAccount.earningsInr,
            totalCalls: mergedAccount.totalCalls,
            rating: 5.0,
          };
          nextRegisteredHosts = [
            hostEntry,
            ...prev.registeredHosts.filter((h) => h.uid !== mergedAccount.uid),
          ];
        }
        return {
          ...prev,
          accounts: { ...prev.accounts, [uid]: mergedAccount },
          registeredHosts: nextRegisteredHosts,
          currentUid: uid,
        };
      });
      showToast(
        isNewPrivate
          ? 'Connected! 5 Free Diamonds (5 mins trial) added.'
          : 'Connected with Firebase Cloud Sync.'
      );
      return { ok: true };
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Google Sign-In cancelled.';
      return { ok: false, error: msg };
    }
  }, [showToast]);

  const logout = useCallback(async () => {
    setActiveCall(null);
    if (auth.currentUser) {
      try {
        await signOut(auth);
      } catch {
        // Ignore signOut error
      }
    }
    setState((prev) => ({ ...prev, currentUid: null }));
    showToast('Signed out.');
  }, [showToast]);

  // =========================================================
  // Mandatory Profile Setup + Auto Special Host ID for Female
  // =========================================================
  const completeProfileSetup = useCallback(
    async (input: { name: string; age: number; gender: Gender; city?: string; languages?: string }) => {
      if (!currentUser) return;
      const cleanName = input.name.trim().slice(0, 60);
      const cleanAge = Math.min(99, Math.max(18, Math.round(input.age)));
      const cleanCity = (input.city?.trim() || currentUser.city || 'India').slice(0, 60);
      const cleanLanguages = (input.languages?.trim() || 'Hindi, English').slice(0, 80);

      let assignedSpecialId = currentUser.specialId;
      let nextHostNum = state.nextHostNumber;

      if (input.gender === 'Female' && !assignedSpecialId) {
        assignedSpecialId = `TG-${nextHostNum}`;
        nextHostNum += 1;
      }

      const isAdmin = isSuperAdminAccount(currentUser);
      const nextRole = isAdmin ? 'admin' : input.gender === 'Female' ? 'host' : 'user';
      const now = new Date().toISOString();

      const updatedUser: UserAccount = {
        ...currentUser,
        name: cleanName,
        age: cleanAge,
        gender: input.gender,
        role: nextRole,
        specialId: input.gender === 'Female' ? assignedSpecialId : '',
        city: cleanCity,
        languages: cleanLanguages,
        profileCompleted: true,
        isOnline: true,
        updatedAt: now,
      };

      setState((prev) => {
        let nextRegisteredHosts = prev.registeredHosts;
        if (input.gender === 'Female') {
          const hostEntry: HostDirectoryItem = {
            uid: updatedUser.uid,
            name: updatedUser.name,
            age: updatedUser.age,
            gender: 'Female',
            specialId: updatedUser.specialId,
            mobile: updatedUser.mobile || updatedUser.guestId || 'Unlinked',
            photoUrl: updatedUser.photoUrl,
            city: updatedUser.city,
            languages: updatedUser.languages,
            isOnline: true,
            kycStatus: updatedUser.kycStatus,
            isBanned: false,
            earningsInr: updatedUser.earningsInr,
            totalCalls: updatedUser.totalCalls,
            rating: 5.0,
          };
          nextRegisteredHosts = [
            hostEntry,
            ...prev.registeredHosts.filter((h) => h.uid !== updatedUser.uid),
          ];
        }
        return {
          ...prev,
          nextHostNumber: nextHostNum,
          accounts: { ...prev.accounts, [updatedUser.uid]: updatedUser },
          registeredHosts: nextRegisteredHosts,
        };
      });

      // Persist to Firestore if authenticated via Firebase
      if (auth.currentUser && auth.currentUser.uid === updatedUser.uid && auth.currentUser.emailVerified) {
        try {
          const pubRef = doc(db, 'publicProfiles', updatedUser.uid);
          const privRef = doc(db, 'userPrivate', updatedUser.uid);
          const pubSnap = await getDoc(pubRef);

          if (pubSnap.exists()) {
            await updateDoc(pubRef, {
              name: updatedUser.name,
              age: updatedUser.age,
              gender: updatedUser.gender,
              role: updatedUser.gender === 'Female' ? 'host' : 'user',
              specialId: updatedUser.specialId,
              photoUrl: updatedUser.photoUrl.slice(0, 300),
              city: updatedUser.city,
              languages: updatedUser.languages,
              isOnline: updatedUser.isOnline,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(pubRef, {
              uid: updatedUser.uid,
              name: updatedUser.name,
              age: updatedUser.age,
              gender: updatedUser.gender,
              role: updatedUser.gender === 'Female' ? 'host' : 'user',
              specialId: updatedUser.specialId,
              photoUrl: updatedUser.photoUrl.slice(0, 300),
              city: updatedUser.city,
              languages: updatedUser.languages,
              isOnline: updatedUser.isOnline,
              kycStatus: 'pending',
              isBanned: false,
              totalCalls: 0,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          const privSnap = await getDoc(privRef);
          if (privSnap.exists()) {
            await updateDoc(privRef, {
              mobile: updatedUser.mobile,
              diamondBalance: updatedUser.diamondBalance,
              freeMinutesUsed: updatedUser.freeMinutesUsed,
              specialId: updatedUser.specialId,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(privRef, {
              uid: updatedUser.uid,
              mobile: updatedUser.mobile,
              countryCode: updatedUser.countryCode,
              country: updatedUser.countryCode,
              diamondBalance: updatedUser.diamondBalance,
              freeMinutesUsed: updatedUser.freeMinutesUsed,
              earningsInr: 0,
              upiId: updatedUser.upiId,
              guestId: updatedUser.guestId ?? '',
              specialId: updatedUser.specialId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `publicProfiles/${updatedUser.uid}`);
        }
      }

      if (input.gender === 'Female') {
        showToast(`Host profile ready! Special Host ID: ${assignedSpecialId}`);
      } else {
        showToast(`Profile saved, ${cleanName}.`);
      }
    },
    [currentUser, state.nextHostNumber, showToast]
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
    const updated = { ...currentUser, isOnline: nextOnline, updatedAt: new Date().toISOString() };
    setState((prev) => ({
      ...prev,
      accounts: { ...prev.accounts, [updated.uid]: updated },
      hostOverrides: {
        ...prev.hostOverrides,
        [updated.uid]: { ...(prev.hostOverrides[updated.uid] ?? {}), isOnline: nextOnline },
      },
    }));
    if (auth.currentUser && auth.currentUser.uid === updated.uid && auth.currentUser.emailVerified) {
      try {
        await updateDoc(doc(db, 'publicProfiles', updated.uid), {
          isOnline: nextOnline,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `publicProfiles/${updated.uid}`);
      }
    }
    showToast(nextOnline ? 'You are now Online.' : 'You are now Offline.');
  }, [currentUser, showToast]);

  const rechargeDiamonds = useCallback(
    async (packMultiplier: number, _countryCode: CountryCode) => {
      if (!currentUser) return;
      const lockedCountry = currentUser.countryCode;
      const diamondsToAdd = getCountryPackSize(lockedCountry, state.pricing) * packMultiplier;
      const localPrice = getCountryPackPrice(lockedCountry, state.pricing) * packMultiplier;
      const countryMeta = COUNTRIES[lockedCountry];
      const amountInr = Number((localPrice * countryMeta.inrExchangeRate).toFixed(2));
      const estimatedAdminShare = Number(
        Math.max(0, amountInr - diamondsToAdd * state.pricing.hostRateInrPerMin).toFixed(2)
      );

      const nextBalance = currentUser.diamondBalance + diamondsToAdd;
      const now = new Date().toISOString();
      const txId = `tx_${Date.now().toString(36)}_${Math.floor(Math.random() * 999)}`;

      const ledgerItem: LedgerRecord = {
        id: txId,
        userUid: currentUser.uid,
        userName: currentUser.name || currentUser.guestId || currentUser.mobile || 'TopG User',
        type: 'recharge',
        countryCode: lockedCountry,
        currency: countryMeta.currency,
        amountLocal: localPrice,
        amountInr,
        diamonds: diamondsToAdd,
        hostEarnedInr: 0,
        adminProfitInr: estimatedAdminShare,
        note: `${countryMeta.name} ${diamondsToAdd} Diamonds Pack`,
        createdAt: now,
      };

      setState((prev) => ({
        ...prev,
        accounts: {
          ...prev.accounts,
          [currentUser.uid]: {
            ...currentUser,
            diamondBalance: nextBalance,
            updatedAt: now,
          },
        },
        ledger: [ledgerItem, ...prev.ledger],
      }));

      if (auth.currentUser && auth.currentUser.uid === currentUser.uid && auth.currentUser.emailVerified) {
        try {
          await Promise.all([
            updateDoc(doc(db, 'userPrivate', currentUser.uid), {
              diamondBalance: nextBalance,
              updatedAt: serverTimestamp(),
            }),
            setDoc(doc(db, 'ledgerTransactions', txId), {
              userUid: currentUser.uid,
              userName: ledgerItem.userName.slice(0, 60),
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
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `ledgerTransactions/${txId}`);
        }
      }

      showToast(`Added ${diamondsToAdd} Diamonds. Balance: ${nextBalance}`);
    },
    [currentUser, state.pricing, showToast]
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

      const cleanUtr = input.utr.replace(/\D/g, '').trim();
      if (!/^\d{12}$/.test(cleanUtr)) {
        return { ok: false, error: 'Please enter a valid 12-digit numeric UPI UTR / Reference Number.' };
      }

      // 1. Instant local duplicate UTR guard
      const localDuplicate = state.paymentRequests.some((req) => req.utr === cleanUtr);
      if (localDuplicate) {
        return { ok: false, error: 'This UTR number has already been used.' };
      }

      const lockedCountry = currentUser.countryCode;
      const diamonds = getCountryPackSize(lockedCountry, state.pricing) * input.packMultiplier;
      const localPrice = getCountryPackPrice(lockedCountry, state.pricing) * input.packMultiplier;
      const countryMeta = COUNTRIES[lockedCountry];
      const amountInr = Number((localPrice * countryMeta.inrExchangeRate).toFixed(2));
      const cleanNote = (input.paymentTimeNote ?? '').trim().slice(0, 80);
      const userName = (currentUser.name || currentUser.guestId || currentUser.mobile || 'TopG User').slice(0, 60);
      const userMobile = (currentUser.mobile || currentUser.guestId || 'Unlinked').slice(0, 32);

      // 2. Live Firebase Firestore anti-fraud duplicate UTR check & atomic write
      if (auth.currentUser && auth.currentUser.uid === currentUser.uid && auth.currentUser.emailVerified) {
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

      setState((prev) => ({
        ...prev,
        paymentRequests: [
          record,
          ...prev.paymentRequests.filter((r) => r.id !== cleanUtr),
        ],
      }));

      showToast(`UTR ${cleanUtr} submitted for verification.`);
      return { ok: true, record };
    },
    [currentUser, state.paymentRequests, state.pricing, showToast]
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
      if (!currentUser) return;
      if (host.uid === currentUser.uid) return;
      const currentStatus = getFriendStatusWith(host.uid);
      if (currentStatus === 'accepted') {
        showToast(`You and ${host.name} are already friends.`);
        return;
      }
      if (currentStatus === 'pending_sent') {
        showToast(`Friend request already sent to ${host.name}.`);
        return;
      }

      const now = new Date().toISOString();
      const reqId = `fr_${Date.now().toString(36)}_${Math.floor(Math.random() * 9999)}`;
      const newReq: FriendRequestRecord = {
        id: reqId,
        fromUid: currentUser.uid,
        fromName: currentUser.name || currentUser.guestId || 'Member',
        fromAge: currentUser.age,
        fromGender: currentUser.gender,
        fromSpecialId: currentUser.specialId,
        fromPhotoUrl: currentUser.photoUrl,
        toUid: host.uid,
        toName: host.name,
        toAge: host.age,
        toGender: 'Female',
        toSpecialId: host.specialId,
        toPhotoUrl: host.photoUrl,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      };

      setState((prev) => ({
        ...prev,
        friendRequests: [newReq, ...prev.friendRequests],
      }));

      if (auth.currentUser && auth.currentUser.uid === currentUser.uid && auth.currentUser.emailVerified) {
        try {
          await setDoc(doc(db, 'friendRequests', reqId), {
            fromUid: newReq.fromUid,
            fromName: newReq.fromName.slice(0, 60),
            fromAge: newReq.fromAge,
            fromGender: newReq.fromGender,
            fromSpecialId: newReq.fromSpecialId,
            toUid: newReq.toUid,
            toName: newReq.toName.slice(0, 60),
            toSpecialId: newReq.toSpecialId,
            status: 'pending',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, `friendRequests/${reqId}`);
        }
      }

      showToast(`Friend request sent to ${host.name}.`);
    },
    [currentUser, getFriendStatusWith, showToast]
  );

  const respondFriendRequest = useCallback(
    async (requestId: string, decision: 'accepted' | 'rejected') => {
      if (!currentUser) return;
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        friendRequests: prev.friendRequests.map((r) =>
          r.id === requestId ? { ...r, status: decision, updatedAt: now } : r
        ),
      }));

      if (auth.currentUser && auth.currentUser.emailVerified) {
        try {
          await updateDoc(doc(db, 'friendRequests', requestId), {
            status: decision,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `friendRequests/${requestId}`);
        }
      }

      showToast(
        decision === 'accepted' ? 'Friend request accepted.' : 'Friend request declined.'
      );
    },
    [currentUser, showToast]
  );

  // =========================================================
  // Host Notification / Call Alert System (Firestore + Push)
  // =========================================================
  const sendCallAlert = useCallback(
    async (
      host: HostDirectoryItem,
      alertType: 'notification' | 'call'
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!currentUser) {
        return { ok: false, error: 'Please sign in first.' };
      }
      if (host.uid === currentUser.uid) {
        return { ok: false, error: 'Cannot send an alert to yourself.' };
      }
      if (host.isBanned) {
        return { ok: false, error: 'This Host is currently unavailable.' };
      }

      const callerName = (currentUser.name || currentUser.guestId || 'TopG Member').slice(0, 60);
      const alertId = `alert_${Date.now().toString(36)}_${Math.floor(Math.random() * 9999)}`;
      const message = (
        alertType === 'call'
          ? `${callerName} is requesting a live call with you on TopG.`
          : `${callerName} sent you a notification to come online on TopG.`
      ).slice(0, 160);
      const nowIso = new Date().toISOString();

      const record: CallAlertRecord = {
        id: alertId,
        callerUid: currentUser.uid,
        callerName,
        callerGender: currentUser.gender,
        hostUid: host.uid,
        hostName: host.name.slice(0, 60),
        hostSpecialId: host.specialId || '',
        alertType,
        message,
        seen: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      setCallAlerts((prev) => [record, ...prev]);

      if (auth.currentUser && auth.currentUser.uid === currentUser.uid && auth.currentUser.emailVerified) {
        try {
          await setDoc(doc(db, 'callAlerts', alertId), {
            callerUid: record.callerUid,
            callerName: record.callerName,
            callerGender: record.callerGender,
            hostUid: record.hostUid,
            hostName: record.hostName,
            hostSpecialId: record.hostSpecialId,
            alertType: record.alertType,
            message: record.message,
            seen: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, `callAlerts/${alertId}`);
          return { ok: false, error: 'Could not deliver alert right now. Please try again.' };
        }
      }

      showToast(
        alertType === 'call'
          ? `Call alert sent to ${host.name}.`
          : `Notification sent to ${host.name}.`
      );
      return { ok: true };
    },
    [currentUser, showToast]
  );

  const dismissIncomingAlert = useCallback(async (alertId: string) => {
    setCallAlerts((prev) => prev.map((a) => (a.id === alertId ? { ...a, seen: true } : a)));
    setIncomingCallAlert((curr) => (curr?.id === alertId ? null : curr));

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
      const roomId = `topg_${(host.specialId || 'HOST').replace(/[^a-zA-Z0-9]/g, '')}_${Math.floor(100000 + Math.random() * 900000)}`;
      const effectiveCallType: CallType = state.pricing.videoCallingEnabled ? callType : 'voice';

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
    [currentUser, state.pricing.videoCallingEnabled]
  );

  const recordCallMinuteTick = useCallback((): { endedDueToZeroBalance: boolean; remainingDiamonds: number } => {
    if (!currentUser || !activeCall) {
      return { endedDueToZeroBalance: true, remainingDiamonds: 0 };
    }
    if (currentUser.gender === 'Female') {
      // Female Hosts receive and return calls 100% free — never deduct Diamonds
      return {
        endedDueToZeroBalance: false,
        remainingDiamonds: latestBalanceRef.current,
      };
    }
    const econ = calculateMinuteEconomics(currentUser.countryCode, state.pricing);
    const nextDiamonds = Math.max(0, latestBalanceRef.current - 1);
    const nextFreeMinutesUsed = latestFreeUsedRef.current || nextDiamonds <= 0;
    latestBalanceRef.current = nextDiamonds;
    latestFreeUsedRef.current = nextFreeMinutesUsed;
    const now = new Date().toISOString();

    setState((prev) => {
      const acc = prev.accounts[currentUser.uid];
      if (!acc) return prev;
      const updatedAcc: UserAccount = {
        ...acc,
        diamondBalance: nextDiamonds,
        freeMinutesUsed: nextFreeMinutesUsed,
        updatedAt: now,
      };
      const hostCurrentOverride = prev.hostOverrides[activeCall.host.uid] ?? {};
      const existingHost = prev.registeredHosts.find((h) => h.uid === activeCall.host.uid);
      const prevHostEarnings = hostCurrentOverride.earningsInr ?? existingHost?.earningsInr ?? 0;

      const hostAcc = prev.accounts[activeCall.host.uid];
      const nextAccounts: Record<string, UserAccount> = {
        ...prev.accounts,
        [currentUser.uid]: updatedAcc,
      };
      if (hostAcc) {
        nextAccounts[activeCall.host.uid] = {
          ...hostAcc,
          earningsInr: Number((hostAcc.earningsInr + econ.hostEarnedInr).toFixed(2)),
          updatedAt: now,
        };
      }

      return {
        ...prev,
        accounts: nextAccounts,
        hostOverrides: {
          ...prev.hostOverrides,
          [activeCall.host.uid]: {
            ...hostCurrentOverride,
            earningsInr: Number((prevHostEarnings + econ.hostEarnedInr).toFixed(2)),
          },
        },
      };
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
  }, [currentUser, activeCall, state.pricing]);

  const endActiveCall = useCallback(
    async (durationSeconds: number) => {
      if (!currentUser || !activeCall) {
        setActiveCall(null);
        return;
      }

      const now = new Date().toISOString();
      const countryMeta = COUNTRIES[currentUser.countryCode];
      const econ = calculateMinuteEconomics(currentUser.countryCode, state.pricing);

      const finalCall: CallRecord = {
        id: activeCall.callId,
        roomId: activeCall.roomId,
        callerUid: currentUser.uid,
        callerName: currentUser.name || currentUser.guestId || 'User',
        callerAge: currentUser.age,
        callerGender: currentUser.gender,
        hostUid: activeCall.host.uid,
        hostName: activeCall.host.name,
        hostSpecialId: activeCall.host.specialId,
        hostPhotoUrl: activeCall.host.photoUrl,
        callType: activeCall.callType,
        countryCode: currentUser.countryCode,
        durationSeconds,
        diamondsDeducted: activeCall.diamondsUsed,
        hostEarnedInr: activeCall.hostEarnedInr,
        adminProfitInr: activeCall.adminProfitInr,
        status: 'ended',
        createdAt: new Date(activeCall.startedAt).toISOString(),
        updatedAt: now,
      };

      const billingTx: LedgerRecord | null =
        activeCall.diamondsUsed > 0
          ? {
              id: `tx_call_${Date.now().toString(36)}`,
              userUid: currentUser.uid,
              userName: finalCall.callerName,
              type: 'call_billing',
              countryCode: currentUser.countryCode,
              currency: countryMeta.currency,
              amountLocal: Number((activeCall.diamondsUsed * econ.perDiamondLocal).toFixed(2)),
              amountInr: Number((activeCall.diamondsUsed * econ.perDiamondInr).toFixed(2)),
              diamonds: activeCall.diamondsUsed,
              hostEarnedInr: activeCall.hostEarnedInr,
              adminProfitInr: activeCall.adminProfitInr,
              note: `${activeCall.diamondsUsed} min ${activeCall.callType === 'video' ? 'Video' : 'Voice'} call with ${activeCall.host.name} (${activeCall.host.specialId})`,
              createdAt: now,
            }
          : null;

      setState((prev) => {
        const hostOv = prev.hostOverrides[activeCall.host.uid] ?? {};
        const prevCalls = hostOv.totalCalls ?? activeCall.host.totalCalls;
        const acc = prev.accounts[currentUser.uid];
        return {
          ...prev,
          accounts: acc
            ? {
                ...prev.accounts,
                [currentUser.uid]: {
                  ...acc,
                  totalCalls: acc.totalCalls + 1,
                  updatedAt: now,
                },
              }
            : prev.accounts,
          hostOverrides: {
            ...prev.hostOverrides,
            [activeCall.host.uid]: {
              ...hostOv,
              totalCalls: prevCalls + 1,
            },
          },
          callHistory: [finalCall, ...prev.callHistory],
          ledger: billingTx ? [billingTx, ...prev.ledger] : prev.ledger,
        };
      });

      const endedCallCopy = activeCall;
      setActiveCall(null);

      if (auth.currentUser && auth.currentUser.uid === currentUser.uid && auth.currentUser.emailVerified) {
        try {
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
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `callSessions/${endedCallCopy.callId}`);
        }
      }
    },
    [currentUser, activeCall, state.pricing]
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
      const cleanDetails = payoutDetails.trim().slice(0, 160);
      if (payoutMethod === 'upi') {
        if (!cleanDetails.includes('@') || cleanDetails.length < 5) {
          return { ok: false, error: 'Enter a valid UPI ID (e.g., name@upi or name@okaxis).' };
        }
      } else if (cleanDetails.length < 8) {
        return { ok: false, error: 'Enter valid Bank Account Number & IFSC details.' };
      }

      const pendingTotal = state.payouts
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

      const now = new Date().toISOString();
      const payoutId = `hp_${Date.now().toString(36)}_${Math.floor(Math.random() * 999)}`;
      const mobile = (currentUser.mobile || currentUser.guestId || 'Unlinked').slice(0, 32);
      const record: PayoutRecord = {
        id: payoutId,
        hostUid: currentUser.uid,
        hostName: (currentUser.name || 'Host').slice(0, 60),
        hostSpecialId: currentUser.specialId || '',
        mobile,
        payoutMethod,
        upiId: cleanDetails,
        amountInr,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      };

      // Do NOT deduct balance yet — balance is deducted when Super-Admin clicks "Mark as Paid (Deduct Balance)"
      setState((prev) => ({
        ...prev,
        accounts: {
          ...prev.accounts,
          [currentUser.uid]: {
            ...currentUser,
            upiId: payoutMethod === 'upi' ? cleanDetails : currentUser.upiId,
            updatedAt: now,
          },
        },
        payouts: [record, ...prev.payouts],
      }));

      if (auth.currentUser && auth.currentUser.uid === currentUser.uid && auth.currentUser.emailVerified) {
        try {
          await setDoc(doc(db, 'host_payouts', payoutId), {
            hostUid: record.hostUid,
            hostName: record.hostName,
            hostSpecialId: record.hostSpecialId,
            mobile: record.mobile,
            payoutMethod,
            upiId: cleanDetails,
            amountInr,
            status: 'pending',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, `host_payouts/${payoutId}`);
        }
      }

      showToast(`Payout request of ₹${amountInr} submitted.`);
      return { ok: true };
    },
    [currentUser, state.payouts, showToast]
  );

  // =========================================================
  // Super-Admin Controllers (Strictly authorized admin only)
  // =========================================================
  const adminUpdatePricing = useCallback(
    async (nextPricing: Omit<PricingConfig, 'updatedAt'>) => {
      if (!isSuperAdminAccount(currentUser)) return;
      const normalizedCanadaPrice = Number(nextPricing.canadaPriceCad ?? state.pricing.canadaPriceCad ?? 1.49);
      const normalizedCanadaPack = Math.max(
        1,
        Math.round(Number(nextPricing.canadaPackSize ?? state.pricing.canadaPackSize ?? 10))
      );
      const normalizedPhPrice = Number(
        nextPricing.philippinesPricePhp ?? state.pricing.philippinesPricePhp ?? 55
      );
      const normalizedPhPack = Math.max(
        1,
        Math.round(Number(nextPricing.philippinesPackSize ?? state.pricing.philippinesPackSize ?? 10))
      );
      const normalizedUsPrice = Number(
        nextPricing.americaPriceUsd ?? state.pricing.americaPriceUsd ?? 0.99
      );
      const normalizedUsPack = Math.max(
        1,
        Math.round(Number(nextPricing.americaPackSize ?? state.pricing.americaPackSize ?? 10))
      );
      const normalizedEgPrice = Number(
        nextPricing.egyptPriceEgp ?? state.pricing.egyptPriceEgp ?? 49
      );
      const normalizedEgPack = Math.max(
        1,
        Math.round(Number(nextPricing.egyptPackSize ?? state.pricing.egyptPackSize ?? 10))
      );
      const normalizedDePrice = Number(
        nextPricing.germanyPriceEur ?? state.pricing.germanyPriceEur ?? 0.99
      );
      const normalizedDePack = Math.max(
        1,
        Math.round(Number(nextPricing.germanyPackSize ?? state.pricing.germanyPackSize ?? 10))
      );
      const normalizedGbPrice = Number(
        nextPricing.ukPriceGbp ?? state.pricing.ukPriceGbp ?? 0.79
      );
      const normalizedGbPack = Math.max(
        1,
        Math.round(Number(nextPricing.ukPackSize ?? state.pricing.ukPackSize ?? 10))
      );
      const normalizedFrPrice = Number(
        nextPricing.francePriceEur ?? state.pricing.francePriceEur ?? 0.99
      );
      const normalizedFrPack = Math.max(
        1,
        Math.round(Number(nextPricing.francePackSize ?? state.pricing.francePackSize ?? 10))
      );
      const normalizedBrPrice = Number(
        nextPricing.brazilPriceBrl ?? state.pricing.brazilPriceBrl ?? 4.99
      );
      const normalizedBrPack = Math.max(
        1,
        Math.round(Number(nextPricing.brazilPackSize ?? state.pricing.brazilPackSize ?? 10))
      );
      const normalizedNgPrice = Number(
        nextPricing.nigeriaPriceNgn ?? state.pricing.nigeriaPriceNgn ?? 1490
      );
      const normalizedNgPack = Math.max(
        1,
        Math.round(Number(nextPricing.nigeriaPackSize ?? state.pricing.nigeriaPackSize ?? 10))
      );
      const normalizedTzPrice = Number(
        nextPricing.tanzaniaPriceTzs ?? state.pricing.tanzaniaPriceTzs ?? 2490
      );
      const normalizedTzPack = Math.max(
        1,
        Math.round(Number(nextPricing.tanzaniaPackSize ?? state.pricing.tanzaniaPackSize ?? 10))
      );
      const payload = {
        ...nextPricing,
        canadaPriceCad: normalizedCanadaPrice,
        canadaPackSize: normalizedCanadaPack,
        philippinesPricePhp: normalizedPhPrice,
        philippinesPackSize: normalizedPhPack,
        americaPriceUsd: normalizedUsPrice,
        americaPackSize: normalizedUsPack,
        egyptPriceEgp: normalizedEgPrice,
        egyptPackSize: normalizedEgPack,
        germanyPriceEur: normalizedDePrice,
        germanyPackSize: normalizedDePack,
        ukPriceGbp: normalizedGbPrice,
        ukPackSize: normalizedGbPack,
        francePriceEur: normalizedFrPrice,
        francePackSize: normalizedFrPack,
        brazilPriceBrl: normalizedBrPrice,
        brazilPackSize: normalizedBrPack,
        nigeriaPriceNgn: normalizedNgPrice,
        nigeriaPackSize: normalizedNgPack,
        tanzaniaPriceTzs: normalizedTzPrice,
        tanzaniaPackSize: normalizedTzPack,
        videoCallingEnabled: Boolean(
          nextPricing.videoCallingEnabled ?? state.pricing.videoCallingEnabled ?? false
        ),
      };
      const updated: PricingConfig = {
        ...payload,
        updatedAt: new Date().toISOString(),
      };
      setState((prev) => ({ ...prev, pricing: updated }));

      if (auth.currentUser && auth.currentUser.emailVerified && auth.currentUser.email === 'a24976150@gmail.com') {
        try {
          await Promise.all([
            setDoc(doc(db, 'appConfig', 'pricing'), {
              ...payload,
              updatedAt: serverTimestamp(),
            }),
            setDoc(doc(db, 'country_pricing', 'CA'), {
              countryCode: 'CA',
              currency: 'CAD',
              packSize: normalizedCanadaPack,
              price: normalizedCanadaPrice,
              updatedAt: serverTimestamp(),
            }),
            setDoc(doc(db, 'country_pricing', 'PH'), {
              countryCode: 'PH',
              currency: 'PHP',
              packSize: normalizedPhPack,
              price: normalizedPhPrice,
              updatedAt: serverTimestamp(),
            }),
            setDoc(doc(db, 'country_pricing', 'US'), {
              countryCode: 'US',
              currency: 'USD',
              packSize: normalizedUsPack,
              price: normalizedUsPrice,
              updatedAt: serverTimestamp(),
            }),
            setDoc(doc(db, 'country_pricing', 'EG'), {
              countryCode: 'EG',
              currency: 'EGP',
              packSize: normalizedEgPack,
              price: normalizedEgPrice,
              updatedAt: serverTimestamp(),
            }),
            setDoc(doc(db, 'country_pricing', 'DE'), {
              countryCode: 'DE',
              currency: 'EUR',
              packSize: normalizedDePack,
              price: normalizedDePrice,
              updatedAt: serverTimestamp(),
            }),
            setDoc(doc(db, 'country_pricing', 'GB'), {
              countryCode: 'GB',
              currency: 'GBP',
              packSize: normalizedGbPack,
              price: normalizedGbPrice,
              updatedAt: serverTimestamp(),
            }),
            setDoc(doc(db, 'country_pricing', 'FR'), {
              countryCode: 'FR',
              currency: 'EUR',
              packSize: normalizedFrPack,
              price: normalizedFrPrice,
              updatedAt: serverTimestamp(),
            }),
            setDoc(doc(db, 'country_pricing', 'BR'), {
              countryCode: 'BR',
              currency: 'BRL',
              packSize: normalizedBrPack,
              price: normalizedBrPrice,
              updatedAt: serverTimestamp(),
            }),
            setDoc(doc(db, 'country_pricing', 'NG'), {
              countryCode: 'NG',
              currency: 'NGN',
              packSize: normalizedNgPack,
              price: normalizedNgPrice,
              updatedAt: serverTimestamp(),
            }),
            setDoc(doc(db, 'country_pricing', 'TZ'), {
              countryCode: 'TZ',
              currency: 'TZS',
              packSize: normalizedTzPack,
              price: normalizedTzPrice,
              updatedAt: serverTimestamp(),
            }),
          ]);
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, 'appConfig/pricing');
        }
      }

      showToast('Live Diamond pack & multi-country prices updated.');
    },
    [
      currentUser,
      state.pricing.canadaPriceCad,
      state.pricing.canadaPackSize,
      state.pricing.philippinesPricePhp,
      state.pricing.philippinesPackSize,
      state.pricing.americaPriceUsd,
      state.pricing.americaPackSize,
      state.pricing.egyptPriceEgp,
      state.pricing.egyptPackSize,
      state.pricing.germanyPriceEur,
      state.pricing.germanyPackSize,
      state.pricing.ukPriceGbp,
      state.pricing.ukPackSize,
      state.pricing.francePriceEur,
      state.pricing.francePackSize,
      state.pricing.brazilPriceBrl,
      state.pricing.brazilPackSize,
      state.pricing.nigeriaPriceNgn,
      state.pricing.nigeriaPackSize,
      state.pricing.tanzaniaPriceTzs,
      state.pricing.tanzaniaPackSize,
      state.pricing.videoCallingEnabled,
      showToast,
    ]
  );

  const adminSetVideoCalling = useCallback(
    async (enabled: boolean) => {
      if (!isSuperAdminAccount(currentUser)) return;
      const nowIso = new Date().toISOString();
      const payload = {
        diamondPackSize: Math.max(1, Number(state.pricing.diamondPackSize) || 10),
        indiaPriceInr: Math.max(1, Number(state.pricing.indiaPriceInr) || 35),
        saudiPriceSar: Math.max(1, Number(state.pricing.saudiPriceSar) || 3),
        uaePriceAed: Math.max(1, Number(state.pricing.uaePriceAed) || 3),
        qatarPriceQar: Math.max(1, Number(state.pricing.qatarPriceQar) || 3),
        canadaPriceCad: Number(state.pricing.canadaPriceCad ?? 1.49),
        canadaPackSize: Math.max(1, Math.round(Number(state.pricing.canadaPackSize ?? 10))),
        philippinesPricePhp: Number(state.pricing.philippinesPricePhp ?? 55),
        philippinesPackSize: Math.max(1, Math.round(Number(state.pricing.philippinesPackSize ?? 10))),
        americaPriceUsd: Number(state.pricing.americaPriceUsd ?? 0.99),
        americaPackSize: Math.max(1, Math.round(Number(state.pricing.americaPackSize ?? 10))),
        egyptPriceEgp: Number(state.pricing.egyptPriceEgp ?? 49),
        egyptPackSize: Math.max(1, Math.round(Number(state.pricing.egyptPackSize ?? 10))),
        germanyPriceEur: Number(state.pricing.germanyPriceEur ?? 0.99),
        germanyPackSize: Math.max(1, Math.round(Number(state.pricing.germanyPackSize ?? 10))),
        ukPriceGbp: Number(state.pricing.ukPriceGbp ?? 0.79),
        ukPackSize: Math.max(1, Math.round(Number(state.pricing.ukPackSize ?? 10))),
        francePriceEur: Number(state.pricing.francePriceEur ?? 0.99),
        francePackSize: Math.max(1, Math.round(Number(state.pricing.francePackSize ?? 10))),
        brazilPriceBrl: Number(state.pricing.brazilPriceBrl ?? 4.99),
        brazilPackSize: Math.max(1, Math.round(Number(state.pricing.brazilPackSize ?? 10))),
        nigeriaPriceNgn: Number(state.pricing.nigeriaPriceNgn ?? 1490),
        nigeriaPackSize: Math.max(1, Math.round(Number(state.pricing.nigeriaPackSize ?? 10))),
        tanzaniaPriceTzs: Number(state.pricing.tanzaniaPriceTzs ?? 2490),
        tanzaniaPackSize: Math.max(1, Math.round(Number(state.pricing.tanzaniaPackSize ?? 10))),
        hostRateInrPerMin: Math.max(0.5, Number(state.pricing.hostRateInrPerMin) || 3),
        videoCallingEnabled: Boolean(enabled),
      };

      setState((prev) => ({
        ...prev,
        pricing: {
          ...prev.pricing,
          ...payload,
          updatedAt: nowIso,
        },
      }));

      if (auth.currentUser && auth.currentUser.emailVerified && auth.currentUser.email === 'a24976150@gmail.com') {
        try {
          await setDoc(doc(db, 'appConfig', 'pricing'), {
            ...payload,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, 'appConfig/pricing');
        }
      }

      showToast(
        enabled
          ? 'Video calling turned ON and is now visible in the app.'
          : 'Video calling turned OFF and is now hidden in the app.'
      );
    },
    [currentUser, state.pricing, showToast]
  );

  const adminSaveCountryPricing = useCallback(
    async (countryCode: CountryCode, input: { packSize: number; price: number }) => {
      if (!isSuperAdminAccount(currentUser)) return;
      const meta = COUNTRIES[countryCode];
      const cleanPack = Math.max(1, Math.min(10000, Math.round(Number(input.packSize) || 10)));
      const cleanPrice = Number(Math.max(0.01, Math.min(100000, Number(input.price) || 0.01)).toFixed(2));
      const nowIso = new Date().toISOString();

      setState((prev) => {
        const nextPricing: PricingConfig = {
          ...prev.pricing,
          updatedAt: nowIso,
        };
        if (countryCode === 'CA') {
          nextPricing.canadaPackSize = cleanPack;
          nextPricing.canadaPriceCad = cleanPrice;
        } else if (countryCode === 'PH') {
          nextPricing.philippinesPackSize = cleanPack;
          nextPricing.philippinesPricePhp = cleanPrice;
        } else if (countryCode === 'US') {
          nextPricing.americaPackSize = cleanPack;
          nextPricing.americaPriceUsd = cleanPrice;
        } else if (countryCode === 'EG') {
          nextPricing.egyptPackSize = cleanPack;
          nextPricing.egyptPriceEgp = cleanPrice;
        } else if (countryCode === 'DE') {
          nextPricing.germanyPackSize = cleanPack;
          nextPricing.germanyPriceEur = cleanPrice;
        } else if (countryCode === 'GB') {
          nextPricing.ukPackSize = cleanPack;
          nextPricing.ukPriceGbp = cleanPrice;
        } else if (countryCode === 'FR') {
          nextPricing.francePackSize = cleanPack;
          nextPricing.francePriceEur = cleanPrice;
        } else if (countryCode === 'BR') {
          nextPricing.brazilPackSize = cleanPack;
          nextPricing.brazilPriceBrl = cleanPrice;
        } else if (countryCode === 'NG') {
          nextPricing.nigeriaPackSize = cleanPack;
          nextPricing.nigeriaPriceNgn = cleanPrice;
        } else if (countryCode === 'TZ') {
          nextPricing.tanzaniaPackSize = cleanPack;
          nextPricing.tanzaniaPriceTzs = cleanPrice;
        } else if (countryCode === 'IN') {
          nextPricing.indiaPriceInr = cleanPrice;
          nextPricing.diamondPackSize = cleanPack;
        } else if (countryCode === 'SA') {
          nextPricing.saudiPriceSar = cleanPrice;
          nextPricing.diamondPackSize = cleanPack;
        } else if (countryCode === 'AE') {
          nextPricing.uaePriceAed = cleanPrice;
          nextPricing.diamondPackSize = cleanPack;
        } else if (countryCode === 'QA') {
          nextPricing.qatarPriceQar = cleanPrice;
          nextPricing.diamondPackSize = cleanPack;
        }
        return { ...prev, pricing: nextPricing };
      });

      if (auth.currentUser && auth.currentUser.emailVerified && auth.currentUser.email === 'a24976150@gmail.com') {
        try {
          await setDoc(doc(db, 'country_pricing', countryCode), {
            countryCode,
            currency: meta.currency,
            packSize: cleanPack,
            price: cleanPrice,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `country_pricing/${countryCode}`);
        }
      }

      showToast(
        `${meta.flag} ${meta.name} pricing saved: ${cleanPack} 💎 = ${formatLocalPrice(countryCode, cleanPrice)}`
      );
    },
    [currentUser, showToast]
  );

  const adminUpdateHostStatus = useCallback(
    async (hostUid: string, updates: { kycStatus?: KycStatus; isBanned?: boolean; isOnline?: boolean }) => {
      if (!isSuperAdminAccount(currentUser)) return;
      setState((prev) => {
        const nextOv = {
          ...(prev.hostOverrides[hostUid] ?? {}),
          ...updates,
        };
        const acc = prev.accounts[hostUid];
        return {
          ...prev,
          hostOverrides: {
            ...prev.hostOverrides,
            [hostUid]: nextOv,
          },
          accounts: acc
            ? {
                ...prev.accounts,
                [hostUid]: {
                  ...acc,
                  kycStatus: updates.kycStatus ?? acc.kycStatus,
                  isBanned: updates.isBanned ?? acc.isBanned,
                  isOnline: updates.isOnline ?? acc.isOnline,
                  updatedAt: new Date().toISOString(),
                },
              }
            : prev.accounts,
        };
      });

      if (auth.currentUser && auth.currentUser.emailVerified && auth.currentUser.email === 'a24976150@gmail.com') {
        try {
          const ref = doc(db, 'publicProfiles', hostUid);
          const snap = await getDoc(ref);
          if (snap.exists()) {
            await updateDoc(ref, {
              ...updates,
              updatedAt: serverTimestamp(),
            });
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `publicProfiles/${hostUid}`);
        }
      }

      showToast('Host status updated.');
    },
    [currentUser, showToast]
  );

  const adminResolvePayout = useCallback(
    async (payoutId: string, decision: 'paid' | 'approved' | 'rejected') => {
      if (!isSuperAdminAccount(currentUser)) return;
      const now = new Date().toISOString();
      const target = state.payouts.find((p) => p.id === payoutId);
      if (!target || target.status !== 'pending') return;

      const isPaid = decision === 'paid' || decision === 'approved';
      const nextStatus: PayoutRecord['status'] = isPaid ? 'paid' : 'rejected';
      const txId = `tx_pay_${Date.now().toString(36)}`;

      setState((prev) => {
        const nextPayouts = prev.payouts.map((p) =>
          p.id === payoutId
            ? {
                ...p,
                status: nextStatus,
                paidAt: isPaid ? now : p.paidAt,
                updatedAt: now,
              }
            : p
        );
        const nextLedger = isPaid
          ? [
              {
                id: txId,
                userUid: target.hostUid,
                userName: `${target.hostName} (${target.hostSpecialId})`,
                type: 'payout' as const,
                countryCode: 'IN' as const,
                currency: 'INR' as const,
                amountLocal: target.amountInr,
                amountInr: target.amountInr,
                diamonds: 0,
                hostEarnedInr: target.amountInr,
                adminProfitInr: 0,
                note: `Host Payout Marked Paid -> ${target.upiId}`,
                createdAt: now,
              },
              ...prev.ledger,
            ]
          : prev.ledger;

        const hostAcc = prev.accounts[target.hostUid];
        const prevHostOv = prev.hostOverrides[target.hostUid] ?? {};
        const prevHostEntry = prev.registeredHosts.find((h) => h.uid === target.hostUid);
        const prevEarnings =
          hostAcc?.earningsInr ?? prevHostOv.earningsInr ?? prevHostEntry?.earningsInr ?? 0;
        const deductedEarnings = isPaid
          ? Number(Math.max(0, prevEarnings - target.amountInr).toFixed(2))
          : prevEarnings;

        const nextAccounts =
          isPaid && hostAcc
            ? {
                ...prev.accounts,
                [target.hostUid]: {
                  ...hostAcc,
                  earningsInr: deductedEarnings,
                  updatedAt: now,
                },
              }
            : prev.accounts;

        return {
          ...prev,
          accounts: nextAccounts,
          hostOverrides: isPaid
            ? {
                ...prev.hostOverrides,
                [target.hostUid]: {
                  ...prevHostOv,
                  earningsInr: deductedEarnings,
                },
              }
            : prev.hostOverrides,
          payouts: nextPayouts,
          ledger: nextLedger,
        };
      });

      if (auth.currentUser && auth.currentUser.emailVerified && auth.currentUser.email === 'a24976150@gmail.com') {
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
            const hostPrivRef = doc(db, 'userPrivate', target.hostUid);
            const hostPrivSnap = await getDoc(hostPrivRef);
            if (hostPrivSnap.exists()) {
              const currBal = Number(hostPrivSnap.data().earningsInr ?? 0);
              const nextBal = Number(Math.max(0, currBal - target.amountInr).toFixed(2));
              await updateDoc(hostPrivRef, {
                earningsInr: nextBal,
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
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `host_payouts/${payoutId}`);
        }
      }

      showToast(
        isPaid
          ? `Marked Paid! ₹${target.amountInr} deducted from ${target.hostName}'s pending earnings.`
          : `Payout request rejected.`
      );
    },
    [currentUser, state.payouts, showToast]
  );

  const adminResolvePaymentRequest = useCallback(
    async (utrId: string, decision: 'verified' | 'rejected') => {
      if (!isSuperAdminAccount(currentUser)) return;
      const target = state.paymentRequests.find((r) => r.id === utrId);
      if (!target || target.status !== 'pending') return;

      const now = new Date().toISOString();
      const txId = `tx_utr_${target.utr}`;
      const estimatedAdminShare = Number(
        Math.max(0, target.amountInr - target.diamonds * state.pricing.hostRateInrPerMin).toFixed(2)
      );

      setState((prev) => {
        const nextPayments = prev.paymentRequests.map((r) =>
          r.id === utrId ? { ...r, status: decision, updatedAt: now } : r
        );

        const targetAcc = prev.accounts[target.userUid];
        const nextAccounts =
          decision === 'verified' && targetAcc
            ? {
                ...prev.accounts,
                [target.userUid]: {
                  ...targetAcc,
                  diamondBalance: targetAcc.diamondBalance + target.diamonds,
                  updatedAt: now,
                },
              }
            : prev.accounts;

        const nextLedger =
          decision === 'verified'
            ? [
                {
                  id: txId,
                  userUid: target.userUid,
                  userName: target.userName,
                  type: 'recharge' as const,
                  countryCode: target.countryCode,
                  currency: target.currency,
                  amountLocal: target.amountLocal,
                  amountInr: target.amountInr,
                  diamonds: target.diamonds,
                  hostEarnedInr: 0,
                  adminProfitInr: estimatedAdminShare,
                  note: `UPI Verified · UTR ${target.utr} · ${target.diamonds} Diamonds`,
                  createdAt: now,
                },
                ...prev.ledger.filter((l) => l.id !== txId),
              ]
            : prev.ledger;

        return {
          ...prev,
          accounts: nextAccounts,
          paymentRequests: nextPayments,
          ledger: nextLedger,
        };
      });

      if (auth.currentUser && auth.currentUser.emailVerified && auth.currentUser.email === 'a24976150@gmail.com') {
        try {
          await updateDoc(doc(db, 'payment_requests', utrId), {
            status: decision,
            updatedAt: serverTimestamp(),
          });

          if (decision === 'verified') {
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
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `payment_requests/${utrId}`);
        }
      }

      showToast(
        decision === 'verified'
          ? `Verified UTR ${target.utr} & credited ${target.diamonds} Diamonds to ${target.userName}.`
          : `Rejected payment UTR ${target.utr}.`
      );
    },
    [currentUser, state.paymentRequests, state.pricing.hostRateInrPerMin, showToast]
  );

  const value: TopGContextValue = {
    authReady,
    firebaseUser,
    cloudSynced,
    currentUser,
    hosts,
    friendRequests: resolvedFriendRequests,
    incomingPendingRequests,
    acceptedFriends,
    callHistory: state.callHistory,
    payouts: state.payouts,
    paymentRequests: state.paymentRequests,
    ledger: state.ledger,
    pricing: state.pricing,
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
  };

  return <TopGContext.Provider value={value}>{children}</TopGContext.Provider>;
};

export function useTopG(): TopGContextValue {
  const ctx = useContext(TopGContext);
  if (!ctx) throw new Error('useTopG must be used within TopGProvider');
  return ctx;
}
