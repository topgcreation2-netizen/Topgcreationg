import type { CountryCode, CurrencyCode, PricingConfig } from '../types';

export interface CountryMetadata {
  code: CountryCode;
  name: string;
  dialCode: string;
  flag: string;
  currency: CurrencyCode;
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
  US: {
    code: 'US',
    name: 'America',
    dialCode: '+1',
    flag: '🇺🇸',
    currency: 'USD',
    symbol: '$',
    inrExchangeRate: 84,
  },
  EG: {
    code: 'EG',
    name: 'Egypt',
    dialCode: '+20',
    flag: '🇪🇬',
    currency: 'EGP',
    symbol: 'E£',
    inrExchangeRate: 1.72,
  },
  DE: {
    code: 'DE',
    name: 'Germany',
    dialCode: '+49',
    flag: '🇩🇪',
    currency: 'EUR',
    symbol: '€',
    inrExchangeRate: 91,
  },
  GB: {
    code: 'GB',
    name: 'UK',
    dialCode: '+44',
    flag: '🇬🇧',
    currency: 'GBP',
    symbol: '£',
    inrExchangeRate: 106.5,
  },
  FR: {
    code: 'FR',
    name: 'France',
    dialCode: '+33',
    flag: '🇫🇷',
    currency: 'EUR',
    symbol: '€',
    inrExchangeRate: 91,
  },
  BR: {
    code: 'BR',
    name: 'Brazil',
    dialCode: '+55',
    flag: '🇧🇷',
    currency: 'BRL',
    symbol: 'R$',
    inrExchangeRate: 14.8,
  },
  NG: {
    code: 'NG',
    name: 'Nigeria',
    dialCode: '+234',
    flag: '🇳🇬',
    currency: 'NGN',
    symbol: '₦',
    inrExchangeRate: 0.054,
  },
  TZ: {
    code: 'TZ',
    name: 'Tanzania',
    dialCode: '+255',
    flag: '🇹🇿',
    currency: 'TZS',
    symbol: 'TZS ',
    inrExchangeRate: 0.032,
  },
};

export const COUNTRY_LIST: CountryMetadata[] = [
  COUNTRIES.IN,
  COUNTRIES.PH,
  COUNTRIES.SA,
  COUNTRIES.AE,
  COUNTRIES.QA,
  COUNTRIES.US,
  COUNTRIES.CA,
  COUNTRIES.GB,
  COUNTRIES.DE,
  COUNTRIES.FR,
  COUNTRIES.BR,
  COUNTRIES.EG,
  COUNTRIES.NG,
  COUNTRIES.TZ,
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
  americaPriceUsd: 0.99,
  americaPackSize: 10,
  egyptPriceEgp: 49,
  egyptPackSize: 10,
  germanyPriceEur: 0.99,
  germanyPackSize: 10,
  ukPriceGbp: 0.79,
  ukPackSize: 10,
  francePriceEur: 0.99,
  francePackSize: 10,
  brazilPriceBrl: 4.99,
  brazilPackSize: 10,
  nigeriaPriceNgn: 1490,
  nigeriaPackSize: 10,
  tanzaniaPriceTzs: 2490,
  tanzaniaPackSize: 10,
  hostRateInrPerMin: 3,
  videoCallingEnabled: false,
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
    case 'US':
      return pricing.americaPriceUsd ?? 0.99;
    case 'EG':
      return pricing.egyptPriceEgp ?? 49;
    case 'DE':
      return pricing.germanyPriceEur ?? 0.99;
    case 'GB':
      return pricing.ukPriceGbp ?? 0.79;
    case 'FR':
      return pricing.francePriceEur ?? 0.99;
    case 'BR':
      return pricing.brazilPriceBrl ?? 4.99;
    case 'NG':
      return pricing.nigeriaPriceNgn ?? 1490;
    case 'TZ':
      return pricing.tanzaniaPriceTzs ?? 2490;
  }
}

export function getCountryPackSize(countryCode: CountryCode, pricing: PricingConfig): number {
  if (countryCode === 'CA') {
    return Math.max(1, pricing.canadaPackSize ?? pricing.diamondPackSize ?? 10);
  }
  if (countryCode === 'PH') {
    return Math.max(1, pricing.philippinesPackSize ?? pricing.diamondPackSize ?? 10);
  }
  if (countryCode === 'US') {
    return Math.max(1, pricing.americaPackSize ?? pricing.diamondPackSize ?? 10);
  }
  if (countryCode === 'EG') {
    return Math.max(1, pricing.egyptPackSize ?? pricing.diamondPackSize ?? 10);
  }
  if (countryCode === 'DE') {
    return Math.max(1, pricing.germanyPackSize ?? pricing.diamondPackSize ?? 10);
  }
  if (countryCode === 'GB') {
    return Math.max(1, pricing.ukPackSize ?? pricing.diamondPackSize ?? 10);
  }
  if (countryCode === 'FR') {
    return Math.max(1, pricing.francePackSize ?? pricing.diamondPackSize ?? 10);
  }
  if (countryCode === 'BR') {
    return Math.max(1, pricing.brazilPackSize ?? pricing.diamondPackSize ?? 10);
  }
  if (countryCode === 'NG') {
    return Math.max(1, pricing.nigeriaPackSize ?? pricing.diamondPackSize ?? 10);
  }
  if (countryCode === 'TZ') {
    return Math.max(1, pricing.tanzaniaPackSize ?? pricing.diamondPackSize ?? 10);
  }
  return Math.max(1, pricing.diamondPackSize);
}

export function formatLocalPrice(countryCode: CountryCode, amount: number): string {
  const meta = COUNTRIES[countryCode];
  if (countryCode === 'CA') return `$${amount.toFixed(2)} CAD`;
  if (countryCode === 'PH') return `₱${amount.toFixed(2)} PHP`;
  if (countryCode === 'US') return `$${amount.toFixed(2)} USD`;
  if (countryCode === 'EG') return `E£${amount.toFixed(2)} EGP`;
  if (countryCode === 'DE' || countryCode === 'FR') return `€${amount.toFixed(2)} EUR`;
  if (countryCode === 'GB') return `£${amount.toFixed(2)} GBP`;
  if (countryCode === 'BR') return `R$${amount.toFixed(2)} BRL`;
  if (countryCode === 'NG') {
    return `₦${Math.round(amount).toLocaleString('en-US')} NGN`;
  }
  if (countryCode === 'TZ') {
    return `${Math.round(amount).toLocaleString('en-US')} TZS`;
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
