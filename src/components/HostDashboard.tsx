import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  IndianRupee,
  PhoneCall,
  Power,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import { useTopG } from '../store/topgStore';
import { formatInr } from '../utils/pricing';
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

  const [upiId, setUpiId] = useState(currentUser?.upiId || '');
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

  const handleCopyId = () => {
    if (!currentUser.specialId) return;
    void navigator.clipboard?.writeText(currentUser.specialId);
    setCopied(true);
    showToast(`Copied Special Host ID: ${currentUser.specialId}`);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const amt = Number(amountInput);
    if (!Number.isFinite(amt) || amt <= 0) {
      setFormError('Enter a valid withdrawal amount in ₹.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await requestUpiPayout(upiId, amt);
      if (!res.ok && res.error) {
        setFormError(res.error);
      } else {
        setAmountInput('');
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
                  <button
                    type="button"
                    onClick={handleCopyId}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#E5E7EB] text-xs font-semibold text-[#374151] hover:bg-[#F4F6F9]"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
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
            <p className="mt-0.5 text-xs text-[#6B7280]">Voice &amp; Video sessions</p>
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
        {/* Withdraw to UPI Form */}
        <section className="lg:col-span-6 bg-white border border-[#E5E7EB] rounded-2xl p-5 space-y-4">
          <div className="pb-3 border-b border-[#E5E7EB]">
            <h3 className="text-base font-bold text-[#111827]">Withdraw to UPI</h3>
            <p className="text-xs text-[#4B5563]">
              Instant transfer to Paytm, PhonePe, Google Pay, or BHIM UPI upon Admin approval.
            </p>
          </div>

          <form onSubmit={(e) => void handleWithdraw(e)} className="space-y-3.5">
            <div>
              <label htmlFor="host-upi" className="block text-xs font-semibold text-[#374151] mb-1.5">
                Your UPI ID
              </label>
              <input
                id="host-upi"
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="e.g., ananya@okaxis or 9820411201@ybl"
                className="w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-[#E5E7EB] text-sm text-[#111827] focus:outline-none focus:border-[#1A73E8]"
                required
              />
            </div>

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
                  placeholder={`Available: ₹${currentUser.earningsInr.toFixed(0)}`}
                  className="w-full py-2.5 text-sm font-mono-tabular text-[#111827] focus:outline-none"
                  required
                />
                {currentUser.earningsInr >= 10 && (
                  <button
                    type="button"
                    onClick={() => setAmountInput(String(Math.floor(currentUser.earningsInr)))}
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
              disabled={submitting || currentUser.earningsInr < 10}
              className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#1A73E8] text-white text-sm font-semibold hover:bg-[#1557B0] transition-colors disabled:opacity-50"
            >
              {submitting ? 'Submitting Request...' : 'Request UPI Withdrawal'}
            </button>
          </form>

          {/* Payout History */}
          {myPayouts.length > 0 && (
            <div className="pt-3 border-t border-[#E5E7EB]">
              <h4 className="text-xs font-bold text-[#374151] mb-2">Recent Withdrawal Requests</h4>
              <div className="divide-y divide-[#F3F4F6]">
                {myPayouts.map((p) => (
                  <div key={p.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-semibold text-[#111827] font-mono-tabular">
                        {formatInr(p.amountInr)}
                      </p>
                      <p className="text-[#6B7280]">{p.upiId}</p>
                    </div>
                    <span
                      className={`font-semibold capitalize ${
                        p.status === 'approved'
                          ? 'text-[#15803D]'
                          : p.status === 'rejected'
                          ? 'text-[#DC2626]'
                          : 'text-[#B45309]'
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>
                ))}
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
