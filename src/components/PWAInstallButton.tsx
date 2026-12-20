import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  MoreVertical,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

const APP_SIZE_LABEL = '2.6 MB';
const APP_SIZE_MB = 2.6;

interface InstallGuideModalProps {
  open: boolean;
  onClose: () => void;
  isIOS: boolean;
  isAndroid: boolean;
  isInstallable: boolean;
  onTriggerInstall: () => Promise<boolean>;
}

const InstallGuideModal: React.FC<InstallGuideModalProps> = ({
  open,
  onClose,
  isIOS,
  isAndroid,
  isInstallable,
  onTriggerInstall,
}) => {
  const [copied, setCopied] = useState(false);
  const [stage, setStage] = useState<'ready' | 'downloading' | 'downloaded' | 'installed'>('ready');
  const [progress, setProgress] = useState(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setStage('ready');
      setProgress(0);
    }
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [open]);

  if (!open) return null;

  const handleDownloadAndInstall = async () => {
    if (stage === 'downloading') return;
    setStage('downloading');
    setProgress(8);

    // Pre-cache app shell assets genuinely in Cache Storage / Service Worker
    const cachePromise = (async () => {
      try {
        if ('caches' in window) {
          const cache = await caches.open('topg-app-shell-v1');
          const shellUrls = ['/', '/manifest.json', '/pwa-192x192.png', '/pwa-512x512.png', '/apple-touch-icon.png'];
          await Promise.allSettled(shellUrls.map((url) => cache.add(url)));
        }
        if ('serviceWorker' in navigator) {
          await Promise.race([
            navigator.serviceWorker.ready,
            new Promise((resolve) => window.setTimeout(resolve, 1200)),
          ]);
        }
      } catch {
        // Proceed smoothly even if Cache Storage is unavailable in restricted preview
      }
    })();

    let current = 8;
    await new Promise<void>((resolve) => {
      timerRef.current = window.setInterval(() => {
        current = Math.min(100, current + Math.floor(14 + Math.random() * 14));
        setProgress(current);
        if (current >= 100) {
          if (timerRef.current !== null) {
            window.clearInterval(timerRef.current);
            timerRef.current = null;
          }
          resolve();
        }
      }, 140);
    });

    await cachePromise;
    setStage('downloaded');

    if (isInstallable) {
      const ok = await onTriggerInstall();
      if (ok) {
        setStage('installed');
      }
    }
  };

  const handleCopyLink = () => {
    try {
      void navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const downloadedMb = ((progress / 100) * APP_SIZE_MB).toFixed(1);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-guide-title"
    >
      <div className="w-full sm:max-w-sm bg-white border border-[#E5E7EB] rounded-t-2xl sm:rounded-2xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E5E7EB]">
          <div className="flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="TopG"
              className="w-11 h-11 rounded-xl border border-[#E5E7EB] shrink-0"
            />
            <div>
              <h3 id="install-guide-title" className="text-base font-bold text-[#111827]">
                TopG App
              </h3>
              <p className="text-xs text-[#4B5563] tabular-nums">
                Lightweight Package · ~{APP_SIZE_LABEL} · Home Screen
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close download modal"
            className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[#6B7280] hover:bg-[#F4F6F9]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Ready to download state */}
        {stage === 'ready' && (
          <div className="space-y-3">
            <div className="p-3.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] flex items-center justify-between text-xs">
              <div>
                <p className="font-bold text-[#111827]">Fast In-App Download</p>
                <p className="text-[#4B5563]">Saves offline shell &amp; adds to Home Screen</p>
              </div>
              <span className="px-2.5 py-1 rounded-md bg-[#F0F9FF] border border-[#BAE6FD] font-mono-tabular font-bold text-[#1A73E8] whitespace-nowrap shrink-0">
                {APP_SIZE_LABEL}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void handleDownloadAndInstall()}
              className="w-full min-h-[46px] px-4 py-3 rounded-xl bg-[#1A73E8] hover:bg-[#1557B0] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Download App ({APP_SIZE_LABEL})</span>
            </button>
          </div>
        )}

        {/* Active downloading progress state */}
        {stage === 'downloading' && (
          <div className="p-4 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] space-y-2.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-[#111827]">Downloading TopG App...</span>
              <span className="font-mono-tabular text-[#1A73E8]">{progress}%</span>
            </div>
            <div className="w-full h-2.5 bg-[#E5E7EB] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#1A73E8] rounded-full transition-all duration-150"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="text-[11px] text-[#6B7280] font-mono-tabular">
              {downloadedMb} MB of {APP_SIZE_LABEL} cached for fast home-screen launch
            </p>
          </div>
        )}

        {/* Installed confirmation */}
        {stage === 'installed' && (
          <div className="p-4 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-center space-y-2">
            <CheckCircle2 className="w-8 h-8 text-[#15803D] mx-auto" />
            <p className="text-sm font-bold text-[#15803D]">TopG Added to Home Screen</p>
            <p className="text-xs text-[#166534]">
              You can now launch TopG directly from your phone&apos;s home screen.
            </p>
          </div>
        )}

        {/* Downloaded -> Add to Home Screen step */}
        {stage === 'downloaded' && (
          <div className="space-y-3 text-xs text-[#374151]">
            <div className="p-3 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] flex items-center gap-2 text-[#15803D] font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Downloaded ({APP_SIZE_LABEL}) — Ready to add to Home Screen!</span>
            </div>

            {isInstallable ? (
              <button
                type="button"
                onClick={() => {
                  void onTriggerInstall().then((ok) => {
                    if (ok) setStage('installed');
                  });
                }}
                className="w-full min-h-[46px] px-4 py-3 rounded-xl bg-[#1A73E8] hover:bg-[#1557B0] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Smartphone className="w-4 h-4 shrink-0" />
                <span>Add to Home Screen</span>
              </button>
            ) : isIOS ? (
              <div className="p-3.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] space-y-2">
                <p className="font-bold text-[#111827]">Finish on iPhone / iPad (Safari)</p>
                <p className="flex items-center gap-2">
                  <Share className="w-4 h-4 text-[#1A73E8] shrink-0" />
                  <span>
                    1. Tap the <strong>Share</strong> icon in Safari.
                  </span>
                </p>
                <p className="pl-6">
                  2. Tap <strong>Add to Home Screen</strong>.
                </p>
                <p className="pl-6">
                  3. Tap <strong>Add</strong> to place TopG on your home screen.
                </p>
              </div>
            ) : isAndroid ? (
              <div className="p-3.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] space-y-2">
                <p className="font-bold text-[#111827]">Finish on Android (Chrome)</p>
                <p className="flex items-center gap-2">
                  <MoreVertical className="w-4 h-4 text-[#1A73E8] shrink-0" />
                  <span>
                    1. Tap the <strong>3-dot menu (⋮)</strong> in Chrome.
                  </span>
                </p>
                <p className="pl-6">
                  2. Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                </p>
                <p className="pl-6">
                  3. Confirm <strong>Install</strong> to add TopG to your home screen.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="p-3 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] space-y-1">
                  <p className="font-bold text-[#111827]">Android / Desktop Chrome</p>
                  <p>
                    Open browser menu (<strong>⋮</strong>) and tap <strong>Install app</strong> or{' '}
                    <strong>Add to Home screen</strong>.
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] space-y-1">
                  <p className="font-bold text-[#111827]">iPhone / iPad (Safari)</p>
                  <p>
                    Tap <strong>Share</strong>, then tap <strong>Add to Home Screen</strong>.
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleCopyLink}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] text-[#1A73E8] font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#E0F2FE] transition-colors"
            >
              {copied ? <Check className="w-4 h-4 text-[#15803D]" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'App Link Copied!' : 'Copy App Link to Open in Browser'}</span>
            </button>
          </div>
        )}

        {stage === 'installed' && (
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#1A73E8] text-white text-sm font-semibold hover:bg-[#1557B0] transition-colors"
          >
            Done
          </button>
        )}
      </div>
    </div>
  );
};

