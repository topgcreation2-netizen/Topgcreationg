import React, { useEffect } from 'react';
import { Bell, BellRing, Check, Phone, PhoneOff, Users, Video } from 'lucide-react';
import { useTopG } from '../store/topgStore';
import { startIncomingCallRingtone } from '../utils/notifications';
import { COUNTRIES } from '../utils/pricing';
import { formatPaymentTimestamp } from '../utils/time';

interface HostAlertBannerProps {
  onOpenFriends: () => void;
}

/**
 * Clean white/blue live alert system shown to logged-in users:
 * - Female Hosts: Full-screen Incoming Call / Ring Popup with sound and vibration + notifications
 * - Male Callers: Live Host invite notifications ("[Host Name] is online and inviting you to talk on TopG!")
 */
export const HostAlertBanner: React.FC<HostAlertBannerProps> = ({ onOpenFriends }) => {
  const {
    currentUser,
    incomingCallAlert,
    notificationPermission,
    requestNotificationPermission,
    dismissIncomingAlert,
  } = useTopG();

  const isHost = currentUser?.gender === 'Female';
  const isCallRinging =
    Boolean(currentUser) && incomingCallAlert?.alertType === 'call';

  useEffect(() => {
    if (!isCallRinging) return;
    const stopRinging = startIncomingCallRingtone();
    return () => {
      stopRinging();
    };
  }, [isCallRinging, incomingCallAlert?.id]);

  if (!currentUser) return null;

  const callerCountry = incomingCallAlert?.callerCountryCode
    ? COUNTRIES[incomingCallAlert.callerCountryCode]
    : null;
  const isVideoCall = incomingCallAlert?.callType === 'video';
  const isHostInvite = !isHost && incomingCallAlert?.callerGender === 'Female';

  return (
    <div className="space-y-2.5">
      {notificationPermission === 'default' && (
        <div className="bg-white border border-[#BAE6FD] rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Bell className="w-4 h-4 text-[#1A73E8] shrink-0" />
            <p className="text-xs text-[#374151]">
              {isHost
                ? 'Enable mobile push alerts with sound and vibration so you never miss incoming calls even when away.'
                : 'Enable mobile push notifications so you catch live call invites from online hosts right away.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void requestNotificationPermission()}
            className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            Enable Alerts
          </button>
        </div>
      )}

      {incomingCallAlert && incomingCallAlert.alertType === 'call' && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="Incoming call"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm bg-white border border-[#E5E7EB] rounded-3xl p-6 text-center shadow-xl">
            <div className="relative mx-auto w-24 h-24 flex items-center justify-center">
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-full bg-[#25D366]/20 animate-ping"
              />
              <span
                aria-hidden="true"
                className="relative w-20 h-20 rounded-full bg-[#F0F9FF] border-2 border-[#1A73E8] flex items-center justify-center text-[#1A73E8]"
              >
                {isVideoCall ? <Video className="w-9 h-9" /> : <Phone className="w-9 h-9" />}
              </span>
            </div>

            <p className="mt-5 text-xs font-bold uppercase tracking-wider text-[#1A73E8]">
              {isVideoCall ? 'Incoming Video Call' : 'Incoming Voice Call'}
            </p>

            <h2 className="mt-1.5 text-xl font-bold text-[#111827] truncate">
              {incomingCallAlert.callerName}
            </h2>

            {callerCountry && (
              <p className="mt-1 text-xs font-semibold text-[#4B5563]">
                {callerCountry.flag} {callerCountry.name}
              </p>
            )}

            <p className="mt-2 text-xs text-[#6B7280]">{incomingCallAlert.message}</p>

            <p className="mt-1 text-[11px] font-mono-tabular text-[#9CA3AF]">
              {formatPaymentTimestamp(incomingCallAlert.createdAt)}
            </p>

            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => void dismissIncomingAlert(incomingCallAlert.id)}
                className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <PhoneOff className="w-4 h-4 shrink-0" />
                <span>Decline</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  void dismissIncomingAlert(incomingCallAlert.id);
                  onOpenFriends();
                }}
                className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#25D366] hover:bg-[#1EBE5D] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                {isVideoCall ? (
                  <Video className="w-4 h-4 shrink-0" />
                ) : (
                  <Phone className="w-4 h-4 shrink-0" />
                )}
                <span>Answer</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {incomingCallAlert && incomingCallAlert.alertType !== 'call' && (
        <div
          role="alert"
          className={`bg-white rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isHostInvite ? 'border-2 border-[#25D366]' : 'border-2 border-[#1A73E8]'
          }`}
        >
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                isHostInvite
                  ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                  : 'bg-[#F0F9FF] border-[#BAE6FD] text-[#1A73E8]'
              }`}
            >
              <BellRing className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center flex-wrap gap-2">
                <span className="text-sm font-bold text-[#111827] truncate">
                  {isHostInvite
                    ? `Invite from ${incomingCallAlert.callerName}`
                    : 'New Notification'}
                </span>
                {incomingCallAlert.hostSpecialId && isHostInvite && (
                  <span className="text-[11px] font-mono-tabular font-semibold text-[#1A73E8]">
                    {incomingCallAlert.hostSpecialId}
                  </span>
                )}
                {callerCountry && (
                  <span className="text-[11px] font-medium text-[#4B5563]">
                    {callerCountry.flag} {callerCountry.name}
                  </span>
                )}
                <span className="text-[11px] font-mono-tabular text-[#6B7280]">
                  {formatPaymentTimestamp(incomingCallAlert.createdAt)}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#374151]">{incomingCallAlert.message}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                void dismissIncomingAlert(incomingCallAlert.id);
                onOpenFriends();
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#F4F6F9] border border-[#E5E7EB] hover:border-[#1A73E8] text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Users className="w-3.5 h-3.5 text-[#1A73E8]" />
              <span>{isHostInvite ? 'Open App' : 'Open Friends'}</span>
            </button>
            <button
              type="button"
              onClick={() => void dismissIncomingAlert(incomingCallAlert.id)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
                isHostInvite
                  ? 'bg-[#25D366] hover:bg-[#1EBE5D]'
                  : 'bg-[#1A73E8] hover:bg-[#1557B0]'
              }`}
            >
              <Check className="w-3.5 h-3.5" />
              <span>Acknowledge</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
