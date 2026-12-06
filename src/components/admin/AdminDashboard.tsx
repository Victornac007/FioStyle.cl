import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Database,
  Edit3,
  Instagram,
  Minus,
  Plus,
  Trash2,
} from 'lucide-react';
import { STORE_THEMES, resolveStoreTheme } from '../../data/themes';
import type {
  FinanceEntry,
  InstagramPost,
  Order,
  OrderStatus,
  Product,
  ProductCost,
  ProductVariant,
  RewardBenefit,
  StoreConfig,
  StoreThemeId,
} from '../../types/store';
import { compressImageFileToDataUrl } from '../../utils/imageCapture';
import {
  calculateFinancialSummary,
  formatClp,
  generateSafeId,
  getEffectiveProductStock,
} from '../../utils/storeLogic';
import { SafeImage } from '../SafeImage';
import { CameraProductForm } from './CameraProductForm';
import { ThemeSelectorSection } from './ThemeSelectorSection';

type AdminTab =
  | 'inventario'
  | 'finanzas'
  | 'instagram'
  | 'beneficios'
  | 'apariencia'
  | 'politicas';

interface AdminDashboardProps {
  adminUid: string;
  adminEmail: string;
  hasCloudProducts: boolean;
  products: Product[];
  productCosts: Record<string, ProductCost>;
  orders: Order[];
  finances: FinanceEntry[];
  rewards: RewardBenefit[];
  instagramPosts: InstagramPost[];
  storeConfig: StoreConfig;
  activeTheme: StoreThemeId;
  onSelectTheme: (themeId: StoreThemeId) => Promise<void>;
  onPreviewStorefront: () => void;
  onSeedCloudStore: () => Promise<void>;
  onSaveProduct: (payload: {
    id?: string;
    title: string;
    sku: string;
    category: string;
    description: string;
    features: string[];
    priceClp: number;
    unitCostClp: number;
    supplier: string;
    stock: number;
    minStock: number;
    images: string[];
    variants?: ProductVariant[];
    hadVariants?: boolean;
    featured: boolean;
    active: boolean;
  }) => Promise<void>;
  onQuickStockChange: (productId: string, newStock: number) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
  onUpdateOrderStatus: (order: Order, status: OrderStatus) => Promise<void>;
  onAddFinance: (entry: {
    type: 'ingreso' | 'gasto';
    category: string;
    description: string;
    amountClp: number;
    dateIso: string;
  }) => Promise<void>;
  onDeleteFinance: (entryId: string) => Promise<void>;
  onSaveStoreConfig: (config: StoreConfig) => Promise<void>;
  onSaveReward: (reward: Omit<RewardBenefit, 'createdAt' | 'updatedAt'> & { isNew?: boolean }) => Promise<void>;
  onDeleteReward: (rewardId: string) => Promise<void>;
  onSaveInstagramPost: (post: Omit<InstagramPost, 'createdAt' | 'updatedAt'> & { isNew?: boolean }) => Promise<void>;
  onDeleteInstagramPost: (postId: string) => Promise<void>;
}

