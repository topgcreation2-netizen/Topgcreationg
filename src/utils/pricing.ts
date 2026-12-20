import type { CountryCode, PricingConfig } from '../types';

export interface CountryMetadata {
  code: CountryCode;
  name: string;
  dialCode: string;
  flag: string;
  currency: 'INR' | 'SAR' | 'AED' | 'QAR' | 'CAD' | 'PHP';
  symbol: string;
  inrExchangeRate: number; // Approximate live INR conversion for unified Admin ledger
}

export const COUNTRIES: Record<CountryCode, CountryMetadata> = {
  IN: {
    code: 'IN',
    name: 'India',
    dialCode: '+91',
    flag: '🇮🇳',
    currency: 'INR',
    symbol: '₹',
    inrExchangeRate: 1,
  },
  SA: {
    code: 'SA',
    name: 'Saudi Arabia',
    dialCode: '+966',
    flag: '🇸🇦',
    currency: 'SAR',
    symbol: 'SAR ',
    inrExchangeRate: 22.5,
  },
  AE: {
    code: 'AE',
    name: 'UAE',
    dialCode: '+971',
    flag: '🇦🇪',
    currency: 'AED',
    symbol: 'AED ',
    inrExchangeRate: 22.9,
  },
  QA: {
    code: 'QA',
    name: 'Qatar',
    dialCode: '+974',
    flag: '🇶🇦',
    currency: 'QAR',
    symbol: 'QAR ',
    inrExchangeRate: 23.1,
  },
  CA: {
    code: 'CA',
    name: 'Canada',
    dialCode: '+1',
    flag: '🇨🇦',
    currency: 'CAD',
    symbol: '$',
    inrExchangeRate: 61.5,
  },
  PH: {
    code: 'PH',
    name: 'Philippines',
    dialCode: '+63',
    flag: '🇵🇭',
    currency: 'PHP',
    symbol: '₱',
    inrExchangeRate: 1.48,
  },
};

export const COUNTRY_LIST: CountryMetadata[] = [
  COUNTRIES.IN,
  COUNTRIES.SA,
  COUNTRIES.AE,
  COUNTRIES.QA,
  COUNTRIES.CA,
  COUNTRIES.PH,
];

export const DEFAULT_PRICING: PricingConfig = {
  diamondPackSize: 10,
  indiaPriceInr: 35,
  saudiPriceSar: 3,
  uaePriceAed: 3,
  qatarPriceQar: 3,
  canadaPriceCad: 1.49,
  canadaPackSize: 10,
  philippinesPricePhp: 55,
  philippinesPackSize: 10,
  hostRateInrPerMin: 3,
  updatedAt: new Date().toISOString(),
};

export function getCountryPackPrice(countryCode: CountryCode, pricing: PricingConfig): number {
  switch (countryCode) {
    case 'IN':
      return pricing.indiaPriceInr;
    case 'SA':
      return pricing.saudiPriceSar;
    case 'AE':
      return pricing.uaePriceAed;
    case 'QA':
      return pricing.qatarPriceQar;
    case 'CA':
      return pricing.canadaPriceCad ?? 1.49;
    case 'PH':
      return pricing.philippinesPricePhp ?? 55;
  }
}

export function getCountryPackSize(countryCode: CountryCode, pricing: PricingConfig): number {
  if (countryCode === 'CA') {
    return Math.max(1, pricing.canadaPackSize ?? pricing.diamondPackSize ?? 10);
  }
  if (countryCode === 'PH') {
    return Math.max(1, pricing.philippinesPackSize ?? pricing.diamondPackSize ?? 10);
  }
  return Math.max(1, pricing.diamondPackSize);
}

export function formatLocalPrice(countryCode: CountryCode, amount: number): string {
  const meta = COUNTRIES[countryCode];
  if (countryCode === 'CA') {
    return `$${amount.toFixed(2)} CAD`;
  }
  if (countryCode === 'PH') {
    return `₱${amount.toFixed(2)} PHP`;
  }
  const rounded = Number.isInteger(amount) ? amount.toString() : amount.toFixed(2);
  return countryCode === 'IN' ? `₹${rounded}` : `${rounded} ${meta.currency}`;
}

export function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Calculates per-minute call revenue, host payout (₹3.00/min), and exact Admin profit
 * in INR based on the caller's active country pricing & diamond pack size.
 */
export function calculateMinuteEconomics(countryCode: CountryCode, pricing: PricingConfig) {
  const meta = COUNTRIES[countryCode];
  const packPriceLocal = getCountryPackPrice(countryCode, pricing);
  const packSize = getCountryPackSize(countryCode, pricing);
  const perDiamondLocal = packPriceLocal / packSize;
  const perDiamondInr = Number((perDiamondLocal * meta.inrExchangeRate).toFixed(2));
  const hostEarnedInr = Number(pricing.hostRateInrPerMin.toFixed(2));
  const adminProfitInr = Number(Math.max(0, perDiamondInr - hostEarnedInr).toFixed(2));

  return {
    perDiamondLocal,
    perDiamondInr,
    hostEarnedInr,
    adminProfitInr,
  };
}
