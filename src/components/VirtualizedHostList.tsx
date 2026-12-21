import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Phone,
  Search,
  UserPlus,
  Video,
} from 'lucide-react';
import { useTopG } from '../store/topgStore';
import type { CallType, HostDirectoryItem } from '../types';
import { HostAvatar } from './HostAvatar';
import { DiamondIcon } from './TopGLogo';
import { COUNTRIES } from '../utils/pricing';

interface VirtualizedHostListProps {
  onCallHost: (host: HostDirectoryItem, type: CallType) => void;
}

const PAGE_SIZE = 24;
const ROW_HEIGHT = 152; // Fixed height for smooth O(1) virtual windowing in list view

export const VirtualizedHostList: React.FC<VirtualizedHostListProps> = ({ onCallHost }) => {
  const { hosts, currentUser, pricing, getFriendStatusWith, sendFriendRequest } = useTopG();
  const isHost = currentUser?.gender === 'Female';
  const videoEnabled = Boolean(pricing.videoCallingEnabled);
  const [searchQuery, setSearchQuery] = useState('');
  const [onlineOnly, setOnlineOnly] = useState(true);
  const [viewMode, setViewMode] = useState<'paginated' | 'virtual'>('paginated');
  const [page, setPage] = useState(1);

  // Virtual scroll state
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const containerHeight = 620;

  const filteredHosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return hosts.filter((h) => {
      if (h.isBanned) return false;
      if (currentUser && h.uid === currentUser.uid) return false;
      if (onlineOnly && !h.isOnline) return false;
      if (!q) return true;
      const countryMeta = h.countryCode ? COUNTRIES[h.countryCode] : undefined;
      return (
        h.name.toLowerCase().includes(q) ||
        h.specialId.toLowerCase().includes(q) ||
        h.city.toLowerCase().includes(q) ||
        h.languages.toLowerCase().includes(q) ||
        Boolean(countryMeta && countryMeta.name.toLowerCase().includes(q))
      );
    });
  }, [hosts, currentUser, onlineOnly, searchQuery]);

  const onlineTotalCount = useMemo(
    () => hosts.filter((h) => !h.isBanned && h.isOnline).length,
    [hosts]
  );

  const totalPages = Math.max(1, Math.ceil(filteredHosts.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const paginatedSlice = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredHosts.slice(start, start + PAGE_SIZE);
  }, [filteredHosts, safePage]);

  // Virtualized window computation (renders only ~8 visible rows out of 1,200+)
  const overscan = 4;
  const startIndex = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - overscan);
  const visibleCount = Math.ceil(containerHeight / ROW_HEIGHT) + overscan * 2;
  const endIndex = Math.min(filteredHosts.length, startIndex + visibleCount);
  const virtualSlice = useMemo(
    () => filteredHosts.slice(startIndex, endIndex),
    [filteredHosts, startIndex, endIndex]
  );

  const renderHostCard = (host: HostDirectoryItem) => {
    const friendState = getFriendStatusWith(host.uid);
    return (
      <article
        key={host.uid}
        className="bg-white border border-[#E5E7EB] rounded-2xl p-4 flex flex-col justify-between gap-3.5 hover:border-[#D1D5DB] transition-colors"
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
                <h3 className="text-[15px] font-bold text-[#111827] truncate">{host.name}</h3>
                <span className="text-xs font-medium text-[#6B7280] shrink-0 tabular-nums">
                  {host.age} yrs
                </span>
              </div>
              <div className="mt-0.5 flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-xs text-[#4B5563]">
                <span className="font-mono-tabular font-semibold text-[#1A73E8]">
                  {host.specialId}
                </span>
                {host.countryCode && COUNTRIES[host.countryCode] && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-[#374151]">
                      {COUNTRIES[host.countryCode].flag} {COUNTRIES[host.countryCode].name}
                    </span>
                  </>
                )}
                {host.city && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{host.city}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className={host.isOnline ? 'text-[#15803D] font-medium' : 'text-[#6B7280]'}>
                  {host.isOnline ? 'Online' : 'Offline'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#6B7280] truncate">{host.languages}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void sendFriendRequest(host)}
            disabled={friendState === 'pending_sent' || friendState === 'accepted'}
            className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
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

        {/* Voice (& Video when enabled from Admin Panel) Call Action Buttons */}
        <div
          className={`grid ${videoEnabled ? 'grid-cols-2' : 'grid-cols-1'} gap-2.5 pt-2 border-t border-[#F3F4F6]`}
        >
          <button
            type="button"
            onClick={() => onCallHost(host, 'voice')}
            className="min-h-[44px] px-3 py-2 rounded-xl bg-[#F4F6F9] border border-[#E5E7EB] text-[#111827] hover:border-[#1A73E8] hover:bg-[#E8F0FE]/60 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Phone className="w-4 h-4 text-[#1A73E8] shrink-0" />
            <span className="text-xs font-semibold">Voice</span>
            {!isHost && (
              <span className="text-[11px] font-medium text-[#4B5563] inline-flex items-center gap-0.5 tabular-nums">
                1 <DiamondIcon size={12} />/m
              </span>
            )}
          </button>
          {videoEnabled && (
            <button
              type="button"
              onClick={() => onCallHost(host, 'video')}
              className="min-h-[44px] px-3 py-2 rounded-xl bg-[#1A73E8] text-white hover:bg-[#1557B0] active:scale-[0.99] transition-all flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Video className="w-4 h-4 shrink-0" />
              <span className="text-xs font-semibold">Video</span>
              {!isHost && (
                <span className="text-[11px] font-medium text-white/90 inline-flex items-center gap-0.5 tabular-nums">
                  1 <DiamondIcon size={12} />/m
                </span>
              )}
            </button>
          )}
        </div>
      </article>
    );
  };

  return (
    <section className="space-y-4">
      {/* Search & Filter Toolbar */}
      <div className="bg-white border border-[#E5E7EB] rounded-2xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center flex-wrap gap-2">
              <h2 className="text-base font-bold text-[#111827]">Explore Hosts</h2>
              {currentUser && !isHost && !currentUser.freeMinutesUsed && currentUser.diamondBalance > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-[#F0FDF4] border border-[#BBF7D0] text-[11px] font-semibold text-[#15803D] whitespace-nowrap">
                  5 Mins Free Trial Active
                </span>
              )}
              {currentUser && !isHost && currentUser.diamondBalance === 0 && (
                <span className="px-2 py-0.5 rounded-md bg-[#FEF7E0] border border-[#FDE68A] text-[11px] font-semibold text-[#B45309] whitespace-nowrap">
                  Free Trial Used · Recharge to Call
                </span>
              )}
            </div>
            <p className="text-xs text-[#4B5563] tabular-nums">
              {onlineTotalCount.toLocaleString('en-IN')} online · {hosts.length.toLocaleString('en-IN')} registered
              {isHost ? ' · Free Host Access' : ' · 1 Diamond/min'}
            </p>
          </div>

          {/* Interactive Filter & View Mode Controls */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex p-1 bg-[#F4F6F9] rounded-xl border border-[#E5E7EB]">
              <button
                type="button"
                onClick={() => {
                  setOnlineOnly(true);
                  setPage(1);
                }}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  onlineOnly ? 'bg-white text-[#1A73E8] border border-[#E5E7EB]' : 'text-[#4B5563]'
                }`}
              >
                Online ({onlineTotalCount})
              </button>
              <button
                type="button"
                onClick={() => {
                  setOnlineOnly(false);
                  setPage(1);
                }}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  !onlineOnly ? 'bg-white text-[#1A73E8] border border-[#E5E7EB]' : 'text-[#4B5563]'
                }`}
              >
                All ({hosts.length})
              </button>
            </div>

            {filteredHosts.length > PAGE_SIZE && (
              <div className="inline-flex p-1 bg-[#F4F6F9] rounded-xl border border-[#E5E7EB]">
                <button
                  type="button"
                  onClick={() => setViewMode('paginated')}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    viewMode === 'paginated'
                      ? 'bg-white text-[#111827] border border-[#E5E7EB]'
                      : 'text-[#4B5563]'
                  }`}
                >
                  Pages
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('virtual')}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    viewMode === 'virtual'
                      ? 'bg-white text-[#111827] border border-[#E5E7EB]'
                      : 'text-[#4B5563]'
                  }`}
                >
                  Fast Scroll
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Search Input */}
        <div className="flex items-center border border-[#E5E7EB] rounded-xl px-3 bg-[#F9FAFB] focus-within:bg-white focus-within:border-[#1A73E8]">
          <Search className="w-4 h-4 text-[#6B7280] mr-2 shrink-0" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
              setScrollTop(0);
            }}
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

      {/* Directory Listing */}
      {filteredHosts.length === 0 ? (
        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-10 text-center">
          <p className="text-sm font-bold text-[#111827]">
            {searchQuery.trim() ? 'No matching hosts found' : 'No hosts online right now'}
          </p>
          <p className="mt-1 text-xs text-[#6B7280]">
            {searchQuery.trim()
              ? 'Try another Name, Special ID, Country, or clear your search filter.'
              : 'Registered female hosts from all countries appear here automatically.'}
          </p>
          {!searchQuery.trim() && onlineOnly && hosts.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setOnlineOnly(false);
                setPage(1);
              }}
              className="mt-4 min-h-[38px] px-4 py-1.5 rounded-xl bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-semibold transition-colors"
            >
              Show All Registered ({hosts.length})
            </button>
          )}
        </div>
      ) : viewMode === 'paginated' ? (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {paginatedSlice.map((host) => renderHostCard(host))}
          </div>

          {/* Crisp Pagination Bar */}
          <div className="bg-white border border-[#E5E7EB] rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-xs text-[#4B5563] tabular-nums">
              Showing{' '}
              <strong className="text-[#111827]">
                {(safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, filteredHosts.length)}
              </strong>{' '}
              of <strong className="text-[#111827]">{filteredHosts.length.toLocaleString('en-IN')}</strong>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#E5E7EB] bg-white text-xs font-semibold text-[#111827] hover:bg-[#F4F6F9] disabled:opacity-40 inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Prev</span>
              </button>
              <span className="text-xs font-semibold text-[#111827] font-mono-tabular px-1">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#E5E7EB] bg-white text-xs font-semibold text-[#111827] hover:bg-[#F4F6F9] disabled:opacity-40 inline-flex items-center gap-1"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </>
      ) : (
        /* True Virtualized Windowed Vertical List for thousands of concurrent hosts */
        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-3">
          <div className="flex items-center justify-between px-1 pb-2.5 text-xs text-[#6B7280] tabular-nums">
            <span>Virtualized List · Rendering {virtualSlice.length} of {filteredHosts.length.toLocaleString('en-IN')} hosts</span>
            <span>Scroll smoothly through all members</span>
          </div>
          <div
            ref={scrollContainerRef}
            onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
            className="overflow-y-auto pr-1"
            style={{ height: `${containerHeight}px` }}
          >
            <div
              className="relative w-full"
              style={{ height: `${filteredHosts.length * ROW_HEIGHT}px` }}
            >
              <div
                className="absolute left-0 right-0 space-y-3"
                style={{ transform: `translateY(${startIndex * ROW_HEIGHT}px)` }}
              >
                {virtualSlice.map((host) => (
                  <div key={host.uid} style={{ height: `${ROW_HEIGHT - 12}px` }}>
                    {renderHostCard(host)}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
