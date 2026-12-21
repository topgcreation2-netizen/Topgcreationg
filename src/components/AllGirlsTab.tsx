import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  Check,
  Clock,
  PhoneCall,
  Search,
  UserPlus,
} from 'lucide-react';
import { useTopG } from '../store/topgStore';
import type { HostDirectoryItem } from '../types';
import { HostAvatar } from './HostAvatar';
import { COUNTRIES } from '../utils/pricing';

export const AllGirlsTab: React.FC = () => {
  const {
    hosts,
    currentUser,
    getFriendStatusWith,
    sendFriendRequest,
    sendCallAlert,
  } = useTopG();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'online' | 'offline'>('all');
  const [sendingKey, setSendingKey] = useState<string | null>(null);
  const [sentMap, setSentMap] = useState<Record<string, 'notification' | 'call'>>({});

  const visibleHosts = useMemo(() => {
    return hosts.filter((h) => !h.isBanned && (!currentUser || h.uid !== currentUser.uid));
  }, [hosts, currentUser]);

  const onlineCount = useMemo(
    () => visibleHosts.filter((h) => h.isOnline).length,
    [visibleHosts]
  );
  const offlineCount = useMemo(
    () => visibleHosts.filter((h) => !h.isOnline).length,
    [visibleHosts]
  );

  const filteredHosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visibleHosts
      .filter((h) => {
        if (statusFilter === 'online' && !h.isOnline) return false;
        if (statusFilter === 'offline' && h.isOnline) return false;
        if (!q) return true;
        const countryMeta = h.countryCode ? COUNTRIES[h.countryCode] : undefined;
        return (
          h.name.toLowerCase().includes(q) ||
          h.specialId.toLowerCase().includes(q) ||
          h.city.toLowerCase().includes(q) ||
          h.languages.toLowerCase().includes(q) ||
          Boolean(countryMeta && countryMeta.name.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => Number(b.isOnline) - Number(a.isOnline));
  }, [visibleHosts, statusFilter, searchQuery]);

  const handleSendAlert = async (host: HostDirectoryItem, alertType: 'notification' | 'call') => {
    const key = `${host.uid}_${alertType}`;
    if (sendingKey === key || sentMap[host.uid] === alertType) return;
    setSendingKey(key);
    try {
      const res = await sendCallAlert(host, alertType);
      if (res.ok) {
        setSentMap((prev) => ({ ...prev, [host.uid]: alertType }));
        window.setTimeout(() => {
          setSentMap((prev) => {
            if (prev[host.uid] !== alertType) return prev;
            const next = { ...prev };
            delete next[host.uid];
            return next;
          });
        }, 12000);
      }
    } finally {
      setSendingKey(null);
    }
  };

  return (
    <section className="space-y-4">
      <div className="bg-white border border-[#E5E7EB] rounded-2xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#111827]">All Girls</h2>
            <p className="text-xs text-[#4B5563] tabular-nums">
              {visibleHosts.length} registered · {onlineCount} online · {offlineCount} offline · Send instant alert or add friend
            </p>
          </div>

          <div className="inline-flex p-1 bg-[#F4F6F9] rounded-xl border border-[#E5E7EB] self-start sm:self-auto">
            {(
              [
                { id: 'all', label: `All (${visibleHosts.length})` },
                { id: 'online', label: `Online (${onlineCount})` },
                { id: 'offline', label: `Offline (${offlineCount})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`min-h-[34px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  statusFilter === opt.id
                    ? 'bg-white text-[#1A73E8] border border-[#E5E7EB]'
                    : 'text-[#4B5563]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center border border-[#E5E7EB] rounded-xl px-3 bg-[#F9FAFB] focus-within:bg-white focus-within:border-[#1A73E8]">
          <Search className="w-4 h-4 text-[#6B7280] mr-2 shrink-0" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Name, Special ID, Country, City, or Language..."
            className="w-full py-2.5 text-sm text-[#111827] bg-transparent placeholder-[#9CA3AF] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-xs font-semibold text-[#1A73E8] pl-2 whitespace-nowrap"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {filteredHosts.length === 0 ? (
        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-10 text-center">
          <p className="text-sm font-bold text-[#111827]">
            {searchQuery.trim() ? 'No matching hosts found' : 'No hosts registered in this filter yet'}
          </p>
          <p className="mt-1 text-xs text-[#6B7280]">
            {searchQuery.trim()
              ? 'Try searching a different name, Special ID, or clear filters.'
              : 'Every registered Female Host from Firestore appears here automatically.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filteredHosts.map((host) => {
            const friendState = getFriendStatusWith(host.uid);
            const sentType = sentMap[host.uid];
            const isSendingNotify = sendingKey === `${host.uid}_notification`;
            const isSendingCall = sendingKey === `${host.uid}_call`;

            return (
              <article
                key={host.uid}
                className="bg-white border border-[#E5E7EB] rounded-2xl p-4 flex flex-col justify-between gap-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <HostAvatar
                      name={host.name}
                      photoUrl={host.photoUrl}
                      isOnline={host.isOnline}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <h3 className="text-[15px] font-bold text-[#111827] truncate">
                          {host.name}
                        </h3>
                        <span className="text-xs font-medium text-[#6B7280] shrink-0 tabular-nums">
                          {host.age} yrs
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center flex-wrap gap-1.5 text-xs">
                        {host.specialId && (
                          <span className="font-mono-tabular font-semibold text-[#1A73E8]">
                            {host.specialId}
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold whitespace-nowrap ${
                            host.isOnline
                              ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                              : 'bg-[#F4F6F9] border-[#E5E7EB] text-[#4B5563]'
                          }`}
                        >
                          {host.isOnline ? 'Online' : 'Offline'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#6B7280] truncate">
                        {[
                          host.countryCode && COUNTRIES[host.countryCode]
                            ? `${COUNTRIES[host.countryCode].flag} ${COUNTRIES[host.countryCode].name}`
                            : '',
                          host.city,
                          host.languages,
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'TopG Host'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void sendFriendRequest(host)}
                    disabled={friendState === 'pending_sent' || friendState === 'accepted'}
                    className={`min-h-[36px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                      friendState === 'accepted'
                        ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]'
                        : friendState === 'pending_sent'
                        ? 'border-[#E5E7EB] bg-[#F4F6F9] text-[#6B7280]'
                        : 'border-[#E5E7EB] bg-white text-[#111827] hover:border-[#1A73E8] hover:text-[#1A73E8]'
                    }`}
                  >
                    {friendState === 'accepted' ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Friends</span>
                      </>
                    ) : friendState === 'pending_sent' ? (
                      <>
                        <Clock className="w-3.5 h-3.5" />
                        <span>Sent</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Add Friend</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#F3F4F6]">
                  <button
                    type="button"
                    disabled={isSendingNotify || sentType === 'notification'}
                    onClick={() => void handleSendAlert(host, 'notification')}
                    className={`min-h-[42px] px-2.5 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors disabled:opacity-75 ${
                      sentType === 'notification'
                        ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                        : 'bg-[#F4F6F9] border-[#E5E7EB] text-[#111827] hover:border-[#1A73E8] hover:text-[#1A73E8]'
                    }`}
                  >
                    {sentType === 'notification' ? (
                      <>
                        <Check className="w-4 h-4 shrink-0" />
                        <span>Alert Sent</span>
                      </>
                    ) : (
                      <>
                        <Bell className="w-4 h-4 text-[#1A73E8] shrink-0" />
                        <span>{isSendingNotify ? 'Sending...' : 'Notify'}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={isSendingCall || sentType === 'call'}
                    onClick={() => void handleSendAlert(host, 'call')}
                    className={`min-h-[42px] px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors disabled:opacity-75 ${
                      sentType === 'call'
                        ? 'bg-[#15803D] text-white'
                        : 'bg-[#1A73E8] hover:bg-[#1557B0] text-white'
                    }`}
                  >
                    {sentType === 'call' ? (
                      <>
                        <BellRing className="w-4 h-4 shrink-0" />
                        <span>Call Alert Sent</span>
                      </>
                    ) : (
                      <>
                        <PhoneCall className="w-4 h-4 shrink-0" />
                        <span>{isSendingCall ? 'Ringing...' : 'Call Alert'}</span>
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
