import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { isSuperAdminAccount, useTopG } from '../store/topgStore';
import {
  calculateMinuteEconomics,
  COUNTRIES,
  formatInr,
  formatLocalPrice,
} from '../utils/pricing';
import { formatPaymentTimestamp } from '../utils/time';
import { HostAvatar } from './HostAvatar';
import { DiamondIcon } from './TopGLogo';

export const SuperAdminPanel: React.FC = () => {
  const {
    currentUser,
    allUsers,
    cloudSynced,
    hosts,
    pricing,
    payouts,
    paymentRequests,
    callHistory,
    ledger,
    loginWithGoogle,
    adminUpdatePricing,
    adminSetVideoCalling,
    adminSaveCountryPricing,
    adminUpdateHostStatus,
    adminResolvePayout,
    adminResolvePaymentRequest,
    adminResetAllTestData,
  } = useTopG();
  const [verifyingAdmin, setVerifyingAdmin] = useState(false);

  // Reset All Users & Test Data modal state
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resettingData, setResettingData] = useState(false);

  // All Members (Boys & Girls) Directory filter state
  const [memberSearch, setMemberSearch] = useState('');
  const [memberGenderFilter, setMemberGenderFilter] = useState<'all' | 'Female' | 'Male'>('all');

  // Payment Verification queue state
  const [paymentFilter, setPaymentFilter] = useState<'pending' | 'all'>('pending');
  const [copiedUtr, setCopiedUtr] = useState<string | null>(null);
  const [resolvingUtr, setResolvingUtr] = useState<string | null>(null);

  // Host Payouts queue state
  const [payoutFilter, setPayoutFilter] = useState<'pending' | 'all'>('pending');
  const [copiedPayoutId, setCopiedPayoutId] = useState<string | null>(null);
  const [resolvingPayoutId, setResolvingPayoutId] = useState<string | null>(null);

  // Host Search Engine state
  const [hostSearch, setHostSearch] = useState('');
  const [togglingVideo, setTogglingVideo] = useState(false);

  // Dynamic Pricing & Diamond Controller draft state
  const [packSize, setPackSize] = useState(pricing.diamondPackSize);
  const [indiaPrice, setIndiaPrice] = useState(pricing.indiaPriceInr);
  const [saudiPrice, setSaudiPrice] = useState(pricing.saudiPriceSar);
  const [uaePrice, setUaePrice] = useState(pricing.uaePriceAed);
  const [qatarPrice, setQatarPrice] = useState(pricing.qatarPriceQar);
  const [canadaPackSize, setCanadaPackSize] = useState(pricing.canadaPackSize ?? 10);
  const [canadaPrice, setCanadaPrice] = useState(pricing.canadaPriceCad ?? 1.49);
  const [savingCanada, setSavingCanada] = useState(false);
  const [philippinesPackSize, setPhilippinesPackSize] = useState(
    pricing.philippinesPackSize ?? 10
  );
  const [philippinesPrice, setPhilippinesPrice] = useState(pricing.philippinesPricePhp ?? 55);
  const [savingPhilippines, setSavingPhilippines] = useState(false);
  const [americaPackSize, setAmericaPackSize] = useState(pricing.americaPackSize ?? 10);
  const [americaPrice, setAmericaPrice] = useState(pricing.americaPriceUsd ?? 0.99);
  const [savingAmerica, setSavingAmerica] = useState(false);
  const [egyptPackSize, setEgyptPackSize] = useState(pricing.egyptPackSize ?? 10);
  const [egyptPrice, setEgyptPrice] = useState(pricing.egyptPriceEgp ?? 49);
  const [savingEgypt, setSavingEgypt] = useState(false);
  const [germanyPackSize, setGermanyPackSize] = useState(pricing.germanyPackSize ?? 10);
  const [germanyPrice, setGermanyPrice] = useState(pricing.germanyPriceEur ?? 0.99);
  const [savingGermany, setSavingGermany] = useState(false);
  const [ukPackSize, setUkPackSize] = useState(pricing.ukPackSize ?? 10);
  const [ukPrice, setUkPrice] = useState(pricing.ukPriceGbp ?? 0.79);
  const [savingUk, setSavingUk] = useState(false);
  const [francePackSize, setFrancePackSize] = useState(pricing.francePackSize ?? 10);
  const [francePrice, setFrancePrice] = useState(pricing.francePriceEur ?? 0.99);
  const [savingFrance, setSavingFrance] = useState(false);
  const [brazilPackSize, setBrazilPackSize] = useState(pricing.brazilPackSize ?? 10);
  const [brazilPrice, setBrazilPrice] = useState(pricing.brazilPriceBrl ?? 4.99);
  const [savingBrazil, setSavingBrazil] = useState(false);
  const [nigeriaPackSize, setNigeriaPackSize] = useState(pricing.nigeriaPackSize ?? 10);
  const [nigeriaPrice, setNigeriaPrice] = useState(pricing.nigeriaPriceNgn ?? 1490);
  const [savingNigeria, setSavingNigeria] = useState(false);
  const [tanzaniaPackSize, setTanzaniaPackSize] = useState(pricing.tanzaniaPackSize ?? 10);
  const [tanzaniaPrice, setTanzaniaPrice] = useState(pricing.tanzaniaPriceTzs ?? 2490);
  const [savingTanzania, setSavingTanzania] = useState(false);
  const [hostRate, setHostRate] = useState(pricing.hostRateInrPerMin);
  const [savingPricing, setSavingPricing] = useState(false);

  useEffect(() => {
    setPackSize(pricing.diamondPackSize);
    setIndiaPrice(pricing.indiaPriceInr);
    setSaudiPrice(pricing.saudiPriceSar);
    setUaePrice(pricing.uaePriceAed);
    setQatarPrice(pricing.qatarPriceQar);
    setCanadaPackSize(pricing.canadaPackSize ?? 10);
    setCanadaPrice(pricing.canadaPriceCad ?? 1.49);
    setPhilippinesPackSize(pricing.philippinesPackSize ?? 10);
    setPhilippinesPrice(pricing.philippinesPricePhp ?? 55);
    setAmericaPackSize(pricing.americaPackSize ?? 10);
    setAmericaPrice(pricing.americaPriceUsd ?? 0.99);
    setEgyptPackSize(pricing.egyptPackSize ?? 10);
    setEgyptPrice(pricing.egyptPriceEgp ?? 49);
    setGermanyPackSize(pricing.germanyPackSize ?? 10);
    setGermanyPrice(pricing.germanyPriceEur ?? 0.99);
    setUkPackSize(pricing.ukPackSize ?? 10);
    setUkPrice(pricing.ukPriceGbp ?? 0.79);
    setFrancePackSize(pricing.francePackSize ?? 10);
    setFrancePrice(pricing.francePriceEur ?? 0.99);
    setBrazilPackSize(pricing.brazilPackSize ?? 10);
    setBrazilPrice(pricing.brazilPriceBrl ?? 4.99);
    setNigeriaPackSize(pricing.nigeriaPackSize ?? 10);
    setNigeriaPrice(pricing.nigeriaPriceNgn ?? 1490);
    setTanzaniaPackSize(pricing.tanzaniaPackSize ?? 10);
    setTanzaniaPrice(pricing.tanzaniaPriceTzs ?? 2490);
    setHostRate(pricing.hostRateInrPerMin);
  }, [pricing]);

  const isAuthorizedAdmin = isSuperAdminAccount(currentUser);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    const digitsQ = q.replace(/\D/g, '');
    return allUsers.filter((u) => {
      if (memberGenderFilter !== 'all' && u.gender !== memberGenderFilter) return false;
      if (!q) return true;
      const meta = COUNTRIES[u.countryCode] ?? COUNTRIES.IN;
      const fullMobile = u.mobile ? `${u.dialCode || meta.dialCode} ${u.mobile}` : '';
      return (
        (u.name || '').toLowerCase().includes(q) ||
        (u.specialId || '').toLowerCase().includes(q) ||
        (u.guestId || '').toLowerCase().includes(q) ||
        u.gender.toLowerCase().includes(q) ||
        meta.name.toLowerCase().includes(q) ||
        fullMobile.toLowerCase().includes(q) ||
        (digitsQ.length >= 2 && (u.mobile || '').includes(digitsQ))
      );
    });
  }, [allUsers, memberSearch, memberGenderFilter]);

  const searchResults = useMemo(() => {
    const q = hostSearch.trim().toLowerCase();
    if (!q) return hosts;
    return hosts.filter(
      (h) =>
        h.specialId.toLowerCase().includes(q) ||
        h.name.toLowerCase().includes(q) ||
        h.mobile.includes(q)
    );
  }, [hosts, hostSearch]);

  const onlineHostsCount = useMemo(
    () => hosts.filter((h) => !h.isBanned && h.isOnline).length,
    [hosts]
  );

  const hostStatsMap = useMemo(() => {
    const map = new Map<
      string,
      {
        totalMinutes: number;
        totalSeconds: number;
        totalEarnedInr: number;
        alreadyPaidInr: number;
        pendingDueInr: number;
      }
    >();

    for (const h of hosts) {
      const hostCalls = callHistory.filter(
        (c) => c.hostUid === h.uid || (h.specialId && c.hostSpecialId === h.specialId)
      );
      const totalSeconds = hostCalls.reduce((sum, c) => sum + (Number(c.durationSeconds) || 0), 0);
      const totalMinutes = Number((totalSeconds / 60).toFixed(1));
      const earnedFromCalls = hostCalls.reduce((sum, c) => sum + (Number(c.hostEarnedInr) || 0), 0);
      const alreadyPaidInr = payouts
        .filter(
          (p) =>
            (p.status === 'paid' || p.status === 'approved') &&
            (p.hostUid === h.uid || (h.specialId && p.hostSpecialId === h.specialId))
        )
        .reduce((sum, p) => sum + (Number(p.amountInr) || 0), 0);
      const pendingDueInr = Math.max(0, Number(h.earningsInr || 0));
      const totalEarnedInr = Number(
        Math.max(alreadyPaidInr + pendingDueInr, earnedFromCalls).toFixed(2)
      );
      map.set(h.uid, {
        totalMinutes,
        totalSeconds,
        totalEarnedInr,
        alreadyPaidInr: Number(alreadyPaidInr.toFixed(2)),
        pendingDueInr: Number(pendingDueInr.toFixed(2)),
      });
    }
    return map;
  }, [hosts, callHistory, payouts]);

  const financialSummary = useMemo(() => {
    const totalRechargesInr = ledger
      .filter((t) => t.type === 'recharge')
      .reduce((acc, t) => acc + t.amountInr, 0);
    const pendingPayoutsInr = payouts
      .filter((p) => p.status === 'pending')
      .reduce((acc, p) => acc + p.amountInr, 0);
    const approvedPayoutsInr = payouts
      .filter((p) => p.status === 'paid' || p.status === 'approved')
      .reduce((acc, p) => acc + p.amountInr, 0);
    const netAdminCommissionInr = ledger.reduce((acc, t) => acc + t.adminProfitInr, 0);
    return {
      totalRechargesInr,
      pendingPayoutsInr,
      approvedPayoutsInr,
      netAdminCommissionInr,
    };
  }, [ledger, payouts]);

  if (!isAuthorizedAdmin) {
    return (
      <div className="bg-white border border-[#E5E7EB] rounded-2xl p-8 text-center max-w-md mx-auto">
        <ShieldCheck className="w-9 h-9 text-[#DC2626] mx-auto" />
        <h2 className="mt-3 text-base font-bold text-[#111827]">Restricted Area</h2>
        <p className="mt-1 text-xs text-[#4B5563]">
          You do not have permission to access this console.
        </p>
      </div>
    );
  }

  const draftPricing = {
    diamondPackSize: Math.max(1, Number(packSize) || 10),
    indiaPriceInr: Math.max(1, Number(indiaPrice) || 35),
    saudiPriceSar: Math.max(1, Number(saudiPrice) || 3),
    uaePriceAed: Math.max(1, Number(uaePrice) || 3),
    qatarPriceQar: Math.max(1, Number(qatarPrice) || 3),
    canadaPackSize: Math.max(1, Math.round(Number(canadaPackSize) || 10)),
    canadaPriceCad: Number(Math.max(0.01, Number(canadaPrice) || 1.49).toFixed(2)),
    philippinesPackSize: Math.max(1, Math.round(Number(philippinesPackSize) || 10)),
    philippinesPricePhp: Number(Math.max(0.01, Number(philippinesPrice) || 55).toFixed(2)),
    americaPackSize: Math.max(1, Math.round(Number(americaPackSize) || 10)),
    americaPriceUsd: Number(Math.max(0.01, Number(americaPrice) || 0.99).toFixed(2)),
    egyptPackSize: Math.max(1, Math.round(Number(egyptPackSize) || 10)),
    egyptPriceEgp: Number(Math.max(0.01, Number(egyptPrice) || 49).toFixed(2)),
    germanyPackSize: Math.max(1, Math.round(Number(germanyPackSize) || 10)),
    germanyPriceEur: Number(Math.max(0.01, Number(germanyPrice) || 0.99).toFixed(2)),
    ukPackSize: Math.max(1, Math.round(Number(ukPackSize) || 10)),
    ukPriceGbp: Number(Math.max(0.01, Number(ukPrice) || 0.79).toFixed(2)),
    francePackSize: Math.max(1, Math.round(Number(francePackSize) || 10)),
    francePriceEur: Number(Math.max(0.01, Number(francePrice) || 0.99).toFixed(2)),
    brazilPackSize: Math.max(1, Math.round(Number(brazilPackSize) || 10)),
    brazilPriceBrl: Number(Math.max(0.01, Number(brazilPrice) || 4.99).toFixed(2)),
    nigeriaPackSize: Math.max(1, Math.round(Number(nigeriaPackSize) || 10)),
    nigeriaPriceNgn: Number(Math.max(1, Number(nigeriaPrice) || 1490).toFixed(2)),
    tanzaniaPackSize: Math.max(1, Math.round(Number(tanzaniaPackSize) || 10)),
    tanzaniaPriceTzs: Number(Math.max(1, Number(tanzaniaPrice) || 2490).toFixed(2)),
    hostRateInrPerMin: Math.max(0.5, Number(hostRate) || 3),
    updatedAt: pricing.updatedAt,
  };

  const indiaEcon = calculateMinuteEconomics('IN', draftPricing);
  const saudiEcon = calculateMinuteEconomics('SA', draftPricing);
  const uaeEcon = calculateMinuteEconomics('AE', draftPricing);
  const qatarEcon = calculateMinuteEconomics('QA', draftPricing);
  const canadaEcon = calculateMinuteEconomics('CA', draftPricing);
  const philippinesEcon = calculateMinuteEconomics('PH', draftPricing);
  const americaEcon = calculateMinuteEconomics('US', draftPricing);
  const egyptEcon = calculateMinuteEconomics('EG', draftPricing);
  const germanyEcon = calculateMinuteEconomics('DE', draftPricing);
  const ukEcon = calculateMinuteEconomics('GB', draftPricing);
  const franceEcon = calculateMinuteEconomics('FR', draftPricing);
  const brazilEcon = calculateMinuteEconomics('BR', draftPricing);
  const nigeriaEcon = calculateMinuteEconomics('NG', draftPricing);
  const tanzaniaEcon = calculateMinuteEconomics('TZ', draftPricing);

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPricing(true);
    try {
      await adminUpdatePricing({
        diamondPackSize: draftPricing.diamondPackSize,
        indiaPriceInr: draftPricing.indiaPriceInr,
        saudiPriceSar: draftPricing.saudiPriceSar,
        uaePriceAed: draftPricing.uaePriceAed,
        qatarPriceQar: draftPricing.qatarPriceQar,
        canadaPackSize: draftPricing.canadaPackSize,
        canadaPriceCad: draftPricing.canadaPriceCad,
        philippinesPackSize: draftPricing.philippinesPackSize,
        philippinesPricePhp: draftPricing.philippinesPricePhp,
        americaPackSize: draftPricing.americaPackSize,
        americaPriceUsd: draftPricing.americaPriceUsd,
        egyptPackSize: draftPricing.egyptPackSize,
        egyptPriceEgp: draftPricing.egyptPriceEgp,
        germanyPackSize: draftPricing.germanyPackSize,
        germanyPriceEur: draftPricing.germanyPriceEur,
        ukPackSize: draftPricing.ukPackSize,
        ukPriceGbp: draftPricing.ukPriceGbp,
        francePackSize: draftPricing.francePackSize,
        francePriceEur: draftPricing.francePriceEur,
        brazilPackSize: draftPricing.brazilPackSize,
        brazilPriceBrl: draftPricing.brazilPriceBrl,
        nigeriaPackSize: draftPricing.nigeriaPackSize,
        nigeriaPriceNgn: draftPricing.nigeriaPriceNgn,
        tanzaniaPackSize: draftPricing.tanzaniaPackSize,
        tanzaniaPriceTzs: draftPricing.tanzaniaPriceTzs,
        hostRateInrPerMin: draftPricing.hostRateInrPerMin,
        videoCallingEnabled: Boolean(pricing.videoCallingEnabled),
      });
    } finally {
      setSavingPricing(false);
    }
  };

  const handleSaveCanada = async () => {
    setSavingCanada(true);
    try {
      await adminSaveCountryPricing('CA', {
        packSize: draftPricing.canadaPackSize,
        price: draftPricing.canadaPriceCad,
      });
    } finally {
      setSavingCanada(false);
    }
  };

  const handleSavePhilippines = async () => {
    setSavingPhilippines(true);
    try {
      await adminSaveCountryPricing('PH', {
        packSize: draftPricing.philippinesPackSize,
        price: draftPricing.philippinesPricePhp,
      });
    } finally {
      setSavingPhilippines(false);
    }
  };

  const handleSaveAmerica = async () => {
    setSavingAmerica(true);
    try {
      await adminSaveCountryPricing('US', {
        packSize: draftPricing.americaPackSize,
        price: draftPricing.americaPriceUsd,
      });
    } finally {
      setSavingAmerica(false);
    }
  };

  const handleSaveEgypt = async () => {
    setSavingEgypt(true);
    try {
      await adminSaveCountryPricing('EG', {
        packSize: draftPricing.egyptPackSize,
        price: draftPricing.egyptPriceEgp,
      });
    } finally {
      setSavingEgypt(false);
    }
  };

  const handleSaveGermany = async () => {
    setSavingGermany(true);
    try {
      await adminSaveCountryPricing('DE', {
        packSize: draftPricing.germanyPackSize,
        price: draftPricing.germanyPriceEur,
      });
    } finally {
      setSavingGermany(false);
    }
  };

  const handleSaveUk = async () => {
    setSavingUk(true);
    try {
      await adminSaveCountryPricing('GB', {
        packSize: draftPricing.ukPackSize,
        price: draftPricing.ukPriceGbp,
      });
    } finally {
      setSavingUk(false);
    }
  };

  const handleSaveFrance = async () => {
    setSavingFrance(true);
    try {
      await adminSaveCountryPricing('FR', {
        packSize: draftPricing.francePackSize,
        price: draftPricing.francePriceEur,
      });
    } finally {
      setSavingFrance(false);
    }
  };

  const handleSaveBrazil = async () => {
    setSavingBrazil(true);
    try {
      await adminSaveCountryPricing('BR', {
        packSize: draftPricing.brazilPackSize,
        price: draftPricing.brazilPriceBrl,
      });
    } finally {
      setSavingBrazil(false);
    }
  };

  const handleSaveNigeria = async () => {
    setSavingNigeria(true);
    try {
      await adminSaveCountryPricing('NG', {
        packSize: draftPricing.nigeriaPackSize,
        price: draftPricing.nigeriaPriceNgn,
      });
    } finally {
      setSavingNigeria(false);
    }
  };

  const handleSaveTanzania = async () => {
    setSavingTanzania(true);
    try {
      await adminSaveCountryPricing('TZ', {
        packSize: draftPricing.tanzaniaPackSize,
        price: draftPricing.tanzaniaPriceTzs,
      });
    } finally {
      setSavingTanzania(false);
    }
  };

  const pendingPayouts = payouts.filter((p) => p.status === 'pending');
  const displayedPayouts = payoutFilter === 'pending' ? pendingPayouts : payouts;
  const pendingPayments = paymentRequests.filter((r) => r.status === 'pending');
  const displayedPayments =
    paymentFilter === 'pending' ? pendingPayments : paymentRequests;

  const handleCopyUtr = (utrValue: string) => {
    try {
      void navigator.clipboard.writeText(utrValue);
      setCopiedUtr(utrValue);
      window.setTimeout(() => {
        setCopiedUtr((curr) => (curr === utrValue ? null : curr));
      }, 1800);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const handleCopyPayoutDetails = (payoutId: string, details: string) => {
    try {
      void navigator.clipboard.writeText(details);
      setCopiedPayoutId(payoutId);
      window.setTimeout(() => {
        setCopiedPayoutId((curr) => (curr === payoutId ? null : curr));
      }, 1800);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const handleResolvePayout = async (payoutId: string, decision: 'paid' | 'rejected') => {
    setResolvingPayoutId(payoutId);
    try {
      await adminResolvePayout(payoutId, decision);
    } finally {
      setResolvingPayoutId(null);
    }
  };

  const handleResolvePayment = async (utrId: string, decision: 'verified' | 'rejected') => {
    setResolvingUtr(utrId);
    try {
      await adminResolvePaymentRequest(utrId, decision);
    } finally {
      setResolvingUtr(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Admin Header Strip */}
      <section className="bg-white border border-[#E5E7EB] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#1A73E8] shrink-0" />
            <h2 className="text-base sm:text-lg font-bold text-[#111827]">
              TopG Super-Admin Console
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-[#4B5563]">
            Payment verification, pricing controls, Host KYC lookup &amp; payout approvals
          </p>
        </div>
        <div className="flex flex-col sm:items-end gap-2">
          <div className="text-xs font-medium text-[#4B5563] tabular-nums">
            Total Users:{' '}
            <strong className="text-[#111827] font-mono-tabular">
              {allUsers.length.toLocaleString('en-IN')}
            </strong>
            {' · '}
            Girls/Hosts:{' '}
            <strong className="text-[#111827] font-mono-tabular">
              {hosts.length.toLocaleString('en-IN')}
            </strong>
            {' · '}
            Online:{' '}
            <strong className="text-[#15803D] font-mono-tabular">
              {onlineHostsCount.toLocaleString('en-IN')}
            </strong>
          </div>
          <button
            type="button"
            onClick={() => setResetModalOpen(true)}
            disabled={!cloudSynced || resettingData}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] hover:bg-[#FEE2E2] text-[#DC2626] text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            <span>Reset All Users &amp; Test Data</span>
          </button>
        </div>
      </section>

      {/* In-App Confirmation Modal for Reset All Users & Test Data */}
      {resetModalOpen && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="Confirm reset all users and test data"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white border border-[#E5E7EB] rounded-2xl p-5 space-y-4 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-center text-[#DC2626] shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-[#111827]">
                  Reset All Users &amp; Test Data?
                </h3>
                <p className="mt-1 text-xs text-[#4B5563]">
                  This will permanently delete all old test documents from Cloud Firestore across{' '}
                  <strong>users</strong>, <strong>userAuth</strong>, <strong>call_alerts</strong>,{' '}
                  <strong>payment_requests</strong>, and <strong>host_payouts</strong> (plus legacy
                  test records) so every user and host can register fresh from scratch.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={resettingData}
                onClick={() => setResetModalOpen(false)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-[#E5E7EB] bg-white hover:bg-[#F4F6F9] text-xs font-semibold text-[#111827] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resettingData}
                onClick={() => {
                  setResettingData(true);
                  void adminResetAllTestData().finally(() => {
                    setResettingData(false);
                    setResetModalOpen(false);
                  });
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>{resettingData ? 'Deleting...' : 'Confirm Reset'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {!cloudSynced && (
        <section className="rounded-2xl bg-[#FEF7E0] border border-[#FDE68A] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-[#92400E]">
            <p className="font-bold text-[#78350F]">Verify Cloud Admin Session</p>
            <p className="mt-0.5">
              Sign in with your verified Admin Google account to unlock all registered users across every country, payment verification, and live pricing controls.
            </p>
          </div>
          <button
            type="button"
            disabled={verifyingAdmin}
            onClick={() => {
              setVerifyingAdmin(true);
              void loginWithGoogle('IN').finally(() => setVerifyingAdmin(false));
            }}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {verifyingAdmin ? 'Verifying...' : 'Verify Admin with Google'}
          </button>
        </section>
      )}

      {/* Live Cloud Firestore Members Directory (Both Boys & Girls with Mobile Numbers) */}
      <section className="bg-white border border-[#E5E7EB] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E5E7EB]">
          <div>
            <h3 className="text-base font-bold text-[#111827]">
              All Registered Members &amp; Mobile Numbers
            </h3>
            <p className="text-xs text-[#4B5563]">
              Real-time directory of both Female Hosts and Male Users with Country Code, Special ID, and Registered Mobile Number.
            </p>
          </div>
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F4F6F9] border border-[#E5E7EB] self-start sm:self-auto shrink-0">
            {(
              [
                { id: 'all', label: `All (${allUsers.length})` },
                {
                  id: 'Female',
                  label: `Girls (${allUsers.filter((u) => u.gender === 'Female').length})`,
                },
                {
                  id: 'Male',
                  label: `Boys (${allUsers.filter((u) => u.gender === 'Male').length})`,
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMemberGenderFilter(opt.id)}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  memberGenderFilter === opt.id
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
          <Search className="w-4 h-4 text-[#1A73E8] mr-2 shrink-0" />
          <input
            type="search"
            value={memberSearch}
            onChange={(e) => setMemberSearch(e.target.value)}
            placeholder="Search by Full Name, Mobile Number, Special ID, Country, or Guest ID..."
            className="w-full py-2.5 text-sm text-[#111827] bg-transparent placeholder-[#9CA3AF] focus:outline-none"
          />
          {memberSearch && (
            <button
              type="button"
              onClick={() => setMemberSearch('')}
              className="text-xs font-semibold text-[#1A73E8] pl-2 shrink-0"
            >
              Clear
            </button>
          )}
        </div>

        {filteredMembers.length === 0 ? (
          <div className="py-6 text-center border border-dashed border-[#E5E7EB] rounded-xl bg-[#F9FAFB] text-xs text-[#6B7280]">
            {cloudSynced
              ? allUsers.length === 0
                ? 'No users registered in Cloud Firestore yet.'
                : 'No members match your search or gender filter.'
              : 'Verify Admin with Google above to load all Boys, Girls, and Registered Mobile Numbers.'}
          </div>
        ) : (
          <>
            {/* Mobile Stacked Cards (< md) */}
            <div className="md:hidden space-y-2.5">
              {filteredMembers.slice(0, 100).map((u) => {
                const meta = COUNTRIES[u.countryCode] ?? COUNTRIES.IN;
                const dial = u.dialCode || meta.dialCode;
                const mobileDisplay = u.mobile
                  ? `${dial} ${u.mobile}`
                  : u.guestId
                    ? u.guestId
                    : 'Google Sign-In';
                return (
                  <div
                    key={u.uid}
                    className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3 text-xs space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-[#111827] truncate">
                          {u.name || u.guestId || 'New User'}
                        </p>
                        <p className="text-[11px] text-[#4B5563]">
                          <span className="font-semibold">{u.gender}</span>
                          {u.specialId && (
                            <span className="ml-1.5 font-mono-tabular font-semibold text-[#1A73E8]">
                              {u.specialId}
                            </span>
                          )}
                        </p>
                      </div>
                      <span
                        className={
                          u.isBanned
                            ? 'text-[#DC2626] font-semibold shrink-0'
                            : u.isOnline
                              ? 'text-[#15803D] font-semibold shrink-0'
                              : 'text-[#6B7280] shrink-0'
                        }
                      >
                        {u.isBanned ? 'Banned' : u.isOnline ? 'Online' : 'Offline'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#E5E7EB]">
                      <span className="font-medium text-[#374151]">
                        {meta.flag} {meta.name}
                      </span>
                      <span className="font-mono-tabular font-bold text-[#111827]">
                        {mobileDisplay}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table (md+) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5E7EB] text-[#6B7280]">
                    <th className="py-2 pr-3 font-semibold">Full Name</th>
                    <th className="py-2 px-3 font-semibold">Gender / Special ID</th>
                    <th className="py-2 px-3 font-semibold">Country</th>
                    <th className="py-2 px-3 font-semibold">Registered Mobile Number</th>
                    <th className="py-2 pl-3 font-semibold text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F4F6]">
                  {filteredMembers.slice(0, 100).map((u) => {
                    const meta = COUNTRIES[u.countryCode] ?? COUNTRIES.IN;
                    const dial = u.dialCode || meta.dialCode;
                    const mobileDisplay = u.mobile
                      ? `${dial} ${u.mobile}`
                      : u.guestId
                        ? `${u.guestId} (Guest)`
                        : 'Google Sign-In';
                    return (
                      <tr key={u.uid}>
                        <td className="py-2.5 pr-3">
                          <p className="font-semibold text-[#111827] truncate max-w-[180px]">
                            {u.name || u.guestId || 'New User'}
                          </p>
                          <p className="text-[10px] text-[#6B7280] truncate max-w-[180px]">
                            {u.age} yrs · {u.city || meta.name}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="font-semibold text-[#374151]">{u.gender}</span>
                          {u.specialId && (
                            <span className="ml-1.5 font-mono-tabular text-[#1A73E8] font-semibold">
                              {u.specialId}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap font-medium text-[#111827]">
                          <span aria-hidden="true">{meta.flag}</span> {meta.name}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap font-mono-tabular font-bold text-[#111827]">
                          {mobileDisplay}
                        </td>
                        <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                          <span
                            className={
                              u.isBanned
                                ? 'text-[#DC2626] font-semibold'
                                : u.isOnline
                                  ? 'text-[#15803D] font-semibold'
                                  : 'text-[#6B7280]'
                            }
                          >
                            {u.isBanned ? 'Banned' : u.isOnline ? 'Online' : 'Offline'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Financial Ledger KPI Summary */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-3.5 sm:p-4">
          <span className="text-xs font-medium text-[#6B7280]">Total Recharges</span>
          <p className="mt-1 text-lg sm:text-xl font-bold text-[#111827] font-mono-tabular truncate">
            {formatInr(financialSummary.totalRechargesInr)}
          </p>
          <span className="text-[11px] text-[#4B5563]">Unified INR</span>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-3.5 sm:p-4">
          <span className="text-xs font-medium text-[#6B7280]">Pending UPI Checks</span>
          <p className="mt-1 text-lg sm:text-xl font-bold text-[#B45309] font-mono-tabular truncate">
            {pendingPayments.length}
          </p>
          <span className="text-[11px] text-[#4B5563] tabular-nums">
            {pendingPayouts.length} payout{pendingPayouts.length === 1 ? '' : 's'} due
          </span>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-3.5 sm:p-4">
          <span className="text-xs font-medium text-[#6B7280]">Admin Commission</span>
          <p className="mt-1 text-lg sm:text-xl font-bold text-[#15803D] font-mono-tabular truncate">
            {formatInr(financialSummary.netAdminCommissionInr)}
          </p>
          <span className="text-[11px] text-[#4B5563]">Net margin</span>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-3.5 sm:p-4">
          <span className="text-xs font-medium text-[#6B7280]">Approved Payouts</span>
          <p className="mt-1 text-lg sm:text-xl font-bold text-[#1A73E8] font-mono-tabular truncate">
            {formatInr(financialSummary.approvedPayoutsInr)}
          </p>
          <span className="text-[11px] text-[#4B5563]">Disbursed UPI</span>
        </div>
      </section>

      {/* Video Calling Global Switch (Off by default — hidden in app when Off) */}
      <section className="bg-white border border-[#E5E7EB] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
              pricing.videoCallingEnabled
                ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                : 'bg-[#F4F6F9] border-[#E5E7EB] text-[#6B7280]'
            }`}
          >
            {pricing.videoCallingEnabled ? (
              <Video className="w-5 h-5" />
            ) : (
              <VideoOff className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center flex-wrap gap-2">
              <h3 className="text-base font-bold text-[#111827]">Video Calling</h3>
              <span
                className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold whitespace-nowrap ${
                  pricing.videoCallingEnabled
                    ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                    : 'bg-[#F4F6F9] border-[#E5E7EB] text-[#4B5563]'
                }`}
              >
                {pricing.videoCallingEnabled ? 'On · Visible in app' : 'Off · Hidden in app'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#4B5563]">
              {pricing.videoCallingEnabled
                ? 'Video call buttons are active across Explore, Friends, and live calls.'
                : 'Video calling is turned off and completely hidden from users and hosts until you turn it on.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={Boolean(pricing.videoCallingEnabled)}
          disabled={togglingVideo}
          onClick={() => {
            setTogglingVideo(true);
            void adminSetVideoCalling(!pricing.videoCallingEnabled).finally(() =>
              setTogglingVideo(false)
            );
          }}
          className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors disabled:opacity-60 ${
            pricing.videoCallingEnabled
              ? 'bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] hover:bg-[#FEE2E2]'
              : 'bg-[#1A73E8] text-white hover:bg-[#1557B0]'
          }`}
        >
          {pricing.videoCallingEnabled ? (
            <>
              <VideoOff className="w-4 h-4 shrink-0" />
              <span>{togglingVideo ? 'Updating...' : 'Turn Off Video'}</span>
            </>
          ) : (
            <>
              <Video className="w-4 h-4 shrink-0" />
              <span>{togglingVideo ? 'Updating...' : 'Turn On Video'}</span>
            </>
          )}
        </button>
      </section>

      {/* 0. Payment Verification Queue (Time-Matched 12-Digit UTR Cards) */}
      <section className="bg-white border border-[#E5E7EB] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E5E7EB]">
          <div>
            <h3 className="text-base font-bold text-[#111827]">Payment Verification</h3>
            <p className="text-xs text-[#4B5563]">
              Match exact submission timestamp and 12-digit UTR with your UPI statement before crediting Diamonds.
            </p>
          </div>
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F4F6F9] border border-[#E5E7EB] self-start sm:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setPaymentFilter('pending')}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                paymentFilter === 'pending'
                  ? 'bg-white text-[#1A73E8] border border-[#E5E7EB]'
                  : 'text-[#4B5563]'
              }`}
            >
              Pending ({pendingPayments.length})
            </button>
            <button
              type="button"
              onClick={() => setPaymentFilter('all')}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                paymentFilter === 'all'
                  ? 'bg-white text-[#1A73E8] border border-[#E5E7EB]'
                  : 'text-[#4B5563]'
              }`}
            >
              All ({paymentRequests.length})
            </button>
          </div>
        </div>

        {displayedPayments.length === 0 ? (
          <div className="py-8 text-center border border-dashed border-[#E5E7EB] rounded-xl bg-[#F9FAFB]">
            <p className="text-sm font-semibold text-[#111827]">
              {paymentFilter === 'pending'
                ? 'No pending UPI payments to verify'
                : 'No payment verification requests yet'}
            </p>
            <p className="mt-1 text-xs text-[#6B7280]">
              New 12-digit UTR submissions appear here in real time.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {displayedPayments.map((req) => {
              const isPending = req.status === 'pending';
              const isBusy = resolvingUtr === req.id;
              return (
                <div
                  key={req.id}
                  className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 space-y-3"
                >
                  {/* Top Row: Exact Submission Timestamp + Status */}
                  <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[#E5E7EB]">
                    <div className="min-w-0">
                      <span className="text-[11px] font-medium text-[#6B7280] flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#1A73E8] shrink-0" />
                        <span>Exact Submission Time</span>
                      </span>
                      <p className="mt-0.5 text-xs sm:text-sm font-bold font-mono-tabular text-[#111827]">
                        {formatPaymentTimestamp(req.createdAt)}
                      </p>
                      {req.paymentTimeNote && (
                        <p className="mt-0.5 text-[11px] text-[#4B5563] truncate">
                          User note: {req.paymentTimeNote}
                        </p>
                      )}
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                        req.status === 'verified'
                          ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                          : req.status === 'rejected'
                            ? 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                            : 'bg-[#FEF7E0] border-[#FDE68A] text-[#B45309]'
                      }`}
                    >
                      {req.status === 'verified'
                        ? 'Verified & Added'
                        : req.status === 'rejected'
                          ? 'Rejected'
                          : 'Pending Verification'}
                    </span>
                  </div>

                  {/* Middle Row: 12-Digit UTR with One-Tap Copy */}
                  <div className="flex items-center justify-between gap-2 bg-white border border-[#E5E7EB] rounded-xl px-3 py-2.5">
                    <div className="min-w-0">
                      <span className="block text-[10px] font-semibold text-[#6B7280] uppercase">
                        12-Digit UTR Number
                      </span>
                      <span className="text-sm sm:text-base font-bold font-mono-tabular tracking-wider text-[#111827] block truncate">
                        {req.utr}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyUtr(req.utr)}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E5E7EB] bg-[#F4F6F9] hover:bg-[#E8F0FE] text-xs font-semibold text-[#1A73E8] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      {copiedUtr === req.utr ? (
                        <Check className="w-3.5 h-3.5 text-[#15803D]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedUtr === req.utr ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>

                  {/* Details Grid: Amount & Diamond Pack + User Name & Mobile */}
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="min-w-0">
                      <span className="block text-[11px] text-[#6B7280]">Amount &amp; Pack</span>
                      <p className="mt-0.5 font-bold font-mono-tabular text-[#111827] truncate">
                        {formatInr(req.amountInr)} · {req.diamonds} 💎
                      </p>
                      {req.countryCode !== 'IN' && (
                        <p className="text-[11px] font-mono-tabular text-[#6B7280] truncate">
                          ({formatLocalPrice(req.countryCode, req.amountLocal)})
                        </p>
                      )}
                    </div>
                    <div className="min-w-0 text-right">
                      <span className="block text-[11px] text-[#6B7280]">User &amp; Mobile</span>
                      <p className="mt-0.5 font-bold text-[#111827] truncate">{req.userName}</p>
                      <p className="text-[11px] font-mono-tabular text-[#4B5563] truncate">
                        {req.userMobile}
                      </p>
                    </div>
                  </div>

                  {/* Action Buttons for Pending Requests */}
                  {isPending && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleResolvePayment(req.id, 'verified')}
                        className="min-h-[42px] px-3 py-2 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
                      >
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>Verify &amp; Add Diamonds</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleResolvePayment(req.id, 'rejected')}
                        className="min-h-[42px] px-3 py-2 rounded-xl bg-[#FEF2F2] border border-[#FECACA] hover:bg-[#FEE2E2] text-[#DC2626] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
                      >
                        <X className="w-4 h-4 shrink-0" />
                        <span>Reject (Invalid UTR)</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 1. Host Search (Special ID -> Registered Mobile, Status, Earnings, KYC/Ban) */}
      <section className="bg-white border border-[#E5E7EB] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#E5E7EB]">
          <div>
            <h3 className="text-base font-bold text-[#111827]">Host Search</h3>
            <p className="text-xs text-[#4B5563]">
              Search registered hosts by Special Host ID, Name, or Mobile Number.
            </p>
          </div>
          <span className="text-xs font-medium text-[#6B7280] tabular-nums">
            {hostSearch.trim()
              ? `${searchResults.length} of ${hosts.length} ${hosts.length === 1 ? 'host' : 'hosts'}`
              : `${hosts.length} ${hosts.length === 1 ? 'host' : 'hosts'}`}
          </span>
        </div>

        <div className="flex items-center border border-[#E5E7EB] rounded-xl px-3 bg-[#F9FAFB] focus-within:bg-white focus-within:border-[#1A73E8]">
          <Search className="w-4 h-4 text-[#1A73E8] mr-2 shrink-0" />
          <input
            type="search"
            value={hostSearch}
            onChange={(e) => setHostSearch(e.target.value)}
            placeholder="Search by Special Host ID, Name, or Mobile..."
            className="w-full py-2.5 text-sm text-[#111827] bg-transparent placeholder-[#9CA3AF] focus:outline-none"
          />
          {hostSearch && (
            <button
              type="button"
              onClick={() => setHostSearch('')}
              className="text-xs font-semibold text-[#1A73E8] pl-2 shrink-0"
            >
              Clear
            </button>
          )}
        </div>

        {searchResults.length === 0 ? (
          <div className="py-8 text-center border border-dashed border-[#E5E7EB] rounded-xl bg-[#F9FAFB]">
            <p className="text-sm font-semibold text-[#111827]">
              {hosts.length === 0 ? 'No registered hosts yet' : 'No matching hosts found'}
            </p>
            <p className="mt-1 text-xs text-[#6B7280]">
              {hosts.length === 0
                ? 'Female users who complete registration appear here automatically.'
                : 'Try a different Special ID, name, or mobile number.'}
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Stacked Cards (< md): Zero horizontal clipping */}
            <div className="md:hidden space-y-3">
              {searchResults.map((host) => {
                const stats = hostStatsMap.get(host.uid) ?? {
                  totalMinutes: 0,
                  totalSeconds: 0,
                  totalEarnedInr: host.earningsInr,
                  alreadyPaidInr: 0,
                  pendingDueInr: host.earningsInr,
                };
                return (
                <div
                  key={host.uid}
                  className={`rounded-xl border p-3.5 space-y-3 ${
                    host.isBanned
                      ? 'border-[#FECACA] bg-[#FEF2F2]/60'
                      : 'border-[#E5E7EB] bg-[#F9FAFB]'
                  }`}
                >
                  {/* Row 1: Host & Special ID + Pending Due */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <HostAvatar
                        name={host.name}
                        photoUrl={host.photoUrl}
                        isOnline={host.isOnline && !host.isBanned}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#111827] truncate">{host.name}</p>
                        <p className="text-xs font-mono-tabular font-semibold text-[#1A73E8] truncate">
                          {host.specialId}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="block text-[10px] font-medium text-[#6B7280] uppercase">
                        Pending Due
                      </span>
                      <span className="text-sm font-bold font-mono-tabular text-[#B45309]">
                        {formatInr(stats.pendingDueInr)}
                      </span>
                    </div>
                  </div>

                  {/* Row 2: Mobile Number & Status */}
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E5E7EB] text-xs">
                    <div className="min-w-0">
                      <span className="block text-[10px] font-medium text-[#6B7280]">
                        Mobile Number
                      </span>
                      <span className="font-mono-tabular font-semibold text-[#111827] truncate block">
                        {host.mobile ? `${host.dialCode || (host.countryCode ? COUNTRIES[host.countryCode]?.dialCode : '+91')} ${host.mobile}` : `${host.countryCode ? `${COUNTRIES[host.countryCode]?.flag ?? ''} ${COUNTRIES[host.countryCode]?.name ?? ''}` : 'Cloud User'}`}
                      </span>
                    </div>
                    <div className="min-w-0 text-right">
                      <span className="block text-[10px] font-medium text-[#6B7280]">Status</span>
                      <span className="tabular-nums font-semibold text-[#111827] block truncate">
                        <span
                          className={
                            host.isBanned
                              ? 'text-[#DC2626]'
                              : host.isOnline
                                ? 'text-[#15803D]'
                                : 'text-[#6B7280]'
                          }
                        >
                          {host.isBanned ? 'Banned' : host.isOnline ? 'Online' : 'Offline'}
                        </span>
                        {' · '}
                        <span className="capitalize text-[#4B5563]">KYC {host.kycStatus}</span>
                      </span>
                    </div>
                  </div>

                  {/* Row 3: Performance & Earnings Summary */}
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#E5E7EB] text-xs text-center">
                    <div className="p-2 rounded-lg bg-white border border-[#E5E7EB]">
                      <span className="block text-[10px] text-[#6B7280]">Talk Time</span>
                      <span className="font-bold font-mono-tabular text-[#111827]">
                        {stats.totalMinutes} min
                      </span>
                    </div>
                    <div className="p-2 rounded-lg bg-white border border-[#E5E7EB]">
                      <span className="block text-[10px] text-[#6B7280]">Total Earned</span>
                      <span className="font-bold font-mono-tabular text-[#111827]">
                        {formatInr(stats.totalEarnedInr)}
                      </span>
                    </div>
                    <div className="p-2 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0]">
                      <span className="block text-[10px] text-[#166534]">Already Paid</span>
                      <span className="font-bold font-mono-tabular text-[#15803D]">
                        {formatInr(stats.alreadyPaidInr)}
                      </span>
                    </div>
                  </div>

                  {/* Row 4: Action Controls */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        void adminUpdateHostStatus(host.uid, {
                          kycStatus: host.kycStatus === 'verified' ? 'pending' : 'verified',
                        })
                      }
                      className={`min-h-[38px] px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1 ${
                        host.kycStatus === 'verified'
                          ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]'
                          : 'border-[#E5E7EB] bg-white text-[#111827]'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {host.kycStatus === 'verified' ? 'KYC Verified' : 'Approve KYC'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void adminUpdateHostStatus(host.uid, {
                          isBanned: !host.isBanned,
                          isOnline: host.isBanned ? host.isOnline : false,
                        })
                      }
                      className={`min-h-[38px] px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1 ${
                        host.isBanned
                          ? 'border-[#1A73E8] bg-[#E8F0FE] text-[#1A73E8]'
                          : 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]'
                      }`}
                    >
                      <Ban className="w-3.5 h-3.5 shrink-0" />
                      <span>{host.isBanned ? 'Unban' : 'Ban'}</span>
                    </button>
                  </div>
                </div>
                );
              })}
            </div>

            {/* Desktop Table (md and up) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5E7EB] text-[#6B7280]">
                    <th className="py-2.5 pr-3 font-semibold">Host &amp; Special ID</th>
                    <th className="py-2.5 px-3 font-semibold">Mobile</th>
                    <th className="py-2.5 px-3 font-semibold">Talk Time</th>
                    <th className="py-2.5 px-3 font-semibold">Total Earned</th>
                    <th className="py-2.5 px-3 font-semibold">Paid / Pending</th>
                    <th className="py-2.5 pl-3 font-semibold text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F4F6]">
                  {searchResults.map((host) => {
                    const stats = hostStatsMap.get(host.uid) ?? {
                      totalMinutes: 0,
                      totalSeconds: 0,
                      totalEarnedInr: host.earningsInr,
                      alreadyPaidInr: 0,
                      pendingDueInr: host.earningsInr,
                    };
                    return (
                    <tr key={host.uid} className={host.isBanned ? 'bg-[#FEF2F2]/60' : ''}>
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2.5">
                          <HostAvatar
                            name={host.name}
                            photoUrl={host.photoUrl}
                            isOnline={host.isOnline && !host.isBanned}
                            size="sm"
                          />
                          <div>
                            <p className="font-bold text-[#111827]">{host.name}</p>
                            <p className="font-mono-tabular font-semibold text-[#1A73E8]">
                              {host.specialId}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono-tabular font-semibold text-[#111827]">
                        {host.mobile ? `${host.dialCode || (host.countryCode ? COUNTRIES[host.countryCode]?.dialCode : '+91')} ${host.mobile}` : `${host.countryCode ? `${COUNTRIES[host.countryCode]?.flag ?? ''} ${COUNTRIES[host.countryCode]?.name ?? ''}` : 'Cloud User'}`}
                        <div className="text-[11px] font-normal text-[#6B7280] capitalize">
                          <span className={host.isOnline ? 'text-[#15803D] font-medium' : ''}>
                            {host.isOnline ? 'Online' : 'Offline'}
                          </span>
                          {' · KYC '}
                          {host.kycStatus}
                          {host.isBanned ? ' · BANNED' : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono-tabular font-semibold text-[#111827]">
                        {stats.totalMinutes} min
                      </td>
                      <td className="py-3 px-3 font-mono-tabular font-bold text-[#111827]">
                        {formatInr(stats.totalEarnedInr)}
                        <div className="text-[10px] font-normal text-[#6B7280]">
                          @ ₹{pricing.hostRateInrPerMin.toFixed(0)}/min
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono-tabular">
                        <div className="text-[#15803D] font-semibold">
                          Paid: {formatInr(stats.alreadyPaidInr)}
                        </div>
                        <div className="text-[#B45309] font-bold">
                          Due: {formatInr(stats.pendingDueInr)}
                        </div>
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          <button
                            type="button"
                            onClick={() =>
                              void adminUpdateHostStatus(host.uid, {
                                kycStatus: host.kycStatus === 'verified' ? 'pending' : 'verified',
                              })
                            }
                            className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap ${
                              host.kycStatus === 'verified'
                                ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]'
                                : 'border-[#E5E7EB] bg-white text-[#111827] hover:border-[#1A73E8]'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>
                              {host.kycStatus === 'verified' ? 'KYC Verified' : 'Approve KYC'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              void adminUpdateHostStatus(host.uid, {
                                isBanned: !host.isBanned,
                                isOnline: host.isBanned ? host.isOnline : false,
                              })
                            }
                            className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap ${
                              host.isBanned
                                ? 'border-[#1A73E8] bg-[#E8F0FE] text-[#1A73E8]'
                                : 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] hover:bg-[#FEE2E2]'
                            }`}
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>{host.isBanned ? 'Unban' : 'Ban'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* 2. Dynamic Pricing & Diamond Controller */}
      <section className="bg-white border border-[#E5E7EB] rounded-2xl p-5">
        <div className="pb-4 border-b border-[#E5E7EB] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[#111827]">
              Country Pricing Settings
            </h3>
            <p className="text-xs text-[#4B5563]">
              Adjust Diamond pack quantity and edit live prices for all 14 supported countries in real time.
            </p>
          </div>
          <span className="text-xs font-semibold text-[#1A73E8] inline-flex items-center gap-1 font-mono-tabular">
            <DiamondIcon size={14} /> 1 Diamond = 1 Min Call
          </span>
        </div>

        <form onSubmit={(e) => void handleSavePricing(e)} className="mt-4 space-y-5">
          {/* Base Pack Quantity + Host Rate */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB]">
              <label className="block text-xs font-bold text-[#111827] mb-2">
                Base Pack Diamond Quantity
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPackSize((n) => Math.max(1, n - 1))}
                  aria-label="Decrease diamond pack size"
                  className="min-w-[42px] min-h-[42px] rounded-xl bg-white border border-[#E5E7EB] flex items-center justify-center text-[#111827] hover:bg-[#F4F6F9]"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <div className="flex-1 flex items-center justify-center gap-1.5 bg-white border border-[#E5E7EB] rounded-xl min-h-[42px] px-3">
                  <DiamondIcon size={16} />
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={packSize}
                    onChange={(e) => setPackSize(Math.max(1, Number(e.target.value)))}
                    className="w-20 text-center text-base font-bold font-mono-tabular text-[#111827] focus:outline-none"
                  />
                  <span className="text-xs text-[#6B7280]">Diamonds</span>
                </div>
                <button
                  type="button"
                  onClick={() => setPackSize((n) => Math.min(1000, n + 1))}
                  aria-label="Increase diamond pack size"
                  className="min-w-[42px] min-h-[42px] rounded-xl bg-white border border-[#E5E7EB] flex items-center justify-center text-[#111827] hover:bg-[#F4F6F9]"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <div className="mt-2 flex items-center gap-1.5">
                {[10, 12, 15, 20].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setPackSize(preset)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold font-mono-tabular ${
                      packSize === preset
                        ? 'border-[#1A73E8] bg-[#E8F0FE] text-[#1A73E8]'
                        : 'border-[#E5E7EB] bg-white text-[#4B5563]'
                    }`}
                  >
                    {preset} 💎
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB]">
              <label htmlFor="admin-host-rate" className="block text-xs font-bold text-[#111827] mb-2">
                Host Payout Rate (₹ / minute)
              </label>
              <input
                id="admin-host-rate"
                type="number"
                step="0.25"
                min={0.5}
                max={100}
                value={hostRate}
                onChange={(e) => setHostRate(Number(e.target.value))}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#E5E7EB] text-base font-bold font-mono-tabular text-[#111827] focus:outline-none focus:border-[#1A73E8]"
              />
              <p className="mt-2 text-xs text-[#4B5563]">
                Default ₹3.00/min credited to Host wallet; remainder is retained as Admin profit.
              </p>
            </div>
          </div>

          {/* 5-Country Editable Price Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {[
              {
                code: 'IN' as const,
                val: indiaPrice,
                setter: setIndiaPrice,
                step: 1,
                econ: indiaEcon,
              },
              {
                code: 'SA' as const,
                val: saudiPrice,
                setter: setSaudiPrice,
                step: 0.5,
                econ: saudiEcon,
              },
              {
                code: 'AE' as const,
                val: uaePrice,
                setter: setUaePrice,
                step: 0.5,
                econ: uaeEcon,
              },
              {
                code: 'QA' as const,
                val: qatarPrice,
                setter: setQatarPrice,
                step: 0.5,
                econ: qatarEcon,
              },
            ].map(({ code, val, setter, step, econ }) => {
              const c = COUNTRIES[code];
              return (
                <div key={code} className="p-4 rounded-xl bg-white border border-[#E5E7EB] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#111827]">
                      {c.flag} {c.name} ({c.dialCode})
                    </span>
                    <span className="text-[11px] font-mono-tabular text-[#6B7280]">{c.currency}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      step={step}
                      min={1}
                      value={val}
                      onChange={(e) => setter(Number(e.target.value))}
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[#E5E7EB] text-sm font-bold font-mono-tabular text-[#111827] focus:outline-none focus:border-[#1A73E8]"
                    />
                  </div>
                  <div className="text-[11px] text-[#4B5563] space-y-0.5 tabular-nums">
                    <p>
                      Pack: {draftPricing.diamondPackSize} 💎 ={' '}
                      <strong className="text-[#111827]">{formatLocalPrice(code, val)}</strong>
                    </p>
                    <p className="text-[#15803D] font-semibold">
                      Admin Margin: {formatInr(econ.adminProfitInr)}/min
                    </p>
                  </div>
                </div>
              );
            })}

            {/* Canada (CA) Editable Minutes/Diamonds + Price (CAD) Card synced to country_pricing */}
            <div className="p-4 rounded-xl bg-white border border-[#E5E7EB] space-y-2.5 sm:col-span-2 lg:col-span-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#111827]">
                  {COUNTRIES.CA.flag} {COUNTRIES.CA.name} ({COUNTRIES.CA.dialCode})
                </span>
                <span className="text-[11px] font-mono-tabular text-[#6B7280]">
                  {COUNTRIES.CA.currency} ({COUNTRIES.CA.symbol})
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="admin-canada-pack"
                    className="block text-[11px] font-semibold text-[#4B5563] mb-1"
                  >
                    Minutes / Diamonds
                  </label>
                  <input
                    id="admin-canada-pack"
                    type="number"
                    step={1}
                    min={1}
                    max={10000}
                    value={canadaPackSize}
                    onChange={(e) => setCanadaPackSize(Math.max(1, Number(e.target.value)))}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[#E5E7EB] text-sm font-bold font-mono-tabular text-[#111827] focus:outline-none focus:border-[#1A73E8]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="admin-canada-price"
                    className="block text-[11px] font-semibold text-[#4B5563] mb-1"
                  >
                    Price (CAD $)
                  </label>
                  <input
                    id="admin-canada-price"
                    type="number"
                    step="0.01"
                    min={0.01}
                    max={10000}
                    value={canadaPrice}
                    onChange={(e) => setCanadaPrice(Number(e.target.value))}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[#E5E7EB] text-sm font-bold font-mono-tabular text-[#111827] focus:outline-none focus:border-[#1A73E8]"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <div className="text-[11px] text-[#4B5563] space-y-0.5 tabular-nums">
                  <p>
                    Pack: {draftPricing.canadaPackSize} 💎 ={' '}
                    <strong className="text-[#111827]">
                      {formatLocalPrice('CA', draftPricing.canadaPriceCad)}
                    </strong>
                  </p>
                  <p className="text-[#15803D] font-semibold">
                    Admin Margin: {formatInr(canadaEcon.adminProfitInr)}/min
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingCanada}
                  onClick={() => void handleSaveCanada()}
                  className="min-h-[38px] px-4 py-1.5 rounded-lg bg-[#1A73E8] text-white text-xs font-semibold hover:bg-[#1557B0] transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  {savingCanada ? 'Saving...' : 'Save Canada'}
                </button>
              </div>
            </div>

            {/* Philippines (PH) Editable Minutes/Diamonds + Price (PHP) Card synced to country_pricing */}
            <div className="p-4 rounded-xl bg-white border border-[#E5E7EB] space-y-2.5 sm:col-span-2 lg:col-span-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#111827]">
                  {COUNTRIES.PH.flag} {COUNTRIES.PH.name} ({COUNTRIES.PH.dialCode})
                </span>
                <span className="text-[11px] font-mono-tabular text-[#6B7280]">
                  {COUNTRIES.PH.currency} ({COUNTRIES.PH.symbol})
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="admin-philippines-pack"
                    className="block text-[11px] font-semibold text-[#4B5563] mb-1"
                  >
                    Minutes / Diamonds
                  </label>
                  <input
                    id="admin-philippines-pack"
                    type="number"
                    step={1}
                    min={1}
                    max={10000}
                    value={philippinesPackSize}
                    onChange={(e) => setPhilippinesPackSize(Math.max(1, Number(e.target.value)))}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[#E5E7EB] text-sm font-bold font-mono-tabular text-[#111827] focus:outline-none focus:border-[#1A73E8]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="admin-philippines-price"
                    className="block text-[11px] font-semibold text-[#4B5563] mb-1"
                  >
                    Price (PHP ₱)
                  </label>
                  <input
                    id="admin-philippines-price"
                    type="number"
                    step="0.01"
                    min={0.01}
                    max={100000}
                    value={philippinesPrice}
                    onChange={(e) => setPhilippinesPrice(Number(e.target.value))}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[#E5E7EB] text-sm font-bold font-mono-tabular text-[#111827] focus:outline-none focus:border-[#1A73E8]"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <div className="text-[11px] text-[#4B5563] space-y-0.5 tabular-nums">
                  <p>
                    Pack: {draftPricing.philippinesPackSize} 💎 ={' '}
                    <strong className="text-[#111827]">
                      {formatLocalPrice('PH', draftPricing.philippinesPricePhp)}
                    </strong>
                  </p>
                  <p className="text-[#15803D] font-semibold">
                    Admin Margin: {formatInr(philippinesEcon.adminProfitInr)}/min
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingPhilippines}
                  onClick={() => void handleSavePhilippines()}
                  className="min-h-[38px] px-4 py-1.5 rounded-lg bg-[#1A73E8] text-white text-xs font-semibold hover:bg-[#1557B0] transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  {savingPhilippines ? 'Saving...' : 'Save Philippines'}
                </button>
              </div>
            </div>

            {/* America (US), Egypt (EG), Germany (DE) Editable Cards synced to country_pricing */}
            {[
              {
                code: 'US' as const,
                idPrefix: 'america',
                packVal: americaPackSize,
                setPackVal: setAmericaPackSize,
                priceVal: americaPrice,
                setPriceVal: setAmericaPrice,
                draftPack: draftPricing.americaPackSize,
                draftPrice: draftPricing.americaPriceUsd,
                econ: americaEcon,
                saving: savingAmerica,
                onSave: handleSaveAmerica,
                maxPrice: 10000,
              },
              {
                code: 'EG' as const,
                idPrefix: 'egypt',
                packVal: egyptPackSize,
                setPackVal: setEgyptPackSize,
                priceVal: egyptPrice,
                setPriceVal: setEgyptPrice,
                draftPack: draftPricing.egyptPackSize,
                draftPrice: draftPricing.egyptPriceEgp,
                econ: egyptEcon,
                saving: savingEgypt,
                onSave: handleSaveEgypt,
                maxPrice: 100000,
              },
              {
                code: 'DE' as const,
                idPrefix: 'germany',
                packVal: germanyPackSize,
                setPackVal: setGermanyPackSize,
                priceVal: germanyPrice,
                setPriceVal: setGermanyPrice,
                draftPack: draftPricing.germanyPackSize,
                draftPrice: draftPricing.germanyPriceEur,
                econ: germanyEcon,
                saving: savingGermany,
                onSave: handleSaveGermany,
                maxPrice: 10000,
              },
              {
                code: 'GB' as const,
                idPrefix: 'uk',
                packVal: ukPackSize,
                setPackVal: setUkPackSize,
                priceVal: ukPrice,
                setPriceVal: setUkPrice,
                draftPack: draftPricing.ukPackSize,
                draftPrice: draftPricing.ukPriceGbp,
                econ: ukEcon,
                saving: savingUk,
                onSave: handleSaveUk,
                maxPrice: 10000,
              },
              {
                code: 'FR' as const,
                idPrefix: 'france',
                packVal: francePackSize,
                setPackVal: setFrancePackSize,
                priceVal: francePrice,
                setPriceVal: setFrancePrice,
                draftPack: draftPricing.francePackSize,
                draftPrice: draftPricing.francePriceEur,
                econ: franceEcon,
                saving: savingFrance,
                onSave: handleSaveFrance,
                maxPrice: 10000,
              },
              {
                code: 'BR' as const,
                idPrefix: 'brazil',
                packVal: brazilPackSize,
                setPackVal: setBrazilPackSize,
                priceVal: brazilPrice,
                setPriceVal: setBrazilPrice,
                draftPack: draftPricing.brazilPackSize,
                draftPrice: draftPricing.brazilPriceBrl,
                econ: brazilEcon,
                saving: savingBrazil,
                onSave: handleSaveBrazil,
                maxPrice: 100000,
              },
              {
                code: 'NG' as const,
                idPrefix: 'nigeria',
                packVal: nigeriaPackSize,
                setPackVal: setNigeriaPackSize,
                priceVal: nigeriaPrice,
                setPriceVal: setNigeriaPrice,
                draftPack: draftPricing.nigeriaPackSize,
                draftPrice: draftPricing.nigeriaPriceNgn,
                econ: nigeriaEcon,
                saving: savingNigeria,
                onSave: handleSaveNigeria,
                maxPrice: 1000000,
              },
              {
                code: 'TZ' as const,
                idPrefix: 'tanzania',
                packVal: tanzaniaPackSize,
                setPackVal: setTanzaniaPackSize,
                priceVal: tanzaniaPrice,
                setPriceVal: setTanzaniaPrice,
                draftPack: draftPricing.tanzaniaPackSize,
                draftPrice: draftPricing.tanzaniaPriceTzs,
                econ: tanzaniaEcon,
                saving: savingTanzania,
                onSave: handleSaveTanzania,
                maxPrice: 1000000,
              },
            ].map((item) => {
              const meta = COUNTRIES[item.code];
              return (
                <div
                  key={item.code}
                  className="p-4 rounded-xl bg-white border border-[#E5E7EB] space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#111827]">
                      {meta.flag} {meta.name} ({meta.dialCode})
                    </span>
                    <span className="text-[11px] font-mono-tabular text-[#6B7280]">
                      {meta.currency} ({meta.symbol})
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor={`admin-${item.idPrefix}-pack`}
                        className="block text-[11px] font-semibold text-[#4B5563] mb-1"
                      >
                        Minutes / Diamonds
                      </label>
                      <input
                        id={`admin-${item.idPrefix}-pack`}
                        type="number"
                        step={1}
                        min={1}
                        max={10000}
                        value={item.packVal}
                        onChange={(e) => item.setPackVal(Math.max(1, Number(e.target.value)))}
                        className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[#E5E7EB] text-sm font-bold font-mono-tabular text-[#111827] focus:outline-none focus:border-[#1A73E8]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`admin-${item.idPrefix}-price`}
                        className="block text-[11px] font-semibold text-[#4B5563] mb-1"
                      >
                        Price ({meta.currency} {meta.symbol})
                      </label>
                      <input
                        id={`admin-${item.idPrefix}-price`}
                        type="number"
                        step="0.01"
                        min={0.01}
                        max={item.maxPrice}
                        value={item.priceVal}
                        onChange={(e) => item.setPriceVal(Number(e.target.value))}
                        className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[#E5E7EB] text-sm font-bold font-mono-tabular text-[#111827] focus:outline-none focus:border-[#1A73E8]"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <div className="text-[11px] text-[#4B5563] space-y-0.5 tabular-nums">
                      <p>
                        Pack: {item.draftPack} 💎 ={' '}
                        <strong className="text-[#111827]">
                          {formatLocalPrice(item.code, item.draftPrice)}
                        </strong>
                      </p>
                      <p className="text-[#15803D] font-semibold">
                        Admin Margin: {formatInr(item.econ.adminProfitInr)}/min
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={item.saving}
                      onClick={() => void item.onSave()}
                      className="min-h-[38px] px-4 py-1.5 rounded-lg bg-[#1A73E8] text-white text-xs font-semibold hover:bg-[#1557B0] transition-colors disabled:opacity-60 whitespace-nowrap"
                    >
                      {item.saving ? 'Saving...' : `Save ${meta.name}`}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingPricing}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#1A73E8] text-white text-sm font-semibold hover:bg-[#1557B0] transition-colors disabled:opacity-60"
            >
              {savingPricing ? 'Updating Live Prices...' : 'Save & Publish Live Pricing'}
            </button>
          </div>
        </form>
      </section>

      {/* 3. Host Payouts (Earning Requests) Queue */}
      <section className="bg-white border border-[#E5E7EB] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E5E7EB]">
          <div>
            <h3 className="text-base font-bold text-[#111827]">
              Host Payouts (Earning Requests)
            </h3>
            <p className="text-xs text-[#4B5563]">
              Send money via your UPI/Bank app, then click Mark as Paid to deduct the balance automatically.
            </p>
          </div>
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F4F6F9] border border-[#E5E7EB] self-start sm:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setPayoutFilter('pending')}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                payoutFilter === 'pending'
                  ? 'bg-white text-[#1A73E8] border border-[#E5E7EB]'
                  : 'text-[#4B5563]'
              }`}
            >
              Pending ({pendingPayouts.length})
            </button>
            <button
              type="button"
              onClick={() => setPayoutFilter('all')}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                payoutFilter === 'all'
                  ? 'bg-white text-[#1A73E8] border border-[#E5E7EB]'
                  : 'text-[#4B5563]'
              }`}
            >
              All ({payouts.length})
            </button>
          </div>
        </div>

        {displayedPayouts.length === 0 ? (
          <div className="py-8 text-center border border-dashed border-[#E5E7EB] rounded-xl bg-[#F9FAFB]">
            <p className="text-sm font-semibold text-[#111827]">
              {payoutFilter === 'pending'
                ? 'No pending host payout requests'
                : 'No host payout requests yet'}
            </p>
            <p className="mt-1 text-xs text-[#6B7280]">
              Requests submitted from the Host Dashboard appear here in real time.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {displayedPayouts.map((p) => {
              const isPaid = p.status === 'paid' || p.status === 'approved';
              const isPending = p.status === 'pending';
              const isBusy = resolvingPayoutId === p.id;
              return (
                <div
                  key={p.id}
                  className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 space-y-3"
                >
                  {/* Header: Host Name + Special ID + Status */}
                  <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[#E5E7EB]">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#111827] truncate">
                        {p.hostName}{' '}
                        <span className="font-mono-tabular text-xs text-[#1A73E8]">
                          ({p.hostSpecialId || 'NO-ID'})
                        </span>
                      </p>
                      <p className="text-xs text-[#4B5563] font-mono-tabular truncate">
                        Mobile: {p.mobile || 'Not linked'}
                      </p>
                      <p className="text-[11px] text-[#6B7280] font-mono-tabular mt-0.5">
                        Requested: {formatPaymentTimestamp(p.createdAt)}
                        {isPaid && p.paidAt ? ` · Paid: ${formatPaymentTimestamp(p.paidAt)}` : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0 space-y-1">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-md border text-[11px] font-semibold whitespace-nowrap ${
                          isPaid
                            ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                            : p.status === 'rejected'
                              ? 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                              : 'bg-[#FEF7E0] border-[#FDE68A] text-[#B45309]'
                        }`}
                      >
                        {isPaid ? 'Paid' : p.status === 'rejected' ? 'Rejected' : 'Pending'}
                      </span>
                      <p className="text-base font-bold font-mono-tabular text-[#111827]">
                        {formatInr(p.amountInr)}
                      </p>
                    </div>
                  </div>

                  {/* UPI ID / Bank Details with One-Tap Copy */}
                  <div className="flex items-center justify-between gap-2 bg-white border border-[#E5E7EB] rounded-xl px-3 py-2.5">
                    <div className="min-w-0">
                      <span className="block text-[10px] font-semibold text-[#6B7280] uppercase">
                        {p.payoutMethod === 'bank' ? 'Bank Account / IFSC' : 'UPI ID'}
                      </span>
                      <span className="text-xs sm:text-sm font-bold font-mono-tabular text-[#111827] break-all block">
                        {p.upiId}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyPayoutDetails(p.id, p.upiId)}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E5E7EB] bg-[#F4F6F9] hover:bg-[#E8F0FE] text-xs font-semibold text-[#1A73E8] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      {copiedPayoutId === p.id ? (
                        <Check className="w-3.5 h-3.5 text-[#15803D]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedPayoutId === p.id ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>

                  {isPending && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleResolvePayout(p.id, 'paid')}
                        className="sm:col-span-2 min-h-[42px] px-3 py-2 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
                      >
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>Mark as Paid (Deduct Balance)</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleResolvePayout(p.id, 'rejected')}
                        className="min-h-[42px] px-3 py-2 rounded-xl bg-[#FEF2F2] border border-[#FECACA] hover:bg-[#FEE2E2] text-[#DC2626] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
                      >
                        <X className="w-4 h-4 shrink-0" />
                        <span>Reject</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. Financial Ledger */}
      <section className="bg-white border border-[#E5E7EB] rounded-2xl p-4 sm:p-5">
          <h3 className="text-base font-bold text-[#111827] pb-3 border-b border-[#E5E7EB]">
            Live Financial Ledger
          </h3>
          {ledger.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#6B7280]">
              No transactions recorded yet.
            </div>
          ) : (
            <>
              {/* Mobile Stacked Cards (< md) */}
              <div className="md:hidden divide-y divide-[#F3F4F6] mt-2">
                {ledger.slice(0, 15).map((tx) => (
                  <div key={tx.id} className="py-3 space-y-1.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#111827] truncate">{tx.userName}</p>
                        <p className="text-[11px] text-[#6B7280] truncate">{tx.note}</p>
                      </div>
                      <div className="text-right font-mono-tabular shrink-0">
                        <p className="font-semibold text-[#111827]">
                          {formatLocalPrice(tx.countryCode, tx.amountLocal)}
                        </p>
                        <p className="text-[10px] text-[#6B7280]">{formatInr(tx.amountInr)}</p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[#4B5563]">
                      <span>Host: {formatInr(tx.hostEarnedInr)}</span>
                      <span className="font-bold text-[#15803D]">
                        Admin: +{formatInr(tx.adminProfitInr)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table (md and up) */}
              <div className="hidden md:block overflow-x-auto mt-2">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] text-[#6B7280]">
                      <th className="py-2.5 pr-3 font-semibold">Member &amp; Entry</th>
                      <th className="py-2.5 px-3 font-semibold">Amount</th>
                      <th className="py-2.5 px-3 font-semibold">Host Share</th>
                      <th className="py-2.5 pl-3 font-semibold text-right">Admin Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {ledger.slice(0, 15).map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-3 pr-3">
                          <p className="font-semibold text-[#111827]">{tx.userName}</p>
                          <p className="text-[11px] text-[#6B7280]">{tx.note}</p>
                        </td>
                        <td className="py-3 px-3 font-mono-tabular font-semibold text-[#111827]">
                          {formatLocalPrice(tx.countryCode, tx.amountLocal)}
                          <div className="text-[10px] text-[#6B7280]">
                            {formatInr(tx.amountInr)}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono-tabular text-[#374151]">
                          {formatInr(tx.hostEarnedInr)}
                        </td>
                        <td className="py-3 pl-3 text-right font-mono-tabular font-bold text-[#15803D]">
                          +{formatInr(tx.adminProfitInr)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </div>
  );
};
