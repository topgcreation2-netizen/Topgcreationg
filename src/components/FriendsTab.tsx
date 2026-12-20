import React from 'react';
import { Check, Phone, UserCheck, Users, Video, X } from 'lucide-react';
import { useTopG } from '../store/topgStore';
import type { CallType, HostDirectoryItem } from '../types';
import { HostAvatar } from './HostAvatar';
import { DiamondIcon } from './TopGLogo';

interface FriendsTabProps {
  onCallHost: (host: HostDirectoryItem, type: CallType) => void;
}

export const FriendsTab: React.FC<FriendsTabProps> = ({ onCallHost }) => {
  const {
    currentUser,
    pricing,
    friendRequests,
    incomingPendingRequests,
    acceptedFriends,
    respondFriendRequest,
  } = useTopG();

  if (!currentUser) return null;
  const isHost = currentUser.gender === 'Female';
  const videoEnabled = Boolean(pricing.videoCallingEnabled);

  const sentPending = friendRequests.filter(
    (r) => r.fromUid === currentUser.uid && r.status === 'pending'
  );

  return (
    <div className="space-y-5">
      {/* Incoming Friend & Call Permission Requests */}
      <section className="bg-white border border-[#E5E7EB] rounded-2xl p-5">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E5E7EB]">
          <div>
            <h2 className="text-base font-bold text-[#111827]">
              Friend Requests &amp; Call Permissions
            </h2>
            <p className="text-xs text-[#4B5563]">
              Accepting grants permission for direct {videoEnabled ? 'Voice & Video' : 'Voice'} calls anytime.
            </p>
          </div>
          <span className="text-xs font-semibold text-[#1A73E8] font-mono-tabular">
            {incomingPendingRequests.length} Pending
          </span>
        </div>

        {incomingPendingRequests.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#6B7280]">
            No pending friend requests right now.
          </p>
        ) : (
          <div className="divide-y divide-[#F3F4F6] mt-2">
            {incomingPendingRequests.map((req) => (
              <div
                key={req.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <HostAvatar name={req.fromName} photoUrl={req.fromPhotoUrl} isOnline size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold text-[#111827] truncate">
                        {req.fromName}
                      </span>
                      <span className="text-xs text-[#6B7280] tabular-nums">
                        {req.fromAge} yrs · {req.fromGender}
                      </span>
                    </div>
                    <p className="text-xs text-[#4B5563]">
                      {req.fromSpecialId ? (
                        <span className="font-mono-tabular font-semibold text-[#1A73E8]">
                          {req.fromSpecialId}
                        </span>
                      ) : (
                        'TopG Member'
                      )}{' '}
                      wants to add you as a Friend
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void respondFriendRequest(req.id, 'accepted')}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#1A73E8] text-white text-xs font-semibold hover:bg-[#1557B0] inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Check className="w-4 h-4" />
                    <span>Accept</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void respondFriendRequest(req.id, 'rejected')}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-[#E5E7EB] text-[#374151] text-xs font-semibold hover:bg-[#FEF2F2] hover:text-[#B91C1C] hover:border-[#FECACA] inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <X className="w-4 h-4" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* My Friends Directory */}
      <section className="bg-white border border-[#E5E7EB] rounded-2xl p-5">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E5E7EB]">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#1A73E8]" />
            <h2 className="text-base font-bold text-[#111827]">My Friends</h2>
          </div>
          <span className="text-xs font-medium text-[#4B5563] tabular-nums">
            {acceptedFriends.length} connected · {isHost ? 'Free Calls' : '1 Diamond/min'}
          </span>
        </div>

        {acceptedFriends.length === 0 ? (
          <div className="py-8 text-center">
            <UserCheck className="w-8 h-8 text-[#9CA3AF] mx-auto" />
            <p className="mt-2 text-sm font-semibold text-[#111827]">No friends added yet</p>
            <p className="mt-1 text-xs text-[#6B7280] max-w-sm mx-auto">
              Tap &ldquo;Add Friend&rdquo; on any Host card or inside an active call. Once accepted,
              they appear here for direct {videoEnabled ? 'Voice & Video' : 'Voice'} calls.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#F3F4F6] mt-2">
            {acceptedFriends.map((friend) => (
              <div
                key={friend.uid}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <HostAvatar
                    name={friend.name}
                    photoUrl={friend.photoUrl}
                    isOnline={friend.isOnline}
                    size="md"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold text-[#111827] truncate">
                        {friend.name}
                      </span>
                      <span className="text-xs text-[#6B7280] tabular-nums">{friend.age} yrs</span>
                    </div>
                    <p className="text-xs text-[#4B5563]">
                      <span className="font-mono-tabular font-semibold text-[#1A73E8]">
                        {friend.specialId}
                      </span>{' '}
                      · {friend.city} · {friend.isOnline ? 'Online now' : 'Offline'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onCallHost(friend, 'voice')}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#F4F6F9] border border-[#E5E7EB] text-[#111827] hover:border-[#1A73E8] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Phone className="w-4 h-4 text-[#1A73E8]" />
                    <span>Voice Call</span>
                    {!isHost && (
                      <span className="text-[11px] text-[#4B5563] inline-flex items-center gap-0.5 tabular-nums">
                        1 <DiamondIcon size={11} />
                      </span>
                    )}
                  </button>
                  {videoEnabled && (
                    <button
                      type="button"
                      onClick={() => onCallHost(friend, 'video')}
                      className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#1A73E8] text-white hover:bg-[#1557B0] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Video className="w-4 h-4" />
                      <span>Video</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Outgoing Pending Requests */}
      {sentPending.length > 0 && (
        <section className="bg-white border border-[#E5E7EB] rounded-2xl p-5">
          <h3 className="text-sm font-bold text-[#111827] pb-3 border-b border-[#E5E7EB]">
            Sent Requests ({sentPending.length})
          </h3>
          <div className="divide-y divide-[#F3F4F6] mt-1">
            {sentPending.map((req) => (
              <div key={req.id} className="py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <HostAvatar name={req.toName} photoUrl={req.toPhotoUrl} size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#111827] truncate">{req.toName}</p>
                    <p className="text-xs text-[#6B7280] font-mono-tabular">{req.toSpecialId}</p>
                  </div>
                </div>
                <span className="text-xs font-medium text-[#6B7280]">Awaiting permission</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
