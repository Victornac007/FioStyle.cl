import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Clock,
  Database,
  Edit3,
  Instagram,
  MessageCircle,
  Minus,
  PhoneCall,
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
  ShoppingBagRecord,
  ShoppingBagStatus,
  StoreConfig,
  StoreThemeId,
  WhatsAppRoutingMode,
} from '../../types/store';
import { compressImageFileToDataUrl } from '../../utils/imageCapture';
import {
  buildAbandonedBagReminderMessage,
  calculateFinancialSummary,
  formatClp,
  formatWhatsAppDisplayNumber,
  generateSafeId,
  getEffectiveProductStock,
  getPreferredRawWhatsAppUrl,
  getProductSizeVariants,
  getRecordTimeMs,
  isMobileDevice,
  normalizeScheduleTime,
  resolveActiveWhatsAppRoute,
  resolveEffectiveWhatsAppNumber,
  resolveMetroDeliveryFeeClp,
  SECONDARY_WHATSAPP_NUMBER,
  STANDARD_GARMENT_SIZES,
  updateVariantStockInList,
  upsertStandardSizeVariant,
} from '../../utils/storeLogic';
import { ClpAmountInput } from '../ClpAmountInput';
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
  shoppingBags: ShoppingBagRecord[];
  shoppingBagsPermissionDenied?: boolean;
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
  onUpdateProductVariants: (product: Product, nextVariants: ProductVariant[]) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
  onUpdateOrderStatus: (order: Order, status: OrderStatus) => Promise<void>;
  onUpdateBagStatus: (bagId: string, status: ShoppingBagStatus) => Promise<void>;
  onDeleteBag: (bagId: string) => Promise<void>;
  onAddFinance: (entry: {
    type: 'ingreso' | 'gasto';
    category: string;
    description: string;
    amountClp: number;
    dateIso: string;
  }) => Promise<void>;
  onDeleteFinance: (entryId: string) => Promise<void>;
  onSaveStoreConfig: (config: StoreConfig) => Promise<{ rulesSyncPending?: boolean } | void>;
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
  shoppingBags,
  shoppingBagsPermissionDenied = false,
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
  onUpdateProductVariants,
  onDeleteProduct,
  onUpdateOrderStatus,
  onUpdateBagStatus,
  onDeleteBag,
  onAddFinance,
  onDeleteFinance,
  onSaveStoreConfig,
  onSaveReward,
  onDeleteReward,
  onSaveInstagramPost,
  onDeleteInstagramPost,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('inventario');
  const [ordersPanelTab, setOrdersPanelTab] = useState<'pedidos' | 'bolsas'>('pedidos');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'todos' | 'pendientes' | 'pagados'>(
    'todos',
  );
  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [expandedSizeProductId, setExpandedSizeProductId] = useState<string | null>(null);
  const [customSizeDrafts, setCustomSizeDrafts] = useState<Record<string, string>>({});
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
  const [switchingRouting, setSwitchingRouting] = useState(false);
  const [clockTick, setClockTick] = useState(() => Date.now());

  useEffect(() => {
    setPolicyForm(storeConfig);
  }, [storeConfig]);

  useEffect(() => {
    const id = window.setInterval(() => setClockTick(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const liveRoute = useMemo(
    () => resolveActiveWhatsAppRoute(storeConfig, new Date(clockTick)),
    [storeConfig, clockTick],
  );
  const primaryDisplay = formatWhatsAppDisplayNumber(storeConfig.whatsappNumber);
  const secondaryDisplay = formatWhatsAppDisplayNumber(
    storeConfig.whatsappSecondaryNumber || SECONDARY_WHATSAPP_NUMBER,
  );
  const primaryLabel = (storeConfig.whatsappPrimaryLabel || '').trim() || 'Contacto 1';
  const secondaryLabel = (storeConfig.whatsappSecondaryLabel || '').trim() || 'Contacto 2';
  const scheduleStart = normalizeScheduleTime(storeConfig.whatsappScheduleSecondaryStart, '14:00');
  const scheduleEnd = normalizeScheduleTime(storeConfig.whatsappScheduleSecondaryEnd, '21:00');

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

  const openBags = useMemo(
    () =>
      shoppingBags
        .filter((bag) => bag.status === 'abierta' || bag.status === 'contactada')
        .sort((a, b) => getRecordTimeMs(b.updatedAt) - getRecordTimeMs(a.updatedAt)),
    [shoppingBags],
  );

  const filteredOrders = useMemo(() => {
    if (orderStatusFilter === 'pendientes') {
      return orders.filter((order) => order.status === 'pendiente');
    }
    if (orderStatusFilter === 'pagados') {
      return orders.filter(
        (order) => order.status === 'confirmado' || order.status === 'entregado',
      );
    }
    return orders;
  }, [orders, orderStatusFilter]);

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

  const handleQuickRoutingSwitch = async (nextMode: WhatsAppRoutingMode) => {
    setSwitchingRouting(true);
    try {
      const updatedCfg: StoreConfig = {
        ...storeConfig,
        whatsappRoutingMode: nextMode,
        themeId: resolveStoreTheme(storeConfig.themeId || activeTheme),
      };
      setPolicyForm(updatedCfg);
      const res = await onSaveStoreConfig(updatedCfg);
      const resolved = resolveActiveWhatsAppRoute(updatedCfg);
      if (res?.rulesSyncPending) {
        notify(
          `Pedidos dirigidos ahora a ${resolved.label} (${resolved.displayNumber}). Publica las reglas en Firebase para guardar turnos por horario en la nube.`,
        );
      } else if (nextMode === 'schedule') {
        notify(
          `Horario automático activado (${scheduleStart}–${scheduleEnd} hrs → ${secondaryLabel}). En turno ahora: ${resolved.label} (${resolved.displayNumber}).`,
        );
      } else {
        notify(`Switch actualizado: pedidos dirigidos a ${resolved.label} (${resolved.displayNumber}).`);
      }
    } finally {
      setSwitchingRouting(false);
    }
  };

  const handleSavePoliciesSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPolicies(true);
    try {
      const normalizedCfg: StoreConfig = {
        ...policyForm,
        whatsappNumber: resolveEffectiveWhatsAppNumber(policyForm.whatsappNumber),
        whatsappSecondaryNumber: resolveEffectiveWhatsAppNumber(
          policyForm.whatsappSecondaryNumber || SECONDARY_WHATSAPP_NUMBER,
        ),
        whatsappPrimaryLabel: (policyForm.whatsappPrimaryLabel || '').trim() || 'Contacto 1',
        whatsappSecondaryLabel: (policyForm.whatsappSecondaryLabel || '').trim() || 'Contacto 2',
        whatsappRoutingMode: policyForm.whatsappRoutingMode || 'manual_primary',
        whatsappScheduleSecondaryStart: normalizeScheduleTime(
          policyForm.whatsappScheduleSecondaryStart,
          '14:00',
        ),
        whatsappScheduleSecondaryEnd: normalizeScheduleTime(
          policyForm.whatsappScheduleSecondaryEnd,
          '21:00',
        ),
        metroDeliveryFeeClp: resolveMetroDeliveryFeeClp(policyForm),
        themeId: resolveStoreTheme(policyForm.themeId || activeTheme),
      };
      const res = await onSaveStoreConfig(normalizedCfg);
      if (res?.rulesSyncPending) {
        notify(
          'Configuración aplicada localmente. Recuerda publicar firestore.rules en Firebase Console para sincronizar ambos números y horarios.',
        );
      } else {
        notify('Canales de WhatsApp, horarios y políticas actualizados en vivo.');
      }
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

      {/* Live Couple WhatsApp Switch & Shift Status Bar */}
      <section
        aria-label="Selector rápido de WhatsApp para pedidos"
        className="bg-card border border-line p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
              <MessageCircle className="w-4 h-4 text-accent-ink" />
              <span>Atención de pedidos por WhatsApp:</span>
            </span>
            <span className="font-mono font-semibold text-accent-ink">
              {liveRoute.label} ({liveRoute.displayNumber})
            </span>
            <span className="px-2 py-0.5 bg-canvas border border-line text-[11px] text-muted">
              {liveRoute.mode === 'schedule'
                ? `Automático por horario (${scheduleStart}–${scheduleEnd} hrs)`
                : 'Switch manual activo'}
            </span>
          </div>
          <p className="text-xs text-muted">
            Cambia en cualquier momento quién recibe los pedidos de las clientas o usa el turno automático.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={switchingRouting}
            onClick={() => void handleQuickRoutingSwitch('manual_primary')}
            aria-pressed={storeConfig.whatsappRoutingMode !== 'manual_secondary' && storeConfig.whatsappRoutingMode !== 'schedule'}
            className={`px-3.5 py-2 text-xs font-medium border transition-colors cursor-pointer disabled:opacity-60 ${
              storeConfig.whatsappRoutingMode !== 'manual_secondary' &&
              storeConfig.whatsappRoutingMode !== 'schedule'
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-canvas text-ink border-input hover:border-primary'
            }`}
          >
            {primaryLabel} ({primaryDisplay})
          </button>

          <button
            type="button"
            disabled={switchingRouting}
            onClick={() => void handleQuickRoutingSwitch('manual_secondary')}
            aria-pressed={storeConfig.whatsappRoutingMode === 'manual_secondary'}
            className={`px-3.5 py-2 text-xs font-medium border transition-colors cursor-pointer disabled:opacity-60 ${
              storeConfig.whatsappRoutingMode === 'manual_secondary'
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-canvas text-ink border-input hover:border-primary'
            }`}
          >
            {secondaryLabel} ({secondaryDisplay})
          </button>

          <button
            type="button"
            disabled={switchingRouting}
            onClick={() => void handleQuickRoutingSwitch('schedule')}
            aria-pressed={storeConfig.whatsappRoutingMode === 'schedule'}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border transition-colors cursor-pointer disabled:opacity-60 ${
              storeConfig.whatsappRoutingMode === 'schedule'
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-canvas text-ink border-input hover:border-primary'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Por horario ({scheduleStart}–{scheduleEnd})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPolicyForm({ ...storeConfig, themeId: activeTheme });
              setTab('politicas');
            }}
            className="px-3 py-2 text-xs font-medium text-accent-ink hover:underline cursor-pointer"
          >
            Configurar horarios
          </button>
        </div>
      </section>

      {/* Top KPI Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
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
        <button
          type="button"
          onClick={() => {
            setTab('finanzas');
            setOrdersPanelTab('bolsas');
          }}
          className="bg-card border border-line p-4 text-left hover:border-primary transition-colors cursor-pointer"
        >
          <p className="text-xs text-muted">Bolsas sin concretar</p>
          <p
            className={`font-mono text-xl font-medium mt-1 tabular-nums ${
              openBags.length > 0 ? 'text-accent-ink' : 'text-ink'
            }`}
          >
            {openBags.length}
          </p>
        </button>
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
                  <th className="py-3.5 px-4 font-medium">Tallas y stock por talla</th>
                  <th className="py-3.5 px-4 font-medium text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft text-sm">
                {products.map((product) => {
                  const cost = productCosts[product.id]?.unitCostClp ?? 0;
                  const effectiveStock = getEffectiveProductStock(product);
                  const sizeVariants = getProductSizeVariants(product);
                  const lowStock = effectiveStock <= product.minStock;
                  const isSizeEditorOpen = expandedSizeProductId === product.id;
                  const customDraft = customSizeDrafts[product.id] ?? '';

                  return (
                    <tr key={product.id} className="hover:bg-canvas/60 align-top">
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
                              {product.images.length} fotos · {sizeVariants.length} tallas ·{' '}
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
                        <div className="space-y-2 min-w-[260px]">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-mono text-ink">
                              Total: <strong>{effectiveStock}</strong> uds
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedSizeProductId((prev) =>
                                  prev === product.id ? null : product.id,
                                )
                              }
                              className="text-[11px] font-medium text-accent-ink hover:underline cursor-pointer"
                            >
                              {isSizeEditorOpen ? 'Cerrar tallas' : '+ Agregar / quitar tallas'}
                            </button>
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {sizeVariants.map((variant) => {
                              const outOfStock = variant.stock <= 0;
                              return (
                                <div
                                  key={variant.id}
                                  className={`inline-flex items-center gap-1 border px-2 py-1 text-xs transition-opacity ${
                                    outOfStock
                                      ? 'border-line bg-surface/60 text-muted opacity-65'
                                      : 'border-input bg-canvas text-ink'
                                  }`}
                                >
                                  <span
                                    className={`font-medium ${outOfStock ? 'line-through' : ''}`}
                                  >
                                    {variant.name}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = updateVariantStockInList(
                                        sizeVariants,
                                        variant.id,
                                        Math.max(0, variant.stock - 1),
                                      );
                                      void onUpdateProductVariants(product, next);
                                    }}
                                    aria-label={`Restar stock a ${variant.name} de ${product.title}`}
                                    className="px-1 text-muted hover:text-ink cursor-pointer"
                                  >
                                    <Minus className="w-3 h-3" />
                                  </button>
                                  <span className="font-mono tabular-nums font-semibold px-0.5">
                                    {variant.stock}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = updateVariantStockInList(
                                        sizeVariants,
                                        variant.id,
                                        variant.stock + 1,
                                      );
                                      void onUpdateProductVariants(product, next);
                                    }}
                                    aria-label={`Sumar stock a ${variant.name} de ${product.title}`}
                                    className="px-1 text-muted hover:text-ink cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const nextStock = outOfStock ? 3 : 0;
                                      const next = updateVariantStockInList(
                                        sizeVariants,
                                        variant.id,
                                        nextStock,
                                      );
                                      void onUpdateProductVariants(product, next);
                                      notify(
                                        nextStock === 0
                                          ? `Talla "${variant.name}" de ${product.title} marcada sin stock (aparecerá opaca y deshabilitada).`
                                          : `Talla "${variant.name}" de ${product.title} repuesta (+3 uds).`,
                                      );
                                    }}
                                    title={
                                      outOfStock
                                        ? 'Reponer 3 unidades de esta talla'
                                        : 'Marcar talla agotada (0 stock)'
                                    }
                                    className={`ml-0.5 px-1.5 py-0.5 text-[10px] font-medium border cursor-pointer ${
                                      outOfStock
                                        ? 'border-line-accent bg-accent-soft text-accent-ink'
                                        : 'border-line bg-surface text-muted hover:text-error'
                                    }`}
                                  >
                                    {outOfStock ? 'Reponer' : 'Agotar'}
                                  </button>
                                </div>
                              );
                            })}
                          </div>

                          {isSizeEditorOpen && (
                            <div className="p-2.5 bg-canvas border border-line space-y-2">
                              <p className="text-[11px] text-muted">
                                Activa o desactiva tallas rápidas para <strong>{product.title}</strong>:
                              </p>
                              <div className="flex flex-wrap gap-1">
                                {STANDARD_GARMENT_SIZES.map((sizeLabel) => {
                                  const existing = sizeVariants.find(
                                    (v) =>
                                      v.name.trim().toLowerCase() ===
                                      sizeLabel.trim().toLowerCase(),
                                  );
                                  return (
                                    <button
                                      key={sizeLabel}
                                      type="button"
                                      onClick={() => {
                                        if (existing) {
                                          if (sizeVariants.length <= 1) {
                                            notify('La prenda debe mantener al menos 1 talla.');
                                            return;
                                          }
                                          const filtered = sizeVariants.filter(
                                            (v) => v.id !== existing.id,
                                          );
                                          void onUpdateProductVariants(product, filtered);
                                        } else {
                                          const added = upsertStandardSizeVariant(
                                            sizeVariants,
                                            sizeLabel,
                                            product.sku,
                                            product.priceClp,
                                            2,
                                          );
                                          void onUpdateProductVariants(product, added);
                                        }
                                      }}
                                      className={`px-2 py-1 text-[11px] font-medium border cursor-pointer ${
                                        existing
                                          ? 'bg-primary text-on-primary border-primary'
                                          : 'bg-card text-ink border-input hover:border-primary'
                                      }`}
                                    >
                                      {existing ? `✓ ${sizeLabel}` : `+ ${sizeLabel}`}
                                    </button>
                                  );
                                })}
                              </div>
                              <div className="flex items-center gap-1.5 pt-1">
                                <input
                                  type="text"
                                  value={customDraft}
                                  onChange={(e) =>
                                    setCustomSizeDrafts((prev) => ({
                                      ...prev,
                                      [product.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Ej: Color / Talla M"
                                  className="px-2 py-1 text-xs border border-input bg-card text-ink flex-1 min-w-0"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const label = customDraft.trim();
                                    if (!label) return;
                                    const added = upsertStandardSizeVariant(
                                      sizeVariants,
                                      label,
                                      product.sku,
                                      product.priceClp,
                                      2,
                                    );
                                    void onUpdateProductVariants(product, added);
                                    setCustomSizeDrafts((prev) => ({
                                      ...prev,
                                      [product.id]: '',
                                    }));
                                  }}
                                  className="px-2.5 py-1 text-xs font-medium bg-primary text-on-primary cursor-pointer shrink-0"
                                >
                                  Añadir talla
                                </button>
                              </div>
                            </div>
                          )}

                          {lowStock && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-warning">
                              <AlertTriangle className="w-3 h-3" />
                              Stock total bajo (mín. {product.minStock})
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
            {/* Orders & Unconverted Shopping Bags */}
            <div className="lg:col-span-7 bg-card border border-line p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-soft pb-3">
                <div>
                  <h3 className="font-serif text-2xl font-medium text-ink">
                    {ordersPanelTab === 'pedidos'
                      ? `Pedidos recibidos (${orders.length})`
                      : `Bolsas sin concretar (${openBags.length})`}
                  </h3>
                  <p className="text-xs text-muted mt-0.5">
                    {ordersPanelTab === 'pedidos'
                      ? 'Incluye pedidos de clientas con cuenta y pedidos como invitada.'
                      : 'Clientas que armaron su bolsa y aún no confirman la compra.'}
                  </p>
                </div>

                <div
                  role="tablist"
                  aria-label="Tipo de registro de compra"
                  className="inline-flex p-1 bg-surface border border-line"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={ordersPanelTab === 'pedidos'}
                    onClick={() => setOrdersPanelTab('pedidos')}
                    className={`px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                      ordersPanelTab === 'pedidos'
                        ? 'bg-card text-ink shadow-xs'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    Pedidos ({orders.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={ordersPanelTab === 'bolsas'}
                    onClick={() => setOrdersPanelTab('bolsas')}
                    className={`px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                      ordersPanelTab === 'bolsas'
                        ? 'bg-card text-ink shadow-xs'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    Bolsas sin concretar ({openBags.length})
                  </button>
                </div>
              </div>

              {ordersPanelTab === 'pedidos' ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    {(
                      [
                        ['todos', `Todos (${orders.length})`],
                        [
                          'pendientes',
                          `Solicitados / Pendientes (${orders.filter((o) => o.status === 'pendiente').length})`,
                        ],
                        [
                          'pagados',
                          `Pagados / Entregados (${orders.filter((o) => o.status === 'confirmado' || o.status === 'entregado').length})`,
                        ],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setOrderStatusFilter(key)}
                        className={`px-2.5 py-1 text-[11px] font-medium border cursor-pointer transition-colors ${
                          orderStatusFilter === key
                            ? 'bg-primary text-on-primary border-primary'
                            : 'bg-canvas text-muted border-line hover:text-ink'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {filteredOrders.length === 0 ? (
                    <p className="text-xs text-muted py-6">
                      Todos los pedidos (con cuenta creada o como invitada) aparecerán aquí en
                      tiempo real para confirmar pago, descontar stock y acreditar puntos.
                    </p>
                  ) : (
                    <div className="divide-y divide-line-soft">
                      {filteredOrders.map((order) => {
                        const hasAccount = order.userId !== 'guest';
                        return (
                          <div key={order.id} className="py-4 space-y-2">
                            <div className="flex items-start justify-between gap-3">
                              <div className="space-y-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="font-mono text-sm font-semibold text-ink">
                                    #{order.orderNumber} · {order.customerName}
                                  </p>
                                  <span
                                    className={`px-2 py-0.5 text-[11px] font-medium border ${
                                      hasAccount
                                        ? 'bg-accent-soft text-accent-ink border-line-accent'
                                        : 'bg-surface text-muted border-line'
                                    }`}
                                  >
                                    {hasAccount ? 'Con cuenta' : 'Invitada'}
                                  </span>
                                </div>

                                <p className="text-xs text-muted">
                                  {order.customerPhone}
                                  {order.customerEmail ? ` · ${order.customerEmail}` : ''}
                                </p>

                                <p className="text-xs text-ink-secondary">
                                  {order.paymentMethod === 'efectivo'
                                    ? 'Efectivo'
                                    : 'Transferencia bancaria'}
                                  {order.deliveryType === 'usach'
                                    ? ' · U. de Santiago (Sin recargo $0)'
                                    : order.deliveryType === 'metro'
                                      ? ` · Metro a convenir (+${formatClp(order.deliveryFeeClp ?? 0)})${order.metroStation ? ` (${order.metroStation})` : ''}`
                                      : order.metroStation
                                        ? ` · ${order.metroStation}`
                                        : ''}
                                  {order.deliveryDate
                                    ? ` · ${order.deliveryDate}${order.deliveryTime ? ` ${order.deliveryTime}` : ''}`
                                    : ''}
                                </p>

                                <p className="text-xs text-muted">
                                  {order.items
                                    .map(
                                      (item) =>
                                        `${item.quantity}x ${item.title}${item.variantName ? ` (${item.variantName})` : ''}`,
                                    )
                                    .join(', ')}
                                </p>

                                {order.discountClp > 0 && (
                                  <p className="text-xs text-success font-mono">
                                    Descuento aplicado: -{formatClp(order.discountClp)}
                                  </p>
                                )}

                                {order.paymentMethod === 'efectivo' && (
                                  <p className="text-xs text-accent-ink font-mono">
                                    {order.exactPayment
                                      ? 'Pago exacto'
                                      : `Paga con ${formatClp(order.cashBillAmountClp)} · Vuelto ${formatClp(order.changeDueClp)}`}
                                  </p>
                                )}
                              </div>

                              <div className="text-right space-y-1.5 shrink-0">
                                <p className="font-mono text-sm font-medium tabular-nums text-ink">
                                  {formatClp(order.totalClp)}
                                </p>
                                <select
                                  aria-label={`Cambiar estado del pedido ${order.orderNumber}`}
                                  value={order.status}
                                  onChange={(e) => {
                                    void onUpdateOrderStatus(order, e.target.value as OrderStatus);
                                    notify(
                                      `Pedido #${order.orderNumber} actualizado a ${e.target.value}.`,
                                    );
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
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : shoppingBagsPermissionDenied ? (
                <div className="p-4 bg-surface border border-line text-xs text-ink-secondary space-y-1.5">
                  <p className="font-semibold text-ink">
                    Falta publicar las reglas actualizadas de Firestore en tu proyecto
                  </p>
                  <p>
                    Para consultar las bolsas sin concretar y recibir pedidos de clientas sin cuenta,
                    actualiza las reglas de seguridad de Firestore en la consola de Firebase de este
                    proyecto con el archivo <span className="font-mono">firestore.rules</span> del
                    repositorio.
                  </p>
                </div>
              ) : openBags.length === 0 ? (
                <p className="text-xs text-muted py-6">
                  No hay bolsas pendientes por concretar en este momento. Cuando una clienta agregue
                  prendas y no finalice el pedido, aparecerá aquí para hacer seguimiento por
                  WhatsApp.
                </p>
              ) : (
                <div className="divide-y divide-line-soft">
                  {openBags.map((bag) => {
                    const mobile = isMobileDevice();
                    const waUrl = bag.customerPhone.trim()
                      ? getPreferredRawWhatsAppUrl(
                          bag.customerPhone,
                          buildAbandonedBagReminderMessage(bag, storeConfig.storeName),
                          mobile,
                        )
                      : '';
                    return (
                      <div key={bag.id} className="py-4 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-semibold text-ink">
                                {bag.customerName.trim() || 'Visitante sin identificar'}
                              </p>
                              <span
                                className={`px-2 py-0.5 text-[11px] font-medium border ${
                                  bag.hasAccount
                                    ? 'bg-accent-soft text-accent-ink border-line-accent'
                                    : 'bg-surface text-muted border-line'
                                }`}
                              >
                                {bag.hasAccount ? 'Con cuenta' : 'Sin cuenta'}
                              </span>
                              <span
                                className={`px-2 py-0.5 text-[11px] font-medium border ${
                                  bag.status === 'contactada'
                                    ? 'bg-surface text-success border-line'
                                    : 'bg-canvas text-warning border-line'
                                }`}
                              >
                                {bag.status === 'contactada' ? 'Contactada' : 'Abierta'}
                              </span>
                            </div>

                            {bag.customerPhone.trim() || bag.customerEmail.trim() ? (
                              <p className="text-xs text-muted">
                                {[bag.customerPhone, bag.customerEmail].filter(Boolean).join(' · ')}
                                {bag.metroStation ? ` · ${bag.metroStation}` : ''}
                              </p>
                            ) : (
                              <p className="text-xs text-subtle">
                                Aún no completa nombre ni teléfono en el checkout
                              </p>
                            )}

                            <p className="text-xs text-ink-secondary">
                              {bag.items
                                .map(
                                  (item) =>
                                    `${item.quantity}x ${item.title}${item.variantName ? ` (${item.variantName})` : ''}`,
                                )
                                .join(', ')}
                            </p>
                          </div>

                          <div className="text-right shrink-0">
                            <p className="font-mono text-sm font-medium tabular-nums text-ink">
                              {formatClp(bag.totalClp)}
                            </p>
                            <p className="text-[11px] text-muted">{bag.itemCount} prendas</p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {waUrl && (
                            <a
                              href={waUrl}
                              target={mobile ? undefined : '_blank'}
                              rel={mobile ? undefined : 'noopener noreferrer'}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary text-on-primary text-xs font-medium hover:bg-primary-hover transition-colors"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>Enviar WhatsApp</span>
                            </a>
                          )}

                          {bag.status !== 'contactada' && (
                            <button
                              type="button"
                              onClick={() => {
                                void onUpdateBagStatus(bag.id, 'contactada');
                                notify('Bolsa marcada como contactada.');
                              }}
                              className="px-3 py-1.5 border border-line text-xs font-medium text-ink hover:border-primary transition-colors cursor-pointer"
                            >
                              Marcar contactada
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              void onDeleteBag(bag.id);
                              notify('Registro de bolsa eliminado.');
                            }}
                            className="px-3 py-1.5 border border-line text-xs text-error hover:bg-surface transition-colors cursor-pointer"
                          >
                            Eliminar
                          </button>
                        </div>
                      </div>
                    );
                  })}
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
                  <ClpAmountInput
                    min={1}
                    required
                    allowEmptyZero
                    value={finAmount}
                    onChange={setFinAmount}
                    placeholder="Monto en CLP (ej. 18.990)"
                    ariaLabel="Monto en pesos chilenos"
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
                <ClpAmountInput
                  id="rew-clp"
                  min={0}
                  value={rewardAmount}
                  onChange={setRewardAmount}
                  placeholder="Ej. 2.500"
                  className="w-full px-3 py-2 text-xs font-mono bg-card text-ink placeholder:text-subtle border border-input"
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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

          {/* Dual WhatsApp Numbers + Switch & Schedule Controls */}
          <div className="border border-line bg-canvas p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-semibold text-ink flex items-center gap-2">
                  <PhoneCall className="w-4 h-4 text-accent-ink" />
                  <span>Turnos y Switch de WhatsApp para pedidos</span>
                </h4>
                <p className="text-xs text-muted mt-0.5">
                  Configura los dos números de la pareja y decide si los pedidos llegan por Switch manual o por horario automático (hora de Chile).
                </p>
              </div>
              <span className="text-xs font-mono text-accent-ink font-semibold whitespace-nowrap">
                Destino actual:{' '}
                {resolveActiveWhatsAppRoute(policyForm).label} (
                {resolveActiveWhatsAppRoute(policyForm).displayNumber})
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-card border border-line p-4 space-y-3">
                <p className="text-xs font-semibold text-ink">Contacto 1 (Principal)</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="cfg-wa-label1" className="block text-[11px] text-muted mb-1">
                      Nombre / Etiqueta
                    </label>
                    <input
                      id="cfg-wa-label1"
                      type="text"
                      value={policyForm.whatsappPrimaryLabel ?? 'Contacto 1'}
                      onChange={(e) =>
                        setPolicyForm({ ...policyForm, whatsappPrimaryLabel: e.target.value })
                      }
                      placeholder="Ej. Fiorela"
                      className="w-full px-3 py-2 text-xs bg-card text-ink border border-input"
                    />
                  </div>
                  <div>
                    <label htmlFor="cfg-wa" className="block text-[11px] text-muted mb-1">
                      Número WhatsApp
                    </label>
                    <input
                      id="cfg-wa"
                      type="text"
                      value={policyForm.whatsappNumber}
                      onChange={(e) =>
                        setPolicyForm({ ...policyForm, whatsappNumber: e.target.value })
                      }
                      placeholder="56950392469"
                      className="w-full px-3 py-2 text-xs font-mono bg-card text-ink border border-input"
                    />
                  </div>
                </div>
              </div>

              <div className="bg-card border border-line p-4 space-y-3">
                <p className="text-xs font-semibold text-ink">Contacto 2 (Segundo número)</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="cfg-wa-label2" className="block text-[11px] text-muted mb-1">
                      Nombre / Etiqueta
                    </label>
                    <input
                      id="cfg-wa-label2"
                      type="text"
                      value={policyForm.whatsappSecondaryLabel ?? 'Contacto 2'}
                      onChange={(e) =>
                        setPolicyForm({ ...policyForm, whatsappSecondaryLabel: e.target.value })
                      }
                      placeholder="Ej. Pareja"
                      className="w-full px-3 py-2 text-xs bg-card text-ink border border-input"
                    />
                  </div>
                  <div>
                    <label htmlFor="cfg-wa2" className="block text-[11px] text-muted mb-1">
                      Número WhatsApp
                    </label>
                    <input
                      id="cfg-wa2"
                      type="text"
                      value={policyForm.whatsappSecondaryNumber ?? SECONDARY_WHATSAPP_NUMBER}
                      onChange={(e) =>
                        setPolicyForm({
                          ...policyForm,
                          whatsappSecondaryNumber: e.target.value,
                        })
                      }
                      placeholder="921932384"
                      className="w-full px-3 py-2 text-xs font-mono bg-card text-ink border border-input"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Routing Mode Selector */}
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-ink">Modo de derivación de pedidos</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(
                  [
                    {
                      mode: 'manual_primary' as const,
                      title: `Switch: ${policyForm.whatsappPrimaryLabel || 'Contacto 1'}`,
                      desc: `Todos los pedidos van a ${formatWhatsAppDisplayNumber(policyForm.whatsappNumber)}`,
                    },
                    {
                      mode: 'manual_secondary' as const,
                      title: `Switch: ${policyForm.whatsappSecondaryLabel || 'Contacto 2'}`,
                      desc: `Todos los pedidos van a ${formatWhatsAppDisplayNumber(policyForm.whatsappSecondaryNumber || SECONDARY_WHATSAPP_NUMBER)}`,
                    },
                    {
                      mode: 'schedule' as const,
                      title: 'Automático por horario',
                      desc: 'Cambia solo según el tramo horario configurado',
                    },
                  ]
                ).map((opt) => {
                  const selected = (policyForm.whatsappRoutingMode || 'manual_primary') === opt.mode;
                  return (
                    <button
                      key={opt.mode}
                      type="button"
                      onClick={() =>
                        setPolicyForm({ ...policyForm, whatsappRoutingMode: opt.mode })
                      }
                      className={`p-3.5 text-left border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-primary text-on-primary border-primary'
                          : 'bg-card text-ink border-input hover:border-primary'
                      }`}
                    >
                      <p className="text-xs font-semibold">{opt.title}</p>
                      <p
                        className={`text-[11px] mt-1 ${
                          selected ? 'text-on-primary/85' : 'text-muted'
                        }`}
                      >
                        {opt.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Schedule Hours Editor */}
            <div className="bg-card border border-line p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-ink">
                  Horario asignado a {policyForm.whatsappSecondaryLabel || 'Contacto 2'} (Hora Santiago, Chile)
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { label: 'Mañana 09:00–14:00', start: '09:00', end: '14:00' },
                    { label: 'Tarde 14:00–21:00', start: '14:00', end: '21:00' },
                    { label: 'Noche 21:00–09:00', start: '21:00', end: '09:00' },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        setPolicyForm({
                          ...policyForm,
                          whatsappRoutingMode: 'schedule',
                          whatsappScheduleSecondaryStart: preset.start,
                          whatsappScheduleSecondaryEnd: preset.end,
                        })
                      }
                      className="px-2.5 py-1 text-[11px] border border-line bg-canvas text-ink hover:border-primary cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="cfg-wa-start" className="block text-[11px] text-muted mb-1">
                    Desde (inicio turno {policyForm.whatsappSecondaryLabel || 'Contacto 2'})
                  </label>
                  <input
                    id="cfg-wa-start"
                    type="time"
                    value={policyForm.whatsappScheduleSecondaryStart || '14:00'}
                    onChange={(e) =>
                      setPolicyForm({
                        ...policyForm,
                        whatsappScheduleSecondaryStart: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 text-xs font-mono bg-card text-ink border border-input"
                  />
                </div>
                <div>
                  <label htmlFor="cfg-wa-end" className="block text-[11px] text-muted mb-1">
                    Hasta (vuelve a {policyForm.whatsappPrimaryLabel || 'Contacto 1'})
                  </label>
                  <input
                    id="cfg-wa-end"
                    type="time"
                    value={policyForm.whatsappScheduleSecondaryEnd || '21:00'}
                    onChange={(e) =>
                      setPolicyForm({
                        ...policyForm,
                        whatsappScheduleSecondaryEnd: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 text-xs font-mono bg-card text-ink border border-input"
                  />
                </div>
              </div>

              <p className="text-[11px] text-muted">
                En modo horario, entre{' '}
                <strong className="text-ink">
                  {normalizeScheduleTime(policyForm.whatsappScheduleSecondaryStart, '14:00')}
                </strong>{' '}
                y{' '}
                <strong className="text-ink">
                  {normalizeScheduleTime(policyForm.whatsappScheduleSecondaryEnd, '21:00')}
                </strong>{' '}
                hrs los pedidos se abrirán en el WhatsApp de{' '}
                <strong className="text-ink">
                  {policyForm.whatsappSecondaryLabel || 'Contacto 2'} (
                  {formatWhatsAppDisplayNumber(
                    policyForm.whatsappSecondaryNumber || SECONDARY_WHATSAPP_NUMBER,
                  )}
                  )
                </strong>
                . Fuera de ese horario, llegarán automáticamente a{' '}
                <strong className="text-ink">
                  {policyForm.whatsappPrimaryLabel || 'Contacto 1'} (
                  {formatWhatsAppDisplayNumber(policyForm.whatsappNumber)})
                </strong>
                .
              </p>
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
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label htmlFor="cfg-metro" className="block text-xs font-medium text-ink">
                  Entregas: U. de Santiago (sin recargo) y Metro a convenir
                </label>
              </div>
              <div className="mb-2.5 p-3 bg-canvas border border-line space-y-1.5">
                <label htmlFor="cfg-metro-fee" className="block text-[11px] text-muted">
                  Recargo entrega en Metro a convenir (CLP)
                </label>
                <ClpAmountInput
                  id="cfg-metro-fee"
                  min={0}
                  value={resolveMetroDeliveryFeeClp(policyForm)}
                  onChange={(nextFee) =>
                    setPolicyForm({
                      ...policyForm,
                      metroDeliveryFeeClp: Math.min(100000, Math.max(0, nextFee)),
                    })
                  }
                  placeholder="Ej. 2.000"
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-card text-ink border border-input"
                />
                <p className="text-[11px] text-subtle">
                  En U. de Santiago (USACH) el recargo siempre es $0.
                </p>
              </div>
              <textarea
                id="cfg-metro"
                rows={4}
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
