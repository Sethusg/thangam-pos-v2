import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ImagePlus,
  LayoutTemplate,
  Palette,
  RotateCcw,
  Sparkles,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { DEFAULT_BRAND_SETTINGS } from '../data/menuData';
import {
  BrandAnimationStyle,
  BrandSettings,
  HomeScreenTheme,
} from '../types/pos';
import { readAndResizeImageFile } from '../utils/imageUpload';
import { AnimatedBrandTitle } from './AnimatedBrandTitle';
import { FreddersEmblem } from './PosIcons';

interface BrandSettingsModalProps {
  brand: BrandSettings;
  onSave: (nextBrand: BrandSettings) => void;
  onReset: () => void;
  onClose: () => void;
}

const EMBLEM_SWATCHES = [
  { label: 'Espresso', color: '#4B2B1B' },
  { label: 'Cinnamon Roast', color: '#6E3B23' },
  { label: 'Matcha Forest', color: '#244C38' },
  { label: 'Navy Roastery', color: '#1F3552' },
  { label: 'Terracotta', color: '#8A3822' },
  { label: 'Charcoal Bean', color: '#2B2725' },
];

const ANIMATION_OPTIONS: {
  id: BrandAnimationStyle;
  label: string;
  desc: string;
}[] = [
  { id: 'shimmer', label: 'Golden Shimmer', desc: 'Warm metallic roast sheen' },
  { id: 'wave', label: 'Letter Wave', desc: 'Playful rippling characters' },
  { id: 'float', label: 'Steam Float', desc: 'Gentle vertical rise' },
  { id: 'typewriter', label: 'Typewriter', desc: 'Smooth text reveal sweep' },
  { id: 'pulse', label: 'Warm Pulse', desc: 'Soft rhythmic glow' },
  { id: 'marquee', label: 'Slide Banner', desc: 'Counter display glide' },
  { id: 'none', label: 'Static (Off)', desc: 'No text motion' },
];

const HOME_THEME_OPTIONS: {
  id: HomeScreenTheme;
  label: string;
  previewClass: string;
  swatch: string;
}[] = [
  {
    id: 'warm-latte',
    label: 'Warm Latte',
    previewClass: 'from-[#f8f2e9] via-[#f4ece0] to-[#ece1d1]',
    swatch: '#efe2d0',
  },
  {
    id: 'espresso-cream',
    label: 'Espresso Cream',
    previewClass: 'from-[#efe0cc] via-[#e6d1b6] to-[#dcc2a2]',
    swatch: '#d9be9d',
  },
  {
    id: 'matcha-sage',
    label: 'Matcha Sage',
    previewClass: 'from-[#f2f5ed] via-[#e7eee0] to-[#dce6d3]',
    swatch: '#cedec2',
  },
  {
    id: 'clean-ivory',
    label: 'Clean Ivory',
    previewClass: 'from-[#ffffff] via-[#faf8f5] to-[#f2eee8]',
    swatch: '#f7f5f0',
  },
  {
    id: 'cocoa-roast',
    label: 'Cocoa Roast',
    previewClass: 'from-[#e7d6c5] via-[#dec6b0] to-[#d2b59b]',
    swatch: '#c8a688',
  },
];

