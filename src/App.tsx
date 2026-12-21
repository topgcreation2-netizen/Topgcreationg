/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  Compass,
  Plus,
  ShieldCheck,
  Sparkles,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import { AllGirlsTab } from './components/AllGirlsTab';
import { AuthScreen } from './components/AuthScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FriendsTab } from './components/FriendsTab';
import { HostAlertBanner } from './components/HostAlertBanner';
import { HostDashboard } from './components/HostDashboard';
import { LiveCallModal } from './components/LiveCallModal';
import { ProfileSetupModal } from './components/ProfileSetupModal';
import { ProfileTab } from './components/ProfileTab';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { RechargeModal } from './components/RechargeModal';
import { SuperAdminPanel } from './components/SuperAdminPanel';
import { DiamondIcon, TopGLogo } from './components/TopGLogo';
import { VirtualizedHostList } from './components/VirtualizedHostList';
import { isSuperAdminAccount, TopGProvider, useTopG } from './store/topgStore';
import type { CallType, HostDirectoryItem } from './types';

type NavTab = 'explore' | 'all_girls' | 'friends' | 'host' | 'admin' | 'profile';

const TopGWorkspace: React.FC = () => {
  const {
    currentUser,
    loadingSession,
    cloudError,
    incomingPendingRequests,
    paymentRequests,
    toastMessage,
    clearToast,
    startCall,
    showToast,
  } = useTopG();

  const [activeTab, setActiveTab] = useState<NavTab>('explore');
  const [rechargeOpen, setRechargeOpen] = useState(false);
  const [rechargeReason, setRechargeReason] = useState<string | undefined>(undefined);

  const isHost = currentUser?.gender === 'Female';
  const isAdmin = isSuperAdminAccount(currentUser);

  // Land directly on Explore on login, and strictly lock out Admin/Host tabs when unauthorized
  useEffect(() => {
    if (!currentUser) {
      setActiveTab('explore');
      return;
    }
    if (!isAdmin && activeTab === 'admin') {
      setActiveTab('explore');
    } else if (!isHost && activeTab === 'host') {
      setActiveTab('explore');
    }
  }, [currentUser?.uid, isAdmin, isHost, activeTab]);

  if (loadingSession && !currentUser) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center p-4">
        <div className="bg-white border border-[#E5E7EB] rounded-2xl px-6 py-5 text-center space-y-2">
          <TopGLogo compact />
          <p className="text-xs font-medium text-[#4B5563]">Syncing account from Cloud Firestore...</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <>
        <AuthScreen />
        <OfflineIndicator />
        {toastMessage && (
          <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#111827] text-white text-xs font-medium shadow-md">
            {toastMessage}
          </div>
        )}
      </>
    );
  }

  const handleCallHost = (host: HostDirectoryItem, callType: CallType) => {
    const res = startCall(host, callType);
    if (!res.ok) {
      if (res.reason === 'insufficient_diamonds' && !isHost) {
        setRechargeReason(
          currentUser.freeMinutesUsed
            ? 'Your 5-minute free trial has ended. Recharge Diamonds via the Diamond Store to continue calling.'
            : `You need at least 1 Diamond to start a ${callType} call with ${host.name}. Recharge now to continue.`
        );
        setRechargeOpen(true);
      } else if (res.reason === 'banned') {
        showToast('This Host account is currently unavailable.');
      }
    }
  };

  const pendingPaymentCount = paymentRequests.filter((r) => r.status === 'pending').length;

  const navItems: { id: NavTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'explore', label: 'Explore', icon: <Compass className="w-5 h-5" /> },
    { id: 'all_girls', label: 'All Girls', icon: <Sparkles className="w-5 h-5" /> },
    {
      id: 'friends',
      label: 'Friends',
      icon: <Users className="w-5 h-5" />,
      badge: incomingPendingRequests.length,
    },
    ...(isHost
      ? [{ id: 'host' as const, label: 'Host', icon: <Wallet className="w-5 h-5" /> }]
      : []),
    ...(isAdmin
      ? [
          {
            id: 'admin' as const,
            label: 'Admin',
            icon: <ShieldCheck className="w-5 h-5" />,
            badge: pendingPaymentCount,
          },
        ]
      : []),
    { id: 'profile', label: 'Profile', icon: <User className="w-5 h-5" /> },
  ];

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col pb-20 md:pb-8">
      {/* Compact Sticky Top Header (56px height, strict bright Light Theme) */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#E5E7EB]">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 h-14 flex items-center justify-between gap-3">
          {/* Zone 1: TopG Brand Mark */}
          <button
            type="button"
            onClick={() => setActiveTab('explore')}
            className="focus:outline-none"
            aria-label="Go to Explore Hosts"
          >
            <TopGLogo compact />
          </button>

          {/* Zone 2: Clean Desktop Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative py-4 whitespace-nowrap transition-colors inline-flex items-center gap-1.5 ${
                    active
                      ? 'text-[#1A73E8]'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.badge ? (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-bold flex items-center justify-center font-mono-tabular">
                      {item.badge}
                    </span>
                  ) : null}
                  {active && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#1A73E8]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: App Install Button & Diamond Balance Pill (Diamond pill hidden for Female Hosts) */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            {!isHost && (
              <button
                type="button"
                onClick={() => {
                  setRechargeReason(undefined);
                  setRechargeOpen(true);
                }}
                className="min-h-[38px] pl-2.5 pr-1.5 py-1 rounded-full bg-[#F0F9FF] border border-[#BAE6FD] hover:border-[#00A8E8] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                aria-label="Diamond balance and recharge"
              >
                <DiamondIcon size={16} />
                <span className="text-sm font-bold text-[#111827] font-mono-tabular">
                  {currentUser.diamondBalance}
                </span>
                <span className="w-6 h-6 rounded-full bg-[#1A73E8] text-white flex items-center justify-center">
                  <Plus className="w-3.5 h-3.5" />
                </span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3.5 sm:px-6 pt-4 space-y-5">
        {cloudError && (
          <div
            role="alert"
            className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]"
          >
            {cloudError}
          </div>
        )}
        <HostAlertBanner onOpenFriends={() => setActiveTab('friends')} />
        {activeTab === 'explore' && <VirtualizedHostList onCallHost={handleCallHost} />}
        {activeTab === 'all_girls' && <AllGirlsTab />}
        {activeTab === 'friends' && <FriendsTab onCallHost={handleCallHost} />}
        {activeTab === 'host' && isHost && <HostDashboard />}
        {activeTab === 'admin' && isAdmin && <SuperAdminPanel />}
        {activeTab === 'profile' && (
          <ProfileTab
            onOpenRecharge={() => {
              setRechargeReason(undefined);
              setRechargeOpen(true);
            }}
            onOpenAdmin={() => setActiveTab('admin')}
            onOpenHostDashboard={() => setActiveTab('host')}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Navigation Bar (Compact 58px height) */}
      <nav
        aria-label="Primary navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-[#E5E7EB]"
      >
        <div
          className="grid h-[58px] items-center"
          style={{ gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))` }}
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? 'text-[#1A73E8]' : 'text-[#6B7280]'
                }`}
              >
                <div className="relative">
                  {item.icon}
                  {item.badge ? (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-bold flex items-center justify-center font-mono-tabular">
                      {item.badge}
                    </span>
                  ) : null}
                </div>
                <span className="text-[11px] font-semibold leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals & Active Call Overlay */}
      <ProfileSetupModal />
      {!isHost && (
        <RechargeModal
          open={rechargeOpen}
          onClose={() => setRechargeOpen(false)}
          onOpenWalletHistory={() => setActiveTab('profile')}
          reason={rechargeReason}
        />
      )}
      <LiveCallModal
        onInsufficientDiamonds={() => {
          if (isHost) return;
          setRechargeReason(
            'Your free minutes and Diamond balance reached 0. Recharge Diamonds to continue talking.'
          );
          setRechargeOpen(true);
        }}
      />

      <OfflineIndicator />

      {/* Crisp Notification Toast */}
      {toastMessage && (
        <div
          role="status"
          onClick={clearToast}
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-sm w-[calc(100%-2rem)] px-4 py-3 rounded-xl bg-[#111827] text-white text-xs font-medium text-center cursor-pointer shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <TopGProvider>
        <TopGWorkspace />
      </TopGProvider>
    </ErrorBoundary>
  );
}
