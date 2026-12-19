import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ImagePlus,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatCurrency,
  getActiveCurrencySymbol,
  roundCurrency,
} from '../data/menuData';
import {
  CategoryConfig,
  CategoryIconKey,
  CategoryId,
  MenuItem,
  ProductArtStyle,
  ProductSize,
} from '../types/pos';
import { readAndResizeImageFile } from '../utils/imageUpload';
import { CategoryIcon, ProductArtwork } from './PosIcons';

export interface CategoryDraft {
  label: string;
  hasSizes: boolean;
  iconKey: CategoryIconKey;
  imageUrl?: string;
}

export interface MenuItemDraft {
  name: string;
  category: CategoryId;
  basePrice: number;
  sizePrices?: Record<ProductSize, number>;
  defaultSize?: ProductSize;
  imageUrl?: string;
  artVariant: MenuItem['artVariant'];
}

interface MenuManagerModalProps {
  categories: CategoryConfig[];
  menuItems: MenuItem[];
  initialCategoryId: CategoryId;
  canResetDefaults?: boolean;
  onAddCategory: (draft: CategoryDraft) => void;
  onUpdateCategory: (id: CategoryId, draft: CategoryDraft) => void;
  onDeleteCategory: (id: CategoryId) => void;
  onAddMenuItem: (draft: MenuItemDraft) => void;
  onUpdateMenuItem: (id: string, draft: MenuItemDraft) => void;
  onDeleteMenuItem: (id: string) => void;
  onResetDefaults: () => void;
  onClose: () => void;
}

const ICON_OPTIONS: { key: CategoryIconKey; label: string }[] = [
  { key: 'coffee', label: 'Coffee' },
  { key: 'tea', label: 'Tea' },
  { key: 'juice', label: 'Juice' },
  { key: 'smoothie', label: 'Smoothie' },
  { key: 'bakery', label: 'Bakery' },
  { key: 'roasted-beans', label: 'Beans' },
  { key: 'snack', label: 'Snack' },
  { key: 'merch', label: 'Merch' },
];

const ART_STYLES: { value: ProductArtStyle; label: string }[] = [
  { value: 'hot-cup', label: 'Hot Cup' },
  { value: 'iced-cup', label: 'Iced Cup' },
  { value: 'tea-cup', label: 'Tea Cup' },
  { value: 'juice-glass', label: 'Juice Glass' },
  { value: 'smoothie-cup', label: 'Smoothie Cup' },
  { value: 'pastry', label: 'Pastry' },
  { value: 'coffee-bag', label: 'Roast Bag' },
];

const COLOR_PRESETS: {
  name: string;
  primary: string;
  secondary: string;
  accent: string;
}[] = [
  { name: 'Espresso', primary: '#5E3822', secondary: '#EFE3D3', accent: '#A87449' },
  { name: 'Matcha', primary: '#4D7B48', secondary: '#EAF2E5', accent: '#83B57C' },
  { name: 'Citrus', primary: '#E68A1E', secondary: '#FFF2DF', accent: '#F7BE53' },
  { name: 'Berry', primary: '#9C2528', secondary: '#F7E7E9', accent: '#D86375' },
  { name: 'Caramel', primary: '#C68B46', secondary: '#FBF1E2', accent: '#8F5828' },
  { name: 'Roast Noir', primary: '#26211F', secondary: '#F4F1EB', accent: '#C8A57A' },
];

function defaultArtStyleForCategory(category: CategoryConfig | undefined): ProductArtStyle {
  switch (category?.iconKey ?? category?.id) {
    case 'tea':
      return 'tea-cup';
    case 'juice':
      return 'juice-glass';
    case 'smoothie':
      return 'smoothie-cup';
    case 'bakery':
    case 'snack':
      return 'pastry';
    case 'roasted-beans':
    case 'merch':
      return 'coffee-bag';
    default:
      return 'hot-cup';
  }
}

