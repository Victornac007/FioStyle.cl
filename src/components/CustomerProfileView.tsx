import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  Gift,
  LogOut,
  MessageCircle,
  PackageCheck,
  ShieldCheck,
  ShoppingBag,
  Ticket,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { SANTIAGO_METRO_LINES } from '../data/metroSantiago';
import type {
  Order,
  OrderStatus,
  RewardBenefit,
  RewardRedemption,
  StoreConfig,
  UserProfile,
} from '../types/store';
import {
  buildWhatsAppOrderMessage,
  calculatePointsEarned,
  evaluateRedeemablePerks,
  formatClp,
  getNextCustomerTierProgress,
  getPreferredWhatsAppUrl,
  getRecordTimeMs,
  isMobileDevice,
  partitionCustomerOrders,
  resolveActiveWhatsAppRoute,
} from '../utils/storeLogic';

type ProfileSectionTab = 'todo' | 'compras' | 'promociones' | 'datos';
type OrderFilterMode = 'todos' | 'compras' | 'pendientes' | 'cancelados';

interface CustomerProfileViewProps {
  firebaseUserEmail: string;
  firebaseDisplayName: string;
  userProfile: UserProfile | null;
  isAdmin: boolean;
  orders: Order[];
  rewards: RewardBenefit[];
  redemptions: RewardRedemption[];
  redemptionsPermissionDenied?: boolean;
  activeRedemptionId: string | null;
  storeConfig: StoreConfig;
  cartCount: number;
  onBackToStore: () => void;
  onOpenCart: () => void;
  onOpenAdminPanel: () => void;
  onSignOut: () => Promise<void>;
  onUpdateProfile: (data: {
    displayName: string;
    phone: string;
    preferredMetroStation: string;
  }) => Promise<void>;
  onRedeemReward: (reward: RewardBenefit) => Promise<RewardRedemption>;
  onApplyRedemptionToBag: (redemption: RewardRedemption) => void;
  onCancelOrder: (orderId: string) => Promise<void>;
}

function formatOrderDate(value: unknown): string {
  const ms = getRecordTimeMs(value);
  if (!ms) return 'Reciente';
  try {
    return new Intl.DateTimeFormat('es-CL', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(ms));
  } catch {
    return 'Reciente';
  }
}

function getOrderStatusDisplay(status: OrderStatus): {
  label: string;
  toneClass: string;
  kind: 'purchase' | 'pending' | 'cancelled';
} {
  switch (status) {
    case 'confirmado':
      return {
        label: 'Compra confirmada',
        toneClass: 'text-success border-line bg-surface',
        kind: 'purchase',
      };
    case 'entregado':
      return {
        label: 'Compra entregada',
        toneClass: 'text-success border-line bg-surface',
        kind: 'purchase',
      };
    case 'cancelado':
      return {
        label: 'Pedido cancelado',
        toneClass: 'text-error border-line bg-surface',
        kind: 'cancelled',
      };
    default:
      return {
        label: 'Pedido pendiente',
        toneClass: 'text-accent-ink border-line-accent bg-accent-soft',
        kind: 'pending',
      };
  }
}

