import React, { useMemo, useState } from 'react';
import {
  Cloud,
  ExternalLink,
  Headphones,
  Lock,
  LogOut,
  MessageCircle,
  PhoneCall,
  Receipt,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { isSuperAdminAccount, useTopG } from '../store/topgStore';
import { COUNTRIES, formatInr, formatLocalPrice } from '../utils/pricing';
import { formatPaymentTimestamp } from '../utils/time';
import { HostAvatar } from './HostAvatar';
import { PWAInstallCard } from './PWAInstallButton';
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
    pricing,
    cloudSynced,
    callHistory,
    paymentRequests,
    loginWithGoogle,
    logout,
  } = useTopG();

  const [connectingCloud, setConnectingCloud] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);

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
  const isHost = currentUser.gender === 'Female';
  const lockedMeta = COUNTRIES[currentUser.countryCode];
  const freeTrialActive = !isHost && !currentUser.freeMinutesUsed && currentUser.diamondBalance > 0;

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

        {/* Balance & Locked Country Row (Diamond Wallet hidden for Female Hosts) */}
        <div className={`mt-5 pt-5 border-t border-[#E5E7EB] grid grid-cols-1 ${isHost ? '' : 'sm:grid-cols-2'} gap-4`}>
          {!isHost && (
            <div className="p-4 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center flex-wrap gap-1.5">
                  <span className="text-xs font-medium text-[#6B7280]">Diamond Wallet</span>
                  {freeTrialActive ? (
                    <span className="px-2 py-0.5 rounded-md bg-[#F0FDF4] border border-[#BBF7D0] text-[10px] font-semibold text-[#15803D] whitespace-nowrap">
                      5 Mins Free Trial Active
                    </span>
                  ) : currentUser.diamondBalance === 0 ? (
                    <span className="px-2 py-0.5 rounded-md bg-[#FEF7E0] border border-[#FDE68A] text-[10px] font-semibold text-[#B45309] whitespace-nowrap">
                      Trial Ended
                    </span>
                  ) : null}
                </div>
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
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#1A73E8] text-white text-xs font-semibold hover:bg-[#1557B0] whitespace-nowrap shrink-0"
              >
                + Recharge
              </button>
            </div>
          )}

          <div className="p-4 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="block text-xs font-medium text-[#6B7280]">
                Registered Country &amp; Currency
              </span>
              <p className="mt-1.5 text-sm font-bold text-[#111827] truncate">
                {lockedMeta.flag} {lockedMeta.name} ({lockedMeta.currency})
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-md bg-white border border-[#E5E7EB] text-[11px] font-semibold text-[#4B5563] inline-flex items-center gap-1 whitespace-nowrap shrink-0">
              <Lock className="w-3 h-3 text-[#6B7280]" />
              <span>Locked</span>
            </span>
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

      {/* Customer Support / Help */}
      <section className="space-y-3">
        <button
          type="button"
          onClick={() => setSupportOpen((prev) => !prev)}
          aria-expanded={supportOpen}
          className="w-full min-h-[52px] px-5 py-3.5 rounded-2xl bg-white border border-[#E5E7EB] hover:border-[#1A73E8] transition-colors flex items-center justify-between gap-3 text-left"
        >
          <span className="flex items-center gap-2.5">
            <Headphones className="w-5 h-5 text-[#1A73E8] shrink-0" />
            <span className="text-sm font-bold text-[#111827]">Customer Support / Help</span>
          </span>
          <span className="text-xs font-semibold text-[#1A73E8] whitespace-nowrap">
            {supportOpen ? 'Hide' : 'Contact Us'}
          </span>
        </button>

        {supportOpen && (
          <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 space-y-3.5">
            <div className="pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-base font-bold text-[#111827]">TopG Support</h3>
              <p className="text-xs text-[#4B5563]">
                Reach our team directly on Telegram or WhatsApp for quick help.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <a
                href="https://t.me/rihu2020"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[56px] px-4 py-3 rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] hover:border-[#00A8E8] transition-colors flex items-center justify-between gap-3"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-full bg-[#1A73E8] text-white flex items-center justify-center shrink-0">
                    <Send className="w-4 h-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-[#111827]">Telegram Support</span>
                    <span className="block text-xs font-medium text-[#1A73E8] truncate">@rihu2020</span>
                  </span>
                </span>
                <ExternalLink className="w-4 h-4 text-[#1A73E8] shrink-0" />
              </a>

              <a
                href="https://wa.me/918709913752"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[56px] px-4 py-3 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] hover:border-[#25D366] transition-colors flex items-center justify-between gap-3"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-full bg-[#25D366] text-white flex items-center justify-center shrink-0">
                    <MessageCircle className="w-4 h-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-[#111827]">WhatsApp Support</span>
                    <span className="block text-xs font-medium text-[#15803D] font-mono-tabular truncate">
                      +91 8709913752
                    </span>
                  </span>
                </span>
                <ExternalLink className="w-4 h-4 text-[#15803D] shrink-0" />
              </a>
            </div>
          </div>
        )}
      </section>

      {/* Download / Add to Home Screen App Option */}
      <PWAInstallCard />

      {/* Wallet & UPI Recharge Transaction History (Hidden for Female Hosts) */}
      {!isHost && (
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
      )}

      {/* Call History */}
      <section className="bg-white border border-[#E5E7EB] rounded-2xl p-5">
        <div className="flex items-center gap-2 pb-3 border-b border-[#E5E7EB]">
          <PhoneCall className="w-4 h-4 text-[#1A73E8]" />
          <h3 className="text-base font-bold text-[#111827]">Your Call History</h3>
        </div>

        {myRecentCalls.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#6B7280]">
            No completed calls yet. Start a {pricing.videoCallingEnabled ? 'Voice or Video' : 'Voice'} call from Explore Hosts.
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
                  {isHost ? (
                    call.hostUid === currentUser.uid && call.hostEarnedInr > 0 ? (
                      <p className="text-[#15803D] font-bold">+{formatInr(call.hostEarnedInr)}</p>
                    ) : (
                      <p className="text-[#15803D] font-semibold">Free</p>
                    )
                  ) : (
                    <p className="font-bold text-[#111827] inline-flex items-center gap-1">
                      -{call.diamondsDeducted} <DiamondIcon size={12} />
                    </p>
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
