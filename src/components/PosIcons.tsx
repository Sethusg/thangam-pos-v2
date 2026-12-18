import React, { useEffect, useId, useState } from 'react';
import {
  BrandSettings,
  CategoryIconKey,
  CategoryId,
  MenuItem,
} from '../types/pos';

export function FreddersEmblem({
  className = 'w-16 h-16',
  brand,
}: {
  className?: string;
  brand?: Partial<BrandSettings>;
}) {
  const uid = useId().replace(/:/g, '');
  const [imgFailed, setImgFailed] = useState(false);

  const logoImageUrl = brand?.logoImageUrl?.trim() || undefined;
  const topText = (brand?.logoTopText ?? 'THANGAM').trim().toUpperCase();
  const bottomText = (brand?.logoBottomText ?? 'COFFEE').trim().toUpperCase();
  const primaryColor = brand?.emblemColor || '#4B2B1B';
  const ariaLabel =
    brand?.storeName?.trim() ||
    `${topText || 'THANGAM'} ${bottomText || 'COFFEE'} emblem`;

  useEffect(() => {
    setImgFailed(false);
  }, [logoImageUrl]);

  if (logoImageUrl && !imgFailed) {
    return (
      <div
        className={`${className} rounded-full overflow-hidden border-2 border-[#cbb297] bg-[#faf4ec] flex items-center justify-center shrink-0`}
      >
        <img
          src={logoImageUrl}
          alt={ariaLabel}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain p-0.5"
        />
      </div>
    );
  }

  const topFontSize = topText.length > 11 ? 9.2 : topText.length > 8 ? 10.2 : 11.5;
  const bottomFontSize =
    bottomText.length > 11 ? 8.8 : bottomText.length > 8 ? 9.6 : 10.5;
  const topArcId = `${uid}-topArc`;
  const bottomArcId = `${uid}-bottomArc`;

  return (
    <svg viewBox="0 0 120 120" className={className} aria-label={ariaLabel}>
      {/* Outer scalloped / stitched ring */}
      <circle cx="60" cy="60" r="56" fill={primaryColor} />
      <circle
        cx="60"
        cy="60"
        r="52"
        fill="none"
        stroke="#F6EDE2"
        strokeWidth="1.5"
        strokeDasharray="3 2"
      />
      <circle
        cx="60"
        cy="60"
        r="46"
        fill={primaryColor}
        fillOpacity="0.88"
        stroke="#DFC3A5"
        strokeWidth="1"
      />
      <circle
        cx="60"
        cy="60"
        r="33"
        fill="#FAF4EC"
        stroke={primaryColor}
        strokeWidth="1.5"
      />

      {/* Circular text paths */}
      <defs>
        <path id={topArcId} d="M 19,60 A 41,41 0 1,1 101,60" />
        <path id={bottomArcId} d="M 101,62 A 41,41 0 1,1 19,62" />
      </defs>
      {topText && (
        <text
          fill="#FAF4EC"
          fontSize={topFontSize}
          fontWeight="800"
          letterSpacing={topText.length > 10 ? '1.3' : '2.2'}
          fontFamily="Outfit, sans-serif"
        >
          <textPath href={`#${topArcId}`} startOffset="50%" textAnchor="middle">
            {topText}
          </textPath>
        </text>
      )}
      {bottomText && (
        <text
          fill="#FAF4EC"
          fontSize={bottomFontSize}
          fontWeight="700"
          letterSpacing={bottomText.length > 10 ? '1.5' : '2.8'}
          fontFamily="Outfit, sans-serif"
        >
          <textPath href={`#${bottomArcId}`} startOffset="50%" textAnchor="middle">
            {bottomText}
          </textPath>
        </text>
      )}

      {/* Side decorative dots */}
      <circle cx="20" cy="60" r="2.2" fill="#DFC3A5" />
      <circle cx="100" cy="60" r="2.2" fill="#DFC3A5" />

      {/* Center steaming cup */}
      <path
        d="M52 44 C51 40, 55 39, 54 35 M60 43 C59 38, 63 37, 62 33 M68 44 C67 40, 71 39, 70 35"
        fill="none"
        stroke={primaryColor}
        strokeOpacity="0.8"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M44 50 H73 V64 C73 71 67 75 58.5 75 C50 75 44 71 44 64 Z"
        fill={primaryColor}
      />
      <path
        d="M73 53 H78 C81 53 83 55.5 83 58.5 C83 61.5 81 64 78 64 H73"
        fill="none"
        stroke={primaryColor}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <ellipse cx="58.5" cy="78.5" rx="18" ry="3.2" fill={primaryColor} fillOpacity="0.82" />
    </svg>
  );
}

