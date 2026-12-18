import React from 'react';
import { BrandAnimationStyle } from '../types/pos';

interface AnimatedBrandTitleProps {
  storeName: string;
  posTitle: string;
  animation?: BrandAnimationStyle;
  compact?: boolean;
  darkText?: boolean;
}

function WaveText({
  text,
  className,
  baseDelayMs = 0,
}: {
  text: string;
  className: string;
  baseDelayMs?: number;
}) {
  return (
    <span className={className} aria-label={text}>
      {Array.from(text).map((char, idx) => (
        <span
          key={`${idx}-${char}`}
          aria-hidden="true"
          className="brand-anim-wave-char"
          style={{ animationDelay: `${baseDelayMs + idx * 55}ms` }}
        >
          {char === ' ' ? '\u00A0' : char}
        </span>
      ))}
    </span>
  );
}

export function AnimatedBrandTitle({
  storeName,
  posTitle,
  animation = 'shimmer',
  compact = false,
  darkText = false,
}: AnimatedBrandTitleProps) {
  const storeColor = darkText ? 'text-[#f2dfc7]' : 'text-[#6d452c]';
  const titleColor = darkText ? 'text-[#fff7ed]' : 'text-[#55311d]';

  const storeSizeClass = compact
    ? 'text-[12px] leading-tight'
    : 'text-[11px] sm:text-[13px] leading-tight';

  const titleSizeClass = compact
    ? 'text-[16px] sm:text-[18px] leading-tight'
    : 'text-[16px] sm:text-[22px] lg:text-[27px] xl:text-[29px] leading-none';

  const wrapperAnimClass =
    animation === 'float'
      ? 'brand-anim-float'
      : animation === 'pulse'
      ? 'brand-anim-pulse'
      : animation === 'marquee'
      ? 'brand-anim-marquee'
      : '';

  const textAnimClass =
    animation === 'shimmer' && !darkText
      ? 'brand-anim-shimmer'
      : animation === 'typewriter'
      ? 'brand-anim-typewriter'
      : '';

  return (
    <div
      className={`flex flex-col items-start min-w-0 overflow-hidden ${wrapperAnimClass}`}
    >
      {animation === 'wave' ? (
        <>
          <WaveText
            text={storeName}
            className={`font-serif italic font-semibold ${storeSizeClass} ${storeColor} max-w-full whitespace-nowrap`}
            baseDelayMs={0}
          />
          <WaveText
            text={posTitle}
            className={`font-extrabold tracking-[0.05em] ${titleSizeClass} ${titleColor} text-left max-w-full whitespace-nowrap`}
            baseDelayMs={180}
          />
        </>
      ) : (
        <>
          <span
            className={`font-serif italic font-semibold ${storeSizeClass} ${storeColor} ${textAnimClass} truncate max-w-full`}
          >
            {storeName}
          </span>
          <span
            className={`font-extrabold tracking-[0.05em] ${titleSizeClass} ${titleColor} ${textAnimClass} text-left truncate max-w-full`}
          >
            {posTitle}
          </span>
        </>
      )}
    </div>
  );
}
