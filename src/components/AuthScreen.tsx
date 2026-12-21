import React, { useState } from 'react';
import { ChevronDown, Lock, Phone, UserPlus } from 'lucide-react';
import { useTopG } from '../store/topgStore';
import type { CountryCode } from '../types';
import { COUNTRIES } from '../utils/pricing';
import { CountryPickerModal } from './CountryPicker';
import { PWAInstallCard } from './PWAInstallButton';
import { TOPG_LOGO_SRC, TopGLogo } from './TopGLogo';

export const AuthScreen: React.FC = () => {
  const {
    registerWithMobile,
    loginWithMobile,
    loginAsGuest,
    loginWithGoogle,
  } = useTopG();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [countryCode, setCountryCode] = useState<CountryCode>('IN');
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res =
        mode === 'register'
          ? await registerWithMobile(mobile, password, countryCode)
          : await loginWithMobile(mobile, password, countryCode);
      if (!res.ok && res.error) {
        setError(res.error);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuestSignIn = async () => {
    setError(null);
    setGuestLoading(true);
    try {
      const res = await loginAsGuest(countryCode);
      if (!res.ok && res.error) {
        setError(res.error);
      }
    } finally {
      setGuestLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      const res = await loginWithGoogle(countryCode);
      if (!res.ok && res.error) {
        setError(res.error);
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const selectedMeta = COUNTRIES[countryCode];

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col">
      {/* Compact native app header */}
      <header className="bg-white border-b border-[#E5E7EB]">
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <TopGLogo compact />
          <button
            type="button"
            onClick={() => setCountryPickerOpen(true)}
            aria-label={`Select country, currently ${selectedMeta.name} (${selectedMeta.dialCode})`}
            className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[#F4F6F9] border border-[#E5E7EB] hover:border-[#1A73E8] text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <span aria-hidden="true">{selectedMeta.flag}</span>
            <span className="max-w-[110px] truncate">{selectedMeta.name}</span>
            <span className="font-mono-tabular text-[#4B5563]">{selectedMeta.dialCode}</span>
            <ChevronDown className="w-3.5 h-3.5 text-[#6B7280] shrink-0" />
          </button>
        </div>
      </header>

      {/* Direct functional Login / Register / Guest screen (zero marketing fluff) */}
      <main className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-sm space-y-3">
          <div className="w-full bg-white border border-[#E5E7EB] rounded-2xl p-6">
          <div className="mb-4 text-center">
            <div className="relative w-32 aspect-[3/4] mx-auto overflow-hidden bg-white">
              <img
                src={TOPG_LOGO_SRC}
                alt="TopG — Voice & Audio Platform"
                className="w-full h-full object-contain scale-[1.85] origin-center pointer-events-none select-none mix-blend-multiply"
              />
            </div>
            <h1 className="mt-1 text-lg font-bold text-[#111827]">
              {mode === 'login' ? 'Sign in to TopG' : 'Create TopG account'}
            </h1>
            <p className="mt-0.5 text-xs text-[#6B7280]">
              Enter your mobile number or continue as Guest.
            </p>
            <p className="mt-2 px-2.5 py-1.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-[11px] font-semibold text-[#15803D]">
              New users get 5 Free Diamonds (5 mins trial) · Country locks after login
            </p>
          </div>

          {/* Login / Register Switch */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4F6F9] rounded-xl border border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white text-[#1A73E8] border border-[#E5E7EB]'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-white text-[#1A73E8] border border-[#E5E7EB]'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Register
            </button>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
            <div>
              <label htmlFor="mobile-input" className="block text-xs font-semibold text-[#374151] mb-1.5">
                Mobile Number
              </label>
              <div className="flex items-center border border-[#E5E7EB] rounded-xl overflow-hidden focus-within:border-[#1A73E8] bg-white">
                <button
                  type="button"
                  onClick={() => setCountryPickerOpen(true)}
                  aria-label={`Change country code, currently ${selectedMeta.name} ${selectedMeta.dialCode}`}
                  className="min-h-[44px] px-3 py-2.5 bg-[#F4F6F9] hover:bg-[#E8F0FE] border-r border-[#E5E7EB] text-xs font-semibold text-[#111827] whitespace-nowrap tabular-nums inline-flex items-center gap-1 transition-colors shrink-0"
                >
                  <span aria-hidden="true">{selectedMeta.flag}</span>
                  <span>{selectedMeta.dialCode}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-[#6B7280]" />
                </button>
                <div className="flex items-center flex-1 px-3 min-w-0">
                  <Phone className="w-4 h-4 text-[#6B7280] mr-2 shrink-0" />
                  <input
                    id="mobile-input"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    placeholder="10-digit mobile number"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value.replace(/[^\d+\s-]/g, '').slice(0, 14))}
                    className="w-full py-2.5 text-sm text-[#111827] placeholder-[#9CA3AF] focus:outline-none tabular-nums"
                    required
                  />
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="password-input" className="block text-xs font-semibold text-[#374151] mb-1.5">
                Password
              </label>
              <div className="flex items-center border border-[#E5E7EB] rounded-xl px-3 focus-within:border-[#1A73E8] bg-white">
                <Lock className="w-4 h-4 text-[#6B7280] mr-2 shrink-0" />
                <input
                  id="password-input"
                  type="password"
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  placeholder={mode === 'register' ? 'Create password (min 4 chars)' : 'Enter password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full py-3 text-sm text-[#111827] placeholder-[#9CA3AF] focus:outline-none"
                  required
                />
              </div>
            </div>

            {error && (
              <div role="alert" className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#B91C1C]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || guestLoading || googleLoading}
              className="w-full min-h-[46px] px-4 py-3 rounded-xl bg-[#1A73E8] text-white text-sm font-semibold hover:bg-[#1557B0] active:scale-[0.99] transition-all whitespace-nowrap disabled:opacity-60"
            >
              {submitting
                ? mode === 'register'
                  ? 'Saving to Cloud...'
                  : 'Signing in...'
                : mode === 'register'
                  ? 'Register'
                  : 'Login'}
            </button>
          </form>

          {/* Divider */}
          <div className="my-5 flex items-center gap-3">
            <div className="flex-1 h-px bg-[#E5E7EB]" />
            <span className="text-xs font-medium text-[#6B7280]">or</span>
            <div className="flex-1 h-px bg-[#E5E7EB]" />
          </div>

          {/* Guest & Google Sign-In */}
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={guestLoading || submitting || googleLoading}
              onClick={() => void handleGuestSignIn()}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F4F6F9] border border-[#E5E7EB] text-[#111827] text-sm font-semibold hover:bg-[#E5E7EB]/60 transition-colors flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-60"
            >
              <UserPlus className="w-4 h-4 text-[#1A73E8]" />
              <span>{guestLoading ? 'Creating Guest in Cloud...' : 'Instant Guest Login'}</span>
            </button>

            <button
              type="button"
              disabled={googleLoading || submitting || guestLoading}
              onClick={() => void handleGoogleSignIn()}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white border border-[#E5E7EB] text-[#374151] text-sm font-medium hover:bg-[#F9FAFB] transition-colors flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-60"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                <path fill="#34A853" d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z" />
                <path fill="#FBBC05" d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z" />
                <path fill="#EA4335" d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
              </svg>
              <span>{googleLoading ? 'Connecting...' : 'Continue with Google'}</span>
            </button>
          </div>
          </div>
          <PWAInstallCard compact />
        </div>
      </main>
      <CountryPickerModal
        open={countryPickerOpen}
        selectedCode={countryCode}
        onSelect={setCountryCode}
        onClose={() => setCountryPickerOpen(false)}
      />
    </div>
  );
};
