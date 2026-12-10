import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Building2, PackagePlus, Plus, X } from 'lucide-react';
import { useInventory } from '../../context/InventoryContext';
import {
  PRODUCT_IMAGE_E01,
  PRODUCT_IMAGE_E02,
  PRODUCT_IMAGE_E03,
  PRODUCT_IMAGE_NECKBAND,
} from '../../data/demoData';
import { getProductStockSummary } from '../../services/stockEngine';
import { Product } from '../../types/inventory';
import { formatNumber } from '../../utils/formatters';
import { GENERIC_PRODUCT_IMAGE } from '../../utils/productVisuals';
import { ProductThumb } from '../ui/ProductThumb';

interface ProductFormModalProps {
  open: boolean;
  editingProduct: Product | null;
  onClose: () => void;
  onSave: (
    input: Omit<Product, 'id' | 'createdAt' | 'updatedAt'> & {
      id?: string;
      catalogueQuantity?: number;
      catalogueQuantityType?: 'Physical' | 'Expected';
      openingWarehouseId?: string;
    }
  ) => boolean;
}

const IMAGE_PRESETS = [
  { label: 'Tunez E01', url: PRODUCT_IMAGE_E01 },
  { label: 'Tunez E02', url: PRODUCT_IMAGE_E02 },
  { label: 'Tunez E03', url: PRODUCT_IMAGE_E03 },
  { label: 'Tunez Neckband', url: PRODUCT_IMAGE_NECKBAND },
];

