export type CountryCode = 'IN' | 'SA' | 'AE' | 'QA' | 'CA' | 'PH';
export type Gender = 'Male' | 'Female';
export type UserRole = 'user' | 'host' | 'admin';
export type CallType = 'voice' | 'video';
export type KycStatus = 'pending' | 'verified' | 'rejected';
export type FriendStatus = 'pending' | 'accepted' | 'rejected';
export type PayoutStatus = 'pending' | 'paid' | 'approved' | 'rejected';
export type PaymentRequestStatus = 'pending' | 'verified' | 'rejected';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export interface UserAccount {
  uid: string;
  mobile: string;
  passwordHash?: string;
  guestId?: string;
  isGuest: boolean;
  isAdmin: boolean;
  name: string;
  age: number;
  gender: Gender;
  role: UserRole;
  specialId: string; // e.g., TG-1001 for Female hosts, '' otherwise
  photoUrl: string;
  city: string;
  languages: string;
  countryCode: CountryCode;
  country?: CountryCode;
  diamondBalance: number;
  freeMinutesUsed: boolean;
  earningsInr: number;
  upiId: string;
  isOnline: boolean;
  kycStatus: KycStatus;
  isBanned: boolean;
  totalCalls: number;
  profileCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HostDirectoryItem {
  uid: string;
  name: string;
  age: number;
  gender: 'Female';
  specialId: string;
  mobile: string; // Revealed strictly inside Super-Admin Search Engine
  photoUrl: string;
  city: string;
  languages: string;
  isOnline: boolean;
  kycStatus: KycStatus;
  isBanned: boolean;
  earningsInr: number;
  totalCalls: number;
  rating: number;
}

export interface FriendRequestRecord {
  id: string;
  fromUid: string;
  fromName: string;
  fromAge: number;
  fromGender: Gender;
  fromSpecialId: string;
  fromPhotoUrl: string;
  toUid: string;
  toName: string;
  toAge: number;
  toGender: Gender;
  toSpecialId: string;
  toPhotoUrl: string;
  status: FriendStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CallRecord {
  id: string;
  roomId: string;
  callerUid: string;
  callerName: string;
  callerAge: number;
  callerGender: Gender;
  hostUid: string;
  hostName: string;
  hostSpecialId: string;
  hostPhotoUrl: string;
  callType: CallType;
  countryCode: CountryCode;
  durationSeconds: number;
  diamondsDeducted: number;
  hostEarnedInr: number;
  adminProfitInr: number;
  status: 'active' | 'ended';
  createdAt: string;
  updatedAt: string;
}

export interface PayoutRecord {
  id: string;
  hostUid: string;
  hostName: string;
  hostSpecialId: string;
  mobile: string;
  payoutMethod?: 'upi' | 'bank';
  upiId: string; // UPI ID or Bank Account / IFSC details
  amountInr: number;
  status: PayoutStatus;
  paidAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentRequestRecord {
  id: string; // 12-digit UTR used as unique document ID
  utr: string;
  userUid: string;
  userName: string;
  userMobile: string;
  countryCode: CountryCode;
  currency: 'INR' | 'SAR' | 'AED' | 'QAR' | 'CAD' | 'PHP';
  amountLocal: number;
  amountInr: number;
  diamonds: number;
  paymentTimeNote: string;
  status: PaymentRequestStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PricingConfig {
  diamondPackSize: number; // Default 10
  indiaPriceInr: number;   // Default 35
  saudiPriceSar: number;   // Default 3
  uaePriceAed: number;     // Default 3
  qatarPriceQar: number;   // Default 3
  canadaPriceCad?: number; // Default 1.49
  canadaPackSize?: number; // Default 10
  philippinesPricePhp?: number; // Default 55
  philippinesPackSize?: number; // Default 10
  hostRateInrPerMin: number; // Default 3.00
  updatedAt: string;
}

export interface CountryPricingRecord {
  countryCode: CountryCode;
  currency: 'INR' | 'SAR' | 'AED' | 'QAR' | 'CAD' | 'PHP';
  packSize: number;
  price: number;
  updatedAt: string;
}

export interface LedgerRecord {
  id: string;
  userUid: string;
  userName: string;
  type: 'recharge' | 'call_billing' | 'payout';
  countryCode: CountryCode;
  currency: 'INR' | 'SAR' | 'AED' | 'QAR' | 'CAD' | 'PHP';
  amountLocal: number;
  amountInr: number;
  diamonds: number;
  hostEarnedInr: number;
  adminProfitInr: number;
  note: string;
  createdAt: string;
}

export interface ActiveCallSession {
  callId: string;
  roomId: string;
  host: HostDirectoryItem;
  callType: CallType;
  startedAt: number;
  diamondsUsed: number;
  hostEarnedInr: number;
  adminProfitInr: number;
}
