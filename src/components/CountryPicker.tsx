import React, { useMemo, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import type { CountryCode } from '../types';
import { COUNTRY_LIST } from '../utils/pricing';

interface CountryPickerModalProps {
  open: boolean;
  selectedCode: CountryCode;
  onSelect: (code: CountryCode) => void;
  onClose: () => void;
}

/**
 * Clean white scrollable modal listing all 14 supported countries with flag,
 * country name, dial code, and locked billing currency.
 */
export const CountryPickerModal: React.FC<CountryPickerModalProps> = ({
  open,
  selectedCode,
  onSelect,
  onClose,
}) => {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COUNTRY_LIST;
    return COUNTRY_LIST.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.dialCode.includes(q) ||
        c.currency.toLowerCase().includes(q)
    );
  }, [query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="country-picker-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-sm bg-white border border-[#E5E7EB] rounded-t-2xl sm:rounded-2xl flex flex-col max-h-[82vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between gap-2 shrink-0">
          <div>
            <h2 id="country-picker-title" className="text-sm font-bold text-[#111827]">
              Select Country &amp; Currency
            </h2>
            <p className="text-[11px] text-[#6B7280]">
              Locks your dial code and billing currency upon login
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close country selector"
            className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[#6B7280] hover:bg-[#F4F6F9]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4 py-2.5 border-b border-[#E5E7EB] bg-[#F9FAFB] shrink-0">
          <div className="flex items-center bg-white border border-[#E5E7EB] rounded-xl px-3 focus-within:border-[#1A73E8]">
            <Search className="w-4 h-4 text-[#6B7280] mr-2 shrink-0" />
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search country, +code, or currency..."
              className="w-full py-2 text-xs text-[#111827] placeholder-[#9CA3AF] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-[11px] font-semibold text-[#1A73E8] pl-1 shrink-0"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#F3F4F6] overscroll-contain">
          {filtered.length === 0 ? (
            <div className="py-8 px-4 text-center text-xs text-[#6B7280]">
              No matching country found.
            </div>
          ) : (
            filtered.map((country) => {
              const selected = country.code === selectedCode;
              return (
                <button
                  key={country.code}
                  type="button"
                  onClick={() => {
                    onSelect(country.code);
                    setQuery('');
                    onClose();
                  }}
                  className={`w-full min-h-[50px] px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                    selected ? 'bg-[#E8F0FE]/70' : 'bg-white hover:bg-[#F9FAFB]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-lg leading-none shrink-0" aria-hidden="true">
                      {country.flag}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#111827] truncate">
                        {country.name}
                      </p>
                      <p className="text-[11px] text-[#6B7280] font-mono-tabular">
                        {country.currency} ({country.symbol})
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-bold font-mono-tabular text-[#374151]">
                      {country.dialCode}
                    </span>
                    {selected && <Check className="w-4 h-4 text-[#1A73E8]" />}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