export function AdminDashboard({
  adminEmail,
  hasCloudProducts,
  products,
  productCosts,
  orders,
  finances,
  rewards,
  instagramPosts,
  storeConfig,
  activeTheme,
  onSelectTheme,
  onPreviewStorefront,
  onSeedCloudStore,
  onSaveProduct,
  onQuickStockChange,
  onDeleteProduct,
  onUpdateOrderStatus,
  onAddFinance,
  onDeleteFinance,
  onSaveStoreConfig,
  onSaveReward,
  onDeleteReward,
  onSaveInstagramPost,
  onDeleteInstagramPost,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('inventario');
  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [savingTheme, setSavingTheme] = useState(false);

  // Finance form state
  const [finType, setFinType] = useState<'ingreso' | 'gasto'>('gasto');
  const [finCategory, setFinCategory] = useState('Reposición stock');
  const [finDesc, setFinDesc] = useState('');
  const [finAmount, setFinAmount] = useState(0);
  const [finDate, setFinDate] = useState(new Date().toISOString().split('T')[0]);

  // Policies form state
  const [policyForm, setPolicyForm] = useState<StoreConfig>(storeConfig);
  const [savingPolicies, setSavingPolicies] = useState(false);

  // Reward editor state
  const [rewardTitle, setRewardTitle] = useState('');
  const [rewardDesc, setRewardDesc] = useState('');
  const [rewardType, setRewardType] = useState<'tier' | 'perk'>('perk');
  const [rewardPoints, setRewardPoints] = useState(100);
  const [rewardPct, setRewardPct] = useState(0);
  const [rewardAmount, setRewardAmount] = useState(5000);
  const [editingRewardId, setEditingRewardId] = useState<string | null>(null);

  // Instagram editor state
  const [igCaption, setIgCaption] = useState('');
  const [igImage, setIgImage] = useState('');
  const [igLinkedProd, setIgLinkedProd] = useState(products[0]?.id || '');
  const [igPermalink, setIgPermalink] = useState(
    `https://www.instagram.com/${storeConfig.instagramHandle.replace(/^@/, '')}/`,
  );
  const [igLikes, setIgLikes] = useState(120);

  const summary = useMemo(
    () => calculateFinancialSummary(products, productCosts, orders, finances),
    [products, productCosts, orders, finances],
  );

  const notify = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice(null), 3500);
  };

  const handleSeedCloud = async () => {
    setSeeding(true);
    try {
      await onSeedCloudStore();
      notify('Catálogo inicial, políticas, beneficios e Instagram sincronizados en Firebase.');
    } finally {
      setSeeding(false);
    }
  };

  const handleThemeSelection = async (themeId: StoreThemeId) => {
    setSavingTheme(true);
    try {
      await onSelectTheme(themeId);
      setPolicyForm((prev) => ({ ...prev, themeId }));
      const selectedMeta = STORE_THEMES.find((t) => t.id === themeId);
      notify(`Paleta "${selectedMeta?.name || themeId}" aplicada a toda la tienda.`);
    } finally {
      setSavingTheme(false);
    }
  };

  const handleAddFinanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!finDesc.trim() || finAmount <= 0) return;
    await onAddFinance({
      type: finType,
      category: finCategory.trim() || 'General',
      description: finDesc.trim(),
      amountClp: finAmount,
      dateIso: finDate,
    });
    setFinDesc('');
    setFinAmount(0);
    notify('Movimiento financiero registrado.');
  };

  const handleSavePoliciesSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPolicies(true);
    try {
      await onSaveStoreConfig({
        ...policyForm,
        themeId: resolveStoreTheme(policyForm.themeId || activeTheme),
      });
      notify('Políticas de garantía, devoluciones y configuración actualizadas en vivo.');
    } finally {
      setSavingPolicies(false);
    }
  };

  const handleSaveRewardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rewardTitle.trim().length < 2 || rewardDesc.trim().length < 4) return;
    await onSaveReward({
      id: editingRewardId || generateSafeId('rew'),
      title: rewardTitle.trim(),
      description: rewardDesc.trim(),
      type: rewardType,
      pointsRequired: rewardPoints,
      discountPercent: rewardPct,
      discountAmountClp: rewardAmount,
      active: true,
      sortOrder: rewards.length + 1,
      isNew: !editingRewardId,
    });
    setEditingRewardId(null);
    setRewardTitle('');
    setRewardDesc('');
    setRewardPoints(100);
    setRewardPct(0);
    setRewardAmount(0);
    notify('Beneficio del Club FioStyle guardado.');
  };

  const handleSaveIgSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosenImage =
      igImage || products.find((p) => p.id === igLinkedProd)?.images[0] || products[0]?.images[0];
    if (!igCaption.trim() || !chosenImage) return;
    await onSaveInstagramPost({
      id: generateSafeId('ig'),
      caption: igCaption.trim(),
      imageUrl: chosenImage,
      permalink: igPermalink.trim(),
      linkedProductId: igLinkedProd,
      likesCount: igLikes,
      featured: true,
      publishedLabel: 'Recién publicado',
      isNew: true,
    });
    setIgCaption('');
    setIgImage('');
    notify('Publicación de Instagram agregada en tiempo real a la tienda.');
  };

  const totalFlow = Math.max(1, summary.totalRevenueClp + summary.totalExpensesClp);
  const revRatio = Math.round((summary.totalRevenueClp / totalFlow) * 100);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="text-xs text-accent-ink font-medium mb-1">
            Panel de Gestión FioStyle.cl · {adminEmail}
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-medium text-ink">
            Control de catálogo, inventario y finanzas
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!hasCloudProducts && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeedCloud}
              className="inline-flex items-center gap-2 px-4 py-2.5 border border-primary text-xs font-medium text-primary hover:bg-primary hover:text-on-primary transition-colors cursor-pointer"
            >
              <Database className="w-4 h-4" />
              <span>{seeding ? 'Sincronizando...' : 'Inicializar catálogo base en la nube'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setTab('inventario');
              setEditingProduct(null);
              setShowProductForm(true);
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary text-on-primary text-xs font-medium hover:bg-primary-hover transition-colors cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            <span>Agregar prenda con cámara</span>
          </button>
        </div>
      </div>

      {statusNotice && (
        <div
          role="status"
          className="p-3.5 bg-accent-soft border border-line-accent text-xs text-accent-ink font-medium"
        >
          {statusNotice}
        </div>
      )}

      {/* Top KPI Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-card border border-line p-4">
          <p className="text-xs text-muted">Ingresos confirmados</p>
          <p className="font-mono text-xl font-medium text-ink mt-1 tabular-nums">
            {formatClp(summary.totalRevenueClp)}
          </p>
        </div>
        <div className="bg-card border border-line p-4">
          <p className="text-xs text-muted">Utilidad neta estimada</p>
          <p
            className={`font-mono text-xl font-medium mt-1 tabular-nums ${
              summary.netProfitClp >= 0 ? 'text-success' : 'text-error'
            }`}
          >
            {formatClp(summary.netProfitClp)}
          </p>
        </div>
        <div className="bg-card border border-line p-4">
          <p className="text-xs text-muted">Valor inventario (venta)</p>
          <p className="font-mono text-xl font-medium text-ink mt-1 tabular-nums">
            {formatClp(summary.inventoryRetailValueClp)}
          </p>
        </div>
        <div className="bg-card border border-line p-4">
          <p className="text-xs text-muted">Pedidos pendientes</p>
          <p className="font-mono text-xl font-medium text-ink mt-1 tabular-nums">
            {summary.pendingOrdersCount}
          </p>
        </div>
        <div className="bg-card border border-line p-4">
          <p className="text-xs text-muted">Alertas stock bajo</p>
          <p
            className={`font-mono text-xl font-medium mt-1 tabular-nums ${
              summary.lowStockCount > 0 ? 'text-warning' : 'text-ink'
            }`}
          >
            {summary.lowStockCount}
          </p>
        </div>
      </div>

      {/* Admin Tabs */}
      <div
        role="tablist"
        aria-label="Secciones del panel de administrador"
        className="flex flex-wrap items-center gap-1 p-1 bg-surface w-fit"
      >
        {(
          [
            ['inventario', 'Catálogo y stock'],
            ['finanzas', 'Finanzas y pedidos'],
            ['instagram', 'Instagram en vivo'],
            ['beneficios', 'Beneficios y recompensas'],
            ['apariencia', 'Paletas de color'],
            ['politicas', 'Garantías y tienda'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => {
              setTab(key);
              if (key === 'politicas') setPolicyForm({ ...storeConfig, themeId: activeTheme });
            }}
            className={`px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === key ? 'bg-card text-ink shadow-xs' : 'text-muted hover:text-ink'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: Inventory & Camera Catalog */}
      {tab === 'inventario' && (
        <div className="space-y-6">
          {showProductForm && (
            <CameraProductForm
              editingProduct={editingProduct}
              editingCost={editingProduct ? productCosts[editingProduct.id] || null : null}
              onCancel={() => {
                setShowProductForm(false);
                setEditingProduct(null);
              }}
              onSave={async (payload) => {
                await onSaveProduct(payload);
                setShowProductForm(false);
                setEditingProduct(null);
                notify(
                  payload.id
                    ? 'Prenda actualizada correctamente en el catálogo.'
                    : 'Nueva prenda publicada en tiempo real.',
                );
              }}
            />
          )}

          <div className="bg-card border border-line overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-line text-xs text-muted bg-canvas">
                  <th className="py-3.5 px-4 font-medium">Prenda</th>
                  <th className="py-3.5 px-4 font-medium">Categoría / SKU</th>
                  <th className="py-3.5 px-4 font-medium text-right">Precio</th>
                  <th className="py-3.5 px-4 font-medium text-right">Costo</th>
                  <th className="py-3.5 px-4 font-medium text-center">Stock</th>
                  <th className="py-3.5 px-4 font-medium text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft text-sm">
                {products.map((product) => {
                  const cost = productCosts[product.id]?.unitCostClp ?? 0;
                  const effectiveStock = getEffectiveProductStock(product);
                  const variantCount = product.variants?.length ?? 0;
                  const lowStock = effectiveStock <= product.minStock;
                  return (
                    <tr key={product.id} className="hover:bg-canvas/60">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-14 bg-surface shrink-0 overflow-hidden">
                            <SafeImage
                              src={product.images[0] || ''}
                              alt={product.title}
                              className="w-full h-full object-cover object-top"
                            />
                          </div>
                          <div>
                            <p className="font-medium text-ink">{product.title}</p>
                            <p className="text-xs text-muted">
                              {product.images.length} fotos
                              {variantCount > 0 ? ` · ${variantCount} variantes` : ''}
                              {' · '}
                              {product.active ? 'Visible' : 'Oculto'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-muted">
                        <p>{product.category}</p>
                        <p className="font-mono">{product.sku}</p>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-ink">
                        {formatClp(product.priceClp)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-muted">
                        {formatClp(cost)}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col items-center gap-1">
                          {variantCount > 0 ? (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingProduct(product);
                                setShowProductForm(true);
                              }}
                              className="px-2.5 py-1 border border-line text-xs font-mono tabular-nums text-ink hover:border-primary hover:text-accent-ink transition-colors cursor-pointer"
                            >
                              {effectiveStock} uds ({variantCount} var.)
                            </button>
                          ) : (
                            <div className="inline-flex items-center border border-line">
                              <button
                                type="button"
                                onClick={() =>
                                  void onQuickStockChange(
                                    product.id,
                                    Math.max(0, effectiveStock - 1),
                                  )
                                }
                                aria-label={`Restar 1 al stock de ${product.title}`}
                                className="px-2 py-1 text-ink hover:bg-surface cursor-pointer"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="px-3 font-mono text-xs tabular-nums text-ink">
                                {effectiveStock}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  void onQuickStockChange(product.id, effectiveStock + 1)
                                }
                                aria-label={`Sumar 1 al stock de ${product.title}`}
                                className="px-2 py-1 text-ink hover:bg-surface cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                          {lowStock && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-warning">
                              <AlertTriangle className="w-3 h-3" />
                              Stock bajo (mín. {product.minStock})
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProduct(product);
                              setShowProductForm(true);
                            }}
                            aria-label={`Editar ${product.title}`}
                            className="p-2 text-muted hover:text-ink cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void onDeleteProduct(product.id);
                              notify(`Prenda "${product.title}" eliminada.`);
                            }}
                            aria-label={`Eliminar ${product.title}`}
                            className="p-2 text-subtle hover:text-error cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: Finances & Orders */}
      {tab === 'finanzas' && (
        <div className="space-y-8">
          {/* Revenue vs Expense Bar */}
          <div className="bg-card border border-line p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-serif text-2xl font-medium text-ink">
                  Balance financiero de FioStyle.cl
                </h2>
                <p className="text-xs text-muted mt-0.5">
                  Ingresos confirmados vs. gastos operativos y costo de inventario vendido
                </p>
              </div>
              <div className="flex items-center gap-5 text-xs font-mono tabular-nums">
                <span className="text-success">Ingresos: {formatClp(summary.totalRevenueClp)}</span>
                <span className="text-muted">
                  Costo ventas: {formatClp(summary.estimatedCogsClp)}
                </span>
                <span className="text-error">Gastos: {formatClp(summary.totalExpensesClp)}</span>
              </div>
            </div>
            <div className="h-3 w-full bg-surface overflow-hidden flex">
              <div
                style={{ width: `${revRatio}%` }}
                className="bg-primary h-full transition-all duration-300"
              />
              <div
                style={{ width: `${100 - revRatio}%` }}
                className="bg-error/70 h-full transition-all duration-300"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Orders List */}
            <div className="lg:col-span-7 bg-card border border-line p-6 space-y-4">
              <h3 className="font-serif text-2xl font-medium text-ink">
                Pedidos recibidos ({orders.length})
              </h3>
              {orders.length === 0 ? (
                <p className="text-xs text-muted py-6">
                  Los pedidos realizados por clientas con cuenta Google aparecerán aquí en tiempo
                  real para confirmar pago, descontar stock y acreditar puntos.
                </p>
              ) : (
                <div className="divide-y divide-line-soft">
                  {orders.map((order) => (
                    <div key={order.id} className="py-4 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-mono text-sm font-semibold text-ink">
                            #{order.orderNumber} · {order.customerName}
                          </p>
                          <p className="text-xs text-muted">
                            {order.customerPhone} ·{' '}
                            {order.paymentMethod === 'efectivo'
                              ? `Efectivo · ${order.metroStation} (${order.deliveryDate} ${order.deliveryTime})`
                              : 'Transferencia bancaria'}
                          </p>
                          {order.paymentMethod === 'efectivo' && (
                            <p className="text-xs text-accent-ink font-mono mt-0.5">
                              {order.exactPayment
                                ? 'Pago exacto'
                                : `Paga con ${formatClp(order.cashBillAmountClp)} · Vuelto ${formatClp(order.changeDueClp)}`}
                            </p>
                          )}
                        </div>

                        <div className="text-right space-y-1.5">
                          <p className="font-mono text-sm font-medium tabular-nums text-ink">
                            {formatClp(order.totalClp)}
                          </p>
                          <select
                            aria-label={`Cambiar estado del pedido ${order.orderNumber}`}
                            value={order.status}
                            onChange={(e) => {
                              void onUpdateOrderStatus(order, e.target.value as OrderStatus);
                              notify(`Pedido #${order.orderNumber} actualizado a ${e.target.value}.`);
                            }}
                            className="text-xs border border-input px-2 py-1 bg-card text-ink"
                          >
                            <option value="pendiente">Pendiente</option>
                            <option value="confirmado">Confirmado (descuenta stock)</option>
                            <option value="entregado">Entregado</option>
                            <option value="cancelado">Cancelado</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Financial Ledger Form + History */}
            <div className="lg:col-span-5 bg-card border border-line p-6 space-y-5">
              <h3 className="font-serif text-2xl font-medium text-ink">
                Registrar ingreso o gasto
              </h3>

              <form onSubmit={handleAddFinanceSubmit} className="space-y-3">
                <div className="grid grid-cols-2 gap-2 p-1 bg-surface">
                  <button
                    type="button"
                    onClick={() => setFinType('gasto')}
                    className={`py-2 text-xs font-medium cursor-pointer ${
                      finType === 'gasto' ? 'bg-card text-ink shadow-xs' : 'text-muted'
                    }`}
                  >
                    Gasto / Egreso
                  </button>
                  <button
                    type="button"
                    onClick={() => setFinType('ingreso')}
                    className={`py-2 text-xs font-medium cursor-pointer ${
                      finType === 'ingreso' ? 'bg-card text-ink shadow-xs' : 'text-muted'
                    }`}
                  >
                    Ingreso manual
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={finCategory}
                    onChange={(e) => setFinCategory(e.target.value)}
                    placeholder="Categoría"
                    aria-label="Categoría financiera"
                    className="px-3 py-2 text-xs bg-card text-ink placeholder:text-subtle border border-input"
                  />
                  <input
                    type="date"
                    value={finDate}
                    onChange={(e) => setFinDate(e.target.value)}
                    aria-label="Fecha del movimiento"
                    className="px-3 py-2 text-xs bg-card text-ink border border-input"
                  />
                </div>

                <input
                  type="text"
                  required
                  value={finDesc}
                  onChange={(e) => setFinDesc(e.target.value)}
                  placeholder="Detalle (ej. Papel seda, reposición tops)"
                  aria-label="Descripción del movimiento financiero"
                  className="w-full px-3 py-2 text-xs bg-card text-ink placeholder:text-subtle border border-input"
                />

                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    required
                    value={finAmount || ''}
                    onChange={(e) => setFinAmount(Number(e.target.value) || 0)}
                    placeholder="Monto en CLP"
                    aria-label="Monto en pesos chilenos"
                    className="flex-1 px-3 py-2 text-xs font-mono tabular-nums bg-card text-ink placeholder:text-subtle border border-input"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 bg-primary text-on-primary text-xs font-medium hover:bg-primary-hover cursor-pointer"
                  >
                    Registrar
                  </button>
                </div>
              </form>

              <div className="border-t border-line-soft pt-4 space-y-2 max-h-72 overflow-y-auto">
                {finances.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-3 py-2 border-b border-line-soft text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-ink truncate">{entry.description}</p>
                      <p className="text-muted">
                        {entry.dateIso} · {entry.category}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`font-mono tabular-nums font-medium ${
                          entry.type === 'ingreso' ? 'text-success' : 'text-error'
                        }`}
                      >
                        {entry.type === 'ingreso' ? '+' : '-'}
                        {formatClp(entry.amountClp)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void onDeleteFinance(entry.id)}
                        aria-label={`Eliminar movimiento ${entry.description}`}
                        className="text-subtle hover:text-error cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Real-time Instagram Highlights */}
      {tab === 'instagram' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <form
            onSubmit={handleSaveIgSubmit}
            className="lg:col-span-5 bg-card border border-line p-6 space-y-4 h-fit"
          >
            <div className="flex items-center gap-2 text-ink">
              <Instagram className="w-4 h-4 text-accent-ink" />
              <h3 className="font-serif text-2xl font-medium">Publicar novedad en tienda</h3>
            </div>

            <div>
              <label htmlFor="ig-prod" className="block text-xs text-muted mb-1">
                Prenda destacada vinculada
              </label>
              <select
                id="ig-prod"
                value={igLinkedProd}
                onChange={(e) => setIgLinkedProd(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-card text-ink border border-input"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ig-caption" className="block text-xs text-muted mb-1">
                Texto de la publicación
              </label>
              <textarea
                id="ig-caption"
                rows={3}
                required
                value={igCaption}
                onChange={(e) => setIgCaption(e.target.value)}
                placeholder="Ej. Reposición disponible hoy con entregas en Metro Los Leones..."
                className="w-full px-3 py-2 text-xs bg-card text-ink placeholder:text-subtle border border-input"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ig-likes" className="block text-xs text-muted mb-1">
                  Me gusta
                </label>
                <input
                  id="ig-likes"
                  type="number"
                  min={0}
                  value={igLikes}
                  onChange={(e) => setIgLikes(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 text-xs font-mono bg-card text-ink border border-input"
                />
              </div>
              <div>
                <label className="block text-xs text-muted mb-1">Foto propia (opcional)</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      const url = await compressImageFileToDataUrl(file);
                      setIgImage(url);
                    }
                  }}
                  className="w-full text-xs text-ink"
                />
              </div>
            </div>

            <div>
              <label htmlFor="ig-link" className="block text-xs text-muted mb-1">
                Enlace directo de Instagram
              </label>
              <input
                id="ig-link"
                type="url"
                value={igPermalink}
                onChange={(e) => setIgPermalink(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-card text-ink border border-input"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 bg-primary text-on-primary text-xs font-medium hover:bg-primary-hover cursor-pointer"
            >
              Publicar en feed en vivo
            </button>
          </form>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {instagramPosts.map((post) => (
              <div key={post.id} className="bg-card border border-line flex flex-col">
                <div className="aspect-[3/4] bg-surface overflow-hidden">
                  <SafeImage src={post.imageUrl} alt={post.caption} className="w-full h-full object-cover object-top" />
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <p className="text-xs text-ink-secondary line-clamp-3">{post.caption}</p>
                  <div className="flex items-center justify-between text-xs border-t border-line-soft pt-3">
                    <span className="text-muted">{post.publishedLabel}</span>
                    <button
                      type="button"
                      onClick={() => void onDeleteInstagramPost(post.id)}
                      className="text-error hover:underline cursor-pointer"
                    >
                      Eliminar
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: Editable Benefits & Rewards */}
      {tab === 'beneficios' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <form
            onSubmit={handleSaveRewardSubmit}
            className="lg:col-span-5 bg-card border border-line p-6 space-y-4 h-fit"
          >
            <h3 className="font-serif text-2xl font-medium text-ink">
              {editingRewardId ? 'Editar beneficio' : 'Nuevo beneficio o nivel'}
            </h3>

            <div className="grid grid-cols-2 gap-2 p-1 bg-surface">
              <button
                type="button"
                onClick={() => setRewardType('tier')}
                className={`py-2 text-xs font-medium cursor-pointer ${
                  rewardType === 'tier' ? 'bg-card text-ink shadow-xs' : 'text-muted'
                }`}
              >
                Nivel de socia
              </button>
              <button
                type="button"
                onClick={() => setRewardType('perk')}
                className={`py-2 text-xs font-medium cursor-pointer ${
                  rewardType === 'perk' ? 'bg-card text-ink shadow-xs' : 'text-muted'
                }`}
              >
                Recompensa canjeable
              </button>
            </div>

            <div>
              <label htmlFor="rew-title" className="block text-xs text-muted mb-1">
                Título del beneficio
              </label>
              <input
                id="rew-title"
                type="text"
                required
                value={rewardTitle}
                onChange={(e) => setRewardTitle(e.target.value)}
                placeholder="Ej. Nivel Embajadora FS o Bono $5.000"
                className="w-full px-3 py-2 text-xs bg-card text-ink placeholder:text-subtle border border-input"
              />
            </div>

            <div>
              <label htmlFor="rew-desc" className="block text-xs text-muted mb-1">
                Descripción
              </label>
              <textarea
                id="rew-desc"
                rows={3}
                required
                value={rewardDesc}
                onChange={(e) => setRewardDesc(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-card text-ink border border-input"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="rew-pts" className="block text-xs text-muted mb-1">
                  Puntos req.
                </label>
                <input
                  id="rew-pts"
                  type="number"
                  min={0}
                  value={rewardPoints}
                  onChange={(e) => setRewardPoints(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 text-xs font-mono bg-card text-ink border border-input"
                />
              </div>
              <div>
                <label htmlFor="rew-pct" className="block text-xs text-muted mb-1">
                  Dto. %
                </label>
                <input
                  id="rew-pct"
                  type="number"
                  min={0}
                  max={100}
                  value={rewardPct}
                  onChange={(e) => setRewardPct(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 text-xs font-mono bg-card text-ink border border-input"
                />
              </div>
              <div>
                <label htmlFor="rew-clp" className="block text-xs text-muted mb-1">
                  Bono CLP
                </label>
                <input
                  id="rew-clp"
                  type="number"
                  min={0}
                  value={rewardAmount}
                  onChange={(e) => setRewardAmount(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 text-xs font-mono bg-card text-ink border border-input"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="flex-1 py-2.5 bg-primary text-on-primary text-xs font-medium hover:bg-primary-hover cursor-pointer"
              >
                {editingRewardId ? 'Actualizar beneficio' : 'Agregar al Club FioStyle'}
              </button>
              {editingRewardId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingRewardId(null);
                    setRewardTitle('');
                    setRewardDesc('');
                  }}
                  className="px-3 py-2.5 text-xs text-muted cursor-pointer"
                >
                  Cancelar
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-7 bg-card border border-line divide-y divide-line-soft">
            {rewards.map((rew) => (
              <div key={rew.id} className="p-5 flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs text-muted">
                    {rew.type === 'tier' ? 'Nivel de socia' : 'Recompensa canjeable'} ·{' '}
                    <span className="font-mono">{rew.pointsRequired} pts</span>
                    {rew.discountPercent > 0 && ` · ${rew.discountPercent}% dto.`}
                    {rew.discountAmountClp > 0 && ` · ${formatClp(rew.discountAmountClp)}`}
                  </p>
                  <h4 className="text-sm font-semibold text-ink mt-1">{rew.title}</h4>
                  <p className="text-xs text-muted mt-1">{rew.description}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRewardId(rew.id);
                      setRewardType(rew.type);
                      setRewardTitle(rew.title);
                      setRewardDesc(rew.description);
                      setRewardPoints(rew.pointsRequired);
                      setRewardPct(rew.discountPercent);
                      setRewardAmount(rew.discountAmountClp);
                    }}
                    className="p-2 text-muted hover:text-ink cursor-pointer"
                    aria-label={`Editar ${rew.title}`}
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteReward(rew.id)}
                    className="p-2 text-subtle hover:text-error cursor-pointer"
                    aria-label={`Eliminar ${rew.title}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: Store Color Palettes */}
      {tab === 'apariencia' && (
        <ThemeSelectorSection
          activeTheme={activeTheme}
          savingTheme={savingTheme}
          onSelectTheme={handleThemeSelection}
          onPreviewStorefront={onPreviewStorefront}
        />
      )}

      {/* TAB 6: Editable Warranty, Returns & Store Settings */}
      {tab === 'politicas' && (
        <form
          onSubmit={handleSavePoliciesSubmit}
          className="bg-card border border-line p-6 sm:p-8 space-y-6"
        >
          <div>
            <h3 className="font-serif text-2xl font-medium text-ink">
              Políticas de garantía, devoluciones y canales de venta
            </h3>
            <p className="text-xs text-muted mt-1">
              Todos los cambios que guardes aquí se reflejan de inmediato en la tienda pública y en
              el checkout por WhatsApp.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="cfg-name" className="block text-xs text-muted mb-1">
                Nombre de la tienda
              </label>
              <input
                id="cfg-name"
                type="text"
                value={policyForm.storeName}
                onChange={(e) => setPolicyForm({ ...policyForm, storeName: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm bg-card text-ink border border-input"
              />
            </div>

            <div>
              <label htmlFor="cfg-wa" className="block text-xs text-muted mb-1">
                WhatsApp administrador (solo dígitos, ej. 569...)
              </label>
              <input
                id="cfg-wa"
                type="text"
                value={policyForm.whatsappNumber}
                onChange={(e) => setPolicyForm({ ...policyForm, whatsappNumber: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-card text-ink border border-input"
              />
            </div>

            <div>
              <label htmlFor="cfg-ig" className="block text-xs text-muted mb-1">
                Cuenta de Instagram
              </label>
              <input
                id="cfg-ig"
                type="text"
                value={policyForm.instagramHandle}
                onChange={(e) => setPolicyForm({ ...policyForm, instagramHandle: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm bg-card text-ink border border-input"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cfg-bank" className="block text-xs text-muted mb-1">
              Instrucciones para pago con transferencia bancaria
            </label>
            <textarea
              id="cfg-bank"
              rows={2}
              value={policyForm.bankTransferInstructions}
              onChange={(e) =>
                setPolicyForm({ ...policyForm, bankTransferInstructions: e.target.value })
              }
              className="w-full px-3.5 py-2.5 text-sm bg-card text-ink border border-input"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div>
              <label htmlFor="cfg-warranty" className="block text-xs font-medium text-ink mb-1.5">
                Política de garantías
              </label>
              <textarea
                id="cfg-warranty"
                rows={6}
                value={policyForm.warrantyPolicy}
                onChange={(e) => setPolicyForm({ ...policyForm, warrantyPolicy: e.target.value })}
                className="w-full px-3.5 py-2.5 text-xs leading-relaxed bg-card text-ink border border-input"
              />
            </div>

            <div>
              <label htmlFor="cfg-returns" className="block text-xs font-medium text-ink mb-1.5">
                Política de devoluciones y cambios
              </label>
              <textarea
                id="cfg-returns"
                rows={6}
                value={policyForm.returnsPolicy}
                onChange={(e) => setPolicyForm({ ...policyForm, returnsPolicy: e.target.value })}
                className="w-full px-3.5 py-2.5 text-xs leading-relaxed bg-card text-ink border border-input"
              />
            </div>

            <div>
              <label htmlFor="cfg-metro" className="block text-xs font-medium text-ink mb-1.5">
                Condiciones de entrega en Metro de Santiago
              </label>
              <textarea
                id="cfg-metro"
                rows={6}
                value={policyForm.metroDeliveryPolicy}
                onChange={(e) =>
                  setPolicyForm({ ...policyForm, metroDeliveryPolicy: e.target.value })
                }
                className="w-full px-3.5 py-2.5 text-xs leading-relaxed bg-card text-ink border border-input"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={savingPolicies}
              className="px-6 py-3 bg-primary text-on-primary text-sm font-medium hover:bg-primary-hover disabled:opacity-60 cursor-pointer"
            >
              {savingPolicies ? 'Guardando cambios...' : 'Guardar políticas y configuración'}
            </button>
          </div>
        </form>
      )}
    </main>
  );
}
