# TopG Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **PII Isolation**: Mobile numbers (`mobile`), UPI IDs (`upiId`), diamond balances, and host earnings live strictly in `/userPrivate/{userId}` and are readable/writable ONLY by `isOwner(userId)` or `isAdmin()`. Public discovery cards read only `/publicProfiles/{userId}` which contains zero PII.
2. **Identity Integrity**: Every document created by a user must bind its owner/sender/caller UID (`uid`, `fromUid`, `callerUid`, `hostUid`, `userUid`) strictly to `request.auth.uid`.
3. **Immutable Audit Fields**: `createdAt`, `uid`, `fromUid`, `toUid`, `callerUid`, `hostUid`, and `roomId` are immutable after document creation.
4. **Server Timestamp Enforcement**: All `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
5. **Terminal State Locking**:
   - `friendRequests.status`: Once `'rejected'` or `'accepted'`, non-admins cannot revert or mutate status. Only `toUid` may transition `'pending'` -> `'accepted'` or `'rejected'`.
   - `callSessions.status`: Once `'ended'`, non-admins cannot reopen or alter billing totals.
   - `payoutRequests.status`: Created strictly as `'pending'` by Host; only `isAdmin()` may transition `'pending'` -> `'approved'` or `'rejected'`. Once terminal (`'approved'` or `'rejected'`), locked.
   - `payment_requests.status`: Keyed by strict 12-digit numeric UTR (`^[0-9]{12}$`). Created strictly as `'pending'` by the authenticated owner atomically with `/usedUtrs/{utrId}` (`existsAfter`). Only `isAdmin()` may transition `'pending'` -> `'verified'` or `'rejected'`. Once terminal, locked.
6. **Super-Admin Privilege Isolation**: Only verified bootstrapped admin (`request.auth.token.email == 'a24976150@gmail.com' && request.auth.token.email_verified == true`) or UID listed in `/admins/{uid}` may edit `/appConfig/pricing`, approve payouts, verify/reject UPI payment requests, change `kycStatus`/`isBanned`, or read other users' `/userPrivate/{userId}` records.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Shadow Field Injection on PublicProfile**: Create `/publicProfiles/{uid}` with extra ghost field `isAdmin: true`.
2. **Self-Verify KYC Escalation**: Non-admin user attempts to update `kycStatus: 'verified'` or `isBanned: false` on their own `/publicProfiles/{uid}`.
3. **PII Blanket Read Attack**: Authenticated User A attempts `get` on `/userPrivate/{userB}` or `/payment_requests/{utrB}` to steal mobile number or UPI ID.
4. **Admin Config Tampering**: Regular user attempts `update` on `/appConfig/pricing` to set `indiaPriceInr: 1`.
5. **Identity Spoofing on Friend Request**: User A creates `/friendRequests/{id}` with `fromUid: "userB"`.
6. **Self-Accept Friend Request**: Sender (`fromUid`) attempts to update their own outgoing friend request to `status: 'accepted'`.
7. **State Reversal on Rejected Friend Request**: Receiver attempts to mutate a terminal `'rejected'` friend request back to `'pending'`.
8. **Payout & Payment Self-Approval**: User creates `/payment_requests/{utr}` with `status: 'verified'` directly, submits a non-12-digit UTR, or updates their own payment request to `'verified'`.
9. **Resource Poisoning via Oversized ID**: Create document with 300-character invalid ID containing spaces/symbols.
10. **Client Timestamp Forgery**: Create `/callSessions/{id}` or `/payment_requests/{utr}` with backdated client timestamp instead of `request.time`.
11. **Reopen Ended Call Session**: Caller attempts to update an `'ended'` call session to reduce `diamondsDeducted: 0`.
12. **Unverified Admin Email Spoof**: Request with admin email claim where `email_verified == false` attempts to read `/userPrivate/{otherUid}`.
13. **Duplicate UTR Reuse / Orphaned Write**: User attempts to create `/payment_requests/{utr}` without atomically creating `/usedUtrs/{utr}` or tries to overwrite an existing `/payment_requests/{utr}`.
