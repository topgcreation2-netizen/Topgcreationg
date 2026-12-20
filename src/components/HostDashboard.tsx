import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  IndianRupee,
  PhoneCall,
  Power,
  Share2,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import { useTopG } from '../store/topgStore';
import { formatInr } from '../utils/pricing';
import { formatPaymentTimestamp } from '../utils/time';
import { HostAvatar } from './HostAvatar';

export const HostDashboard: React.FC = () => {
  const {
    currentUser,
    pricing,
    incomingPendingRequests,
    callHistory,
    payouts,
    toggleHostDuty,
    respondFriendRequest,
    requestUpiPayout,
    showToast,
  } = useTopG();

  const [payoutMethod, setPayoutMethod] = useState<'upi' | 'bank'>('upi');
  const [upiId, setUpiId] = useState(currentUser?.upiId || '');
  const [bankDetails, setBankDetails] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const myCalls = useMemo(() => {
    if (!currentUser) return [];
    return callHistory.filter(
      (c) => c.hostUid === currentUser.uid || c.hostSpecialId === currentUser.specialId
    );
  }, [callHistory, currentUser]);

  const myPayouts = useMemo(() => {
    if (!currentUser) return [];
    return payouts.filter(
      (p) => p.hostUid === currentUser.uid || p.hostSpecialId === currentUser.specialId
    );
  }, [payouts, currentUser]);

  if (!currentUser) return null;

  const pendingPayoutTotal = myPayouts
    .filter((p) => p.status === 'pending')
    .reduce((sum, p) => sum + p.amountInr, 0);
  const paidPayoutTotal = myPayouts
    .filter((p) => p.status === 'paid' || p.status === 'approved')
    .reduce((sum, p) => sum + p.amountInr, 0);
  const availableToRequest = Math.max(
    0,
    Number((currentUser.earningsInr - pendingPayoutTotal).toFixed(2))
  );

  const handleCopyId = () => {
    if (!currentUser.specialId) return;
    void navigator.clipboard?.writeText(currentUser.specialId);
    setCopied(true);
    showToast(`Copied Special Host ID: ${currentUser.specialId}`);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleShareId = async () => {
    if (!currentUser.specialId) return;
    const shareText = `Call me on TopG! My Special Host ID: ${currentUser.specialId}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'TopG Special Host ID',
          text: shareText,
        });
        return;
      } catch {
        // User cancelled share or browser blocked it — fall through to clipboard
      }
    }
    void navigator.clipboard?.writeText(shareText);
    showToast(`Special Host ID copied — share it anytime: ${currentUser.specialId}`);
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const amt = Number(amountInput);
    if (!Number.isFinite(amt) || amt <= 0) {
      setFormError('Enter a valid withdrawal amount in ₹.');
      return;
    }
    const details = payoutMethod === 'upi' ? upiId : bankDetails;
    setSubmitting(true);
    try {
      const res = await requestUpiPayout(details, amt, payoutMethod);
      if (!res.ok && res.error) {
        setFormError(res.error);
      } else {
        setAmountInput('');
        if (payoutMethod === 'bank') {
          setBankDetails('');
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Prominent Special Host ID & Online Duty Header Card */}
      <section className="bg-white border border-[#E5E7EB] rounded-2xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <HostAvatar
              name={currentUser.name || 'Host'}
              photoUrl={currentUser.photoUrl}
              isOnline={currentUser.isOnline}
              size="lg"
            />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-bold text-[#111827]">{currentUser.name}</h2>
                <span className="text-xs font-medium text-[#6B7280] tabular-nums">
                  {currentUser.age} yrs · Female Host
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2 flex-wrap">
                <span className="text-xs font-medium text-[#4B5563]">Special Host ID:</span>
                <span className="text-base font-bold font-mono-tabular text-[#1A73E8]">
                  {currentUser.specialId || 'TG-PENDING'}
                </span>
                {currentUser.specialId && (
                  <>
                    <button
                      type="button"
                      onClick={handleCopyId}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#E5E7EB] text-xs font-semibold text-[#374151] hover:bg-[#F4F6F9]"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleShareId()}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#BAE6FD] bg-[#F0F9FF] text-xs font-semibold text-[#1A73E8] hover:bg-[#E0F2FE]"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Share ID</span>
                    </button>
                  </>
                )}
              </div>
              <p className="mt-1 text-xs text-[#6B7280]">
                Linked Mobile:{' '}
                <span className="font-mono-tabular font-medium text-[#111827]">
                  {currentUser.mobile || currentUser.guestId || 'Unlinked'}
                </span>{' '}
                · KYC: <span className="capitalize font-semibold">{currentUser.kycStatus}</span>
              </p>
            </div>
          </div>

          {/* Online / Offline Duty Toggle */}
          <div className="flex items-center justify-between sm:justify-end gap-3 p-3 rounded-xl bg-[#F4F6F9] border border-[#E5E7EB]">
            <div>
              <p className="text-xs font-bold text-[#111827]">
                {currentUser.isOnline ? 'On Duty (Online)' : 'Off Duty (Offline)'}
              </p>
              <p className="text-[11px] text-[#4B5563]">
                {currentUser.isOnline ? 'Receiving 1-on-1 calls' : 'Hidden from Explore list'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={currentUser.isOnline}
              onClick={() => void toggleHostDuty()}
              className={`min-h-[42px] px-4 py-2 rounded-xl font-semibold text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                currentUser.isOnline
                  ? 'bg-[#25D366] text-white hover:bg-[#1FB858]'
                  : 'bg-white border border-[#E5E7EB] text-[#374151] hover:bg-[#F9FAFB]'
              }`}
            >
              <Power className="w-4 h-4" />
              <span>{currentUser.isOnline ? 'Go Offline' : 'Go Online'}</span>
            </button>
          </div>
        </div>

        {/* Host Earnings KPI Row */}
        <div className="mt-5 pt-5 border-t border-[#E5E7EB] grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB]">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#4B5563]">
              <Wallet className="w-4 h-4 text-[#1A73E8]" />
              <span>Available Earnings</span>
            </div>
            <p className="mt-1.5 text-2xl font-bold text-[#111827] font-mono-tabular">
              {formatInr(currentUser.earningsInr)}
            </p>
            <p className="mt-0.5 text-xs text-[#15803D] font-medium">
              ₹{pricing.hostRateInrPerMin.toFixed(2)} credited per call minute
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB]">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#4B5563]">
              <PhoneCall className="w-4 h-4 text-[#1A73E8]" />
              <span>Completed Calls</span>
            </div>
            <p className="mt-1.5 text-2xl font-bold text-[#111827] font-mono-tabular">
              {currentUser.totalCalls + myCalls.length}
            </p>
            <p className="mt-0.5 text-xs text-[#6B7280]">
              {pricing.videoCallingEnabled ? 'Voice & Video sessions' : 'Voice sessions'}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB]">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#4B5563]">
              <ShieldCheck className="w-4 h-4 text-[#1A73E8]" />
              <span>Pending Requests</span>
            </div>
            <p className="mt-1.5 text-2xl font-bold text-[#111827] font-mono-tabular">
              {incomingPendingRequests.length}
            </p>
            <p className="mt-0.5 text-xs text-[#6B7280]">Friend call permissions</p>
          </div>
        </div>
      </section>

      {/* Two-Column Grid: Withdraw to UPI + Friend Permission Manager */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Withdraw Earnings Form (UPI ID or Bank Account / IFSC) */}
        <section className="lg:col-span-6 bg-white border border-[#E5E7EB] rounded-2xl p-5 space-y-4">
          <div className="pb-3 border-b border-[#E5E7EB]">
            <h3 className="text-base font-bold text-[#111827]">Withdraw Earnings</h3>
            <p className="text-xs text-[#4B5563]">
              Enter your UPI ID or Bank Account / IFSC to request payout. Balance deducts once Admin marks it Paid.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="p-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB]">
              <span className="block text-[10px] font-medium text-[#6B7280]">Available</span>
              <span className="font-bold font-mono-tabular text-[#111827]">
                {formatInr(availableToRequest)}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#FEF7E0]/60 border border-[#FDE68A]">
              <span className="block text-[10px] font-medium text-[#92400E]">Pending</span>
              <span className="font-bold font-mono-tabular text-[#B45309]">
                {formatInr(pendingPayoutTotal)}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0]">
              <span className="block text-[10px] font-medium text-[#166534]">Paid</span>
              <span className="font-bold font-mono-tabular text-[#15803D]">
                {formatInr(paidPayoutTotal)}
              </span>
            </div>
          </div>

          {/* Payout Method Switch */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4F6F9] rounded-xl border border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => {
                setPayoutMethod('upi');
                setFormError(null);
              }}
              className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                payoutMethod === 'upi'
                  ? 'bg-white text-[#1A73E8] border border-[#E5E7EB]'
                  : 'text-[#4B5563]'
              }`}
            >
              UPI ID
            </button>
            <button
              type="button"
              onClick={() => {
                setPayoutMethod('bank');
                setFormError(null);
              }}
              className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                payoutMethod === 'bank'
                  ? 'bg-white text-[#1A73E8] border border-[#E5E7EB]'
                  : 'text-[#4B5563]'
              }`}
            >
              Bank Account / IFSC
            </button>
          </div>

          <form onSubmit={(e) => void handleWithdraw(e)} className="space-y-3.5">
            {payoutMethod === 'upi' ? (
              <div>
                <label htmlFor="host-upi" className="block text-xs font-semibold text-[#374151] mb-1.5">
                  UPI ID
                </label>
                <input
                  id="host-upi"
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="e.g., name@upi or name@okaxis"
                  className="w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-[#E5E7EB] text-sm text-[#111827] focus:outline-none focus:border-[#1A73E8]"
                  required
                />
              </div>
            ) : (
              <div>
                <label htmlFor="host-bank" className="block text-xs font-semibold text-[#374151] mb-1.5">
                  Bank Account Number &amp; IFSC Code
                </label>
                <textarea
                  id="host-bank"
                  rows={2}
                  maxLength={160}
                  value={bankDetails}
                  onChange={(e) => setBankDetails(e.target.value)}
                  placeholder="e.g., A/C 123456789012 · IFSC SBIN0001234 · Account Holder Name"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E5E7EB] text-sm text-[#111827] focus:outline-none focus:border-[#1A73E8]"
                  required
                />
              </div>
            )}

            <div>
              <label htmlFor="host-amount" className="block text-xs font-semibold text-[#374151] mb-1.5">
                Withdrawal Amount (₹)
              </label>
              <div className="flex items-center border border-[#E5E7EB] rounded-xl px-3 focus-within:border-[#1A73E8]">
                <IndianRupee className="w-4 h-4 text-[#6B7280] mr-1.5 shrink-0" />
                <input
                  id="host-amount"
                  type="number"
                  min={10}
                  step="1"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder={`Available: ₹${availableToRequest.toFixed(0)}`}
                  className="w-full py-2.5 text-sm font-mono-tabular text-[#111827] focus:outline-none"
                  required
                />
                {availableToRequest >= 10 && (
                  <button
                    type="button"
                    onClick={() => setAmountInput(String(Math.floor(availableToRequest)))}
                    className="text-xs font-semibold text-[#1A73E8] pl-2 whitespace-nowrap"
                  >
                    Max
                  </button>
                )}
              </div>
            </div>

            {formError && (
              <div role="alert" className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#B91C1C]">
                {formError}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || availableToRequest < 10}
              className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#1A73E8] text-white text-sm font-semibold hover:bg-[#1557B0] transition-colors disabled:opacity-50"
            >
              {submitting ? 'Submitting Request...' : 'Request Payout'}
            </button>
          </form>

          {/* Payout History */}
          {myPayouts.length > 0 && (
            <div className="pt-3 border-t border-[#E5E7EB]">
              <h4 className="text-xs font-bold text-[#374151] mb-2">Recent Withdrawal Requests</h4>
              <div className="divide-y divide-[#F3F4F6]">
                {myPayouts.map((p) => {
                  const isPaid = p.status === 'paid' || p.status === 'approved';
                  return (
                    <div key={p.id} className="py-2.5 space-y-1 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-bold text-[#111827] font-mono-tabular">
                            {formatInr(p.amountInr)}
                            <span className="ml-1.5 text-[10px] font-semibold uppercase text-[#6B7280]">
                              {p.payoutMethod === 'bank' ? 'Bank' : 'UPI'}
                            </span>
                          </p>
                          <p className="text-[#4B5563] break-all">{p.upiId}</p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                            isPaid
                              ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                              : p.status === 'rejected'
                                ? 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                                : 'bg-[#FEF7E0] border-[#FDE68A] text-[#B45309]'
                          }`}
                        >
                          {isPaid ? 'Paid' : p.status === 'rejected' ? 'Rejected' : 'Pending'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#6B7280] font-mono-tabular">
                        Requested: {formatPaymentTimestamp(p.createdAt)}
                        {isPaid && p.paidAt ? ` · Paid: ${formatPaymentTimestamp(p.paidAt)}` : ''}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Friend Requests & Permission Manager */}
        <section className="lg:col-span-6 bg-white border border-[#E5E7EB] rounded-2xl p-5 space-y-4">
          <div className="pb-3 border-b border-[#E5E7EB] flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-[#111827]">
                Friend Requests &amp; Call Permissions
              </h3>
              <p className="text-xs text-[#4B5563]">
                Approve callers so they can ring you directly from My Friends.
              </p>
            </div>
            <span className="text-xs font-bold text-[#1A73E8] font-mono-tabular">
              {incomingPendingRequests.length}
            </span>
          </div>

          {incomingPendingRequests.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#6B7280]">
              No pending caller requests right now.
            </p>
          ) : (
            <div className="divide-y divide-[#F3F4F6]">
              {incomingPendingRequests.map((req) => (
                <div key={req.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#111827] truncate">{req.fromName}</p>
                    <p className="text-xs text-[#6B7280] tabular-nums">
                      {req.fromAge} yrs · {req.fromGender}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void respondFriendRequest(req.id, 'accepted')}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#1A73E8] text-white text-xs font-semibold hover:bg-[#1557B0] inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Accept</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void respondFriendRequest(req.id, 'rejected')}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#E5E7EB] text-[#374151] text-xs font-semibold hover:bg-[#FEF2F2] hover:text-[#DC2626] inline-flex items-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Host Call History */}
      <section className="bg-white border border-[#E5E7EB] rounded-2xl p-5">
        <h3 className="text-base font-bold text-[#111827] pb-3 border-b border-[#E5E7EB]">
          Recent Call Earnings History
        </h3>
        {myCalls.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#6B7280]">
            No calls received yet. Keep your duty status Online to receive 1-on-1 calls.
          </p>
        ) : (
          <div className="overflow-x-auto mt-2">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[#6B7280]">
                  <th className="py-2.5 pr-3 font-semibold">Caller</th>
                  <th className="py-2.5 px-3 font-semibold">Type</th>
                  <th className="py-2.5 px-3 font-semibold">Duration</th>
                  <th className="py-2.5 pl-3 font-semibold text-right">Earned</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {myCalls.map((call) => (
                  <tr key={call.id}>
                    <td className="py-3 pr-3">
                      <span className="font-semibold text-[#111827]">{call.callerName}</span>
                      <span className="text-[#6B7280] ml-1.5 tabular-nums">
                        ({call.callerAge}, {call.callerGender})
                      </span>
                    </td>
                    <td className="py-3 px-3 capitalize text-[#374151]">{call.callType}</td>
                    <td className="py-3 px-3 font-mono-tabular text-[#374151]">
                      {Math.floor(call.durationSeconds / 60)}m {call.durationSeconds % 60}s
                    </td>
                    <td className="py-3 pl-3 text-right font-mono-tabular font-bold text-[#15803D]">
                      +{formatInr(call.hostEarnedInr)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
