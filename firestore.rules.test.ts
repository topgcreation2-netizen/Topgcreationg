/**
 * TopG Firestore Security Rules Verification Specification (Dirty Dozen TDD)
 * Designed to verify that all 12 adversarial payloads defined in security_spec.md
 * are rejected with PERMISSION_DENIED against firestore.rules.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expectedOutcome: 'PERMISSION_DENIED';
  reason: string;
  payload: Record<string, unknown>;
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Shadow Field Injection on PublicProfile',
    collectionPath: '/publicProfiles/user_1',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    reason: 'Blocked by data.keys().hasOnly(...) in isValidPublicProfile',
    payload: { uid: 'user_1', name: 'Aarav', age: 25, gender: 'Male', role: 'user', specialId: '', isAdmin: true },
  },
  {
    id: 2,
    name: 'Self-Verify KYC Escalation',
    collectionPath: '/publicProfiles/host_1',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    reason: 'Blocked by incoming().kycStatus == existing().kycStatus and affectedKeys().hasOnly(...)',
    payload: { kycStatus: 'verified', isBanned: false },
  },
  {
    id: 3,
    name: 'PII Blanket Read Attack on userPrivate',
    collectionPath: '/userPrivate/host_1',
    operation: 'get',
    expectedOutcome: 'PERMISSION_DENIED',
    reason: 'Blocked by isOwner(userId) || isAdmin() PII isolation gate',
    payload: {},
  },
  {
    id: 4,
    name: 'Non-Admin Pricing Config Tampering',
    collectionPath: '/appConfig/pricing',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    reason: 'Blocked by isAdmin() requirement on /appConfig/pricing writes',
    payload: { diamondPackSize: 100, indiaPriceInr: 1 },
  },
  {
    id: 5,
    name: 'Identity Spoofing on Friend Request',
    collectionPath: '/friendRequests/req_spoof',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    reason: 'Blocked by incoming().fromUid == request.auth.uid',
    payload: { fromUid: 'victim_uid', toUid: 'host_1', status: 'pending' },
  },
  {
    id: 6,
    name: 'Sender Self-Accept Friend Request',
    collectionPath: '/friendRequests/req_1',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    reason: 'Blocked by existing().toUid == request.auth.uid',
    payload: { status: 'accepted' },
  },
  {
    id: 7,
    name: 'Terminal State Reversal on Rejected Request',
    collectionPath: '/friendRequests/req_rejected',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    reason: 'Blocked by existing().status == "pending" terminal lock',
    payload: { status: 'pending' },
  },
  {
    id: 8,
    name: 'Host Self-Approved Payout Request',
    collectionPath: '/payoutRequests/pay_1',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    reason: 'Blocked by incoming().status == "pending" on create',
    payload: { hostUid: 'host_1', amountInr: 5000, status: 'approved' },
  },
  {
    id: 9,
    name: 'Resource Poisoning via Invalid Oversized Doc ID',
    collectionPath: '/callSessions/' + 'x'.repeat(200),
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    reason: 'Blocked by isValidId(callId) length <= 128 regex guard',
    payload: { roomId: 'room_1' },
  },
  {
    id: 10,
    name: 'Client Timestamp Forgery on CallSession',
    collectionPath: '/callSessions/call_1',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    reason: 'Blocked by incoming().createdAt == request.time',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 11,
    name: 'Reopen Ended CallSession to Alter Billing',
    collectionPath: '/callSessions/call_ended',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    reason: 'Blocked by existing().status == "active" terminal lock',
    payload: { status: 'active', diamondsDeducted: 0 },
  },
  {
    id: 12,
    name: 'Unverified Email Admin Spoof',
    collectionPath: '/userPrivate/victim_1',
    operation: 'get',
    expectedOutcome: 'PERMISSION_DENIED',
    reason: 'Blocked by isVerifiedUser() checking request.auth.token.email_verified == true',
    payload: {},
  },
  {
    id: 13,
    name: 'Payment Request Self-Verification & Non-12-Digit UTR',
    collectionPath: '/payment_requests/123456',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    reason: 'Blocked by isValidUtr(utrId), isValidPaymentRequest, status == "pending", and existsAfter(/usedUtrs/{utrId})',
    payload: { utr: '123456', userUid: 'user_1', status: 'verified', diamonds: 9999 },
  },
];