export function BrandSettingsModal({
  brand,
  onSave,
  onReset,
  onClose,
}: BrandSettingsModalProps) {
  const [draft, setDraft] = useState<BrandSettings>(() => ({ ...brand }));
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleLogoFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadError(null);
    setIsUploading(true);
    try {
      const dataUrl = await readAndResizeImageFile(file, 320);
      setDraft((prev) => ({ ...prev, logoImageUrl: dataUrl }));
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Unable to load the logo image.'
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned: BrandSettings = {
      logoTopText: draft.logoTopText.trim() || DEFAULT_BRAND_SETTINGS.logoTopText,
      logoBottomText: draft.logoBottomText.trim(),
      posTitle: draft.posTitle.trim() || DEFAULT_BRAND_SETTINGS.posTitle,
      storeName: draft.storeName.trim() || DEFAULT_BRAND_SETTINGS.storeName,
      storeBranch: draft.storeBranch.trim(),
      logoImageUrl: draft.logoImageUrl?.trim() || undefined,
      emblemColor: draft.emblemColor || DEFAULT_BRAND_SETTINGS.emblemColor,
      titleAnimation: draft.titleAnimation ?? DEFAULT_BRAND_SETTINGS.titleAnimation,
      homeTheme: draft.homeTheme ?? DEFAULT_BRAND_SETTINGS.homeTheme,
      headerStyle: draft.headerStyle ?? DEFAULT_BRAND_SETTINGS.headerStyle,
      showHomeBanner: Boolean(draft.showHomeBanner),
      homeBannerText: draft.homeBannerText?.trim() ?? '',
    };
    onSave(cleaned);
    onClose();
  };

  const handleResetDefaults = () => {
    setDraft({ ...DEFAULT_BRAND_SETTINGS });
    setUploadError(null);
    onReset();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#23140b]/55 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="brand-settings-title"
      onClick={onClose}
    >
      <div
        className="bg-[#f6efe6] border border-[#b5977a] rounded-xl shadow-2xl w-full max-w-[680px] max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-[#d5bfa7] bg-[#efe3d4]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Store className="w-5 h-5 text-[#5c3620] shrink-0" strokeWidth={2.2} />
            <div className="min-w-0">
              <h2
                id="brand-settings-title"
                className="text-[17px] font-bold text-[#3c2314] leading-tight"
              >
                Logo, Title Animation &amp; Home Screen
              </h2>
              <p className="text-[12px] text-[#6d4c35] mt-0.5 truncate">
                Customize your POS logo, animated brand name, home screen theme,
                and welcome banner anytime.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close branding settings"
            className="p-1.5 rounded-lg text-[#5c3a25] hover:bg-[#e2ceb7] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto pos-scroll p-5 space-y-5"
        >
          {/* Live Header & Receipt Preview */}
          <div className="grid grid-cols-1 md:grid-cols-[1.25fr_0.75fr] gap-3.5">
            <div
              className={`rounded-lg border border-[#c8b097] bg-gradient-to-b ${
                HOME_THEME_OPTIONS.find((t) => t.id === draft.homeTheme)
                  ?.previewClass ?? HOME_THEME_OPTIONS[0].previewClass
              } p-3.5 flex flex-col justify-between`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#75553e]">
                  Live Home Screen Header Preview
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wide text-[#5c3620] bg-white/70 px-1.5 py-0.5 rounded">
                  {ANIMATION_OPTIONS.find(
                    (a) => a.id === (draft.titleAnimation ?? 'shimmer')
                  )?.label ?? 'Golden Shimmer'}
                </span>
              </div>
              <div className="flex items-center justify-center gap-3 py-3 min-h-[76px]">
                <FreddersEmblem
                  brand={draft}
                  className="w-12 h-12 shrink-0 drop-shadow-xs"
                />
                <AnimatedBrandTitle
                  storeName={
                    draft.storeName.trim() || DEFAULT_BRAND_SETTINGS.storeName
                  }
                  posTitle={
                    draft.posTitle.trim() || DEFAULT_BRAND_SETTINGS.posTitle
                  }
                  animation={draft.titleAnimation ?? 'shimmer'}
                  compact
                />
              </div>
              {draft.showHomeBanner && draft.homeBannerText?.trim() && (
                <div className="mt-1 px-2.5 py-1 rounded bg-[#4a2b1a] text-[#fdf6ee] text-[10.5px] font-semibold text-center truncate">
                  {draft.homeBannerText.trim()}
                </div>
              )}
            </div>

            <div className="rounded-lg border border-[#c8b097] bg-white p-3 flex flex-col items-center text-center shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#826854] self-start mb-1">
                Receipt Header
              </span>
              <FreddersEmblem brand={draft} className="w-14 h-14 mb-1" />
              <p className="font-serif italic font-semibold text-[13px] leading-tight text-[#2a1d16] truncate max-w-full">
                {draft.storeName.trim() || DEFAULT_BRAND_SETTINGS.storeName}
              </p>
              {draft.storeBranch.trim() && (
                <p className="font-serif italic text-[11px] leading-tight text-[#4c392e] mt-0.5 truncate max-w-full">
                  {draft.storeBranch.trim()}
                </p>
              )}
            </div>
          </div>

          {/* Section 0: Brand Title Animation & Home Screen Customizer */}
          <div className="rounded-lg border border-[#cbb49c] bg-[#fbf7f1] p-4 space-y-4">
            <div className="space-y-2.5">
              <h3 className="text-[13px] font-bold text-[#3f2516] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#8c5222]" />
                <span>Brand Name Animation Style</span>
              </h3>
              <p className="text-[11.5px] text-[#75553e]">
                Choose how <strong>{draft.storeName || 'Thangam Coffee Company'}</strong>{' '}
                &amp; <strong>{draft.posTitle || 'COFFEE SHOP & CAFÉ POS'}</strong>{' '}
                animate on the home screen.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                {ANIMATION_OPTIONS.map((opt) => {
                  const active = (draft.titleAnimation ?? 'shimmer') === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          titleAnimation: opt.id,
                        }))
                      }
                      className={`p-2 rounded-lg text-left cursor-pointer ${
                        active ? 'pos-tile-active' : 'pos-tile'
                      }`}
                    >
                      <div className="text-[12px] font-bold text-[#3b2214] leading-tight">
                        {opt.label}
                      </div>
                      <div className="text-[10.5px] text-[#6d4c35] mt-0.5 leading-snug">
                        {opt.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-[#e4d4c2] space-y-3">
              <h3 className="text-[13px] font-bold text-[#3f2516] flex items-center gap-1.5">
                <LayoutTemplate className="w-4 h-4 text-[#6d452c]" />
                <span>Home Screen Appearance</span>
              </h3>

              {/* Home Screen Background Theme */}
              <div>
                <span className="block text-[11.5px] font-semibold text-[#4d301e] mb-1.5">
                  Home Screen Backdrop Theme
                </span>
                <div className="flex flex-wrap gap-2">
                  {HOME_THEME_OPTIONS.map((theme) => {
                    const active = (draft.homeTheme ?? 'warm-latte') === theme.id;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          setDraft((prev) => ({ ...prev, homeTheme: theme.id }))
                        }
                        className={`h-9 px-2.5 rounded-lg flex items-center gap-2 text-[12px] font-semibold cursor-pointer ${
                          active ? 'pos-tile-active text-[#2b180e]' : 'pos-tile text-[#4d301e]'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-full border border-[#8e6f56] shrink-0"
                          style={{ backgroundColor: theme.swatch }}
                        />
                        <span>{theme.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Header Style + Welcome Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <span className="block text-[11.5px] font-semibold text-[#4d301e] mb-1">
                    Home Header Layout
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'classic', label: 'Classic Bar' },
                        { id: 'showcase', label: 'Showcase Hero' },
                      ] as const
                    ).map((style) => {
                      const active = (draft.headerStyle ?? 'classic') === style.id;
                      return (
                        <button
                          key={style.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              headerStyle: style.id,
                            }))
                          }
                          className={`h-8 rounded-md text-[11.5px] font-bold cursor-pointer ${
                            active
                              ? 'pos-tile-active text-[#2b180e]'
                              : 'pos-tile text-[#5c3a25]'
                          }`}
                        >
                          {style.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="flex items-center justify-between text-[11.5px] font-semibold text-[#4d301e] mb-1">
                    <span>Welcome Banner Strip</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(draft.showHomeBanner)}
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          showHomeBanner: !prev.showHomeBanner,
                        }))
                      }
                      className={`px-2 py-0.5 rounded text-[10.5px] font-bold cursor-pointer ${
                        draft.showHomeBanner
                          ? 'bg-[#4a2b1a] text-[#fdf6ee]'
                          : 'bg-[#e5d6c4] text-[#5c3a25]'
                      }`}
                    >
                      {draft.showHomeBanner ? 'Shown' : 'Hidden'}
                    </button>
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={draft.homeBannerText ?? ''}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        homeBannerText: e.target.value,
                      }))
                    }
                    placeholder="Welcome to Thangam Coffee Company · Freshly Roasted Daily"
                    className="w-full h-8 px-2.5 rounded-md border border-[#bfa489] bg-white text-[12px] text-[#2b180e] focus:outline-none focus:ring-2 focus:ring-[#8f6545]/40"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Section 1: Upload Custom Logo Image */}
          <div className="rounded-lg border border-[#cbb49c] bg-[#fbf7f1] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[13px] font-bold text-[#3f2516]">
                  Custom Logo Image
                </h3>
                <p className="text-[11.5px] text-[#75553e]">
                  Upload your café logo (PNG, JPG, WebP, or SVG) or use the
                  built-in coffee emblem below.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleLogoFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg bg-[#4a2b1a] hover:bg-[#3a2113] text-[#fdf6ee] text-[12px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>
                    {isUploading
                      ? 'Loading...'
                      : draft.logoImageUrl
                      ? 'Change Logo'
                      : 'Upload Logo'}
                  </span>
                </button>
                {draft.logoImageUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, logoImageUrl: undefined }))
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-[#c88d82] bg-[#fdf2ef] hover:bg-[#f6dfd9] text-[#7c241b] text-[12px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Use Emblem</span>
                  </button>
                )}
              </div>
            </div>

            {uploadError && (
              <p className="text-[11.5px] font-medium text-[#8a241b] bg-[#fceae6] border border-[#d8a298] rounded px-2.5 py-1.5">
                {uploadError}
              </p>
            )}
          </div>

          {/* Section 2: Built-In Coffee Emblem Customization */}
          <div className="rounded-lg border border-[#cbb49c] bg-[#fbf7f1] p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13px] font-bold text-[#3f2516] flex items-center gap-1.5">
                <Palette className="w-4 h-4 text-[#6d452c]" />
                <span>Emblem Badge Text &amp; Color</span>
              </h3>
              {draft.logoImageUrl && (
                <span className="text-[11px] font-medium text-[#7c5c44]">
                  Remove custom image above to show built-in emblem
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="brand-top-text"
                  className="block text-[11.5px] font-semibold text-[#4d301e] mb-1"
                >
                  Emblem Top Text
                </label>
                <input
                  id="brand-top-text"
                  type="text"
                  maxLength={16}
                  value={draft.logoTopText}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      logoTopText: e.target.value,
                    }))
                  }
                  placeholder="THANGAM"
                  className="w-full px-2.5 py-1.5 rounded-md border border-[#bfa489] bg-white text-[13px] font-semibold uppercase tracking-wide text-[#2b180e] focus:outline-none focus:ring-2 focus:ring-[#8f6545]/40"
                />
              </div>

              <div>
                <label
                  htmlFor="brand-bottom-text"
                  className="block text-[11.5px] font-semibold text-[#4d301e] mb-1"
                >
                  Emblem Bottom Text
                </label>
                <input
                  id="brand-bottom-text"
                  type="text"
                  maxLength={16}
                  value={draft.logoBottomText}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      logoBottomText: e.target.value,
                    }))
                  }
                  placeholder="COFFEE"
                  className="w-full px-2.5 py-1.5 rounded-md border border-[#bfa489] bg-white text-[13px] font-semibold uppercase tracking-wide text-[#2b180e] focus:outline-none focus:ring-2 focus:ring-[#8f6545]/40"
                />
              </div>
            </div>

            <div>
              <span className="block text-[11.5px] font-semibold text-[#4d301e] mb-1.5">
                Emblem Color
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {EMBLEM_SWATCHES.map((swatch) => {
                  const active =
                    draft.emblemColor.toLowerCase() ===
                    swatch.color.toLowerCase();
                  return (
                    <button
                      key={swatch.color}
                      type="button"
                      title={swatch.label}
                      aria-label={`Select ${swatch.label} emblem color`}
                      aria-pressed={active}
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          emblemColor: swatch.color,
                        }))
                      }
                      className={`w-8 h-8 rounded-full border-2 flex items-center justify-center transition-transform cursor-pointer ${
                        active
                          ? 'border-[#2b180e] scale-110 shadow-sm'
                          : 'border-[#d6c2ac] hover:scale-105'
                      }`}
                      style={{ backgroundColor: swatch.color }}
                    >
                      {active && <Check className="w-4 h-4 text-[#faf4ec]" />}
                    </button>
                  );
                })}

                <label className="inline-flex items-center gap-1.5 ml-1 px-2.5 py-1 rounded-md border border-[#cbb49c] bg-white text-[11.5px] font-medium text-[#4d301e] cursor-pointer">
                  <span>Custom</span>
                  <input
                    type="color"
                    value={draft.emblemColor}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        emblemColor: e.target.value,
                      }))
                    }
                    aria-label="Choose custom emblem color"
                    className="w-5 h-5 border-0 p-0 bg-transparent cursor-pointer"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Section 3: POS Title & Receipt Store Info */}
          <div className="rounded-lg border border-[#cbb49c] bg-[#fbf7f1] p-4 space-y-3">
            <h3 className="text-[13px] font-bold text-[#3f2516]">
              POS Title &amp; Receipt Details
            </h3>

            <div>
              <label
                htmlFor="brand-pos-title"
                className="block text-[11.5px] font-semibold text-[#4d301e] mb-1"
              >
                POS Header Title
              </label>
              <input
                id="brand-pos-title"
                type="text"
                maxLength={42}
                value={draft.posTitle}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, posTitle: e.target.value }))
                }
                placeholder="COFFEE SHOP & CAFÉ POS"
                className="w-full px-2.5 py-1.5 rounded-md border border-[#bfa489] bg-white text-[13px] font-bold tracking-wide text-[#2b180e] focus:outline-none focus:ring-2 focus:ring-[#8f6545]/40"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="brand-store-name"
                  className="block text-[11.5px] font-semibold text-[#4d301e] mb-1"
                >
                  Receipt Store Name
                </label>
                <input
                  id="brand-store-name"
                  type="text"
                  maxLength={44}
                  value={draft.storeName}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, storeName: e.target.value }))
                  }
                  placeholder="Thangam Coffee Company"
                  className="w-full px-2.5 py-1.5 rounded-md border border-[#bfa489] bg-white text-[13px] text-[#2b180e] focus:outline-none focus:ring-2 focus:ring-[#8f6545]/40"
                />
              </div>

              <div>
                <label
                  htmlFor="brand-store-branch"
                  className="block text-[11.5px] font-semibold text-[#4d301e] mb-1"
                >
                  Branch / Location Line
                </label>
                <input
                  id="brand-store-branch"
                  type="text"
                  maxLength={44}
                  value={draft.storeBranch}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      storeBranch: e.target.value,
                    }))
                  }
                  placeholder="South-East Store"
                  className="w-full px-2.5 py-1.5 rounded-md border border-[#bfa489] bg-white text-[13px] text-[#2b180e] focus:outline-none focus:ring-2 focus:ring-[#8f6545]/40"
                />
              </div>
            </div>
          </div>

          {/* Modal Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#dcc7b1]">
            <button
              type="button"
              onClick={handleResetDefaults}
              className="pos-tile px-3 py-2 rounded-lg text-[12px] font-semibold text-[#5c3620] flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset to Thangam Default</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="pos-tile px-3.5 py-2 rounded-lg text-[12.5px] font-semibold text-[#442818] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#4a2b1a] hover:bg-[#3a2113] text-[#fdf6ee] text-[12.5px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Save Brand &amp; Logo</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