export function CategoryIcon({
  category,
  iconKey,
  imageUrl,
  label,
  className = 'w-9 h-9',
}: {
  category: CategoryId;
  iconKey?: CategoryIconKey;
  imageUrl?: string;
  label?: string;
  className?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [imageUrl]);

  if (imageUrl && !imgFailed) {
    return (
      <img
        src={imageUrl}
        alt={label ?? category}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${className} object-cover rounded-lg border border-[#cfb8a0] bg-white shadow-2xs`}
      />
    );
  }

  const resolved = iconKey ?? category;
  switch (resolved) {
    case 'coffee':
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none">
          <path
            d="M19 13C18.5 10.5 21 9.5 20.5 7M25 12C24.5 9.5 27 8.5 26.5 6"
            stroke="#5C3620"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M12 18H33V31C33 35.5 29.2 38.5 22.5 38.5C15.8 38.5 12 35.5 12 31V18Z"
            fill="#5C3620"
          />
          <path
            d="M33 21H36.5C39 21 40.5 22.8 40.5 25C40.5 27.2 39 29 36.5 29H33"
            stroke="#5C3620"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <rect x="15" y="21" width="15" height="2.4" rx="1.2" fill="#D5B293" />
          <ellipse cx="22.5" cy="40.5" rx="13.5" ry="2" fill="#7D5237" opacity="0.7" />
        </svg>
      );
    case 'tea':
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none">
          <path
            d="M21 12C20.5 9.5 23 8.5 22.5 6M27 11C26.5 8.5 29 7.5 28.5 5"
            stroke="#5C3620"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M11 19H34V27C34 33 29 37 22.5 37C16 37 11 33 11 27V19Z"
            fill="#5C3620"
          />
          <path
            d="M34 21.5H37.5C39.8 21.5 41 23 41 25C41 27 39.8 28.5 37.5 28.5H34"
            stroke="#5C3620"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          {/* Tea bag tag */}
          <path d="M23 19V25" stroke="#EAD9C7" strokeWidth="1.5" />
          <rect x="20.5" y="24.5" width="5" height="6" rx="1" fill="#EAD9C7" />
          <ellipse cx="22.5" cy="39.5" rx="15" ry="2.2" fill="#7D5237" />
        </svg>
      );
    case 'juice':
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none">
          <path d="M26 7L29 18" stroke="#5C3620" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="17" cy="17" r="5" fill="#C98A42" stroke="#5C3620" strokeWidth="1.8" />
          <path
            d="M16 18H33L30.5 40H18.5L16 18Z"
            fill="#FAF3E8"
            stroke="#5C3620"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path d="M17.3 24H31.7L30.2 38.5H18.8L17.3 24Z" fill="#7D5237" opacity="0.85" />
          <rect x="20" y="27" width="4" height="4" rx="0.8" fill="#FAF3E8" opacity="0.85" />
          <rect x="25.5" y="31" width="3.5" height="3.5" rx="0.8" fill="#FAF3E8" opacity="0.85" />
        </svg>
      );
    case 'smoothie':
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none">
          <path d="M27 6L24.5 18" stroke="#5C3620" strokeWidth="2.6" strokeLinecap="round" />
          <path
            d="M14 21C14 15.2 18.5 12 24 12C29.5 12 34 15.2 34 21"
            stroke="#5C3620"
            strokeWidth="2.3"
            fill="#F7EDE0"
          />
          <rect x="12.5" y="20" width="23" height="3.2" rx="1.6" fill="#5C3620" />
          <path
            d="M15 23.2H33L30.2 41H17.8L15 23.2Z"
            fill="#7D5237"
            stroke="#5C3620"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M16.5 31H31.5" stroke="#EFE2D1" strokeWidth="2.2" />
        </svg>
      );
    case 'bakery':
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none">
          <path
            d="M8 31C8 21.5 15 16 24 16C33 16 40 21.5 40 31C40 34 38 36 35 36H13C10 36 8 34 8 31Z"
            fill="#5C3620"
          />
          <path
            d="M17 19L19.5 25M24 17.5L25 24.5M31 19L30 25"
            stroke="#F4E7D7"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'roasted-beans':
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none">
          <g transform="rotate(-24 18 27)">
            <ellipse cx="18" cy="27" rx="8.5" ry="12" fill="#5C3620" />
            <path
              d="M18 16C15.5 21 20.5 26 18 38"
              stroke="#F3E6D5"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </g>
          <g transform="rotate(20 31 23)">
            <ellipse cx="31" cy="23" rx="8" ry="11.2" fill="#774A2E" stroke="#F6EFE6" strokeWidth="1.5" />
            <path
              d="M31 13C28.8 18 33.2 22.5 31 33.5"
              stroke="#F3E6D5"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
          </g>
        </svg>
      );
    case 'snack':
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none">
          <circle cx="24" cy="24" r="15" fill="#7B4D2E" stroke="#4D2B18" strokeWidth="2" />
          <circle cx="19" cy="20" r="2.2" fill="#3B1E10" />
          <circle cx="28" cy="18" r="2" fill="#3B1E10" />
          <circle cx="25" cy="27" r="2.4" fill="#3B1E10" />
          <circle cx="17" cy="29" r="1.8" fill="#3B1E10" />
          <circle cx="31" cy="27" r="1.8" fill="#3B1E10" />
        </svg>
      );
    case 'merch':
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none">
          <path
            d="M17 16V13C17 9.5 20 7 24 7C28 7 31 9.5 31 13V16"
            stroke="#5C3620"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M12 16H36L38 40H10L12 16Z"
            fill="#5C3620"
          />
          <circle cx="24" cy="28" r="5" fill="#EAD6BF" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none">
          <path
            d="M14 17H34L31.5 38H16.5L14 17Z"
            fill="#5C3620"
          />
          <rect x="12" y="13" width="24" height="4" rx="2" fill="#7A4C2E" />
          <circle cx="24" cy="27.5" r="4" fill="#E6CFB6" />
        </svg>
      );
  }
}

