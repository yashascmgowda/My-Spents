export interface CurrencyInfo {
  code: string;
  symbol: string;
  name: string;
  locale: string;
}

export const CURRENCIES: CurrencyInfo[] = [
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', locale: 'en-IN' },
  { code: 'USD', symbol: '$', name: 'US Dollar', locale: 'en-US' },
  { code: 'EUR', symbol: '€', name: 'Euro', locale: 'en-IE' },
  { code: 'GBP', symbol: '£', name: 'British Pound', locale: 'en-GB' },
  { code: 'AED', symbol: 'د.إ', name: 'UAE Dirham', locale: 'en-AE' },
  { code: 'SAR', symbol: 'ر.س', name: 'Saudi Riyal', locale: 'en-SA' },
  { code: 'QAR', symbol: 'ر.ق', name: 'Qatari Riyal', locale: 'en-QA' },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', locale: 'en-SG' },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', locale: 'en-AU' },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar', locale: 'en-CA' },
  { code: 'CHF', symbol: 'CHF', name: 'Swiss Franc', locale: 'de-CH' },
  { code: 'CNY', symbol: '¥', name: 'Chinese Yuan', locale: 'zh-CN' },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', locale: 'ja-JP' },
  { code: 'MYR', symbol: 'RM', name: 'Malaysian Ringgit', locale: 'en-MY' },
  { code: 'THB', symbol: '฿', name: 'Thai Baht', locale: 'en-TH' },
  { code: 'IDR', symbol: 'Rp', name: 'Indonesian Rupiah', locale: 'id-ID' },
  { code: 'PHP', symbol: '₱', name: 'Philippine Peso', locale: 'en-PH' },
  { code: 'NZD', symbol: 'NZ$', name: 'New Zealand Dollar', locale: 'en-NZ' },
  { code: 'ZAR', symbol: 'R', name: 'South African Rand', locale: 'en-ZA' },
  { code: 'BRL', symbol: 'R$', name: 'Brazilian Real', locale: 'pt-BR' },
  { code: 'MXN', symbol: 'MX$', name: 'Mexican Peso', locale: 'es-MX' },
  { code: 'TRY', symbol: '₺', name: 'Turkish Lira', locale: 'tr-TR' },
  { code: 'NPR', symbol: 'रू', name: 'Nepalese Rupee', locale: 'ne-NP' },
  { code: 'LKR', symbol: 'Rs', name: 'Sri Lankan Rupee', locale: 'en-LK' },
  { code: 'BDT', symbol: '৳', name: 'Bangladeshi Taka', locale: 'bn-BD' },
  { code: 'PKR', symbol: 'Rs', name: 'Pakistani Rupee', locale: 'en-PK' },
];

export const DEFAULT_CURRENCY = 'INR';
export const CURRENCY_CODES = CURRENCIES.map((currency) => currency.code);

const currencyMap = new Map(CURRENCIES.map((currency) => [currency.code, currency]));

export function isSupportedCurrency(code: string | null | undefined): boolean {
  return !!code && currencyMap.has(code.toUpperCase());
}

export function getCurrency(code: string | null | undefined): CurrencyInfo {
  const normalized = (code || DEFAULT_CURRENCY).toUpperCase();
  return (
    currencyMap.get(normalized) ?? {
      code: normalized,
      symbol: normalized,
      name: normalized,
      locale: 'en-US',
    }
  );
}

export function currencySymbol(code: string | null | undefined): string {
  return getCurrency(code).symbol;
}

export function currencyLabel(code: string | null | undefined): string {
  const c = getCurrency(code);
  return `${c.code} · ${c.name} (${c.symbol})`;
}

export const CURRENCY_PICKER_OPTIONS = CURRENCIES.map((currency) => ({
  value: currency.code,
  label: `${currency.code} · ${currency.name}`,
  subtitle: `Symbol ${currency.symbol}`,
  badge: currency.symbol,
}));