export function MenuManagerModal({
  categories,
  menuItems,
  initialCategoryId,
  canResetDefaults = false,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  onAddMenuItem,
  onUpdateMenuItem,
  onDeleteMenuItem,
  onResetDefaults,
  onClose,
}: MenuManagerModalProps) {
  const [activeTab, setActiveTab] = useState<'categories' | 'items'>('categories');

  // Category CRUD state
  const [editingCategoryId, setEditingCategoryId] = useState<CategoryId | null>(null);
  const [catLabel, setCatLabel] = useState('');
  const [catHasSizes, setCatHasSizes] = useState(true);
  const [catIconKey, setCatIconKey] = useState<CategoryIconKey>('coffee');
  const [catImageUrl, setCatImageUrl] = useState<string | undefined>(undefined);
  const [catError, setCatError] = useState<string | null>(null);
  const [confirmDeleteCatId, setConfirmDeleteCatId] = useState<CategoryId | null>(null);
  const catFileInputRef = useRef<HTMLInputElement>(null);

  // Item CRUD state
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState<CategoryId>(
    categories.some((c) => c.id === initialCategoryId)
      ? initialCategoryId
      : categories[0]?.id ?? ''
  );
  const [singlePrice, setSinglePrice] = useState('4.50');
  const [smallPrice, setSmallPrice] = useState('3.75');
  const [mediumPrice, setMediumPrice] = useState('4.50');
  const [largePrice, setLargePrice] = useState('5.25');
  const [artStyle, setArtStyle] = useState<ProductArtStyle>(() =>
    defaultArtStyleForCategory(
      categories.find((c) => c.id === initialCategoryId) ?? categories[0]
    )
  );
  const [colorPresetIdx, setColorPresetIdx] = useState(0);
  const [itemImageUrl, setItemImageUrl] = useState<string | undefined>(undefined);
  const [itemError, setItemError] = useState<string | null>(null);
  const [confirmDeleteItemId, setConfirmDeleteItemId] = useState<string | null>(null);
  const itemFileInputRef = useRef<HTMLInputElement>(null);

  // Item list filters
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [itemSearch, setItemSearch] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  // Close on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Ensure selected itemCategory stays valid if categories change
  useEffect(() => {
    if (!categories.some((c) => c.id === itemCategory) && categories.length > 0) {
      setItemCategory(categories[0].id);
    }
    if (
      filterCategory !== 'all' &&
      !categories.some((c) => c.id === filterCategory)
    ) {
      setFilterCategory('all');
    }
  }, [categories, filterCategory, itemCategory]);

  const selectedFormCategory = useMemo(
    () => categories.find((c) => c.id === itemCategory) ?? categories[0],
    [categories, itemCategory]
  );

  const itemCountByCategory = useMemo(() => {
    const counts = new Map<CategoryId, number>();
    for (const item of menuItems) {
      counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    }
    return counts;
  }, [menuItems]);

  const categoryLabelMap = useMemo(() => {
    const map = new Map<CategoryId, string>();
    for (const cat of categories) {
      map.set(cat.id, cat.label);
    }
    return map;
  }, [categories]);

  const filteredItems = useMemo(() => {
    const query = itemSearch.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (filterCategory !== 'all' && item.category !== filterCategory) {
        return false;
      }
      if (query && !item.name.toLowerCase().includes(query)) {
        return false;
      }
      return true;
    });
  }, [filterCategory, itemSearch, menuItems]);

  // --- Category Form Actions ---
  const resetCategoryForm = () => {
    setEditingCategoryId(null);
    setCatLabel('');
    setCatHasSizes(true);
    setCatIconKey('coffee');
    setCatImageUrl(undefined);
    setCatError(null);
    if (catFileInputRef.current) catFileInputRef.current.value = '';
  };

  const startEditCategory = (cat: CategoryConfig) => {
    setEditingCategoryId(cat.id);
    setCatLabel(cat.label);
    setCatHasSizes(cat.hasSizes);
    setCatIconKey(cat.iconKey ?? 'coffee');
    setCatImageUrl(cat.imageUrl);
    setCatError(null);
    setConfirmDeleteCatId(null);
    if (catFileInputRef.current) catFileInputRef.current.value = '';
  };

  const handleCategoryImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readAndResizeImageFile(file, 200);
      setCatImageUrl(dataUrl);
      setCatError(null);
    } catch (err) {
      setCatError(
        err instanceof Error ? err.message : 'Unable to load selected image.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleCategorySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = catLabel.trim();
    if (!trimmed) {
      setCatError('Please enter a category name.');
      return;
    }

    const duplicate = categories.some(
      (c) =>
        c.label.toLowerCase() === trimmed.toLowerCase() &&
        c.id !== editingCategoryId
    );
    if (duplicate) {
      setCatError('A category with this name already exists.');
      return;
    }

    const draft: CategoryDraft = {
      label: trimmed,
      hasSizes: catHasSizes,
      iconKey: catIconKey,
      imageUrl: catImageUrl,
    };

    if (editingCategoryId) {
      onUpdateCategory(editingCategoryId, draft);
    } else {
      onAddCategory(draft);
    }
    resetCategoryForm();
  };

  // --- Item Form Actions ---
  const resetItemForm = (targetCatId?: CategoryId) => {
    const nextCatId = targetCatId ?? itemCategory ?? categories[0]?.id ?? '';
    const nextCat = categories.find((c) => c.id === nextCatId);
    setEditingItemId(null);
    setItemName('');
    setItemCategory(nextCatId);
    setSinglePrice('4.50');
    setSmallPrice('3.75');
    setMediumPrice('4.50');
    setLargePrice('5.25');
    setArtStyle(defaultArtStyleForCategory(nextCat));
    setColorPresetIdx(0);
    setItemImageUrl(undefined);
    setItemError(null);
    if (itemFileInputRef.current) itemFileInputRef.current.value = '';
  };

  const startEditItem = (item: MenuItem) => {
    setEditingItemId(item.id);
    setItemName(item.name);
    setItemCategory(item.category);
    setSinglePrice(item.basePrice.toFixed(2));
    if (item.sizePrices) {
      setSmallPrice(item.sizePrices.Small.toFixed(2));
      setMediumPrice(item.sizePrices.Medium.toFixed(2));
      setLargePrice(item.sizePrices.Large.toFixed(2));
    } else {
      const s = Math.max(0.5, roundCurrency(item.basePrice * 0.85));
      const l = roundCurrency(item.basePrice * 1.15);
      setSmallPrice(s.toFixed(2));
      setMediumPrice(item.basePrice.toFixed(2));
      setLargePrice(l.toFixed(2));
    }
    setArtStyle(item.artVariant.style);
    const matchingPreset = COLOR_PRESETS.findIndex(
      (p) => p.primary.toLowerCase() === item.artVariant.primary.toLowerCase()
    );
    setColorPresetIdx(matchingPreset >= 0 ? matchingPreset : 0);
    setItemImageUrl(item.imageUrl);
    setItemError(null);
    setConfirmDeleteItemId(null);
    if (itemFileInputRef.current) itemFileInputRef.current.value = '';
  };

  const handleItemImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readAndResizeImageFile(file, 240);
      setItemImageUrl(dataUrl);
      setItemError(null);
    } catch (err) {
      setItemError(
        err instanceof Error ? err.message : 'Unable to load selected image.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleItemCategoryChange = (nextCatId: CategoryId) => {
    setItemCategory(nextCatId);
    if (!editingItemId) {
      const cat = categories.find((c) => c.id === nextCatId);
      setArtStyle(defaultArtStyleForCategory(cat));
    }
  };

  const handleItemSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = itemName.trim();
    if (!trimmedName) {
      setItemError('Please enter an item name.');
      return;
    }
    if (!selectedFormCategory) {
      setItemError('Please select a category.');
      return;
    }

    const preset = COLOR_PRESETS[colorPresetIdx] ?? COLOR_PRESETS[0];
    const artVariant: MenuItem['artVariant'] = {
      primary: preset.primary,
      secondary: preset.secondary,
      accent: preset.accent,
      label: trimmedName.slice(0, 12).toUpperCase(),
      style: artStyle,
    };

    if (selectedFormCategory.hasSizes) {
      const parsedSmall = Number.parseFloat(smallPrice);
      const parsedMed = Number.parseFloat(mediumPrice);
      const parsedLarge = Number.parseFloat(largePrice);
      if (
        !Number.isFinite(parsedSmall) ||
        !Number.isFinite(parsedMed) ||
        !Number.isFinite(parsedLarge) ||
        parsedSmall < 0 ||
        parsedMed < 0 ||
        parsedLarge < 0
      ) {
        setItemError('Enter valid non-negative prices for Small, Medium, and Large.');
        return;
      }

      const draft: MenuItemDraft = {
        name: trimmedName,
        category: selectedFormCategory.id,
        basePrice: roundCurrency(parsedMed),
        sizePrices: {
          Small: roundCurrency(parsedSmall),
          Medium: roundCurrency(parsedMed),
          Large: roundCurrency(parsedLarge),
        },
        defaultSize: 'Medium',
        imageUrl: itemImageUrl,
        artVariant,
      };

      if (editingItemId) {
        onUpdateMenuItem(editingItemId, draft);
      } else {
        onAddMenuItem(draft);
      }
      resetItemForm(selectedFormCategory.id);
    } else {
      const parsedBase = Number.parseFloat(singlePrice);
      if (!Number.isFinite(parsedBase) || parsedBase < 0) {
        setItemError('Enter a valid non-negative price.');
        return;
      }

      const draft: MenuItemDraft = {
        name: trimmedName,
        category: selectedFormCategory.id,
        basePrice: roundCurrency(parsedBase),
        imageUrl: itemImageUrl,
        artVariant,
      };

      if (editingItemId) {
        onUpdateMenuItem(editingItemId, draft);
      } else {
        onAddMenuItem(draft);
      }
      resetItemForm(selectedFormCategory.id);
    }
  };

  // Preview item for live miniature artwork inside Item form
  const previewItem: MenuItem = {
    id: 'preview',
    category: itemCategory,
    name: itemName || 'New Item',
    basePrice: Number.parseFloat(singlePrice) || 0,
    imageUrl: itemImageUrl,
    artVariant: {
      ...(COLOR_PRESETS[colorPresetIdx] ?? COLOR_PRESETS[0]),
      style: artStyle,
    },
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#23140b]/55 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="menu-manager-title"
      onClick={onClose}
    >
      <div
        className="bg-[#f7f1e8] border border-[#b5977a] rounded-xl shadow-2xl w-full max-w-[920px] max-h-[90vh] flex flex-col overflow-hidden text-[#3d2415]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[#d5bfa7] bg-[#efe3d4]">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal
              className="w-5 h-5 text-[#5c3620] shrink-0"
              strokeWidth={2.2}
            />
            <div>
              <h2
                id="menu-manager-title"
                className="text-[17px] font-bold text-[#3c2314] leading-tight"
              >
                Menu &amp; Category Manager
              </h2>
              <p className="text-[12px] text-[#6d4c35] mt-0.5">
                Add, update, or delete item categories and café menu items
              </p>
            </div>
          </div>

          {/* Segmented Tab Switcher */}
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center p-1 rounded-lg bg-[#e2d1bd] border border-[#c5ab8e]">
              <button
                type="button"
                onClick={() => setActiveTab('categories')}
                className={`px-3 py-1 rounded-md text-[12px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'categories'
                    ? 'bg-[#fbf7f1] text-[#3a2113] shadow-xs'
                    : 'text-[#61422c] hover:text-[#3a2113]'
                }`}
              >
                Categories ({categories.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('items')}
                className={`px-3 py-1 rounded-md text-[12px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'items'
                    ? 'bg-[#fbf7f1] text-[#3a2113] shadow-xs'
                    : 'text-[#61422c] hover:text-[#3a2113]'
                }`}
              >
                Menu Items ({menuItems.length})
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close menu manager"
              className="p-1.5 rounded-lg text-[#5c3a25] hover:bg-[#e2ceb7] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto pos-scroll flex-1">
          {activeTab === 'categories' ? (
            <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-5 items-start">
              {/* Add / Update Category Form */}
              <form
                onSubmit={handleCategorySubmit}
                className="border border-[#bca38a] rounded-lg bg-[#fbf7f1] p-4 space-y-3.5"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-[14px] font-bold text-[#3f2516]">
                    {editingCategoryId ? 'Update Category' : 'Add New Category'}
                  </h3>
                  {editingCategoryId && (
                    <button
                      type="button"
                      onClick={resetCategoryForm}
                      className="text-[11.5px] font-semibold text-[#7a5034] hover:text-[#442818] cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="cat-name-input"
                    className="block text-[12px] font-semibold text-[#553520] mb-1"
                  >
                    Category Name
                  </label>
                  <input
                    id="cat-name-input"
                    type="text"
                    value={catLabel}
                    onChange={(e) => {
                      setCatLabel(e.target.value.slice(0, 32));
                      setCatError(null);
                    }}
                    placeholder="e.g., Cold Drinks, Specials"
                    className="w-full h-9 px-3 rounded-lg border border-[#bca38a] bg-white text-[13px] text-[#2b180e] focus:outline-none focus:border-[#7c4d2f]"
                  />
                </div>

                <div>
                  <span className="block text-[12px] font-semibold text-[#553520] mb-1.5">
                    Sizing Option
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCatHasSizes(true)}
                      className={`h-9 px-2 rounded-lg text-[12px] font-semibold cursor-pointer ${
                        catHasSizes ? 'pos-tile-active' : 'pos-tile'
                      }`}
                    >
                      Small / Med / Lg
                    </button>
                    <button
                      type="button"
                      onClick={() => setCatHasSizes(false)}
                      className={`h-9 px-2 rounded-lg text-[12px] font-semibold cursor-pointer ${
                        !catHasSizes ? 'pos-tile-active' : 'pos-tile'
                      }`}
                    >
                      Single Size
                    </button>
                  </div>
                </div>

                <div>
                  <span className="block text-[12px] font-semibold text-[#553520] mb-1.5">
                    Category Image (Optional)
                  </span>
                  <div className="flex items-center gap-2.5 p-2 rounded-lg bg-[#f3e9dc] border border-[#d9c4ad]">
                    <div className="w-11 h-11 rounded-lg bg-[#fbf7f1] border border-[#cbb49c] flex items-center justify-center shrink-0 overflow-hidden">
                      <CategoryIcon
                        category={catIconKey}
                        iconKey={catIconKey}
                        imageUrl={catImageUrl}
                        label={catLabel || 'Category preview'}
                        className="w-9 h-9"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 flex-1">
                      <input
                        ref={catFileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleCategoryImageUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => catFileInputRef.current?.click()}
                        className="pos-tile h-8 px-2.5 rounded-md text-[11.5px] font-semibold text-[#442818] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <ImagePlus className="w-3.5 h-3.5 text-[#5c3620]" />
                        <span>{catImageUrl ? 'Replace Image' : 'Upload Image'}</span>
                      </button>
                      {catImageUrl && (
                        <button
                          type="button"
                          onClick={() => setCatImageUrl(undefined)}
                          className="h-8 px-2 rounded-md border border-[#d6b7a8] bg-[#fdf6f3] hover:bg-[#f8e4dc] text-[#7f2d1e] text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <span className="block text-[12px] font-semibold text-[#553520] mb-1.5">
                    Fallback Icon
                  </span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {ICON_OPTIONS.map((opt) => {
                      const active = catIconKey === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setCatIconKey(opt.key)}
                          className={`rounded-lg py-1.5 px-1 flex flex-col items-center gap-0.5 cursor-pointer ${
                            active ? 'pos-tile-active' : 'pos-tile'
                          }`}
                        >
                          <CategoryIcon
                            category={opt.key}
                            iconKey={opt.key}
                            className="w-6 h-6"
                          />
                          <span className="text-[10px] font-semibold text-[#472918]">
                            {opt.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {catError && (
                  <p className="text-[12px] font-medium text-[#8a2e1e]">
                    {catError}
                  </p>
                )}

                <button
                  type="submit"
                  className="w-full h-9 rounded-lg bg-[#4a2b1a] hover:bg-[#3a2113] text-[#fdf6ee] text-[12.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  {editingCategoryId ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Save Category</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      <span>Add Category</span>
                    </>
                  )}
                </button>
              </form>

              {/* Existing Categories Table */}
              <div className="border border-[#bca38a] rounded-lg bg-[#fbf7f1] overflow-hidden">
                <div className="px-4 py-2.5 bg-[#f1e5d6] border-b border-[#d4bea6] flex items-center justify-between">
                  <span className="text-[12.5px] font-bold text-[#442818]">
                    Active Categories
                  </span>
                  <span className="text-[11.5px] text-[#75553e]">
                    Deleting a category also removes its items
                  </span>
                </div>

                <div className="divide-y divide-[#e9dac8] max-h-[430px] overflow-y-auto pos-scroll">
                  {categories.map((cat) => {
                    const count = itemCountByCategory.get(cat.id) ?? 0;
                    const isEditing = editingCategoryId === cat.id;
                    const isConfirmingDelete = confirmDeleteCatId === cat.id;

                    return (
                      <div
                        key={cat.id}
                        className={`px-4 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                          isEditing ? 'bg-[#f2e2cf]' : 'hover:bg-[#f7efe4]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <CategoryIcon
                            category={cat.id}
                            iconKey={cat.iconKey}
                            imageUrl={cat.imageUrl}
                            label={cat.label}
                            className="w-8 h-8 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-[13.5px] font-semibold text-[#2f1a0f] truncate">
                              {cat.label}
                            </p>
                            <p className="text-[11.5px] text-[#75553e] font-mono tabular-nums">
                              {cat.hasSizes ? 'Sized (S/M/L)' : 'Single size'} ·{' '}
                              {count} {count === 1 ? 'item' : 'items'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEditCategory(cat)}
                            title={`Edit ${cat.label}`}
                            className="pos-tile h-8 px-2.5 rounded-md text-[11.5px] font-semibold text-[#442818] flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>

                          {isConfirmingDelete ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteCategory(cat.id);
                                  setConfirmDeleteCatId(null);
                                  if (editingCategoryId === cat.id) {
                                    resetCategoryForm();
                                  }
                                }}
                                className="h-8 px-2.5 rounded-md bg-[#8a2e1e] hover:bg-[#702315] text-white text-[11.5px] font-semibold cursor-pointer whitespace-nowrap"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCatId(null)}
                                className="h-8 px-2 rounded-md border border-[#bca38a] text-[11.5px] font-medium text-[#5c3a25] hover:bg-[#efe3d4] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={categories.length <= 1}
                              onClick={() => setConfirmDeleteCatId(cat.id)}
                              title={
                                categories.length <= 1
                                  ? 'At least one category is required'
                                  : `Delete ${cat.label}`
                              }
                              className="h-8 px-2.5 rounded-md border border-[#d6b7a8] bg-[#fdf6f3] hover:bg-[#f8e4dc] disabled:opacity-40 disabled:cursor-not-allowed text-[#7f2d1e] text-[11.5px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            /* MENU ITEMS TAB */
            <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-5 items-start">
              {/* Add / Update Item Form */}
              <form
                onSubmit={handleItemSubmit}
                className="border border-[#bca38a] rounded-lg bg-[#fbf7f1] p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-[14px] font-bold text-[#3f2516]">
                    {editingItemId ? 'Update Menu Item' : 'Add New Menu Item'}
                  </h3>
                  {editingItemId && (
                    <button
                      type="button"
                      onClick={() => resetItemForm()}
                      className="text-[11.5px] font-semibold text-[#7a5034] hover:text-[#442818] cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-3 p-2.5 rounded-lg bg-[#f3e9dc] border border-[#d9c4ad]">
                  <div className="w-13 h-13 rounded-lg bg-[#fbf7f1] border border-[#cbb49c] flex items-center justify-center shrink-0 overflow-hidden">
                    <ProductArtwork item={previewItem} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold text-[#3a2214] truncate">
                      {itemName.trim() || 'Item Preview'}
                    </p>
                    <p className="text-[11px] text-[#6d4c35] truncate">
                      {selectedFormCategory?.label ?? 'Category'} ·{' '}
                      {selectedFormCategory?.hasSizes
                        ? `${formatCurrency(Number.parseFloat(mediumPrice) || 0)} (Med)`
                        : formatCurrency(Number.parseFloat(singlePrice) || 0)}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      <input
                        ref={itemFileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleItemImageUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => itemFileInputRef.current?.click()}
                        className="pos-tile h-7 px-2 rounded-md text-[11px] font-semibold text-[#442818] flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <ImagePlus className="w-3 h-3 text-[#5c3620]" />
                        <span>{itemImageUrl ? 'Replace Image' : 'Upload Image'}</span>
                      </button>
                      {itemImageUrl && (
                        <button
                          type="button"
                          onClick={() => setItemImageUrl(undefined)}
                          className="h-7 px-2 rounded-md border border-[#d6b7a8] bg-[#fdf6f3] hover:bg-[#f8e4dc] text-[#7f2d1e] text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="item-name-input"
                    className="block text-[12px] font-semibold text-[#553520] mb-1"
                  >
                    Item Name
                  </label>
                  <input
                    id="item-name-input"
                    type="text"
                    value={itemName}
                    onChange={(e) => {
                      setItemName(e.target.value.slice(0, 40));
                      setItemError(null);
                    }}
                    placeholder="e.g., Honey Oat Latte"
                    className="w-full h-9 px-3 rounded-lg border border-[#bca38a] bg-white text-[13px] text-[#2b180e] focus:outline-none focus:border-[#7c4d2f]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="item-category-select"
                    className="block text-[12px] font-semibold text-[#553520] mb-1"
                  >
                    Category
                  </label>
                  <select
                    id="item-category-select"
                    value={itemCategory}
                    onChange={(e) => handleItemCategoryChange(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#bca38a] bg-white text-[13px] text-[#2b180e] focus:outline-none focus:border-[#7c4d2f]"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Pricing Fields */}
                {selectedFormCategory?.hasSizes ? (
                  <div>
                    <span className="block text-[12px] font-semibold text-[#553520] mb-1">
                      Size Prices ({getActiveCurrencySymbol()})
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label
                          htmlFor="price-small"
                          className="block text-[10.5px] text-[#6d4c35] mb-0.5"
                        >
                          Small
                        </label>
                        <input
                          id="price-small"
                          type="number"
                          step="0.01"
                          min="0"
                          value={smallPrice}
                          onChange={(e) => setSmallPrice(e.target.value)}
                          className="w-full h-8 px-2 rounded-md border border-[#bca38a] bg-white font-mono text-[12px] tabular-nums text-[#2b180e] focus:outline-none focus:border-[#7c4d2f]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="price-medium"
                          className="block text-[10.5px] text-[#6d4c35] mb-0.5"
                        >
                          Medium
                        </label>
                        <input
                          id="price-medium"
                          type="number"
                          step="0.01"
                          min="0"
                          value={mediumPrice}
                          onChange={(e) => setMediumPrice(e.target.value)}
                          className="w-full h-8 px-2 rounded-md border border-[#bca38a] bg-white font-mono text-[12px] tabular-nums text-[#2b180e] focus:outline-none focus:border-[#7c4d2f]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="price-large"
                          className="block text-[10.5px] text-[#6d4c35] mb-0.5"
                        >
                          Large
                        </label>
                        <input
                          id="price-large"
                          type="number"
                          step="0.01"
                          min="0"
                          value={largePrice}
                          onChange={(e) => setLargePrice(e.target.value)}
                          className="w-full h-8 px-2 rounded-md border border-[#bca38a] bg-white font-mono text-[12px] tabular-nums text-[#2b180e] focus:outline-none focus:border-[#7c4d2f]"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="price-single"
                      className="block text-[12px] font-semibold text-[#553520] mb-1"
                    >
                      Unit Price ({getActiveCurrencySymbol()})
                    </label>
                    <input
                      id="price-single"
                      type="number"
                      step="0.01"
                      min="0"
                      value={singlePrice}
                      onChange={(e) => setSinglePrice(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-[#bca38a] bg-white font-mono text-[13px] tabular-nums text-[#2b180e] focus:outline-none focus:border-[#7c4d2f]"
                    />
                  </div>
                )}

                {/* Visual Style & Color Swatches */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="art-style-select"
                      className="block text-[12px] font-semibold text-[#553520] mb-1"
                    >
                      Icon Style
                    </label>
                    <select
                      id="art-style-select"
                      value={artStyle}
                      onChange={(e) =>
                        setArtStyle(e.target.value as ProductArtStyle)
                      }
                      className="w-full h-8 px-2 rounded-md border border-[#bca38a] bg-white text-[12px] text-[#2b180e] focus:outline-none focus:border-[#7c4d2f]"
                    >
                      {ART_STYLES.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <span className="block text-[12px] font-semibold text-[#553520] mb-1">
                      Accent Color
                    </span>
                    <div className="flex items-center gap-1.5 h-8">
                      {COLOR_PRESETS.map((preset, idx) => (
                        <button
                          key={preset.name}
                          type="button"
                          title={preset.name}
                          aria-label={preset.name}
                          onClick={() => setColorPresetIdx(idx)}
                          className={`w-5 h-5 rounded-full cursor-pointer transition-transform ${
                            colorPresetIdx === idx
                              ? 'ring-2 ring-offset-1 ring-[#4a2b1a] scale-110'
                              : 'opacity-80 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: preset.primary }}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {itemError && (
                  <p className="text-[12px] font-medium text-[#8a2e1e]">
                    {itemError}
                  </p>
                )}

                <button
                  type="submit"
                  className="w-full h-9 rounded-lg bg-[#4a2b1a] hover:bg-[#3a2113] text-[#fdf6ee] text-[12.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  {editingItemId ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Save Item Changes</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      <span>Add Menu Item</span>
                    </>
                  )}
                </button>
              </form>

              {/* Filterable Items Catalog */}
              <div className="border border-[#bca38a] rounded-lg bg-[#fbf7f1] overflow-hidden flex flex-col">
                <div className="px-3.5 py-2.5 bg-[#f1e5d6] border-b border-[#d4bea6] flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[140px]">
                    <Search className="w-3.5 h-3.5 text-[#7a583f] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={itemSearch}
                      onChange={(e) => setItemSearch(e.target.value)}
                      placeholder="Filter items by name..."
                      aria-label="Filter items by name"
                      className="w-full h-8 pl-8 pr-2.5 rounded-md border border-[#bca38a] bg-white text-[12px] text-[#2b180e] focus:outline-none focus:border-[#7c4d2f]"
                    />
                  </div>

                  <select
                    value={filterCategory}
                    onChange={(e) => setFilterCategory(e.target.value)}
                    aria-label="Filter items by category"
                    className="h-8 px-2.5 rounded-md border border-[#bca38a] bg-white text-[12px] text-[#2b180e] focus:outline-none focus:border-[#7c4d2f]"
                  >
                    <option value="all">All Categories ({menuItems.length})</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label} ({itemCountByCategory.get(cat.id) ?? 0})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="divide-y divide-[#e9dac8] max-h-[430px] overflow-y-auto pos-scroll">
                  {filteredItems.length === 0 ? (
                    <div className="py-10 px-4 text-center text-[13px] text-[#75553e]">
                      No menu items match your filter.
                    </div>
                  ) : (
                    filteredItems.map((item) => {
                      const isEditing = editingItemId === item.id;
                      const isConfirmingDelete = confirmDeleteItemId === item.id;
                      const catLabel =
                        categoryLabelMap.get(item.category) ?? item.category;

                      return (
                        <div
                          key={item.id}
                          className={`px-3.5 py-2 flex items-center justify-between gap-2.5 transition-colors ${
                            isEditing ? 'bg-[#f2e2cf]' : 'hover:bg-[#f7efe4]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-md bg-white border border-[#dfcdb8] flex items-center justify-center shrink-0 overflow-hidden scale-90">
                              <ProductArtwork item={item} />
                            </div>
                            <div className="min-w-0">
                              <p className="text-[13px] font-semibold text-[#2f1a0f] truncate">
                                {item.name}
                              </p>
                              <p className="text-[11px] text-[#75553e] font-mono tabular-nums truncate">
                                {catLabel} ·{' '}
                                {item.sizePrices
                                  ? `S ${formatCurrency(item.sizePrices.Small)} / M ${formatCurrency(item.sizePrices.Medium)} / L ${formatCurrency(item.sizePrices.Large)}`
                                  : formatCurrency(item.basePrice)}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => startEditItem(item)}
                              title={`Edit ${item.name}`}
                              className="pos-tile h-7.5 px-2.5 rounded-md text-[11.5px] font-semibold text-[#442818] flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Edit</span>
                            </button>

                            {isConfirmingDelete ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteMenuItem(item.id);
                                    setConfirmDeleteItemId(null);
                                    if (editingItemId === item.id) {
                                      resetItemForm();
                                    }
                                  }}
                                  className="h-7.5 px-2 rounded-md bg-[#8a2e1e] hover:bg-[#702315] text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteItemId(null)}
                                  className="h-7.5 px-2 rounded-md border border-[#bca38a] text-[11px] font-medium text-[#5c3a25] hover:bg-[#efe3d4] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteItemId(item.id)}
                                title={`Delete ${item.name}`}
                                className="h-7.5 px-2 rounded-md border border-[#d6b7a8] bg-[#fdf6f3] hover:bg-[#f8e4dc] text-[#7f2d1e] text-[11.5px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Delete</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#d5bfa7] bg-[#efe3d4] flex flex-wrap items-center justify-between gap-3">
          <div>
            {confirmReset ? (
              <div className="flex items-center gap-2 text-[12px]">
                <span className="font-medium text-[#6e2a1c]">
                  Restore original 6 categories &amp; 60 items?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onResetDefaults();
                    setConfirmReset(false);
                    resetCategoryForm();
                    resetItemForm();
                  }}
                  className="px-2.5 py-1 rounded-md bg-[#8a2e1e] text-white text-[11.5px] font-semibold cursor-pointer"
                >
                  Yes, Restore
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2.5 py-1 rounded-md border border-[#b5977a] text-[#4a2b1a] text-[11.5px] font-medium cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : canResetDefaults ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="text-[12px] font-semibold text-[#6f4a32] hover:text-[#3f2414] flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restore Default Menu</span>
              </button>
            ) : (
              <span className="text-[11px] text-[#7c5d46]">
                Full catalog reset requires Super Admin authorization.
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-[#4a2b1a] hover:bg-[#3a2113] text-[#fdf6ee] text-[12.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
