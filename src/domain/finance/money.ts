import { CurrencyDescriptor } from './types';

export const DEFAULT_CURRENCY_PRECISION = 2;
export const MAX_CURRENCY_PRECISION = 3;
const PERCENT_SCALE_DECIMALS = 4;
const PERCENT_SCALE_FACTOR = 1_000_000n; // 100 * 10^4

interface ParsedDecimalParts {
  negative: boolean;
  intPart: string;
  fracPart: string;
}

/**
 * Clamps currency decimal precision to an integer in [0, 3].
 */
export function clampPrecision(decimals?: number): number {
  if (typeof decimals !== 'number' || !Number.isInteger(decimals)) {
    return DEFAULT_CURRENCY_PRECISION;
  }
  if (decimals < 0) return 0;
  if (decimals > MAX_CURRENCY_PRECISION) return MAX_CURRENCY_PRECISION;
  return decimals;
}

/**
 * Normalizes a finite number or decimal string (including scientific notation)
 * into exact sign, integer digits, and fractional digits without binary scaling loss.
 */
function parseDecimalParts(input: number | string): ParsedDecimalParts | null {
  let raw: string;
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return null;
    if (Object.is(input, -0) || input === 0) {
      return { negative: false, intPart: '0', fracPart: '' };
    }
    raw = input.toString();
  } else {
    raw = input.trim();
    if (!raw) return null;
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw)) {
      return null;
    }
  }

  let negative = false;
  if (raw.startsWith('-')) {
    negative = true;
    raw = raw.slice(1);
  } else if (raw.startsWith('+')) {
    raw = raw.slice(1);
  }

  const [mantissa, expStr] = raw.toLowerCase().split('e');
  const exponent = expStr ? Number.parseInt(expStr, 10) : 0;
  if (!Number.isFinite(exponent)) return null;

  const dotIdx = mantissa.indexOf('.');
  const rawInt = dotIdx >= 0 ? mantissa.slice(0, dotIdx) : mantissa;
  const rawFrac = dotIdx >= 0 ? mantissa.slice(dotIdx + 1) : '';
  const digits = `${rawInt}${rawFrac}`;
  const decimalPos = rawInt.length + exponent;

  let intPart: string;
  let fracPart: string;
  if (decimalPos <= 0) {
    intPart = '0';
    fracPart = `${'0'.repeat(-decimalPos)}${digits}`;
  } else if (decimalPos >= digits.length) {
    intPart = `${digits}${'0'.repeat(decimalPos - digits.length)}`;
    fracPart = '';
  } else {
    intPart = digits.slice(0, decimalPos);
    fracPart = digits.slice(decimalPos);
  }

  intPart = intPart.replace(/^0+(?=\d)/, '') || '0';
  return { negative, intPart, fracPart };
}

/**
 * Scales a finite number or decimal string into exact integer units at an arbitrary
 * non-negative decimal precision using commercial half-away-from-zero rounding.
 */
function scaleDecimalToInteger(value: number | string, scaleDecimals: number): number {
  const safeScale =
    Number.isInteger(scaleDecimals) && scaleDecimals >= 0 ? scaleDecimals : 0;
  const parsed = parseDecimalParts(value);
  if (!parsed) return 0;

  const paddedFrac = parsed.fracPart.padEnd(safeScale + 1, '0');
  const keptFrac = safeScale > 0 ? paddedFrac.slice(0, safeScale) : '';
  const roundDigit = paddedFrac[safeScale] ?? '0';

  let magnitude = BigInt(`${parsed.intPart}${keptFrac}`);
  if (roundDigit >= '5') {
    magnitude += 1n;
  }
  if (magnitude === 0n) return 0;

  const signed = parsed.negative ? -magnitude : magnitude;
  return Number(signed);
}

/**
 * Converts a monetary amount into exact integer minor units (e.g. paise/cents)
 * using commercial half-away-from-zero rounding on decimal digits.
 */
export function toMinorUnits(
  value: number | string,
  precision: number = DEFAULT_CURRENCY_PRECISION
): number {
  return scaleDecimalToInteger(value, clampPrecision(precision));
}

/**
 * Converts integer minor units back to a standard decimal number at the given precision.
 */
export function fromMinorUnits(
  minorUnits: number,
  precision: number = DEFAULT_CURRENCY_PRECISION
): number {
  const safePrecision = clampPrecision(precision);
  if (!Number.isFinite(minorUnits) || minorUnits === 0) return 0;

  const roundedMinor = Math.trunc(minorUnits);
  if (roundedMinor === 0) return 0;
  if (safePrecision === 0) return roundedMinor;

  const negative = roundedMinor < 0;
  const digits = String(Math.abs(roundedMinor)).padStart(safePrecision + 1, '0');
  const splitIdx = digits.length - safePrecision;
  const formatted = `${negative ? '-' : ''}${digits.slice(0, splitIdx)}.${digits.slice(splitIdx)}`;
  return Number(formatted);
}

/**
 * Rounds any numeric monetary amount safely at the specified decimal precision.
 */
export function roundMoney(
  value: number,
  precision: number = DEFAULT_CURRENCY_PRECISION
): number {
  const safePrecision = clampPrecision(precision);
  return fromMinorUnits(toMinorUnits(value, safePrecision), safePrecision);
}

export function addMoney(
  a: number,
  b: number,
  precision: number = DEFAULT_CURRENCY_PRECISION
): number {
  const safePrecision = clampPrecision(precision);
  return fromMinorUnits(
    toMinorUnits(a, safePrecision) + toMinorUnits(b, safePrecision),
    safePrecision
  );
}

