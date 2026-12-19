import React, { useMemo, useState } from 'react';
import { Cloud, LogOut, PhoneCall, Receipt, ShieldCheck } from 'lucide-react';
import { isSuperAdminAccount, useTopG } from '../store/topgStore';
import type { CountryCode } from '../types';
import { COUNTRY_LIST, formatInr, formatLocalPrice } from '../utils/pricing';
import { formatPaymentTimestamp } from '../utils/time';
import { HostAvatar } from './HostAvatar';
import { DiamondIcon } from './TopGLogo';

interface ProfileTabProps {
  onOpenRecharge: () => void;
  onOpenAdmin: () => void;
  onOpenHostDashboard: () => void;
}

export const ProfileTab: React.FC<ProfileTabProps> = ({
  onOpenRecharge,
  onOpenAdmin,
  onOpenHostDashboard,
}) => {
  const {
    currentUser,
    cloudSynced,
    callHistory,
    paymentRequests,
    updateCountry,
    loginWithGoogle,
    logout,
  } = useTopG();

  const [connectingCloud, setConnectingCloud] = useState(false);

  const myPaymentRequests = useMemo(() => {
    if (!currentUser) return [];
    return paymentRequests.filter((r) => r.userUid === currentUser.uid);
  }, [paymentRequests, currentUser]);

  const myRecentCalls = useMemo(() => {
    if (!currentUser) return [];
    return callHistory
      .filter((c) => c.callerUid === currentUser.uid || c.hostUid === currentUser.uid)
      .slice(0, 10);
  }, [callHistory, currentUser]);

  if (!currentUser) return null;

  const handleGoogleLink = async () => {
    setConnectingCloud(true);
    try {
      await loginWithGoogle();
    } finally {
      setConnectingCloud(false);
    }
  };

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      {/* User Identity Card */}
      <section className="bg-white border border-[#E5E7EB] rounded-2xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <HostAvatar
              name={currentUser.name || 'User'}
              photoUrl={currentUser.photoUrl}
              isOnline={currentUser.isOnline}
              size="lg"
            />
            <div>
              <h2 className="text-lg font-bold text-[#111827]">{currentUser.name}</h2>
              <p className="text-xs text-[#4B5563] tabular-nums">
                {currentUser.age} yrs · {currentUser.gender} · {currentUser.city}
              </p>
              <div className="mt-1 flex items-center gap-2 flex-wrap text-xs text-[#6B7280]">
                <span className="font-mono-tabular">
                  {currentUser.mobile ? `Mobile: ${currentUser.mobile}` : currentUser.guestId}
                </span>
                {currentUser.specialId && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular font-bold text-[#1A73E8]">
                      Host ID: {currentUser.specialId}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {currentUser.gender === 'Female' && (
              <button
                type="button"
                onClick={onOpenHostDashboard}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#E8F0FE] text-[#1A73E8] text-xs font-semibold hover:bg-[#D2E3FC] whitespace-nowrap"
              >
                Open Host Dashboard
              </button>
            )}
            {isSuperAdminAccount(currentUser) && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#111827] text-white text-xs font-semibold hover:bg-[#1F2937] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Super-Admin Panel</span>
              </button>
            )}
          </div>
        </div>

        {/* Balance & Country Row */}
        <div className="mt-5 pt-5 border-t border-[#E5E7EB] grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] flex items-center justify-between gap-3">
            <div>
              <span className="text-xs font-medium text-[#6B7280]">Diamond Wallet</span>
              <div className="mt-1 flex items-center gap-1.5">
                <DiamondIcon size={20} />
                <span className="text-2xl font-bold text-[#111827] font-mono-tabular">
                  {currentUser.diamondBalance}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenRecharge}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#1A73E8] text-white text-xs font-semibold hover:bg-[#1557B0] whitespace-nowrap"
            >
              + Recharge
            </button>
          </div>

          <div className="p-4 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB]">
            <label htmlFor="profile-country" className="block text-xs font-medium text-[#6B7280] mb-1.5">
              Billing Country &amp; Currency
            </label>
            <select
              id="profile-country"
              value={currentUser.countryCode}
              onChange={(e) => void updateCountry(e.target.value as CountryCode)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#E5E7EB] text-sm font-semibold text-[#111827] focus:outline-none focus:border-[#1A73E8]"
            >
              {COUNTRY_LIST.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.name} ({c.currency})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Firebase Cloud Sync Notice */}
        <div className="mt-4 p-4 rounded-xl bg-[#F4F6F9] border border-[#E5E7EB] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Cloud className={`w-5 h-5 shrink-0 ${cloudSynced ? 'text-[#15803D]' : 'text-[#1A73E8]'}`} />
            <div className="text-xs">
              <p className="font-bold text-[#111827]">
                {cloudSynced ? 'Firebase Cloud Sync Active' : 'Local Preview Storage Active'}
              </p>
              <p className="text-[#4B5563]">
                {cloudSynced
                  ? 'Your profile, friends, and transactions sync securely to Cloud Firestore.'
                  : 'Connect Google Sign-In anytime to sync your account directly to Cloud Firestore.'}
              </p>
            </div>
          </div>
          {!cloudSynced && (
            <button
              type="button"
              disabled={connectingCloud}
              onClick={() => void handleGoogleLink()}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-[#E5E7EB] text-xs font-semibold text-[#111827] hover:bg-[#F9FAFB] whitespace-nowrap"
            >
              {connectingCloud ? 'Connecting...' : 'Connect Google Sync'}
            </button>
          )}
        </div>
      </section>

      {/* Wallet & UPI Recharge Transaction History */}
      <section className="bg-white border border-[#E5E7EB] rounded-2xl p-5">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E5E7EB]">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-[#1A73E8]" />
            <h3 className="text-base font-bold text-[#111827]">Wallet &amp; Recharge History</h3>
          </div>
          <span className="text-xs font-medium text-[#6B7280] tabular-nums">
            {myPaymentRequests.length}{' '}
            {myPaymentRequests.length === 1 ? 'transaction' : 'transactions'}
          </span>
        </div>

        {myPaymentRequests.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#6B7280]">
            No UPI recharge submissions yet. Tap + Recharge to buy Diamonds.
          </p>
        ) : (
          <div className="divide-y divide-[#F3F4F6] mt-1">
            {myPaymentRequests.map((tx) => (
              <div key={tx.id} className="py-3.5 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0">
                    <p className="font-bold text-[#111827] flex items-center gap-1.5">
                      <DiamondIcon size={14} />
                      <span className="font-mono-tabular">
                        {tx.diamonds} Diamonds · {formatLocalPrice(tx.countryCode, tx.amountLocal)}
                      </span>
                    </p>
                    <p className="mt-0.5 text-[#374151] font-mono-tabular">
                      UTR: <strong className="text-[#111827] tracking-wide">{tx.utr}</strong>
                    </p>
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                      tx.status === 'verified'
                        ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                        : tx.status === 'rejected'
                          ? 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                          : 'bg-[#FEF7E0] border-[#FDE68A] text-[#B45309]'
                    }`}
                  >
                    {tx.status === 'verified'
                      ? 'Verified & Added'
                      : tx.status === 'rejected'
                        ? 'Rejected'
                        : 'Pending Verification'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-[#6B7280]">
                  <span className="font-mono-tabular">{formatPaymentTimestamp(tx.createdAt)}</span>
                  {tx.paymentTimeNote && (
                    <span className="truncate max-w-[240px]">Note: {tx.paymentTimeNote}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Call History */}
      <section className="bg-white border border-[#E5E7EB] rounded-2xl p-5">
        <div className="flex items-center gap-2 pb-3 border-b border-[#E5E7EB]">
          <PhoneCall className="w-4 h-4 text-[#1A73E8]" />
          <h3 className="text-base font-bold text-[#111827]">Your Call History</h3>
        </div>

        {myRecentCalls.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#6B7280]">
            No completed calls yet. Start a Voice or Video call from Explore Hosts.
          </p>
        ) : (
          <div className="divide-y divide-[#F3F4F6] mt-2">
            {myRecentCalls.map((call) => (
              <div key={call.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-bold text-[#111827]">
                    {call.hostName}{' '}
                    <span className="font-mono-tabular text-[#1A73E8]">({call.hostSpecialId})</span>
                  </p>
                  <p className="text-[#6B7280] capitalize tabular-nums">
                    {call.callType} Call · {Math.floor(call.durationSeconds / 60)}m{' '}
                    {call.durationSeconds % 60}s
                  </p>
                </div>
                <div className="text-right font-mono-tabular">
                  <p className="font-bold text-[#111827] inline-flex items-center gap-1">
                    -{call.diamondsDeducted} <DiamondIcon size={12} />
                  </p>
                  {currentUser.gender === 'Female' && call.hostUid === currentUser.uid && (
                    <p className="text-[#15803D] font-semibold">+{formatInr(call.hostEarnedInr)}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Sign Out */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => void logout()}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white border border-[#FECACA] text-[#DC2626] text-sm font-semibold hover:bg-[#FEF2F2] inline-flex items-center gap-2"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );
};
