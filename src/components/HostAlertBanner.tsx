import React from 'react';
import { Bell, BellRing, Check, PhoneCall, Users } from 'lucide-react';
import { useTopG } from '../store/topgStore';
import { formatPaymentTimestamp } from '../utils/time';

interface HostAlertBannerProps {
  onOpenFriends: () => void;
}

/**
 * Clean white/blue live alert banner shown to logged-in Female Hosts when a
 * notification or Call Alert arrives via Firestore, plus a compact permission prompt
 * if browser notifications have not yet been granted.
 */
export const HostAlertBanner: React.FC<HostAlertBannerProps> = ({ onOpenFriends }) => {
  const {
    currentUser,
    incomingCallAlert,
    notificationPermission,
    requestNotificationPermission,
    dismissIncomingAlert,
  } = useTopG();

  if (!currentUser || currentUser.gender !== 'Female') return null;

  return (
    <div className="space-y-2.5">
      {notificationPermission === 'default' && (
        <div className="bg-white border border-[#BAE6FD] rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Bell className="w-4 h-4 text-[#1A73E8] shrink-0" />
            <p className="text-xs text-[#374151]">
              Enable live browser alerts with sound and vibration to catch incoming call requests right away.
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

      {incomingCallAlert && (
        <div
          role="alert"
          className="bg-white border-2 border-[#1A73E8] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                incomingCallAlert.alertType === 'call'
                  ? 'bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D]'
                  : 'bg-[#F0F9FF] border border-[#BAE6FD] text-[#1A73E8]'
              }`}
            >
              {incomingCallAlert.alertType === 'call' ? (
                <PhoneCall className="w-5 h-5" />
              ) : (
                <BellRing className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center flex-wrap gap-2">
                <span className="text-sm font-bold text-[#111827] truncate">
                  {incomingCallAlert.alertType === 'call' ? 'Incoming Call Alert' : 'New Notification'}
                </span>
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
              <span>Open Friends</span>
            </button>
            <button
              type="button"
              onClick={() => void dismissIncomingAlert(incomingCallAlert.id)}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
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