export function ProductFormModal({
  open,
  editingProduct,
  onClose,
  onSave,
}: ProductFormModalProps) {
  const { state, currentUser, createWarehouse, navigateTo } = useInventory();

  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState('Wireless Earbuds');
  const [brand, setBrand] = useState('Tunez');
  const [colour, setColour] = useState('');
  const [variant, setVariant] = useState('');
  const [imageUrl, setImageUrl] = useState(PRODUCT_IMAGE_E01);
  const [unitOfMeasurement, setUnitOfMeasurement] = useState('Unit');
  const [averageCost, setAverageCost] = useState('450');
  const [sellingPrice, setSellingPrice] = useState('1092');
  const [mrp, setMrp] = useState('3999');
  const [specs, setSpecs] = useState('');
  const [minimumStockLevel, setMinimumStockLevel] = useState('25');
  const [status, setStatus] = useState<'Active' | 'Inactive'>('Active');

  // PRD 5.1 Catalogue Quantity Handling
  const [catalogueQty, setCatalogueQty] = useState('0');
  const [catalogueQtyType, setCatalogueQtyType] = useState<'Expected' | 'Physical'>(
    'Physical'
  );
  const [openingWarehouseId, setOpeningWarehouseId] = useState(
    state.warehouses[0]?.id ?? ''
  );

  // Inline quick warehouse creation when setting Physical opening stock
  const [showQuickWh, setShowQuickWh] = useState(false);
  const [quickWhName, setQuickWhName] = useState('');
  const [quickWhCode, setQuickWhCode] = useState('');
  const [quickWhLocation, setQuickWhLocation] = useState('');

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setShowQuickWh(false);
    setQuickWhName('');
    setQuickWhCode('');
    setQuickWhLocation('');
    if (editingProduct) {
      setName(editingProduct.name);
      setSku(editingProduct.sku);
      setCategory(editingProduct.category);
      setBrand(editingProduct.brand);
      setColour(editingProduct.colour ?? '');
      setVariant(editingProduct.variant ?? '');
      setImageUrl(editingProduct.imageUrl || PRODUCT_IMAGE_E01);
      setUnitOfMeasurement(editingProduct.unitOfMeasurement);
      setAverageCost(String(editingProduct.averageCost));
      setSellingPrice(String(editingProduct.sellingPrice));
      setMrp(editingProduct.mrp ? String(editingProduct.mrp) : '');
      setSpecs(editingProduct.specs ?? '');
      setMinimumStockLevel(String(editingProduct.minimumStockLevel));
      setStatus(editingProduct.status);
    } else {
      setName('');
      setSku('');
      setCategory('Wireless Earbuds');
      setBrand('Tunez');
      setColour('Matte Black');
      setVariant('Standard');
      setImageUrl(PRODUCT_IMAGE_NECKBAND);
      setUnitOfMeasurement('Unit');
      setAverageCost('450');
      setSellingPrice('1092');
      setMrp('3999');
      setSpecs('');
      setMinimumStockLevel('25');
      setStatus('Active');
      setCatalogueQty('0');
      setCatalogueQtyType('Physical');
      setOpeningWarehouseId(state.warehouses[0]?.id ?? '');
    }
  }, [open, editingProduct]);

  useEffect(() => {
    if (
      (!openingWarehouseId || !state.warehouses.some((w) => w.id === openingWarehouseId)) &&
      state.warehouses.length > 0
    ) {
      setOpeningWarehouseId(state.warehouses[0].id);
    }
  }, [openingWarehouseId, state.warehouses]);

  if (!open) return null;

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedCost = Number(averageCost);
    const parsedPrice = Number(sellingPrice);
    const parsedMin = Number(minimumStockLevel);
    const parsedMrp = mrp ? Number(mrp) : undefined;
    const parsedCatQty = Number(catalogueQty) || 0;

    if (!name.trim()) {
      setError('Product name is required.');
      return;
    }
    if (!sku.trim()) {
      setError('SKU is required.');
      return;
    }
    if (!category.trim() || !brand.trim() || !unitOfMeasurement.trim()) {
      setError('Category, brand, and unit of measurement are required.');
      return;
    }
    if (!Number.isFinite(parsedCost) || parsedCost < 0) {
      setError('Purchase cost must be 0 or higher.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setError('Selling price must be 0 or higher.');
      return;
    }
    if (!Number.isFinite(parsedMin) || parsedMin < 0) {
      setError('Minimum stock level must be 0 or higher.');
      return;
    }
    if (!editingProduct && (!Number.isFinite(parsedCatQty) || parsedCatQty < 0)) {
      setError('Catalogue quantity cannot be negative.');
      return;
    }
    if (
      !editingProduct &&
      catalogueQtyType === 'Physical' &&
      parsedCatQty > 0 &&
      !openingWarehouseId
    ) {
      setError('Create or select a warehouse to post Physical opening stock, or switch Quantity Type to Expected (Pending GRN).');
      return;
    }

    const ok = onSave({
      id: editingProduct?.id,
      name: name.trim(),
      sku: sku.trim().toUpperCase(),
      category: category.trim(),
      brand: brand.trim(),
      colour: colour.trim() || undefined,
      variant: variant.trim() || undefined,
      imageUrl: imageUrl.trim() || GENERIC_PRODUCT_IMAGE,
      unitOfMeasurement: unitOfMeasurement.trim(),
      averageCost: parsedCost,
      sellingPrice: parsedPrice,
      mrp: parsedMrp,
      specs: specs.trim() || undefined,
      expectedQuantity: editingProduct?.expectedQuantity,
      minimumStockLevel: parsedMin,
      status,
      catalogueQuantity: editingProduct ? undefined : parsedCatQty,
      catalogueQuantityType: editingProduct ? undefined : catalogueQtyType,
      openingWarehouseId: editingProduct ? undefined : openingWarehouseId,
    });

    if (ok) {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#064B55]/35 backdrop-blur-[1px] p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-2xl bg-white border border-[#DCE6E9] rounded-xl shadow-lg max-h-[90vh] flex flex-col overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-[#DCE6E9] flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-base font-semibold text-[#173E48]">
              {editingProduct ? 'Edit Product' : 'Add Product (Catalogue Master Sync)'}
            </h2>
            <p className="text-xs text-[#71858A]">
              Product Catalogue is the single master for SKU, category, colour, variant, and pricing.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#71858A] hover:bg-[#F3F8FA]"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 flex-1 min-h-0 overflow-y-auto ayksa-scroll space-y-4">
          {!editingProduct && !currentUser.canCreateCatalogueProducts && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
              Only <strong>Admin</strong> role can create new products in Product Catalogue (current role: {currentUser.role}). Switch to Admin in the header profile menu to create products.
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#173E48] mb-1">
                Product Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Tunez Active Neckband Wireless Earphones"
                className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#173E48] mb-1">
                SKU *
              </label>
              <input
                type="text"
                required
                value={sku}
                onChange={(e) => setSku(e.target.value.toUpperCase())}
                placeholder="e.g., TUN-NB01"
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#173E48] mb-1">
                Category *
              </label>
              <input
                type="text"
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Wireless Earbuds"
                className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#173E48] mb-1">
                Colour
              </label>
              <input
                type="text"
                value={colour}
                onChange={(e) => setColour(e.target.value)}
                placeholder="e.g., Midnight Black"
                className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#173E48] mb-1">
                Variant
              </label>
              <input
                type="text"
                value={variant}
                onChange={(e) => setVariant(e.target.value)}
                placeholder="e.g., Gaming Edition / ANC"
                className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#173E48] mb-1">
                Brand *
              </label>
              <input
                type="text"
                required
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Tunez"
                className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#173E48] mb-1">
                Unit of Measurement *
              </label>
              <select
                value={unitOfMeasurement}
                onChange={(e) => setUnitOfMeasurement(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg bg-white focus:outline-none focus:border-[#0E6670]"
              >
                <option value="Unit">Unit</option>
                <option value="Box">Box</option>
                <option value="Pair">Pair</option>
                <option value="Set">Set</option>
                <option value="Kg">Kg</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#173E48] mb-1">
                Purchase Cost (INR) *
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={averageCost}
                onChange={(e) => setAverageCost(e.target.value)}
                className="w-full px-3 py-2 text-sm tabular-nums border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
              />
              <p className="mt-1 text-[11px] text-[#71858A]">
                Updates automatically via weighted average on confirmed GRNs.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#173E48] mb-1">
                Selling Price (INR) *
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
                className="w-full px-3 py-2 text-sm tabular-nums border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#173E48] mb-1">
                Minimum Stock Level *
              </label>
              <input
                type="number"
                min="0"
                step="1"
                required
                value={minimumStockLevel}
                onChange={(e) => setMinimumStockLevel(e.target.value)}
                className="w-full px-3 py-2 text-sm tabular-nums border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#173E48] mb-1">
                Status *
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'Active' | 'Inactive')}
                className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg bg-white focus:outline-none focus:border-[#0E6670]"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#173E48] mb-1">
                MRP (Optional)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={mrp}
                onChange={(e) => setMrp(e.target.value)}
                placeholder="3999"
                className="w-full px-3 py-2 text-sm tabular-nums border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#173E48] mb-1">
                Specifications (Optional)
              </label>
              <input
                type="text"
                value={specs}
                onChange={(e) => setSpecs(e.target.value)}
                placeholder="e.g., 10mm Driver · 15M Range"
                className="w-full px-3 py-2 text-sm border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
              />
            </div>
          </div>

          {/* PRD 5.1: Product Quantity & Warehouse Allocation */}
          {!editingProduct ? (
            <div className="p-4 rounded-xl bg-[#F3F8FA] border border-[#DCE6E9] space-y-3">
              <div>
                <p className="text-xs font-semibold text-[#173E48]">
                  Initial Product Quantity & Warehouse Allocation
                </p>
                <p className="text-[11px] text-[#71858A]">
                  Choose whether this quantity is already physically in a warehouse (Available immediately) or expected from a supplier (Pending GRN).
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setCatalogueQtyType('Physical')}
                  className={`text-left p-3 rounded-lg border transition-colors ${
                    catalogueQtyType === 'Physical'
                      ? 'border-[#064B55] bg-white ring-2 ring-[#83D4CE]/45'
                      : 'border-[#DCE6E9] bg-white/70 hover:border-[#0E6670]'
                  }`}
                >
                  <p className="text-xs font-semibold text-[#064B55]">
                    Physical Stock (Ready in Warehouse)
                  </p>
                  <p className="text-[11px] text-[#71858A] mt-0.5">
                    Posts directly to a warehouse so Physical & Available stock update right away.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setCatalogueQtyType('Expected')}
                  className={`text-left p-3 rounded-lg border transition-colors ${
                    catalogueQtyType === 'Expected'
                      ? 'border-[#064B55] bg-white ring-2 ring-[#83D4CE]/45'
                      : 'border-[#DCE6E9] bg-white/70 hover:border-[#0E6670]'
                  }`}
                >
                  <p className="text-xs font-semibold text-[#064B55]">
                    Expected Stock (Pending GRN)
                  </p>
                  <p className="text-[11px] text-[#71858A] mt-0.5">
                    Keeps Physical at 0 until you receive the shipment in Stock Inward.
                  </p>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[#173E48] mb-1">
                    {catalogueQtyType === 'Physical' ? 'Opening Physical Quantity' : 'Expected Quantity (Pending GRN)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={catalogueQty}
                    onChange={(e) => setCatalogueQty(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 text-xs tabular-nums border border-[#DCE6E9] rounded-lg bg-white focus:outline-none focus:border-[#0E6670]"
                  />
                </div>

                {catalogueQtyType === 'Physical' && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-medium text-[#173E48]">
                        Allocate to Warehouse *
                      </label>
                      {state.warehouses.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowQuickWh((v) => !v)}
                          className="text-[11px] font-semibold text-[#0E6670] hover:underline"
                        >
                          {showQuickWh ? 'Hide' : '+ New Warehouse'}
                        </button>
                      )}
                    </div>
                    {state.warehouses.length > 0 ? (
                      <select
                        value={openingWarehouseId}
                        onChange={(e) => setOpeningWarehouseId(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-[#DCE6E9] rounded-lg bg-white focus:outline-none focus:border-[#0E6670]"
                      >
                        {state.warehouses.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name} ({w.code})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="px-3 py-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg">
                        No warehouse yet — create one below to store physical stock.
                      </div>
                    )}
                  </div>
                )}
              </div>

              {catalogueQtyType === 'Physical' && (state.warehouses.length === 0 || showQuickWh) && (
                <div className="p-3 rounded-lg bg-white border border-[#DCE6E9] space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#173E48]">
                    <Building2 className="h-3.5 w-3.5 text-[#0E6670]" />
                    <span>Quick Add Warehouse</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={quickWhName}
                      onChange={(e) => setQuickWhName(e.target.value)}
                      placeholder="Name (e.g., Main Warehouse)"
                      className="px-2.5 py-1.5 text-xs border border-[#DCE6E9] rounded-lg"
                    />
                    <input
                      type="text"
                      value={quickWhCode}
                      onChange={(e) => setQuickWhCode(e.target.value.toUpperCase())}
                      placeholder="Code (e.g., WH-01)"
                      className="px-2.5 py-1.5 text-xs font-mono-tabular border border-[#DCE6E9] rounded-lg"
                    />
                    <input
                      type="text"
                      value={quickWhLocation}
                      onChange={(e) => setQuickWhLocation(e.target.value)}
                      placeholder="City / Location"
                      className="px-2.5 py-1.5 text-xs border border-[#DCE6E9] rounded-lg"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        const created = createWarehouse({
                          name: quickWhName,
                          code: quickWhCode,
                          location: quickWhLocation,
                        });
                        if (created) {
                          setQuickWhName('');
                          setQuickWhCode('');
                          setQuickWhLocation('');
                          setShowQuickWh(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#064B55] text-white hover:bg-[#0E6670]"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Create & Select Warehouse</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (() => {
            const editSummary = getProductStockSummary(state, editingProduct);
            return (
              <div className="p-4 rounded-xl bg-[#F3F8FA] border border-[#DCE6E9] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#173E48]">
                      Stock Quantities & Allocation
                    </p>
                    <p className="text-[11px] text-[#71858A]">
                      To increase Physical stock, receive a GRN in Stock Inward. Allocate available units to Marketplaces or transfer between Warehouses.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
                  <div className="bg-white border border-[#DCE6E9] rounded-lg px-3 py-2">
                    <p className="text-[11px] text-[#71858A]">Physical</p>
                    <p className="text-sm font-bold text-[#173E48]">{formatNumber(editSummary.physicalStock)}</p>
                  </div>
                  <div className="bg-white border border-[#DCE6E9] rounded-lg px-3 py-2">
                    <p className="text-[11px] text-[#71858A]">Reserved</p>
                    <p className="text-sm font-bold text-[#173E48]">{formatNumber(editSummary.reservedStock)}</p>
                  </div>
                  <div className="bg-white border border-[#DCE6E9] rounded-lg px-3 py-2">
                    <p className="text-[11px] text-[#71858A]">Available</p>
                    <p className="text-sm font-bold text-[#064B55]">{formatNumber(editSummary.availableStock)}</p>
                  </div>
                  <div className="bg-white border border-[#DCE6E9] rounded-lg px-3 py-2">
                    <p className="text-[11px] text-[#71858A]">Pending GRN</p>
                    <p className="text-sm font-bold text-[#0E6670]">{formatNumber(editingProduct.expectedQuantity ?? 0)}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      navigateTo('stock-inward', { inwardProductId: editingProduct.id });
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Receive Stock (GRN)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      navigateTo('inventory', { inventoryTab: 'marketplace' });
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#064B55] text-white hover:bg-[#0E6670]"
                  >
                    <PackagePlus className="h-3.5 w-3.5" />
                    <span>Allocate to Marketplace</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      navigateTo('stock-operations', {
                        operationsTab: 'transfers',
                        transferProductId: editingProduct.id,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DCE6E9] bg-white text-[#173E48] hover:border-[#0E6670]"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5 text-[#0E6670]" />
                    <span>Transfer Between Warehouses</span>
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Product Image Section */}
          <div className="pt-2 border-t border-[#DCE6E9]">
            <label className="block text-xs font-medium text-[#173E48] mb-2">
              Product Image
            </label>
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <ProductThumb src={imageUrl} alt={name || 'Preview'} size="lg" />
              <div className="flex-1 space-y-2">
                <input
                  type="text"
                  value={imageUrl.startsWith('data:') ? '' : imageUrl}
                  onChange={(e) => setImageUrl(e.target.value || GENERIC_PRODUCT_IMAGE)}
                  placeholder="Paste image URL or choose a product reference / upload"
                  className="w-full px-3 py-1.5 text-xs border border-[#DCE6E9] rounded-lg focus:outline-none focus:border-[#0E6670]"
                />
                <div className="flex flex-wrap items-center gap-2">
                  {IMAGE_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setImageUrl(preset.url)}
                      className="px-2.5 py-1 text-[11px] font-medium rounded-md border border-[#DCE6E9] bg-[#F3F8FA] text-[#173E48] hover:border-[#0E6670]"
                    >
                      {preset.label}
                    </button>
                  ))}
                  <label className="px-2.5 py-1 text-[11px] font-medium rounded-md border border-[#0E6670]/40 bg-white text-[#0E6670] hover:bg-[#F3F8FA] cursor-pointer">
                    Upload Image
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageFile}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-[#DCE6E9] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#173E48] bg-white border border-[#DCE6E9] rounded-lg hover:bg-[#F3F8FA]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#83D4CE] text-[#064B55] hover:bg-[#6ec7c0]"
            >
              {editingProduct ? 'Save Changes' : 'Create Product'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