export function subtractMoney(
  a: number,
  b: number,
  precision: number = DEFAULT_CURRENCY_PRECISION
): number {
  const safePrecision = clampPrecision(precision);
  return fromMinorUnits(
    toMinorUnits(a, safePrecision) - toMinorUnits(b, safePrecision),
    safePrecision
  );
}

export function sumMoney(
  values: ReadonlyArray<number>,
  precision: number = DEFAULT_CURRENCY_PRECISION
): number {
  const safePrecision = clampPrecision(precision);
  let totalMinor = 0;
  for (const val of values) {
    totalMinor += toMinorUnits(val, safePrecision);
  }
  return fromMinorUnits(totalMinor, safePrecision);
}

export function multiplyMoney(
  amount: number,
  quantity: number,
  precision: number = DEFAULT_CURRENCY_PRECISION
): number {
  const safePrecision = clampPrecision(precision);
  if (!Number.isFinite(amount) || !Number.isFinite(quantity)) return 0;
  const amountMinor = BigInt(toMinorUnits(amount, safePrecision));
  const qtyScaled = BigInt(scaleDecimalToInteger(quantity, PERCENT_SCALE_DECIMALS));
  const scale = 10_000n;
  const product = amountMinor * qtyScaled;
  return fromMinorUnits(divideRoundHalfAway(product, scale), safePrecision);
}

/**
 * Exact BigInt half-away-from-zero division: round(numerator / denominator).
 */
export function divideRoundHalfAway(
  numerator: bigint,
  denominator: bigint
): number {
  if (denominator === 0n || numerator === 0n) return 0;
  const negative = (numerator < 0n) !== (denominator < 0n);
  const absNum = numerator < 0n ? -numerator : numerator;
  const absDen = denominator < 0n ? -denominator : denominator;

  let quotient = absNum / absDen;
  const remainder = absNum % absDen;
  if (remainder * 2n >= absDen) {
    quotient += 1n;
  }
  if (quotient === 0n) return 0;
  return Number(negative ? -quotient : quotient);
}

/**
 * Computes round(baseAmount * (percent / 100)) in minor units without float drift.
 */
export function calculatePercentageMinorUnits(
  baseMinorUnits: number,
  percent: number
): number {
  if (!Number.isFinite(baseMinorUnits) || !Number.isFinite(percent)) return 0;
  if (baseMinorUnits === 0 || percent === 0) return 0;

  const baseBig = BigInt(Math.trunc(baseMinorUnits));
  const percentScaled = BigInt(scaleDecimalToInteger(percent, PERCENT_SCALE_DECIMALS));
  return divideRoundHalfAway(baseBig * percentScaled, PERCENT_SCALE_FACTOR);
}

export function calculatePercentageAmount(
  baseAmount: number,
  percent: number,
  precision: number = DEFAULT_CURRENCY_PRECISION
): number {
  const safePrecision = clampPrecision(precision);
  const baseMinor = toMinorUnits(baseAmount, safePrecision);
  return fromMinorUnits(
    calculatePercentageMinorUnits(baseMinor, percent),
    safePrecision
  );
}

/**
 * Extracts tax component from a tax-inclusive gross amount in minor units:
 * net = round(gross * 100 / (100 + taxPercent)), tax = gross - net.
 */
export function extractInclusiveTaxMinorUnits(
  grossMinorUnits: number,
  taxRatePercent: number
): number {
  if (!Number.isFinite(grossMinorUnits) || !Number.isFinite(taxRatePercent)) {
    return 0;
  }
  if (grossMinorUnits <= 0 || taxRatePercent <= 0) return 0;

  const grossBig = BigInt(Math.trunc(grossMinorUnits));
  const rateScaled = BigInt(scaleDecimalToInteger(taxRatePercent, PERCENT_SCALE_DECIMALS));
  const netMinor = divideRoundHalfAway(
    grossBig * PERCENT_SCALE_FACTOR,
    PERCENT_SCALE_FACTOR + rateScaled
  );
  return Math.max(0, Math.trunc(grossMinorUnits) - netMinor);
}

export function parseMonetaryInput(
  paidInput: string | number,
  precision: number = DEFAULT_CURRENCY_PRECISION
): number {
  const safePrecision = clampPrecision(precision);
  if (typeof paidInput === 'number') {
    if (!Number.isFinite(paidInput) || paidInput < 0) return 0;
    return roundMoney(paidInput, safePrecision);
  }
  const trimmed = paidInput.trim();
  if (!trimmed) return 0;
  const parsed = Number.parseFloat(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return roundMoney(parsed, safePrecision);
}

export function formatMoney(
  value: number,
  config: Pick<CurrencyDescriptor, 'symbol' | 'decimals' | 'symbolPosition'>
): string {
  const decimals = clampPrecision(config.decimals);
  const minor = toMinorUnits(value, decimals);
  const isNegative = minor < 0;
  const absFormatted = fromMinorUnits(Math.abs(minor), decimals).toFixed(decimals);
  const symbol = config.symbol || '₹';
  const combined =
    config.symbolPosition === 'after'
      ? `${absFormatted} ${symbol}`
      : `${symbol}${absFormatted}`;
  return isNegative ? `-${combined}` : combined;
}

export function formatSignedMoney(
  value: number,
  config: Pick<CurrencyDescriptor, 'symbol' | 'decimals' | 'symbolPosition'>
): string {
  const decimals = clampPrecision(config.decimals);
  const rounded = roundMoney(value, decimals);
  if (rounded > 0) return `+${formatMoney(rounded, config)}`;
  if (rounded < 0) return formatMoney(rounded, config);
  return formatMoney(0, config);
}
