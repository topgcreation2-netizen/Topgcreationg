import React, { useState } from 'react';
import { BadgeCheck, User } from 'lucide-react';
import { useTopG } from '../store/topgStore';
import type { Gender } from '../types';
import { COUNTRIES } from '../utils/pricing';
import { TopGLogo } from './TopGLogo';

export const ProfileSetupModal: React.FC = () => {
  const { currentUser, completeProfileSetup } = useTopG();
  const countryMeta = currentUser ? COUNTRIES[currentUser.countryCode] : COUNTRIES.IN;
  const [name, setName] = useState(currentUser?.name || '');
  const [age, setAge] = useState(String(currentUser?.age || 23));
  const [gender, setGender] = useState<Gender>(currentUser?.gender || 'Male');
  const [city, setCity] = useState(currentUser?.city || countryMeta.name);
  const [languages, setLanguages] = useState(currentUser?.languages || 'English');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!currentUser || currentUser.profileCompleted) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = name.trim();
    const numericAge = Number(age);
    if (trimmed.length < 2) {
      setError('Please enter your Name (at least 2 characters).');
      return;
    }
    if (!Number.isFinite(numericAge) || numericAge < 18 || numericAge > 99) {
      setError('Age must be between 18 and 99.');
      return;
    }

    setSaving(true);
    try {
      await completeProfileSetup({
        name: trimmed,
        age: numericAge,
        gender,
        city,
        languages,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not save profile to Cloud Firestore.';
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-setup-title"
    >
      <div className="w-full max-w-md bg-white border border-[#E5E7EB] rounded-2xl p-6 my-auto">
        <div className="flex items-center justify-between pb-4 border-b border-[#E5E7EB]">
          <TopGLogo compact />
          <span className="text-xs font-medium text-[#6B7280] font-mono-tabular">
            {currentUser.guestId || currentUser.mobile || 'New Account'}
          </span>
        </div>

        <div className="mt-4">
          <h2 id="profile-setup-title" className="text-lg font-bold text-[#111827]">
            Complete Your Profile
          </h2>
          <p className="mt-1 text-sm text-[#4B5563]">
            Your exact Name, Age, and Gender will be shown during calls and friend requests.
          </p>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
          <div>
            <label htmlFor="setup-name" className="block text-sm font-medium text-[#111827] mb-1.5">
              Full Name
            </label>
            <div className="flex items-center border border-[#E5E7EB] rounded-xl px-3 focus-within:border-[#1A73E8]">
              <User className="w-4 h-4 text-[#6B7280] mr-2 shrink-0" />
              <input
                id="setup-name"
                type="text"
                maxLength={60}
                placeholder="Enter your full name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full py-2.5 text-sm text-[#111827] placeholder-[#9CA3AF] focus:outline-none"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="setup-age" className="block text-sm font-medium text-[#111827] mb-1.5">
                Age (18+)
              </label>
              <input
                id="setup-age"
                type="number"
                min={18}
                max={99}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2.5 border border-[#E5E7EB] rounded-xl text-sm text-[#111827] font-mono-tabular focus:outline-none focus:border-[#1A73E8]"
                required
              />
            </div>
            <div>
              <label htmlFor="setup-city" className="block text-sm font-medium text-[#111827] mb-1.5">
                City
              </label>
              <input
                id="setup-city"
                type="text"
                maxLength={60}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder={countryMeta.name}
                className="w-full min-h-[44px] px-3 py-2.5 border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:outline-none focus:border-[#1A73E8]"
              />
            </div>
          </div>

          <div>
            <span className="block text-sm font-medium text-[#111827] mb-1.5">Gender</span>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setGender('Male')}
                className={`min-h-[48px] px-4 py-2.5 rounded-xl border text-sm font-semibold transition-colors ${
                  gender === 'Male'
                    ? 'border-[#1A73E8] bg-[#E8F0FE] text-[#1A73E8]'
                    : 'border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F9FAFB]'
                }`}
              >
                Male (User)
              </button>
              <button
                type="button"
                onClick={() => setGender('Female')}
                className={`min-h-[48px] px-4 py-2.5 rounded-xl border text-sm font-semibold transition-colors ${
                  gender === 'Female'
                    ? 'border-[#1A73E8] bg-[#E8F0FE] text-[#1A73E8]'
                    : 'border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F9FAFB]'
                }`}
              >
                Female (Host)
              </button>
            </div>
          </div>

          {gender === 'Female' && (
            <div className="p-3.5 rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] flex items-start gap-2.5">
              <BadgeCheck className="w-5 h-5 text-[#1A73E8] shrink-0 mt-0.5" />
              <div className="text-xs text-[#0C4A6E] leading-relaxed">
                <p className="font-semibold text-[#111827]">Automatic Special Host ID</p>
                <p className="mt-0.5">
                  Registering as Female automatically assigns your unique Special Host ID (e.g.,{' '}
                  <span className="font-mono-tabular font-semibold">TG-1001</span>) linked to your
                  mobile number and unlocks the Host Earnings Dashboard (₹3.00/min + UPI Payouts).
                </p>
              </div>
            </div>
          )}

          {gender === 'Female' && (
            <div>
              <label htmlFor="setup-lang" className="block text-sm font-medium text-[#111827] mb-1.5">
                Spoken Languages
              </label>
              <input
                id="setup-lang"
                type="text"
                maxLength={80}
                value={languages}
                onChange={(e) => setLanguages(e.target.value)}
                placeholder="Hindi, English"
                className="w-full min-h-[44px] px-3 py-2.5 border border-[#E5E7EB] rounded-xl text-sm text-[#111827] focus:outline-none focus:border-[#1A73E8]"
              />
            </div>
          )}

          {error && (
            <div role="alert" className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#B91C1C]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[46px] px-4 py-3 rounded-xl bg-[#1A73E8] text-white text-sm font-semibold hover:bg-[#1557B0] transition-colors disabled:opacity-60"
          >
            {saving ? 'Saving Profile...' : 'Save & Continue to TopG'}
          </button>
        </form>
      </div>
    </div>
  );
};