export function ProductArtwork({ item }: { item: MenuItem }) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [item.imageUrl]);

  if (item.imageUrl && !imgFailed) {
    return (
      <img
        src={item.imageUrl}
        alt={item.name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="w-13 h-13 object-cover rounded-lg border border-[#d1baa2] bg-white shadow-xs"
      />
    );
  }

  const { primary, secondary, accent, label, style } = item.artVariant;

  if (style === 'coffee-bag') {
    return (
      <svg viewBox="0 0 64 68" className="w-12 h-13 drop-shadow-sm" aria-hidden="true">
        {/* Top folded seal */}
        <path d="M18 6H46L44 13H20L18 6Z" fill={primary} stroke="#3E2718" strokeWidth="1.2" />
        <line x1="20" y1="10" x2="44" y2="10" stroke={secondary} strokeWidth="1" opacity="0.6" />
        {/* Main bag body */}
        <path
          d="M16 13H48L51 58C51 60.5 49 62 46.5 62H17.5C15 62 13 60.5 13 58L16 13Z"
          fill={primary}
          stroke="#3E2718"
          strokeWidth="1.2"
        />
        {/* Side gusset shadow */}
        <path d="M16 13L13 58L18 59L20 13Z" fill="#000000" opacity="0.14" />
        <path d="M48 13L51 58L46 59L44 13Z" fill="#000000" opacity="0.1" />
        {/* Center label */}
        <rect
          x="20"
          y="21"
          width="24"
          height="24"
          rx="2.5"
          fill={secondary}
          stroke={accent}
          strokeWidth="1.2"
        />
        {/* Emblem circle inside label */}
        <circle cx="32" cy="30" r="5" fill={accent} />
        <path d="M32 26.5C30.8 29 33.2 31 32 33.5" stroke={secondary} strokeWidth="1.2" strokeLinecap="round" />
        {/* Text bar */}
        <rect x="23" y="38.5" width="18" height="2.4" rx="1" fill={accent} opacity="0.85" />
        <rect x="26" y="42" width="12" height="1.5" rx="0.75" fill={accent} opacity="0.55" />
        {/* Bottom roast band */}
        <rect x="17" y="51" width="30" height="4.5" rx="1" fill={accent} opacity="0.8" />
        {label ? <title>{label}</title> : null}
      </svg>
    );
  }

  if (style === 'hot-cup') {
    return (
      <svg viewBox="0 0 64 64" className="w-12 h-12" aria-hidden="true">
        <path
          d="M25 14C24.5 11 27 10 26.5 7M33 13C32.5 10 35 9 34.5 6M40 15C39.5 12 42 11 41.5 8"
          stroke="#8D6143"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path d="M17 22H47L43 52C42.6 54.5 40.5 56 38 56H26C23.5 56 21.4 54.5 21 52L17 22Z" fill={secondary} stroke="#4C2E1B" strokeWidth="1.8" />
        <path d="M18.6 33H45.4L44.2 44H19.8L18.6 33Z" fill={primary} />
        <circle cx="32" cy="38.5" r="3.6" fill={accent} />
        <rect x="14.5" y="18" width="35" height="4.5" rx="2" fill="#4C2E1B" />
      </svg>
    );
  }

  if (style === 'iced-cup') {
    return (
      <svg viewBox="0 0 64 64" className="w-12 h-12" aria-hidden="true">
        <path d="M37 6L33 21" stroke="#5A3924" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M18 22H46L42.5 54C42.2 56 40.5 57 38.5 57H25.5C23.5 57 21.8 56 21.5 54L18 22Z" fill={secondary} stroke="#4C2E1B" strokeWidth="1.8" />
        <path d="M19.5 28H44.5L41.8 54.5H22.2L19.5 28Z" fill={primary} opacity="0.88" />
        <rect x="23" y="31" width="6" height="6" rx="1.2" fill="#FFFDF9" opacity="0.72" />
        <rect x="33" y="34" width="6" height="6" rx="1.2" fill="#FFFDF9" opacity="0.72" />
        <rect x="27" y="42" width="5.5" height="5.5" rx="1.2" fill="#FFFDF9" opacity="0.65" />
        <path d="M18 22C18 16.5 24 13.5 32 13.5C40 13.5 46 16.5 46 22Z" fill="#FFFFFF" fillOpacity="0.65" stroke="#4C2E1B" strokeWidth="1.6" />
      </svg>
    );
  }

  if (style === 'tea-cup') {
    return (
      <svg viewBox="0 0 64 64" className="w-12 h-12" aria-hidden="true">
        <path d="M27 16C26.5 13 29 12 28.5 9M35 15C34.5 12 37 11 36.5 8" stroke="#8C6B50" strokeWidth="1.9" strokeLinecap="round" />
        <path d="M15 24H45V35C45 43 38.5 48 30 48C21.5 48 15 43 15 35V24Z" fill={secondary} stroke="#4C2E1B" strokeWidth="1.8" />
        <path d="M17 28H43V35C43 41.2 37.5 45.8 30 45.8C22.5 45.8 17 41.2 17 35V28Z" fill={primary} opacity="0.88" />
        <path d="M45 27H49.5C52 27 53.5 29 53.5 31.5C53.5 34 52 36 49.5 36H45" fill="none" stroke="#4C2E1B" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="30" y1="24" x2="30" y2="33" stroke={secondary} strokeWidth="1.4" />
        <rect x="27" y="32" width="6" height="7" rx="1" fill={accent} />
        <ellipse cx="30" cy="51.5" rx="19" ry="3" fill="#B5987C" />
      </svg>
    );
  }

  if (style === 'juice-glass') {
    return (
      <svg viewBox="0 0 64 64" className="w-12 h-12" aria-hidden="true">
        <path d="M38 7L34 21" stroke="#5B3822" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="21" cy="21" r="7" fill={accent} stroke="#4C2E1B" strokeWidth="1.5" />
        <path d="M20 21H45L41.5 55H23.5L20 21Z" fill={secondary} stroke="#4C2E1B" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M21.4 27H43.6L40.8 53.2H24.2L21.4 27Z" fill={primary} />
        <rect x="25" y="32" width="5" height="5" rx="1" fill="#FFFFFF" opacity="0.65" />
        <rect x="33" y="38" width="5" height="5" rx="1" fill="#FFFFFF" opacity="0.65" />
      </svg>
    );
  }

  if (style === 'smoothie-cup') {
    return (
      <svg viewBox="0 0 64 64" className="w-12 h-12" aria-hidden="true">
        <path d="M36 6L33 19" stroke="#5B3822" strokeWidth="2.8" strokeLinecap="round" />
        <path d="M18 24C18 16.5 24 12.5 32 12.5C40 12.5 46 16.5 46 24Z" fill={secondary} stroke="#4C2E1B" strokeWidth="1.7" />
        <rect x="16" y="23" width="32" height="3.8" rx="1.9" fill="#4C2E1B" />
        <path d="M19 26.8H45L41.2 55.5H22.8L19 26.8Z" fill={primary} stroke="#4C2E1B" strokeWidth="1.7" strokeLinejoin="round" />
        <path d="M21 38H43" stroke={accent} strokeWidth="4" opacity="0.8" />
        <path d="M22.2 46H41.8" stroke={secondary} strokeWidth="2.5" opacity="0.6" />
      </svg>
    );
  }

  // Pastry / Bakery
  return (
    <svg viewBox="0 0 64 64" className="w-12 h-12" aria-hidden="true">
      <ellipse cx="32" cy="48" rx="22" ry="5" fill="#DFCBB5" />
      <path
        d="M12 41C12 29 20 21 32 21C44 21 52 29 52 41C52 45 48.5 47 44 47H20C15.5 47 12 45 12 41Z"
        fill={primary}
        stroke="#5A361E"
        strokeWidth="1.8"
      />
      <ellipse cx="32" cy="31" rx="10" ry="5" fill={accent} opacity="0.92" />
      <path
        d="M18 35C21 31 24 29 27 29M46 35C43 31 40 29 37 29"
        stroke={secondary}
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.8"
      />
    </svg>
  );
}