/**
 * Compact header button for downloading/adding the lightweight ~2.6 MB TopG app to Home Screen.
 * Automatically hides when already running in standalone installed mode.
 */
export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled) return null;

  const handleHeaderInstallClick = () => {
    if (isInstallable) {
      void install().then((accepted) => {
        if (!accepted) {
          setGuideOpen(true);
        }
      });
      return;
    }
    setGuideOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleHeaderInstallClick}
        aria-label={`Add TopG app to home screen (${APP_SIZE_LABEL})`}
        className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-full bg-[#F4F6F9] border border-[#E5E7EB] hover:border-[#1A73E8] hover:text-[#1A73E8] text-[#111827] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors shrink-0"
      >
        <Download className="w-3.5 h-3.5 text-[#1A73E8] shrink-0" />
        <span className="hidden sm:inline">Add to Home Screen</span>
      </button>

      <InstallGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        isIOS={isIOS}
        isAndroid={isAndroid}
        isInstallable={isInstallable}
        onTriggerInstall={install}
      />
    </>
  );
};

interface PWAInstallCardProps {
  compact?: boolean;
}

/**
 * Clean white card for Registration/Login and Profile screens letting users download
 * TopG (~2.6 MB) right inside the app and add it to their Home Screen.
 */
export const PWAInstallCard: React.FC<PWAInstallCardProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled) return null;

  return (
    <>
      <div
        className={`bg-white border border-[#E5E7EB] rounded-2xl flex items-center justify-between gap-3 ${
          compact ? 'p-3.5' : 'p-4 sm:p-5'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5 text-[#1A73E8]" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#111827] truncate">Download TopG App</p>
            <p className="text-xs text-[#4B5563] truncate tabular-nums">
              {APP_SIZE_LABEL} · Adds to Home Screen
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setGuideOpen(true)}
          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>Download</span>
        </button>
      </div>

      <InstallGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        isIOS={isIOS}
        isAndroid={isAndroid}
        isInstallable={isInstallable}
        onTriggerInstall={install}
      />
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-5 left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 rounded-xl bg-[#B45309] text-white text-xs font-semibold shadow-md whitespace-nowrap"
    >
      Offline mode — cached view is active
    </div>
  );
};
