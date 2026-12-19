import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useTopG } from '../store/topgStore';
import type { CountryCode, PaymentRequestRecord } from '../types';
import {
  COUNTRIES,
  COUNTRY_LIST,
  formatInr,
  formatLocalPrice,
  getCountryPackPrice,
} from '../utils/pricing';
import { formatPaymentTimestamp } from '../utils/time';
import { DiamondIcon } from './TopGLogo';

interface RechargeModalProps {
  open: boolean;
  onClose: () => void;
  onOpenWalletHistory?: () => void;
  reason?: string;
}

const PACK_MULTIPLIERS = [
  { mult: 1, label: 'Starter Pack' },
  { mult: 2, label: 'Popular' },
  { mult: 5, label: 'Value Pack' },
  { mult: 10, label: 'Max Talktime' },
];

const PAYMENT_SESSION_SECONDS = 5 * 60; // 5-minute payment session timer
const MERCHANT_UPI_ID = 'topg.payments@okaxis';

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const RechargeModal: React.FC<RechargeModalProps> = ({
  open,
  onClose,
  onOpenWalletHistory,
  reason,
}) => {
  const { currentUser, pricing, submitPaymentRequest, updateCountry } = useTopG();
  const [selectedCountry, setSelectedCountry] = useState<CountryCode>(
    currentUser?.countryCode ?? 'IN'
  );
  const [selectedMult, setSelectedMult] = useState<number>(1);
  const [step, setStep] = useState<'select_pack' | 'enter_utr' | 'submitted'>('select_pack');
  const [secondsLeft, setSecondsLeft] = useState<number>(PAYMENT_SESSION_SECONDS);
  const [utr, setUtr] = useState('');
  const [paymentTimeNote, setPaymentTimeNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState<PaymentRequestRecord | null>(null);

  // Sync country and reset modal cleanly whenever opened
  useEffect(() => {
    if (!open) return;
    setSelectedCountry(currentUser?.countryCode ?? 'IN');
    setStep('select_pack');
    setSecondsLeft(PAYMENT_SESSION_SECONDS);
    setUtr('');
    setPaymentTimeNote('');
    setErrorMsg(null);
    setSubmittedRecord(null);
  }, [open, currentUser?.countryCode]);

  // Subtle 5-minute payment session countdown active on the UPI UTR step
  useEffect(() => {
    if (!open || step !== 'enter_utr') return;
    if (secondsLeft <= 0) return;

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, step, secondsLeft]);

  if (!open || !currentUser) return null;

  const basePackDiamonds = pricing.diamondPackSize;
  const basePackPrice = getCountryPackPrice(selectedCountry, pricing);
  const activeCountryMeta = COUNTRIES[selectedCountry];
  const selectedDiamonds = basePackDiamonds * selectedMult;
  const selectedLocalPrice = basePackPrice * selectedMult;
  const selectedInrPrice = Number(
    (selectedLocalPrice * activeCountryMeta.inrExchangeRate).toFixed(2)
  );
  const sessionExpired = secondsLeft <= 0;

  const handleCountryChange = (code: CountryCode) => {
    setSelectedCountry(code);
    void updateCountry(code);
  };

  const handleProceedToPayment = () => {
    setSecondsLeft(PAYMENT_SESSION_SECONDS);
    setErrorMsg(null);
    setStep('enter_utr');
  };

  const handleRestartSession = () => {
    setSecondsLeft(PAYMENT_SESSION_SECONDS);
    setErrorMsg(null);
  };

  const handleCopyUpi = () => {
    try {
      void navigator.clipboard.writeText(MERCHANT_UPI_ID);
      setCopiedUpi(true);
      window.setTimeout(() => setCopiedUpi(false), 1800);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const handleSubmitUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (sessionExpired) {
      setErrorMsg('Payment session timed out. Please start a fresh 5-minute session.');
      return;
    }

    const cleanUtr = utr.replace(/\D/g, '').trim();
    if (!/^\d{12}$/.test(cleanUtr)) {
      setErrorMsg('Please enter the exact 12-digit numeric UPI UTR / Reference Number.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitPaymentRequest({
        packMultiplier: selectedMult,
        countryCode: selectedCountry,
        utr: cleanUtr,
        paymentTimeNote: paymentTimeNote.trim(),
      });
      if (!res.ok) {
        setErrorMsg(res.error ?? 'Could not submit payment request.');
        return;
      }
      setSubmittedRecord(res.record ?? null);
      setStep('submitted');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="recharge-modal-title"
    >
      <div className="w-full sm:max-w-lg bg-white border border-[#E5E7EB] rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-[#E5E7EB]">
          <div className="flex items-center gap-2 min-w-0">
            {step === 'enter_utr' && (
              <button
                type="button"
                onClick={() => {
                  setStep('select_pack');
                  setErrorMsg(null);
                }}
                aria-label="Back to packs"
                className="min-w-[36px] min-h-[36px] -ml-1 rounded-lg flex items-center justify-center text-[#4B5563] hover:bg-[#F4F6F9]"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <DiamondIcon size={22} />
            <h2 id="recharge-modal-title" className="text-lg font-bold text-[#111827] truncate">
              {step === 'select_pack'
                ? 'Buy TopG Diamonds'
                : step === 'enter_utr'
                  ? 'Complete UPI Payment'
                  : 'Payment Submitted'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close recharge modal"
            className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-[#6B7280] hover:bg-[#F4F6F9] hover:text-[#111827] shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* STEP 1: SELECT PACK */}
        {step === 'select_pack' && (
          <>
            {reason && (
              <div className="mt-4 p-3 rounded-xl bg-[#FEF7E0] border border-[#FDE68A] text-xs font-medium text-[#92400E]">
                {reason}
              </div>
            )}

            <div className="mt-4 flex items-center justify-between text-sm text-[#4B5563]">
              <span>
                Balance:{' '}
                <strong className="text-[#111827] font-mono-tabular">
                  {currentUser.diamondBalance} Diamonds
                </strong>
              </span>
              <span className="text-xs font-medium text-[#1A73E8]">1 Diamond = 1 Min Call</span>
            </div>

            <div className="mt-4">
              <span className="block text-xs font-semibold text-[#4B5563] mb-2">
                Select Billing Country
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {COUNTRY_LIST.map((c) => (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => handleCountryChange(c.code)}
                    className={`min-h-[42px] px-2.5 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
                      selectedCountry === c.code
                        ? 'border-[#1A73E8] bg-[#E8F0FE] text-[#1A73E8]'
                        : 'border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F9FAFB]'
                    }`}
                  >
                    {c.flag} {c.code} ({c.currency})
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3">
              {PACK_MULTIPLIERS.map((pack) => {
                const totalDiamonds = basePackDiamonds * pack.mult;
                const totalPrice = basePackPrice * pack.mult;
                const isSelected = selectedMult === pack.mult;
                return (
                  <button
                    key={pack.mult}
                    type="button"
                    onClick={() => setSelectedMult(pack.mult)}
                    className={`text-left p-4 rounded-xl border transition-colors ${
                      isSelected
                        ? 'border-[#1A73E8] bg-[#F0F7FF]'
                        : 'border-[#E5E7EB] bg-white hover:border-[#D1D5DB]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[#6B7280]">{pack.label}</span>
                      {isSelected && <Check className="w-4 h-4 text-[#1A73E8]" />}
                    </div>
                    <div className="mt-2 flex items-center gap-1.5">
                      <DiamondIcon size={18} />
                      <span className="text-xl font-bold text-[#111827] font-mono-tabular">
                        {totalDiamonds}
                      </span>
                    </div>
                    <div className="mt-2 text-sm font-semibold text-[#1A73E8] font-mono-tabular">
                      {formatLocalPrice(selectedCountry, totalPrice)}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#6B7280] tabular-nums">
                      {totalDiamonds} mins voice or video
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleProceedToPayment}
              className="mt-6 w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#1A73E8] text-white text-sm font-semibold hover:bg-[#1557B0] active:scale-[0.99] transition-all"
            >
              Pay {formatLocalPrice(selectedCountry, selectedLocalPrice)} via UPI
            </button>
          </>
        )}

        {/* STEP 2: 5-MINUTE SESSION TIMER + 12-DIGIT UTR SUBMISSION */}
        {step === 'enter_utr' && (
          <form onSubmit={(e) => void handleSubmitUtr(e)} className="mt-4 space-y-4">
            {/* Subtle 5-Minute Payment Session Timer */}
            <div
              className={`px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                sessionExpired
                  ? 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                  : secondsLeft <= 60
                    ? 'bg-[#FEF7E0] border-[#FDE68A] text-[#B45309]'
                    : 'bg-[#F4F6F9] border-[#E5E7EB] text-[#4B5563]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Clock className="w-4 h-4 shrink-0" />
                <span className="font-medium truncate">
                  {sessionExpired ? 'Payment session expired' : 'Payment session timer'}
                </span>
              </div>
              {sessionExpired ? (
                <button
                  type="button"
                  onClick={handleRestartSession}
                  className="inline-flex items-center gap-1 font-semibold text-[#1A73E8] whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reset 05:00</span>
                </button>
              ) : (
                <span className="font-mono-tabular font-bold text-sm shrink-0">
                  {formatCountdown(secondsLeft)}
                </span>
              )}
            </div>

            {/* Order & Merchant UPI Details */}
            <div className="p-4 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="text-xs text-[#6B7280] block">Selected Pack</span>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    <DiamondIcon size={16} />
                    <span className="text-base font-bold text-[#111827] font-mono-tabular">
                      {selectedDiamonds} Diamonds
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs text-[#6B7280] block">Amount Payable</span>
                  <span className="text-base font-bold text-[#1A73E8] font-mono-tabular">
                    {formatLocalPrice(selectedCountry, selectedLocalPrice)}
                  </span>
                  {selectedCountry !== 'IN' && (
                    <span className="block text-[11px] text-[#6B7280] font-mono-tabular">
                      ≈ {formatInr(selectedInrPrice)}
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-[#E5E7EB] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[11px] font-medium text-[#6B7280] block">
                    Pay to UPI ID (PhonePe / GPay / Paytm)
                  </span>
                  <span className="text-sm font-bold font-mono-tabular text-[#111827] truncate block">
                    {MERCHANT_UPI_ID}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyUpi}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white border border-[#E5E7EB] text-xs font-semibold text-[#1A73E8] hover:bg-[#E8F0FE] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  {copiedUpi ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedUpi ? 'Copied' : 'Copy UPI'}</span>
                </button>
              </div>
            </div>

            {/* Strictly 12-Digit Numeric UTR Input */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="upi-utr-input" className="text-xs font-bold text-[#111827]">
                  12-Digit UPI UTR / Reference Number <span className="text-[#DC2626]">*</span>
                </label>
                <span
                  className={`text-[11px] font-mono-tabular font-semibold ${
                    utr.length === 12 ? 'text-[#15803D]' : 'text-[#6B7280]'
                  }`}
                >
                  {utr.length} / 12 digits
                </span>
              </div>
              <input
                id="upi-utr-input"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                maxLength={12}
                value={utr}
                onChange={(e) => {
                  const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 12);
                  setUtr(digitsOnly);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="Enter 12-digit UTR (e.g., 435219804712)"
                className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-white border border-[#E5E7EB] text-base font-mono-tabular font-semibold tracking-wider text-[#111827] placeholder-[#9CA3AF] placeholder:font-sans placeholder:tracking-normal placeholder:text-sm focus:outline-none focus:border-[#1A73E8]"
                required
              />
              <p className="mt-1 text-[11px] text-[#6B7280]">
                Find the 12-digit UTR / UPI Ref No. in your payment app receipt. Duplicate UTRs are
                blocked automatically.
              </p>
            </div>

            {/* Optional Payment Time Confirmation Note */}
            <div>
              <label htmlFor="upi-time-note" className="block text-xs font-semibold text-[#374151] mb-1.5">
                Payment Time Note <span className="text-[#6B7280] font-normal">(Optional)</span>
              </label>
              <input
                id="upi-time-note"
                type="text"
                maxLength={80}
                value={paymentTimeNote}
                onChange={(e) => setPaymentTimeNote(e.target.value)}
                placeholder="e.g., Paid at 06:55 PM via PhonePe"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-[#E5E7EB] text-sm text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:border-[#1A73E8]"
              />
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex items-start gap-2 text-xs font-semibold text-[#B91C1C]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || sessionExpired || utr.length !== 12}
              className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#1A73E8] text-white text-sm font-semibold hover:bg-[#1557B0] active:scale-[0.99] transition-all disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{submitting ? 'Checking UTR & Submitting...' : 'Submit UTR for Verification'}</span>
            </button>
          </form>
        )}

        {/* STEP 3: SUBMITTED CONFIRMATION */}
        {step === 'submitted' && submittedRecord && (
          <div className="mt-5 space-y-4">
            <div className="p-4 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5" />
              <div className="text-xs text-[#166534] space-y-1">
                <p className="text-sm font-bold text-[#14532D]">Payment Proof Submitted</p>
                <p>
                  Your UTR has been logged with exact server timestamp. Diamonds will be added to
                  your wallet as soon as verification completes.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6B7280]">Status</span>
                <span className="px-2.5 py-0.5 rounded-md bg-[#FEF7E0] border border-[#FDE68A] text-[#B45309] font-semibold">
                  Pending Verification
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6B7280]">12-Digit UTR</span>
                <span className="font-mono-tabular font-bold text-[#111827]">
                  {submittedRecord.utr}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6B7280]">Pack &amp; Amount</span>
                <span className="font-mono-tabular font-semibold text-[#111827]">
                  {submittedRecord.diamonds} 💎 ·{' '}
                  {formatLocalPrice(submittedRecord.countryCode, submittedRecord.amountLocal)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6B7280]">Submitted At</span>
                <span className="font-mono-tabular text-[#374151]">
                  {formatPaymentTimestamp(submittedRecord.createdAt)}
                </span>
              </div>
              {submittedRecord.paymentTimeNote && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#6B7280]">Your Note</span>
                  <span className="text-[#374151] text-right truncate max-w-[200px]">
                    {submittedRecord.paymentTimeNote}
                  </span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {onOpenWalletHistory && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenWalletHistory();
                  }}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#E8F0FE] text-[#1A73E8] text-sm font-semibold hover:bg-[#D2E3FC]"
                >
                  View Wallet History
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#1A73E8] text-white text-sm font-semibold hover:bg-[#1557B0]"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