export function CustomerProfileView({
  firebaseUserEmail,
  firebaseDisplayName,
  userProfile,
  isAdmin,
  orders,
  rewards,
  redemptions,
  redemptionsPermissionDenied = false,
  activeRedemptionId,
  storeConfig,
  cartCount,
  onBackToStore,
  onOpenCart,
  onOpenAdminPanel,
  onSignOut,
  onUpdateProfile,
  onRedeemReward,
  onApplyRedemptionToBag,
  onCancelOrder,
}: CustomerProfileViewProps) {
  const [sectionTab, setSectionTab] = useState<ProfileSectionTab>('todo');
  const [orderFilter, setOrderFilter] = useState<OrderFilterMode>('todos');
  const [redeemingId, setRedeemingId] = useState<string | null>(null);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [confirmCancelOrderId, setConfirmCancelOrderId] = useState<string | null>(null);
  const [profileNotice, setProfileNotice] = useState<{
    tone: 'ok' | 'error';
    text: string;
  } | null>(null);

  const [displayName, setDisplayName] = useState(
    userProfile?.displayName || firebaseDisplayName || '',
  );
  const [phone, setPhone] = useState(userProfile?.phone || '');
  const [metro, setMetro] = useState(
    userProfile?.preferredMetroStation || 'L1 · Los Leones',
  );
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    setDisplayName(userProfile?.displayName || firebaseDisplayName || '');
    setPhone(userProfile?.phone || '');
    setMetro(userProfile?.preferredMetroStation || 'L1 · Los Leones');
  }, [userProfile, firebaseDisplayName]);

  const pointsBalance = userProfile?.points ?? 0;

  const tierProgress = useMemo(
    () => getNextCustomerTierProgress(pointsBalance, rewards),
    [pointsBalance, rewards],
  );

  const activeTiers = useMemo(
    () =>
      rewards
        .filter((r) => r.type === 'tier' && r.active)
        .sort((a, b) => a.pointsRequired - b.pointsRequired),
    [rewards],
  );

  const evaluatedPerks = useMemo(
    () => evaluateRedeemablePerks(pointsBalance, rewards),
    [pointsBalance, rewards],
  );

  const orderSummary = useMemo(
    () => partitionCustomerOrders(orders, storeConfig.pointsPerThousandClp),
    [orders, storeConfig.pointsPerThousandClp],
  );

  const filteredOrders = useMemo(() => {
    switch (orderFilter) {
      case 'compras':
        return orderSummary.completedPurchases;
      case 'pendientes':
        return orderSummary.pendingOrders;
      case 'cancelados':
        return orderSummary.cancelledOrders;
      default:
        return orders;
    }
  }, [orderFilter, orders, orderSummary]);

  const availableRedemptions = useMemo(
    () => redemptions.filter((r) => r.status === 'disponible'),
    [redemptions],
  );

  const usedRedemptions = useMemo(
    () => redemptions.filter((r) => r.status === 'usada'),
    [redemptions],
  );

  const showNotice = (tone: 'ok' | 'error', text: string) => {
    setProfileNotice({ tone, text });
    window.setTimeout(() => {
      setProfileNotice((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (displayName.trim().length < 2) {
      showNotice('error', 'Ingresa un nombre completo de al menos 2 caracteres.');
      return;
    }
    setSavingProfile(true);
    try {
      await onUpdateProfile({
        displayName: displayName.trim(),
        phone: phone.trim(),
        preferredMetroStation: metro,
      });
      showNotice('ok', 'Tus datos de perfil se guardaron correctamente.');
    } catch {
      showNotice('error', 'No se pudieron guardar los cambios en tu perfil.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleRedeem = async (reward: RewardBenefit) => {
    setRedeemingId(reward.id);
    try {
      const created = await onRedeemReward(reward);
      showNotice(
        'ok',
        `Promoción "${created.rewardTitle}" canjeada con éxito. Código ${created.code} listo para usar en tu bolsa.`,
      );
    } catch (error) {
      const msg =
        error instanceof Error && error.message.includes('Missing or insufficient permissions')
          ? 'Falta publicar las reglas actualizadas de Firestore para activar los canjes en este proyecto.'
          : error instanceof Error && error.message
            ? error.message
            : 'No se pudo completar el canje de puntos.';
      showNotice('error', msg);
    } finally {
      setRedeemingId(null);
    }
  };

  const handleConfirmCancelOrder = async (orderId: string, orderNumber: string) => {
    setCancellingOrderId(orderId);
    try {
      await onCancelOrder(orderId);
      setConfirmCancelOrderId(null);
      showNotice('ok', `Pedido #${orderNumber} cancelado.`);
    } catch {
      showNotice('error', 'No se pudo cancelar el pedido en este momento.');
    } finally {
      setCancellingOrderId(null);
    }
  };

  const memberName = userProfile?.displayName || firebaseDisplayName || 'Socia Club FioStyle';

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header & Return Nav */}
      <div className="border-b border-line pb-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-2 text-xs font-medium text-muted hover:text-ink transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Volver al catálogo</span>
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAdminPanel}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-line-accent bg-accent-soft text-accent-ink text-xs font-medium hover:border-primary transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Panel de Administrador</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenCart}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-line bg-card text-ink text-xs font-medium hover:border-primary transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Mi bolsa ({cartCount})</span>
            </button>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-line bg-card text-muted hover:text-error text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Cerrar sesión</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs text-accent-ink font-medium mb-1">
              Perfil de cliente · Club FioStyle
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-medium text-ink">
              Hola, {memberName}
            </h1>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted mt-2">
              <span>{userProfile?.email || firebaseUserEmail}</span>
              <span aria-hidden="true">·</span>
              <span>{userProfile?.preferredMetroStation || 'Metro a coordinar'}</span>
              {tierProgress.currentTier && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-ink font-medium">
                    {tierProgress.currentTier.title}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {profileNotice && (
        <div
          role={profileNotice.tone === 'error' ? 'alert' : 'status'}
          className={`p-4 border text-xs font-medium ${
            profileNotice.tone === 'error'
              ? 'bg-error/10 border-error/30 text-error'
              : 'bg-accent-soft border-line-accent text-accent-ink'
          }`}
        >
          {profileNotice.text}
        </div>
      )}

      {/* 4-Column Loyalty & Purchases Summary Strip */}
      <section
        aria-label="Resumen de cuenta, puntos y compras"
        className="grid grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="bg-card border border-line p-5">
          <p className="text-xs text-muted">Puntos disponibles</p>
          <p
            data-testid="profile-points-balance"
            className="font-mono text-2xl sm:text-3xl font-medium text-ink mt-1.5 tabular-nums"
          >
            {pointsBalance} pts
          </p>
          <p className="text-xs text-accent-ink mt-1.5 font-mono tabular-nums">
            {orderSummary.pointsPendingConfirmation > 0
              ? `+${orderSummary.pointsPendingConfirmation} pts por confirmar`
              : `${storeConfig.pointsPerThousandClp} pt por cada $1.000 CLP`}
          </p>
        </div>

        <div className="bg-card border border-line p-5">
          <p className="text-xs text-muted">Beneficio de nivel activo</p>
          <p className="font-mono text-2xl sm:text-3xl font-medium text-ink mt-1.5 tabular-nums">
            {tierProgress.currentTier?.discountPercent ?? 0}% dto.
          </p>
          <p className="text-xs text-muted mt-1.5 truncate">
            {tierProgress.currentTier?.title || 'Club FioStyle'} automático en bolsa
          </p>
        </div>

        <div className="bg-card border border-line p-5">
          <p className="text-xs text-muted">Compras confirmadas</p>
          <p className="font-mono text-2xl sm:text-3xl font-medium text-ink mt-1.5 tabular-nums">
            {orderSummary.completedPurchases.length}
          </p>
          <p className="text-xs text-muted mt-1.5 font-mono tabular-nums">
            {formatClp(orderSummary.totalSpentClp)} acumulados
          </p>
        </div>

        <div className="bg-card border border-line p-5">
          <p className="text-xs text-muted">Pedidos en curso</p>
          <p className="font-mono text-2xl sm:text-3xl font-medium text-ink mt-1.5 tabular-nums">
            {orderSummary.pendingOrders.length}
          </p>
          <p className="text-xs text-muted mt-1.5">
            {availableRedemptions.length > 0
              ? `${availableRedemptions.length} cupón disponible`
              : 'Coordinación por WhatsApp'}
          </p>
        </div>
      </section>

      {/* Loyalty Tier Progress Bar */}
      <section
        aria-label="Progreso de nivel en Club FioStyle"
        className="bg-card border border-line p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-ink">
            <Award className="w-4 h-4 text-accent-ink shrink-0" />
            <h2 className="text-sm font-semibold">
              {tierProgress.nextTier
                ? `Progreso hacia ${tierProgress.nextTier.title} (${tierProgress.nextTier.discountPercent}% dto.)`
                : `Nivel máximo alcanzado · ${tierProgress.currentTier?.title || 'Embajadora FS'}`}
            </h2>
          </div>
          <span className="font-mono text-xs text-accent-ink font-medium tabular-nums">
            {tierProgress.nextTier
              ? `Te faltan ${tierProgress.pointsRemaining} pts`
              : 'Disfrutas el máximo descuento permanente'}
          </span>
        </div>

        <div className="h-2.5 w-full bg-surface overflow-hidden">
          <div
            style={{ width: `${tierProgress.progressPercent}%` }}
            className="h-full bg-primary transition-all duration-300"
          />
        </div>

        {activeTiers.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-line-soft">
            {activeTiers.map((tier) => {
              const reached = pointsBalance >= tier.pointsRequired;
              const isCurrent = tierProgress.currentTier?.id === tier.id;
              return (
                <div
                  key={tier.id}
                  className={`flex items-baseline justify-between gap-2 text-xs ${
                    isCurrent ? 'text-ink font-semibold' : reached ? 'text-ink-secondary' : 'text-muted'
                  }`}
                >
                  <span>
                    {tier.title} ({tier.discountPercent}% dto.)
                  </span>
                  <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
                    {tier.pointsRequired === 0 ? 'Inicio' : `${tier.pointsRequired} pts`}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Profile Section Tabs */}
      <div
        role="tablist"
        aria-label="Secciones del perfil de cliente"
        className="flex flex-wrap items-center gap-1 p-1 bg-surface w-fit"
      >
        {(
          [
            ['todo', 'Vista completa'],
            ['compras', `Compras y pedidos (${orders.length})`],
            ['promociones', `Promociones y canjes (${evaluatedPerks.length})`],
            ['datos', 'Mis datos'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={sectionTab === key}
            onClick={() => setSectionTab(key)}
            className={`px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              sectionTab === key ? 'bg-card text-ink shadow-xs' : 'text-muted hover:text-ink'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Main Profile Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* LEFT COLUMN: Compras y Pedidos */}
        {(sectionTab === 'todo' || sectionTab === 'compras') && (
          <section
            aria-label="Historial de compras y pedidos"
            className={`${
              sectionTab === 'compras' ? 'lg:col-span-12' : 'lg:col-span-7'
            } bg-card border border-line p-6 space-y-5`}
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-line-soft pb-4">
              <div>
                <h2 className="font-serif text-2xl font-medium text-ink">
                  Mis compras y pedidos
                </h2>
                <p className="text-xs text-muted mt-0.5">
                  Revisa tus pedidos pendientes, compras confirmadas y puntos obtenidos en cada entrega.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ['todos', `Todos (${orders.length})`],
                    ['compras', `Compras (${orderSummary.completedPurchases.length})`],
                    ['pendientes', `Pedidos (${orderSummary.pendingOrders.length})`],
                    ['cancelados', `Cancelados (${orderSummary.cancelledOrders.length})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setOrderFilter(key)}
                    className={`px-2.5 py-1.5 text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      orderFilter === key
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-canvas text-muted border-line hover:text-ink'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {filteredOrders.length === 0 ? (
              <div className="py-10 text-center space-y-3">
                <PackageCheck className="w-9 h-9 mx-auto text-subtle" strokeWidth={1.25} />
                <p className="font-serif text-lg text-ink">
                  {orderFilter === 'todos'
                    ? 'Aún no registras pedidos en tu cuenta'
                    : 'No hay registros en esta categoría'}
                </p>
                <p className="text-xs text-muted max-w-sm mx-auto">
                  Cuando hagas una compra con tu cuenta iniciada, aparecerá aquí con su detalle completo,
                  estado de entrega y puntos ganados.
                </p>
                <button
                  type="button"
                  onClick={onBackToStore}
                  className="px-5 py-2.5 bg-primary text-on-primary text-xs font-medium hover:bg-primary-hover transition-colors cursor-pointer"
                >
                  Explorar catálogo
                </button>
              </div>
            ) : (
              <div className="divide-y divide-line-soft">
                {filteredOrders.map((order) => {
                  const statusInfo = getOrderStatusDisplay(order.status);
                  const orderPoints = calculatePointsEarned(
                    order.totalClp,
                    storeConfig.pointsPerThousandClp,
                  );
                  const activeRoute = resolveActiveWhatsAppRoute(storeConfig);
                  const mobile = isMobileDevice();
                  const whatsappUrl = getPreferredWhatsAppUrl(
                    activeRoute.number,
                    buildWhatsAppOrderMessage(order, storeConfig),
                    mobile,
                  );
                  const isConfirmingCancel = confirmCancelOrderId === order.id;

                  return (
                    <article key={order.id} className="py-5 first:pt-1 last:pb-1 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className="font-mono text-sm font-semibold text-ink">
                              Pedido #{order.orderNumber}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium border ${statusInfo.toneClass}`}
                            >
                              {statusInfo.kind === 'purchase' && (
                                <CheckCircle2 className="w-3 h-3 shrink-0" />
                              )}
                              {statusInfo.kind === 'pending' && (
                                <Clock className="w-3 h-3 shrink-0" />
                              )}
                              {statusInfo.kind === 'cancelled' && (
                                <XCircle className="w-3 h-3 shrink-0" />
                              )}
                              <span>{statusInfo.label}</span>
                            </span>
                          </div>
                          <p className="text-xs text-muted">
                            {formatOrderDate(order.createdAt)} ·{' '}
                            {order.paymentMethod === 'efectivo'
                              ? 'Pago en efectivo'
                              : 'Transferencia bancaria'}
                            {order.deliveryType === 'usach'
                              ? ' · U. de Santiago (Sin recargo)'
                              : order.deliveryType === 'metro'
                                ? ` · Metro a convenir (+${formatClp(order.deliveryFeeClp ?? 0)})${order.metroStation ? ` (${order.metroStation})` : ''}`
                                : order.metroStation
                                  ? ` · ${order.metroStation}`
                                  : ''}
                            {order.deliveryDate ? ` · ${order.deliveryDate} ${order.deliveryTime}` : ''}
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="font-mono text-base font-semibold text-ink tabular-nums">
                            {formatClp(order.totalClp)}
                          </p>
                          {order.status !== 'cancelado' && orderPoints > 0 && (
                            <p className="font-mono text-[11px] text-accent-ink tabular-nums">
                              {statusInfo.kind === 'purchase'
                                ? `+${orderPoints} pts acreditados`
                                : `+${orderPoints} pts al confirmar`}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Itemized Garments */}
                      <ul className="bg-canvas border border-line-soft divide-y divide-line-soft px-3.5 py-1 text-xs">
                        {order.items.map((item, idx) => (
                          <li
                            key={`${order.id}-${item.productId}-${item.variantId || idx}`}
                            className="py-2 flex items-center justify-between gap-3"
                          >
                            <span className="text-ink-secondary">
                              <span className="font-mono font-medium text-ink">
                                {item.quantity}x
                              </span>{' '}
                              {item.title}
                              {item.variantName ? ` (${item.variantName})` : ''}
                            </span>
                            <span className="font-mono text-ink tabular-nums shrink-0">
                              {formatClp(item.priceClp * item.quantity)}
                            </span>
                          </li>
                        ))}
                      </ul>

                      {/* Breakdown & Cash/Delivery Notes */}
                      {(order.discountClp > 0 ||
                        order.paymentMethod === 'efectivo' ||
                        order.deliveryNotes) && (
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                          {order.discountClp > 0 && (
                            <span className="text-success font-mono tabular-nums">
                              Descuento aplicado: -{formatClp(order.discountClp)}
                            </span>
                          )}
                          {order.paymentMethod === 'efectivo' && (
                            <span className="font-mono tabular-nums">
                              {order.exactPayment
                                ? 'Efectivo: pago exacto'
                                : `Efectivo: paga con ${formatClp(order.cashBillAmountClp)} (vuelto ${formatClp(order.changeDueClp)})`}
                            </span>
                          )}
                          {order.deliveryNotes && <span>Nota: {order.deliveryNotes}</span>}
                        </div>
                      )}

                      {/* Order Actions */}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <a
                          href={whatsappUrl}
                          target={mobile ? undefined : '_blank'}
                          rel={mobile ? undefined : 'noopener noreferrer'}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-line bg-canvas text-xs font-medium text-ink hover:border-primary transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-accent-ink" />
                          <span>Ver o enviar por WhatsApp</span>
                        </a>

                        {order.status === 'pendiente' && !isConfirmingCancel && (
                          <button
                            type="button"
                            onClick={() => setConfirmCancelOrderId(order.id)}
                            className="px-3 py-1.5 border border-line text-xs text-muted hover:text-error hover:border-error transition-colors cursor-pointer"
                          >
                            Cancelar pedido
                          </button>
                        )}

                        {order.status === 'pendiente' && isConfirmingCancel && (
                          <div className="inline-flex items-center gap-2">
                            <span className="text-xs text-error font-medium">
                              ¿Confirmas cancelar?
                            </span>
                            <button
                              type="button"
                              disabled={cancellingOrderId === order.id}
                              onClick={() =>
                                void handleConfirmCancelOrder(order.id, order.orderNumber)
                              }
                              className="px-2.5 py-1 bg-error text-on-primary text-xs font-medium cursor-pointer disabled:opacity-60"
                            >
                              {cancellingOrderId === order.id ? 'Cancelando...' : 'Sí, cancelar'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmCancelOrderId(null)}
                              className="px-2.5 py-1 border border-line text-xs text-ink cursor-pointer"
                            >
                              Mantener
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* RIGHT COLUMN: Promociones para Canjear, Cupones Activos & Mis Datos */}
        {(sectionTab === 'todo' || sectionTab === 'promociones' || sectionTab === 'datos') && (
          <div
            className={`${
              sectionTab === 'promociones' || sectionTab === 'datos'
                ? 'lg:col-span-12'
                : 'lg:col-span-5'
            } space-y-6`}
          >
            {/* Redeemable Promotions Section */}
            {(sectionTab === 'todo' || sectionTab === 'promociones') && (
              <section
                aria-label="Promociones disponibles para canjear"
                className="bg-card border border-line p-6 space-y-5"
              >
                <div className="border-b border-line-soft pb-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-serif text-2xl font-medium text-ink">
                      Promociones para canjear
                    </h2>
                    <span className="font-mono text-xs font-semibold text-accent-ink tabular-nums">
                      {pointsBalance} pts
                    </span>
                  </div>
                  <p className="text-xs text-muted mt-1">
                    Canjea tus puntos por bonos y beneficios directos aplicables en tu bolsa de compras.
                  </p>
                </div>

                {redemptionsPermissionDenied && (
                  <div className="p-3.5 bg-surface border border-line text-xs text-ink-secondary">
                    Las reglas de canje de puntos aún deben publicarse en la consola de Firebase de
                    este proyecto para sincronizar tus cupones en la nube.
                  </div>
                )}

                {/* Active Redeemed Coupons Ready to Use */}
                {availableRedemptions.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-accent-ink">
                      <Ticket className="w-3.5 h-3.5" />
                      <span>Tus cupones listos para usar ({availableRedemptions.length})</span>
                    </div>
                    <div className="divide-y divide-line-soft border border-line-accent bg-accent-soft/60">
                      {availableRedemptions.map((voucher) => {
                        const isApplied = activeRedemptionId === voucher.id;
                        const benefitLabel =
                          voucher.discountAmountClp > 0
                            ? `${formatClp(voucher.discountAmountClp)} dto.`
                            : `${voucher.discountPercent}% dto.`;
                        return (
                          <div
                            key={voucher.id}
                            className="p-3.5 flex flex-wrap items-center justify-between gap-3"
                          >
                            <div>
                              <p className="text-xs font-semibold text-ink">
                                {voucher.rewardTitle}
                              </p>
                              <p className="font-mono text-[11px] text-accent-ink mt-0.5 tabular-nums">
                                Código {voucher.code} · {benefitLabel}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onApplyRedemptionToBag(voucher)}
                              className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                isApplied
                                  ? 'bg-primary text-on-primary'
                                  : 'bg-card border border-primary text-primary hover:bg-primary hover:text-on-primary'
                              }`}
                            >
                              {isApplied ? 'Aplicado en bolsa' : 'Usar en mi bolsa'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Catalog of Redeemable Perks */}
                {evaluatedPerks.length === 0 ? (
                  <p className="text-xs text-muted">
                    Pronto publicaremos nuevas promociones canjeables con tus puntos.
                  </p>
                ) : (
                  <div className="divide-y divide-line-soft">
                    {evaluatedPerks.map(({ reward, canRedeem, pointsMissing, progressPercent }) => {
                      const benefitText =
                        reward.discountAmountClp > 0
                          ? `-${formatClp(reward.discountAmountClp)}`
                          : reward.discountPercent > 0
                            ? `${reward.discountPercent}% dto.`
                            : 'Beneficio especial';
                      const isWorking = redeemingId === reward.id;
                      const canSubmitRedeem = Boolean(userProfile) && canRedeem;

                      return (
                        <div key={reward.id} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center gap-1.5">
                                <Gift className="w-3.5 h-3.5 text-accent-ink shrink-0" />
                                <p className="text-sm font-medium text-ink">{reward.title}</p>
                              </div>
                              <p className="text-xs text-muted leading-relaxed">
                                {reward.description}
                              </p>
                            </div>

                            <div className="text-right shrink-0">
                              <span className="font-mono text-xs font-semibold text-accent-ink tabular-nums block">
                                {reward.pointsRequired} pts
                              </span>
                              <span className="font-mono text-[11px] text-muted tabular-nums">
                                {benefitText}
                              </span>
                            </div>
                          </div>

                          {canSubmitRedeem ? (
                            <button
                              type="button"
                              disabled={isWorking}
                              data-testid={`redeem-reward-${reward.id}`}
                              onClick={() => void handleRedeem(reward)}
                              className="w-full py-2 px-3 bg-primary text-on-primary text-xs font-medium hover:bg-primary-hover disabled:opacity-60 transition-colors cursor-pointer"
                            >
                              {isWorking
                                ? 'Canjeando puntos...'
                                : `Canjear promoción por ${reward.pointsRequired} pts`}
                            </button>
                          ) : (
                            <div className="space-y-1.5">
                              <div className="h-1.5 w-full bg-surface overflow-hidden">
                                <div
                                  style={{ width: `${progressPercent}%` }}
                                  className="h-full bg-accent transition-all duration-300"
                                />
                              </div>
                              <p className="text-[11px] text-muted font-mono tabular-nums">
                                {!userProfile
                                  ? 'Completa tu registro de cliente para canjear'
                                  : `Te faltan ${pointsMissing} pts para canjear`}
                              </p>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Used Redemptions History */}
                {usedRedemptions.length > 0 && (
                  <div className="border-t border-line-soft pt-4 space-y-2">
                    <p className="text-xs font-semibold text-muted">
                      Historial de canjes usados ({usedRedemptions.length})
                    </p>
                    <ul className="divide-y divide-line-soft text-xs text-muted">
                      {usedRedemptions.map((item) => (
                        <li key={item.id} className="py-2 flex items-center justify-between gap-3">
                          <span>
                            {item.rewardTitle} ({item.code})
                          </span>
                          <span className="font-mono tabular-nums">
                            Usado en #{item.usedOrderNumber}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            )}

            {/* User Profile Data Editor */}
            {(sectionTab === 'todo' || sectionTab === 'datos') && (
              <section
                aria-label="Datos de usuario"
                className="bg-card border border-line p-6 space-y-4"
              >
                <div className="flex items-center gap-2 border-b border-line-soft pb-3">
                  <UserCheck className="w-4 h-4 text-accent-ink" />
                  <h2 className="font-serif text-xl font-medium text-ink">
                    Datos de mi usuario
                  </h2>
                </div>

                <form onSubmit={handleSaveProfile} className="space-y-3.5">
                  <div>
                    <label htmlFor="profile-email" className="block text-xs text-muted mb-1">
                      Correo vinculado (Google)
                    </label>
                    <input
                      id="profile-email"
                      type="email"
                      disabled
                      value={userProfile?.email || firebaseUserEmail}
                      className="w-full px-3.5 py-2 text-xs bg-surface text-muted border border-line"
                    />
                  </div>

                  <div>
                    <label htmlFor="profile-name" className="block text-xs text-muted mb-1">
                      Nombre completo
                    </label>
                    <input
                      id="profile-name"
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Tu nombre y apellido"
                      className="w-full px-3.5 py-2 text-xs bg-card text-ink placeholder:text-subtle border border-input focus:outline-none focus:border-primary"
                    />
                  </div>

                  <div>
                    <label htmlFor="profile-phone" className="block text-xs text-muted mb-1">
                      Teléfono / WhatsApp
                    </label>
                    <input
                      id="profile-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+56 9 1234 5678"
                      className="w-full px-3.5 py-2 text-xs bg-card text-ink placeholder:text-subtle border border-input focus:outline-none focus:border-primary"
                    />
                  </div>

                  <div>
                    <label htmlFor="profile-metro" className="block text-xs text-muted mb-1">
                      Estación de Metro frecuente (Santiago)
                    </label>
                    <select
                      id="profile-metro"
                      value={metro}
                      onChange={(e) => setMetro(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs bg-card text-ink border border-input focus:outline-none focus:border-primary"
                    >
                      {SANTIAGO_METRO_LINES.map((group) => (
                        <optgroup key={group.line} label={group.line}>
                          {group.stations.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>

                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="w-full py-2.5 px-4 bg-primary text-on-primary text-xs font-medium hover:bg-primary-hover disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {savingProfile ? 'Guardando cambios...' : 'Guardar mis datos'}
                  </button>
                </form>
              </section>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
