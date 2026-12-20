import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Mic,
  MicOff,
  PhoneOff,
  UserPlus,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { useTopG } from '../store/topgStore';
import { calculateMinuteEconomics, formatInr } from '../utils/pricing';
import { HostAvatar } from './HostAvatar';
import { DiamondIcon } from './TopGLogo';

interface LiveCallModalProps {
  onInsufficientDiamonds: () => void;
}

function formatTimer(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const DEFAULT_ZEGO_APP_ID = 1637421633;

function isValidZegoCredentials(appId: number, serverSecret: string): boolean {
  // Real ZEGOCLOUD AppIDs are 9–10 digit unsigned 32-bit integers (e.g., 1637421633)
  // and ServerSecrets are exact 32-character hexadecimal strings.
  const validAppId =
    Number.isInteger(appId) && appId >= 100_000_000 && appId <= 4_294_967_295;
  const validSecret = /^[0-9a-fA-F]{32}$/.test(serverSecret);
  return validAppId && validSecret;
}

export const LiveCallModal: React.FC<LiveCallModalProps> = ({ onInsufficientDiamonds }) => {
  const {
    currentUser,
    activeCall,
    pricing,
    getFriendStatusWith,
    sendFriendRequest,
    recordCallMinuteTick,
    endActiveCall,
    showToast,
  } = useTopG();

  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [fastDemoMode, setFastDemoMode] = useState(false); // 5-sec Fast Demo toggle
  const [micMuted, setMicMuted] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(true);
  const [zegoConnected, setZegoConnected] = useState(false);
  const [callConnected, setCallConnected] = useState(false);
  const [cameraStatus, setCameraStatus] = useState<'idle' | 'live' | 'fallback'>('idle');

  const zegoContainerRef = useRef<HTMLDivElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const elapsedRef = useRef(0);
  const endingRef = useRef(false);

  const isVideoSession = Boolean(pricing.videoCallingEnabled && activeCall?.callType === 'video');

  // Sync cameraOn with callType & admin video toggle on new call
  useEffect(() => {
    if (!activeCall) return;
    setElapsedSeconds(0);
    elapsedRef.current = 0;
    endingRef.current = false;
    setCameraOn(isVideoSession);
    setMicMuted(false);
    setSpeakerMuted(false);
    setZegoConnected(false);
    setCallConnected(false);
  }, [activeCall?.callId, isVideoSession]);

  // ZEGOCLOUD Prebuilt SDK integration when valid production credentials are configured in env,
  // with clean native fallback UI + optional local WebRTC preview when keys or permissions are unavailable.
  useEffect(() => {
    if (!activeCall || !currentUser) return;

    const rawAppIdEnv = Number(import.meta.env.VITE_ZEGO_APP_ID || 0);
    const appIdEnv =
      Number.isInteger(rawAppIdEnv) && rawAppIdEnv >= 100_000_000 && rawAppIdEnv <= 4_294_967_295
        ? rawAppIdEnv
        : DEFAULT_ZEGO_APP_ID;
    const serverSecretEnv = String(import.meta.env.VITE_ZEGO_SERVER_SECRET || '').trim();
    let zegoInstance: { destroy?: () => void } | null = null;
    let joinTimeoutId: number | null = null;
    let joinedSuccessfully = false;
    let cancelled = false;

    async function startLocalPreviewFallback() {
      if (cancelled) return;
      setZegoConnected(false);
      setCallConnected(true);
      if (isVideoSession && navigator.mediaDevices?.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          mediaStreamRef.current = stream;
          if (localVideoRef.current) {
            localVideoRef.current.srcObject = stream;
          }
          setCameraStatus('live');
        } catch {
          setCameraStatus('fallback');
        }
      } else {
        setCameraStatus('fallback');
      }
    }

    async function initMediaOrZego() {
      if (isValidZegoCredentials(appIdEnv, serverSecretEnv) && zegoContainerRef.current) {
        try {
          const mod = await import('@zegocloud/zego-uikit-prebuilt');
          const ZegoUIKitPrebuilt = mod.ZegoUIKitPrebuilt;
          if (cancelled || !zegoContainerRef.current) return;

          const kitToken = ZegoUIKitPrebuilt.generateKitTokenForTest(
            appIdEnv,
            serverSecretEnv,
            activeCall!.roomId,
            currentUser!.uid,
            `${currentUser!.name} (${currentUser!.age}, ${currentUser!.gender})`
          );
          const zp = ZegoUIKitPrebuilt.create(kitToken);
          zegoInstance = zp;

          // Safety timeout: if ZEGOCLOUD room login fails silently (e.g., disabled project),
          // destroy the instance and fall back cleanly to the native call UI.
          joinTimeoutId = window.setTimeout(() => {
            if (!joinedSuccessfully && !cancelled) {
              try {
                zegoInstance?.destroy?.();
              } catch {
                // Ignore cleanup errors
              }
              zegoInstance = null;
              void startLocalPreviewFallback();
            }
          }, 6000);

          zp.joinRoom({
            container: zegoContainerRef.current,
            scenario: {
              mode: ZegoUIKitPrebuilt.OneONoneCall,
            },
            showPreJoinView: false,
            showLeavingView: false,
            showUserList: false,
            turnOnCameraWhenJoining: isVideoSession,
            showMyCameraToggleButton: isVideoSession,
            turnOnMicrophoneWhenJoining: true,
            onJoinRoom: () => {
              joinedSuccessfully = true;
              if (joinTimeoutId !== null) {
                window.clearTimeout(joinTimeoutId);
                joinTimeoutId = null;
              }
              if (!cancelled) {
                setZegoConnected(true);
                setCallConnected(true);
              }
            },
            onLeaveRoom: () => {
              if (joinedSuccessfully && !endingRef.current) {
                endingRef.current = true;
                void endActiveCall(elapsedRef.current);
              }
            },
          });
          return;
        } catch {
          // Fall through cleanly to native preview fallback
        }
      }

      await startLocalPreviewFallback();
    }

    void initMediaOrZego();

    return () => {
      cancelled = true;
      if (joinTimeoutId !== null) {
        window.clearTimeout(joinTimeoutId);
      }
      if (zegoInstance && typeof zegoInstance.destroy === 'function') {
        try {
          zegoInstance.destroy();
        } catch {
          // Ignore cleanup errors
        }
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
      }
    };
  }, [activeCall?.callId, activeCall?.roomId, isVideoSession, currentUser?.uid]);

  // Toggle local preview video track cleanly
  useEffect(() => {
    if (!mediaStreamRef.current) return;
    mediaStreamRef.current.getVideoTracks().forEach((track) => {
      track.enabled = cameraOn;
    });
  }, [cameraOn]);

  // Live 00:00 timer — starts as soon as call connects
  useEffect(() => {
    if (!activeCall || !callConnected) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => {
        const next = prev + 1;
        elapsedRef.current = next;
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeCall?.callId, callConnected]);

  // Live Per-Minute Diamond Deduction Engine (60s standard, or 5s when Fast Demo is ON)
  // Skipped completely for Female Hosts (100% Free Access)
  useEffect(() => {
    if (!activeCall || !callConnected || !currentUser || currentUser.gender === 'Female') return;
    const intervalMs = fastDemoMode ? 5000 : 60000;
    const billingTimer = window.setInterval(() => {
      if (endingRef.current) return;
      const result = recordCallMinuteTick();
      if (result.endedDueToZeroBalance) {
        endingRef.current = true;
        showToast('Call ended: Your Diamond balance reached 0. Recharge to continue calling.');
        void endActiveCall(elapsedRef.current).then(() => {
          onInsufficientDiamonds();
        });
      }
    }, intervalMs);

    return () => window.clearInterval(billingTimer);
  }, [activeCall?.callId, callConnected, currentUser?.gender, fastDemoMode, recordCallMinuteTick, endActiveCall, showToast, onInsufficientDiamonds]);

  if (!activeCall || !currentUser) return null;

  const isHost = currentUser.gender === 'Female';
  const econ = calculateMinuteEconomics(currentUser.countryCode, pricing);
  const friendStatus = getFriendStatusWith(activeCall.host.uid);
  const billingIntervalSec = fastDemoMode ? 5 : 60;
  const secondsUntilNextTick =
    billingIntervalSec - (elapsedSeconds % billingIntervalSec || billingIntervalSec) || billingIntervalSec;

  const handleHangup = () => {
    if (endingRef.current) return;
    endingRef.current = true;
    void endActiveCall(elapsedRef.current);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#F4F6F9] flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Live Call Screen"
    >
      {/* Clean Light Call Top Bar */}
      <header className="bg-white border-b border-[#E5E7EB] px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <HostAvatar
            name={activeCall.host.name}
            photoUrl={activeCall.host.photoUrl}
            isOnline
            size="sm"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm font-bold text-[#111827] truncate">{activeCall.host.name}</h2>
              <span className="text-xs font-mono-tabular font-semibold text-[#1A73E8] shrink-0">
                {activeCall.host.specialId}
              </span>
            </div>
            <p className="text-xs text-[#4B5563] truncate">
              {activeCall.host.age} yrs · {isVideoSession ? '1-on-1 Video Call' : '1-on-1 Voice Call'} · Room{' '}
              <span className="font-mono-tabular">{activeCall.roomId}</span>
            </p>
          </div>
        </div>

        {!isHost && (
          <div className="flex items-center gap-2 shrink-0">
            {!currentUser.freeMinutesUsed && currentUser.diamondBalance > 0 && (
              <span className="hidden sm:inline-flex px-2.5 py-1 rounded-md bg-[#F0FDF4] border border-[#BBF7D0] text-[11px] font-semibold text-[#15803D] whitespace-nowrap">
                5 Mins Free Trial Active
              </span>
            )}
            <div className="px-3 py-1.5 rounded-xl bg-[#F4F6F9] border border-[#E5E7EB] inline-flex items-center gap-1.5">
              <DiamondIcon size={15} />
              <span className="text-sm font-bold text-[#111827] font-mono-tabular">
                {currentUser.diamondBalance}
              </span>
            </div>
          </div>
        )}
      </header>

      {/* Main Call Stage */}
      <main className="flex-1 max-w-4xl w-full mx-auto p-4 flex flex-col gap-4 overflow-y-auto">
        {/* Live Billing & Fast Demo Strip */}
        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-5 flex-wrap">
            <div>
              <span className="block text-[11px] font-medium text-[#6B7280]">Call Duration</span>
              <span className="text-xl font-bold text-[#111827] font-mono-tabular">
                {formatTimer(elapsedSeconds)}
              </span>
            </div>
            <div className="h-8 w-px bg-[#E5E7EB]" />
            {isHost ? (
              <div>
                <span className="block text-[11px] font-medium text-[#6B7280]">Host Calling</span>
                <span className="text-sm font-bold text-[#15803D]">
                  Free · No Diamonds Deducted
                </span>
              </div>
            ) : (
              <>
                <div>
                  <span className="block text-[11px] font-medium text-[#6B7280]">Session Billed</span>
                  <span className="text-sm font-bold text-[#111827] inline-flex items-center gap-1 font-mono-tabular">
                    {activeCall.diamondsUsed} <DiamondIcon size={14} /> · Host +{formatInr(activeCall.hostEarnedInr)}
                  </span>
                </div>
                <div className="h-8 w-px bg-[#E5E7EB] hidden sm:block" />
                <div className="hidden sm:block">
                  <span className="block text-[11px] font-medium text-[#6B7280]">Next Deduction</span>
                  <span className="text-sm font-semibold text-[#1A73E8] font-mono-tabular">
                    1 Diamond in {secondsUntilNextTick}s ({formatInr(econ.hostEarnedInr)} host)
                  </span>
                </div>
              </>
            )}
          </div>

          {/* 5-sec Fast Demo Toggle for Live Testing (Caller Billing Only) */}
          {!isHost && (
            <button
              type="button"
              onClick={() => setFastDemoMode((v) => !v)}
              className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                fastDemoMode
                  ? 'border-[#1A73E8] bg-[#E8F0FE] text-[#1A73E8]'
                  : 'border-[#E5E7EB] bg-[#F4F6F9] text-[#374151] hover:bg-[#E5E7EB]/70'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{fastDemoMode ? '5-sec Fast Demo: ON' : 'Enable 5-sec Fast Demo'}</span>
            </button>
          )}
        </div>

        {/* ZEGOCLOUD Container OR Clean Native Light Fallback Stage */}
        <div className="flex-1 min-h-[340px] bg-white border border-[#E5E7EB] rounded-2xl p-6 relative flex flex-col items-center justify-center overflow-hidden">
          <div
            ref={zegoContainerRef}
            className={zegoConnected ? 'absolute inset-0 w-full h-full' : 'hidden'}
          />

          {!zegoConnected && (
            <div className="w-full max-w-md mx-auto text-center space-y-5">
              <div className="flex justify-center">
                <HostAvatar
                  name={activeCall.host.name}
                  photoUrl={activeCall.host.photoUrl}
                  isOnline
                  size="xl"
                />
              </div>

              <div>
                <h3 className="text-xl font-bold text-[#111827]">{activeCall.host.name}</h3>
                <p className="mt-1 text-sm text-[#4B5563]">
                  {activeCall.host.age} yrs · Female Host ·{' '}
                  <span className="font-mono-tabular font-semibold text-[#1A73E8]">
                    {activeCall.host.specialId}
                  </span>
                </p>
                <p className="mt-1 text-xs text-[#15803D] font-semibold">
                  {callConnected
                    ? `Connected via TopG ${isVideoSession ? 'HD Video' : 'Crystal Voice'}`
                    : 'Connecting instantly...'}
                </p>
              </div>

              {/* Caller identity banner visible to host */}
              <div className="p-3 rounded-xl bg-[#F4F6F9] border border-[#E5E7EB] text-xs text-[#4B5563]">
                Visible to Host: <strong className="text-[#111827]">{currentUser.name}</strong> ({currentUser.age} yrs, {currentUser.gender})
              </div>

              {isVideoSession && (
                <div className="flex justify-center">
                  {cameraStatus === 'live' && cameraOn ? (
                    <div className="w-36 h-48 rounded-xl overflow-hidden border border-[#E5E7EB] bg-[#F4F6F9]">
                      <video
                        ref={localVideoRef}
                        autoPlay
                        muted
                        playsInline
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="px-4 py-2.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#6B7280]">
                      {cameraOn
                        ? 'Preview Mode Active — Camera permission unavailable in sandbox'
                        : 'Your camera is turned off'}
                    </div>
                  )}
                </div>
              )}

              {/* In-call Add Friend button */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => void sendFriendRequest(activeCall.host)}
                  disabled={friendStatus === 'accepted' || friendStatus === 'pending_sent'}
                  className={`min-h-[42px] px-4 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
                    friendStatus === 'accepted'
                      ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]'
                      : friendStatus === 'pending_sent'
                      ? 'border-[#E5E7EB] bg-[#F4F6F9] text-[#6B7280]'
                      : 'border-[#1A73E8] bg-[#E8F0FE] text-[#1A73E8] hover:bg-[#D2E3FC]'
                  }`}
                >
                  {friendStatus === 'accepted' ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Friends Connected</span>
                    </>
                  ) : friendStatus === 'pending_sent' ? (
                    <span>Friend Request Sent</span>
                  ) : (
                    <>
                      <UserPlus className="w-4 h-4" />
                      <span>Add Friend for Direct Calls</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Bottom Call Controls Bar */}
      <footer className="bg-white border-t border-[#E5E7EB] px-4 py-4">
        <div className="max-w-md mx-auto flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => setMicMuted((m) => !m)}
            aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
            className={`min-w-[52px] min-h-[52px] rounded-full border flex items-center justify-center transition-colors ${
              micMuted
                ? 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                : 'bg-[#F4F6F9] border-[#E5E7EB] text-[#111827] hover:bg-[#E5E7EB]'
            }`}
          >
            {micMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          {isVideoSession && (
            <button
              type="button"
              onClick={() => setCameraOn((c) => !c)}
              aria-label={cameraOn ? 'Turn camera off' : 'Turn camera on'}
              className={`min-w-[52px] min-h-[52px] rounded-full border flex items-center justify-center transition-colors ${
                !cameraOn
                  ? 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                  : 'bg-[#F4F6F9] border-[#E5E7EB] text-[#111827] hover:bg-[#E5E7EB]'
              }`}
            >
              {cameraOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
            </button>
          )}

          <button
            type="button"
            onClick={() => setSpeakerMuted((s) => !s)}
            aria-label={speakerMuted ? 'Enable speaker' : 'Mute speaker'}
            className={`min-w-[52px] min-h-[52px] rounded-full border flex items-center justify-center transition-colors ${
              speakerMuted
                ? 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                : 'bg-[#F4F6F9] border-[#E5E7EB] text-[#111827] hover:bg-[#E5E7EB]'
            }`}
          >
            {speakerMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={handleHangup}
            aria-label="End call"
            className="min-w-[64px] min-h-[52px] px-5 rounded-full bg-[#DC2626] text-white hover:bg-[#B91C1C] active:scale-[0.97] transition-all flex items-center justify-center gap-2 font-semibold text-sm"
          >
            <PhoneOff className="w-5 h-5" />
            <span>End</span>
          </button>
        </div>
      </footer>
    </div>
  );
};