export function AddInArtwork({ artKey }: { artKey: string }) {
  switch (artKey) {
    case 'ground-coffee':
      return (
        <svg viewBox="0 0 56 44" className="w-11 h-9" aria-hidden="true">
          <ellipse cx="28" cy="34" rx="20" ry="5" fill="#D8C2AA" />
          <path d="M10 34C14 21 21 12 28 12C35 12 42 21 46 34Z" fill="#59331E" />
          <path d="M14 33C18 22 23 15 28 15C33 15 38 22 42 33Z" fill="#6F4127" />
          <circle cx="22" cy="26" r="1.3" fill="#3C2011" />
          <circle cx="29" cy="21" r="1.4" fill="#3C2011" />
          <circle cx="34" cy="28" r="1.3" fill="#3C2011" />
          <circle cx="26" cy="30" r="1.5" fill="#462514" />
        </svg>
      );
    case 'whole-bean':
      return (
        <svg viewBox="0 0 56 44" className="w-11 h-9" aria-hidden="true">
          <circle cx="28" cy="22" r="16" fill="#4A2A18" stroke="#7A4C30" strokeWidth="1.5" />
          {[
            [21, 17, -25],
            [29, 14, 15],
            [35, 19, -15],
            [20, 26, 20],
            [28, 24, -30],
            [36, 28, 25],
            [26, 32, 10],
          ].map(([cx, cy, rot], idx) => (
            <g key={idx} transform={`rotate(${rot} ${cx} ${cy})`}>
              <ellipse cx={cx} cy={cy} rx="3.4" ry="4.8" fill="#6F4228" stroke="#331B0E" strokeWidth="0.9" />
              <path d={`M${cx} ${cy - 3.4} Q${cx - 1} ${cy} ${cx} ${cy + 3.4}`} stroke="#2A150A" strokeWidth="1" fill="none" />
            </g>
          ))}
        </svg>
      );
    case 'freshly-roasted':
      return (
        <svg viewBox="0 0 56 44" className="w-11 h-9" aria-hidden="true">
          <circle cx="28" cy="22" r="16" fill="#7D492A" stroke="#4D2A16" strokeWidth="1.8" />
          <circle cx="28" cy="22" r="12.5" fill="#F2DEC6" />
          {/* Roaster flame & bean */}
          <path d="M28 11C31 15 34 18 34 22.5C34 26 31.3 29 28 29C24.7 29 22 26 22 22.5C22 18 25 15 28 11Z" fill="#C25128" />
          <ellipse cx="28" cy="23.5" rx="3.6" ry="5" fill="#4B2816" />
          <path d="M28 19.5C27 22 29 24.5 28 27.5" stroke="#F2DEC6" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );
    case 'fresh-milk':
    case 'oat-milk':
    case 'soy-milk':
      return (
        <svg viewBox="0 0 56 44" className="w-11 h-9" aria-hidden="true">
          <path d="M20 12L25 7H31L36 12V37H20V12Z" fill="#FAF6F0" stroke="#5B3A24" strokeWidth="1.8" strokeLinejoin="round" />
          <rect x="20" y="20" width="16" height="10" fill={artKey === 'soy-milk' ? '#C7D6B5' : artKey === 'oat-milk' ? '#E4CAA5' : '#C9DCEB'} />
          <line x1="20" y1="12" x2="36" y2="12" stroke="#5B3A24" strokeWidth="1.4" />
        </svg>
      );
    case 'sugar':
      return (
        <svg viewBox="0 0 56 44" className="w-11 h-9" aria-hidden="true">
          <rect x="14" y="21" width="13" height="13" rx="2" fill="#FFFFFF" stroke="#8C6D53" strokeWidth="1.6" />
          <rect x="28" y="22" width="13" height="13" rx="2" fill="#FAF4EC" stroke="#8C6D53" strokeWidth="1.6" />
          <rect x="21" y="10" width="13" height="13" rx="2" fill="#FFFFFF" stroke="#8C6D53" strokeWidth="1.6" />
        </svg>
      );
    case 'heated':
      return (
        <svg viewBox="0 0 56 44" className="w-11 h-9" aria-hidden="true">
          <path d="M19 32C17 26 22 23 20 16M28 32C26 25 31 22 29 14M37 32C35 26 40 23 38 16" stroke="#C0582B" strokeWidth="2.6" strokeLinecap="round" fill="none" />
          <line x1="13" y1="36" x2="43" y2="36" stroke="#5C3620" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 'on-plate':
      return (
        <svg viewBox="0 0 56 44" className="w-11 h-9" aria-hidden="true">
          <ellipse cx="28" cy="24" rx="18" ry="11" fill="#FFFFFF" stroke="#5C3620" strokeWidth="1.8" />
          <ellipse cx="28" cy="24" rx="11" ry="6.2" fill="#F4ECE1" stroke="#B6997E" strokeWidth="1.2" />
        </svg>
      );
    case 'honey':
      return (
        <svg viewBox="0 0 56 44" className="w-11 h-9" aria-hidden="true">
          <path d="M19 16H37L35 36H21L19 16Z" fill="#DF9C28" stroke="#5C3620" strokeWidth="1.7" strokeLinejoin="round" />
          <rect x="21" y="11" width="14" height="5" rx="1.5" fill="#7A4C2C" />
          <circle cx="28" cy="26" r="4" fill="#FCE7B2" opacity="0.7" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 56 44" className="w-11 h-9" aria-hidden="true">
          <circle cx="28" cy="22" r="13" fill="#EFE2D1" stroke="#6B4228" strokeWidth="1.7" />
          <path d="M28 15V29M21 22H35" stroke="#6B4228" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
  }
}

export function DiningInIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 28" className={className} fill="none">
      {/* Left guest */}
      <circle cx="7.5" cy="7" r="2.8" fill="currentColor" />
      <path d="M4 23V14.5C4 12.5 5.5 11.5 7.5 11.5C9.5 11.5 11 12.8 11 14.8V17.5H13.5V23" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      {/* Right guest */}
      <circle cx="28.5" cy="7" r="2.8" fill="currentColor" />
      <path d="M32 23V14.5C32 12.5 30.5 11.5 28.5 11.5C26.5 11.5 25 12.8 25 14.8V17.5H22.5V23" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      {/* Table */}
      <path d="M12 15.5H24M18 15.5V23.5M14.5 23.5H21.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function TakeAwayIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" className={className} fill="none">
      <path d="M9.5 10V8C9.5 5.8 11.5 4 14 4C16.5 4 18.5 5.8 18.5 8V10" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M6.5 10H21.5L23 24H5L6.5 10Z" fill="currentColor" />
      <circle cx="11" cy="14" r="1.2" fill="#FAF4EC" />
      <circle cx="17" cy="14" r="1.2" fill="#FAF4EC" />
    </svg>
  );
}
