import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageCircle,
  Minus,
  Plus,
  ShoppingBag,
  Ticket,
  Trash2,
  X,
} from 'lucide-react';
import { DELIVERY_TIME_SLOTS } from '../data/metroSantiago';
import type {
  CartItem,
  CheckoutFormInput,
  DeliveryType,
  Order,
  PaymentMethod,
  RewardBenefit,
  RewardRedemption,
  StoreConfig,
  UserProfile,
} from '../types/store';
import {
  buildWhatsAppAppUrl,
  buildWhatsAppOrderMessage,
  buildWhatsAppUrl,
  calculateBagDiscountSummary,
  calculateCartTotals,
  calculateChangeDue,
  calculateCheckoutSummary,
  formatClp,
  generateOrderNumber,
  getCartItemKey,
  isMobileDevice,
  launchWhatsAppChat,
  resolveActiveWhatsAppRoute,
  resolveMetroDeliveryFeeClp,
  USACH_DELIVERY_LABEL,
  validateCheckoutForm,
} from '../utils/storeLogic';
import { ClpAmountInput } from './ClpAmountInput';
import { SafeImage } from './SafeImage';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  storeConfig: StoreConfig;
  userProfile: UserProfile | null;
  customerTier: RewardBenefit | null;
  welcomeTier: { title: string; discountPercent: number };
  availableRedemptions?: RewardRedemption[];
  selectedRedemptionId?: string | null;
  onSelectRedemption?: (redemptionId: string | null) => void;
  isAuthenticated: boolean;
  needsRegistration: boolean;
  authUserId: string | null;
  onClose: () => void;
  onUpdateQty: (cartKey: string, qty: number) => void;
  onRemoveItem: (cartKey: string) => void;
  onClearCart: () => void;
  onDraftChange?: (draft: {
    customerName: string;
    customerPhone: string;
    customerEmail: string;
    paymentMethod: PaymentMethod;
    deliveryType: DeliveryType;
    metroStation: string;
  }) => void;
  onPersistOrder: (
    orderPayload: Omit<Order, 'id' | 'createdAt' | 'updatedAt'>,
    usedRedemptionId?: string | null,
  ) => Promise<{ persistedInCloud: boolean } | void>;
  onPromptSignIn: () => void;
}

function getDefaultDeliveryDate(): string {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return tomorrow.toISOString().split('T')[0];
}

export function CartDrawer({
  open,
  items,
  storeConfig,
  userProfile,
  customerTier,
  welcomeTier,
  availableRedemptions = [],
  selectedRedemptionId = null,
  onSelectRedemption,
  isAuthenticated,
  needsRegistration,
  authUserId,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onDraftChange,
  onPersistOrder,
  onPromptSignIn,
}: CartDrawerProps) {
  const [step, setStep] = useState<'cart' | 'checkout' | 'confirmed'>('cart');
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [confirmedOrder, setConfirmedOrder] = useState<{
    orderNumber: string;
    whatsappUrl: string;
    whatsappAppUrl: string;
    whatsappMessage: string;
    totalClp: number;
    paymentMethod: 'transferencia' | 'efectivo';
    deliveryType: DeliveryType;
    deliveryFeeClp: number;
    metroStation: string;
    deliveryDate: string;
    deliveryTime: string;
    exactPayment: boolean;
    changeDueClp: number;
  } | null>(null);

  const [form, setForm] = useState<CheckoutFormInput>({
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    paymentMethod: 'transferencia',
    deliveryType: 'usach',
    metroStation: '',
    deliveryDate: getDefaultDeliveryDate(),
    deliveryTime: '17:00 - 18:00',
    deliveryNotes: '',
    exactPayment: true,
    cashBillAmountClp: 0,
  });

  useEffect(() => {
    if (userProfile) {
      setForm((prev) => ({
        ...prev,
        customerName: prev.customerName || userProfile.displayName || '',
        customerPhone: prev.customerPhone || userProfile.phone || '',
        customerEmail: prev.customerEmail || userProfile.email || '',
        metroStation: prev.metroStation || userProfile.preferredMetroStation || '',
      }));
    }
  }, [userProfile]);

  useEffect(() => {
    onDraftChange?.({
      customerName: form.customerName,
      customerPhone: form.customerPhone,
      customerEmail: form.customerEmail,
      paymentMethod: form.paymentMethod,
      deliveryType: form.deliveryType,
      metroStation:
        form.deliveryType === 'usach' ? USACH_DELIVERY_LABEL : form.metroStation,
    });
  }, [
    onDraftChange,
    form.customerName,
    form.customerPhone,
    form.customerEmail,
    form.paymentMethod,
    form.deliveryType,
    form.metroStation,
  ]);

  const showCreateAccountInvite = !isAuthenticated || needsRegistration;
  const discountPercent =
    isAuthenticated && userProfile && customerTier ? customerTier.discountPercent : 0;
  const activeRedemption = useMemo(
    () =>
      availableRedemptions.find(
        (r) => r.id === selectedRedemptionId && r.status === 'disponible',
      ) ?? null,
    [availableRedemptions, selectedRedemptionId],
  );
  const metroDeliveryFeeClp = resolveMetroDeliveryFeeClp(storeConfig);
  const totals = useMemo(
    () => calculateBagDiscountSummary(items, discountPercent, activeRedemption),
    [items, discountPercent, activeRedemption],
  );
  const checkoutTotals = useMemo(
    () => calculateCheckoutSummary(totals, form.deliveryType, storeConfig),
    [totals, form.deliveryType, storeConfig],
  );
  const effectiveTotalClp = step === 'checkout' ? checkoutTotals.totalClp : totals.totalClp;
  const welcomeDiscountPreview = useMemo(
    () => calculateCartTotals(items, welcomeTier.discountPercent, 0),
    [items, welcomeTier.discountPercent],
  );

  const liveChange = useMemo(
    () => calculateChangeDue(effectiveTotalClp, form.exactPayment, form.cashBillAmountClp),
    [effectiveTotalClp, form.exactPayment, form.cashBillAmountClp],
  );

  const handleClose = () => {
    if (step === 'confirmed') {
      setStep('cart');
      setConfirmedOrder(null);
    }
    onClose();
  };

  const handleConfirmCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateCheckoutForm(
      form,
      checkoutTotals.totalClp,
      checkoutTotals.itemCount,
    );
    if (!validation.valid) {
      setFormErrors(validation.errors as Record<string, string>);
      return;
    }

    setFormErrors({});
    setSubmitting(true);

    const orderNumber = generateOrderNumber();
    const promoNote = activeRedemption
      ? `Cupón canjeado: ${activeRedemption.code} (${activeRedemption.rewardTitle})`
      : '';
    const mergedDeliveryNotes = [form.deliveryNotes.trim(), promoNote].filter(Boolean).join(' · ');
    const resolvedMetroStation =
      form.deliveryType === 'usach' ? USACH_DELIVERY_LABEL : form.metroStation.trim();

    const orderPayload: Omit<Order, 'id' | 'createdAt' | 'updatedAt'> = {
      orderNumber,
      userId: authUserId || 'guest',
      customerName: form.customerName.trim(),
      customerPhone: form.customerPhone.trim(),
      customerEmail: form.customerEmail.trim(),
      items: items.map((item) => ({
        productId: item.productId,
        ...(item.variantId ? { variantId: item.variantId } : {}),
        ...(item.variantName ? { variantName: item.variantName } : {}),
        title: item.title,
        sku: item.sku,
        priceClp: item.priceClp,
        quantity: item.quantity,
      })),
      subtotalClp: checkoutTotals.subtotalClp,
      discountClp: checkoutTotals.discountClp,
      deliveryType: form.deliveryType,
      deliveryFeeClp: checkoutTotals.deliveryFeeClp,
      totalClp: checkoutTotals.totalClp,
      paymentMethod: form.paymentMethod,
      metroStation: resolvedMetroStation,
      deliveryDate: form.deliveryDate,
      deliveryTime: form.deliveryTime,
      deliveryNotes: mergedDeliveryNotes.slice(0, 300),
      exactPayment: form.paymentMethod === 'efectivo' ? form.exactPayment : true,
      cashBillAmountClp:
        form.paymentMethod === 'efectivo' && !form.exactPayment ? form.cashBillAmountClp : 0,
      changeDueClp: validation.changeDueClp,
      status: 'pendiente',
    };

    try {
      try {
        await onPersistOrder(orderPayload, activeRedemption?.id ?? null);
      } catch {
        // Cloud persistence failed (e.g. outdated Firestore rules for guests or offline network).
        // Never block the customer from completing their WhatsApp purchase.
      }

      const activeRoute = resolveActiveWhatsAppRoute(storeConfig);
      const whatsappMessage = buildWhatsAppOrderMessage(orderPayload, storeConfig);
      const whatsappUrl = buildWhatsAppUrl(activeRoute.number, whatsappMessage);
      const whatsappAppUrl = buildWhatsAppAppUrl(activeRoute.number, whatsappMessage);

      setConfirmedOrder({
        orderNumber,
        whatsappUrl,
        whatsappAppUrl,
        whatsappMessage,
        totalClp: orderPayload.totalClp,
        paymentMethod: orderPayload.paymentMethod,
        deliveryType: form.deliveryType,
        deliveryFeeClp: checkoutTotals.deliveryFeeClp,
        metroStation: resolvedMetroStation,
        deliveryDate: orderPayload.deliveryDate,
        deliveryTime: orderPayload.deliveryTime,
        exactPayment: orderPayload.exactPayment,
        changeDueClp: orderPayload.changeDueClp,
      });
      onClearCart();
      setStep('confirmed');

      // Launch native WhatsApp app directly on mobile or wa.me in a new tab on desktop
      launchWhatsAppChat({ appUrl: whatsappAppUrl, webUrl: whatsappUrl });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyMessage = async () => {
    if (!confirmedOrder) return;
    try {
      await navigator.clipboard.writeText(confirmedOrder.whatsappMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback ignored in restricted clipboard contexts
    }
  };

  const clearFieldError = (field: string) => {
    setFormErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/50"
          role="dialog"
          aria-modal="true"
          aria-label="Bolsa de compras y pago por WhatsApp"
          onClick={handleClose}
        >
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-card h-full flex flex-col border-l border-line shadow-2xl"
          >
            {/* Header */}
            <div className="px-6 py-5 border-b border-line flex items-center justify-between">
              <div className="flex items-center gap-3">
                {step === 'checkout' && (
                  <button
                    type="button"
                    onClick={() => setStep('cart')}
                    aria-label="Volver a la bolsa"
                    className="p-1.5 text-muted hover:text-ink transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                )}
                <h2 className="font-serif text-2xl font-medium text-ink">
                  {step === 'cart' && `Tu bolsa (${totals.itemCount})`}
                  {step === 'checkout' && 'Información de pago y entrega'}
                  {step === 'confirmed' && 'Pedido listo para WhatsApp'}
                </h2>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Cerrar bolsa"
                className="p-2 text-muted hover:text-ink transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-6">
              {step === 'cart' && (
                <>
                  {items.length === 0 ? (
                    <div className="py-16 text-center">
                      <ShoppingBag className="w-10 h-10 mx-auto mb-4 text-subtle" strokeWidth={1.25} />
                      <p className="font-serif text-xl text-ink mb-2">Tu bolsa está vacía</p>
                      <p className="text-sm text-muted mb-6">
                        Explora la colección de FioStyle.cl y agrega tus prendas favoritas para coordinar entrega o transferencia.
                      </p>
                      <button
                        type="button"
                        onClick={handleClose}
                        className="px-5 py-2.5 bg-primary text-on-primary text-sm font-medium hover:bg-primary-hover transition-colors cursor-pointer"
                      >
                        Explorar colección
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-5">
                      {showCreateAccountInvite && (
                        <div
                          data-testid="bag-account-discount-invite"
                          className="p-4 bg-accent-soft border border-line-accent space-y-3"
                        >
                          <div className="flex items-start gap-2.5">
                            <Award className="w-4 h-4 text-accent-ink shrink-0 mt-0.5" />
                            <div className="space-y-1">
                              <p className="text-xs font-semibold text-ink">
                                Inicia sesión para canjear puntos, recompensas y {welcomeTier.discountPercent}% dto.
                              </p>
                              <p className="text-xs text-ink-secondary leading-relaxed">
                                {needsRegistration
                                  ? `Completa tu perfil ahora para acumular puntos, canjear recompensas y ahorrar ${formatClp(welcomeDiscountPreview.discountClp)} en tu bolsa.`
                                  : `Inicia sesión en segundos con Google, recibe 50 puntos de bienvenida para canjear recompensas y ahorra ${formatClp(welcomeDiscountPreview.discountClp)} ahora mismo.`}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={onPromptSignIn}
                            className="w-full py-2 px-3 bg-card border border-primary text-xs font-semibold text-primary hover:bg-primary hover:text-on-primary transition-colors cursor-pointer"
                          >
                            {needsRegistration
                              ? `Completar perfil y aplicar ${welcomeTier.discountPercent}% dto.`
                              : `Iniciar sesión y aplicar ${welcomeTier.discountPercent}% dto.`}
                          </button>
                        </div>
                      )}

                      {!showCreateAccountInvite && availableRedemptions.length > 0 && (
                        <div className="p-4 bg-accent-soft/70 border border-line-accent space-y-2.5">
                          <div className="flex items-center gap-2 text-xs font-semibold text-accent-ink">
                            <Ticket className="w-4 h-4 shrink-0" />
                            <span>Promociones canjeadas disponibles ({availableRedemptions.length})</span>
                          </div>
                          <div className="space-y-2">
                            {availableRedemptions.map((voucher) => {
                              const selected = activeRedemption?.id === voucher.id;
                              const benefit =
                                voucher.discountAmountClp > 0
                                  ? `-${formatClp(voucher.discountAmountClp)}`
                                  : `-${voucher.discountPercent}%`;
                              return (
                                <button
                                  key={voucher.id}
                                  type="button"
                                  onClick={() =>
                                    onSelectRedemption?.(selected ? null : voucher.id)
                                  }
                                  className={`w-full p-2.5 border text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                                    selected
                                      ? 'bg-primary text-on-primary border-primary'
                                      : 'bg-card text-ink border-line hover:border-primary'
                                  }`}
                                >
                                  <span className="truncate font-medium">
                                    {voucher.rewardTitle} ({voucher.code})
                                  </span>
                                  <span className="font-mono whitespace-nowrap shrink-0 tabular-nums">
                                    {selected ? `Aplicado (${benefit})` : `Aplicar ${benefit}`}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <ul className="divide-y divide-line-soft">
                        {items.map((item) => {
                          const cartKey = getCartItemKey(item);
                          return (
                            <li key={cartKey} className="py-4 flex gap-4">
                              <div className="w-16 h-20 bg-surface shrink-0 overflow-hidden">
                                <SafeImage
                                  src={item.image}
                                  alt={item.title}
                                  className="w-full h-full object-cover object-center"
                                />
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <h3 className="text-sm font-medium text-ink truncate">
                                      {item.title}
                                    </h3>
                                    {item.variantName && (
                                      <p className="text-xs text-accent-ink mt-0.5 truncate">
                                        {item.variantName}
                                      </p>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => onRemoveItem(cartKey)}
                                    aria-label={`Quitar ${item.title}${item.variantName ? ` (${item.variantName})` : ''}`}
                                    className="text-subtle hover:text-error transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                                <p className="font-mono text-xs text-muted mt-0.5 tabular-nums">
                                  {formatClp(item.priceClp)} c/u
                                </p>
                                <div className="mt-3 flex items-center justify-between">
                                  <div className="inline-flex items-center border border-line">
                                    <button
                                      type="button"
                                      onClick={() => onUpdateQty(cartKey, item.quantity - 1)}
                                      aria-label={`Disminuir cantidad de ${item.title}`}
                                      className="px-2 py-1 text-ink hover:bg-surface cursor-pointer"
                                    >
                                      <Minus className="w-3.5 h-3.5" />
                                    </button>
                                    <span className="px-3 font-mono text-xs tabular-nums text-ink">
                                      {item.quantity}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdateQty(
                                          cartKey,
                                          Math.min(item.maxStock, item.quantity + 1),
                                        )
                                      }
                                      aria-label={`Aumentar cantidad de ${item.title}`}
                                      className="px-2 py-1 text-ink hover:bg-surface cursor-pointer"
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                  <span className="font-mono text-sm font-medium text-ink tabular-nums">
                                    {formatClp(item.priceClp * item.quantity)}
                                  </span>
                                </div>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                </>
              )}

              {step === 'checkout' && (
                <form id="whatsapp-checkout-form" onSubmit={handleConfirmCheckout} className="space-y-5">
                  {showCreateAccountInvite && (
                    <div
                      data-testid="checkout-account-discount-invite"
                      className="p-3.5 bg-accent-soft border border-line-accent flex items-center justify-between gap-3"
                    >
                      <div className="text-xs text-ink-secondary leading-relaxed">
                        <span className="font-semibold text-ink">
                          Inicia sesión para canjear puntos y recompensas
                        </span>{' '}
                        y ahorra {formatClp(welcomeDiscountPreview.discountClp)} ({welcomeTier.discountPercent}% dto.) directo en este pedido.
                      </div>
                      <button
                        type="button"
                        onClick={onPromptSignIn}
                        className="px-3 py-1.5 bg-card border border-primary text-xs font-semibold text-primary whitespace-nowrap shrink-0 hover:bg-primary hover:text-on-primary transition-colors cursor-pointer"
                      >
                        {needsRegistration ? 'Completar perfil' : 'Iniciar sesión'}
                      </button>
                    </div>
                  )}

                  {formErrors.cart && (
                    <p className="text-xs text-error bg-error/10 border border-error/30 p-3">
                      {formErrors.cart}
                    </p>
                  )}

                  {/* Customer Info */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-semibold text-ink">Tus datos de contacto</h3>
                    <div>
                      <label htmlFor="checkout-name" className="block text-xs text-muted mb-1">
                        Nombre completo
                      </label>
                      <input
                        id="checkout-name"
                        type="text"
                        value={form.customerName}
                        onChange={(e) => {
                          setForm({ ...form, customerName: e.target.value });
                          clearFieldError('customerName');
                        }}
                        placeholder="Ej. Valentina Morales"
                        className="w-full px-3.5 py-2.5 text-sm bg-card text-ink placeholder:text-subtle border border-input focus:outline-none focus:border-primary"
                      />
                      {formErrors.customerName && (
                        <p className="text-xs text-error mt-1">{formErrors.customerName}</p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="checkout-phone" className="block text-xs text-muted mb-1">
                          Teléfono / WhatsApp
                        </label>
                        <input
                          id="checkout-phone"
                          type="tel"
                          value={form.customerPhone}
                          onChange={(e) => {
                            setForm({ ...form, customerPhone: e.target.value });
                            clearFieldError('customerPhone');
                          }}
                          placeholder="+56 9 8765 4321"
                          className="w-full px-3.5 py-2.5 text-sm bg-card text-ink placeholder:text-subtle border border-input focus:outline-none focus:border-primary"
                        />
                        {formErrors.customerPhone && (
                          <p className="text-xs text-error mt-1">{formErrors.customerPhone}</p>
                        )}
                      </div>

                      <div>
                        <label htmlFor="checkout-email" className="block text-xs text-muted mb-1">
                          Correo (opcional)
                        </label>
                        <input
                          id="checkout-email"
                          type="email"
                          value={form.customerEmail}
                          onChange={(e) => setForm({ ...form, customerEmail: e.target.value })}
                          placeholder="tu@correo.cl"
                          className="w-full px-3.5 py-2.5 text-sm bg-card text-ink placeholder:text-subtle border border-input focus:outline-none focus:border-primary"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Payment Method Selection */}
                  <div className="border-t border-line-soft pt-5 space-y-3">
                    <h3 className="text-xs font-semibold text-ink">Medio de pago</h3>
                    <div className="grid grid-cols-2 gap-2 p-1 bg-surface">
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, paymentMethod: 'transferencia' })}
                        className={`py-2.5 px-3 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          form.paymentMethod === 'transferencia'
                            ? 'bg-card text-ink shadow-xs'
                            : 'text-muted hover:text-ink'
                        }`}
                      >
                        Transferencia bancaria
                      </button>
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, paymentMethod: 'efectivo' })}
                        className={`py-2.5 px-3 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          form.paymentMethod === 'efectivo'
                            ? 'bg-card text-ink shadow-xs'
                            : 'text-muted hover:text-ink'
                        }`}
                      >
                        Efectivo
                      </button>
                    </div>

                    {form.paymentMethod === 'transferencia' ? (
                      <div className="p-4 bg-canvas border border-line text-xs text-ink-secondary leading-relaxed">
                        <p className="font-semibold text-ink mb-1">
                          Datos para transferencia
                        </p>
                        <p>{storeConfig.bankTransferInstructions}</p>
                      </div>
                    ) : (
                      <div className="space-y-3 p-4 bg-canvas border border-line">
                        <span className="block text-xs font-medium text-ink">
                          ¿Pagas con monto exacto o necesitas vuelto?
                        </span>
                        <div className="grid grid-cols-2 gap-2 p-1 bg-surface">
                          <button
                            type="button"
                            onClick={() => {
                              setForm({ ...form, exactPayment: true, cashBillAmountClp: 0 });
                              clearFieldError('cashBillAmountClp');
                            }}
                            className={`py-2 px-3 text-xs font-medium transition-colors cursor-pointer ${
                              form.exactPayment
                                ? 'bg-card text-ink shadow-xs'
                                : 'text-muted hover:text-ink'
                            }`}
                          >
                            Pago exacto
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setForm({ ...form, exactPayment: false });
                              clearFieldError('cashBillAmountClp');
                            }}
                            className={`py-2 px-3 text-xs font-medium transition-colors cursor-pointer ${
                              !form.exactPayment
                                ? 'bg-card text-ink shadow-xs'
                                : 'text-muted hover:text-ink'
                            }`}
                          >
                            Necesito vuelto
                          </button>
                        </div>

                        {!form.exactPayment && (
                          <div>
                            <label
                              htmlFor="checkout-bill"
                              className="block text-xs text-muted mb-1"
                            >
                              ¿Con qué monto en efectivo pagas? (CLP)
                            </label>
                            <ClpAmountInput
                              id="checkout-bill"
                              min={0}
                              allowEmptyZero
                              value={form.cashBillAmountClp}
                              onChange={(nextAmount) => {
                                setForm({
                                  ...form,
                                  cashBillAmountClp: nextAmount,
                                });
                                clearFieldError('cashBillAmountClp');
                              }}
                              placeholder={`Ej. ${formatClp(Math.ceil(effectiveTotalClp / 10000) * 10000).replace('$', '')}`}
                              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-card text-ink placeholder:text-subtle border border-input focus:outline-none focus:border-primary"
                            />
                            {formErrors.cashBillAmountClp ? (
                              <p className="text-xs text-error mt-1">
                                {formErrors.cashBillAmountClp}
                              </p>
                            ) : liveChange.error ? (
                              <p className="text-xs text-warning mt-1">{liveChange.error}</p>
                            ) : (
                              <p className="text-xs text-accent-ink font-medium mt-1.5 font-mono tabular-nums">
                                Vuelto preparado a entregar: {formatClp(liveChange.changeDueClp)}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Delivery Options: U. de Santiago (Sin recargo) vs Metro a convenir (Con recargo) */}
                  <div className="border-t border-line-soft pt-5 space-y-4">
                    <div>
                      <h3 className="text-xs font-semibold text-ink">
                        Modalidad de entrega
                      </h3>
                      <p className="text-[11px] text-muted mt-0.5">
                        Aplica tanto para pago por transferencia como en efectivo.
                      </p>
                    </div>

                    <div
                      role="radiogroup"
                      aria-label="Modalidad de entrega"
                      className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
                    >
                      <button
                        type="button"
                        role="radio"
                        aria-checked={form.deliveryType === 'usach'}
                        data-testid="delivery-option-usach"
                        onClick={() => {
                          setForm({ ...form, deliveryType: 'usach' });
                          clearFieldError('metroStation');
                        }}
                        className={`p-3.5 text-left border transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
                          form.deliveryType === 'usach'
                            ? 'bg-primary text-on-primary border-primary'
                            : 'bg-card text-ink border-input hover:border-primary'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="text-xs font-semibold">U. de Santiago (USACH)</span>
                            <span
                              className={`font-mono text-[11px] font-semibold tabular-nums whitespace-nowrap ${
                                form.deliveryType === 'usach' ? 'text-on-primary' : 'text-success'
                              }`}
                            >
                              Sin recargo ($0)
                            </span>
                          </div>
                          <p
                            className={`text-[11px] leading-snug ${
                              form.deliveryType === 'usach' ? 'text-on-primary/85' : 'text-muted'
                            }`}
                          >
                            Punto donde tenemos tus prendas. Sin costo adicional.
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        role="radio"
                        aria-checked={form.deliveryType === 'metro'}
                        data-testid="delivery-option-metro"
                        onClick={() => setForm({ ...form, deliveryType: 'metro' })}
                        className={`p-3.5 text-left border transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
                          form.deliveryType === 'metro'
                            ? 'bg-primary text-on-primary border-primary'
                            : 'bg-card text-ink border-input hover:border-primary'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="text-xs font-semibold">Metro a convenir</span>
                            <span
                              className={`font-mono text-[11px] font-semibold tabular-nums whitespace-nowrap ${
                                form.deliveryType === 'metro' ? 'text-on-primary' : 'text-accent-ink'
                              }`}
                            >
                              +{formatClp(metroDeliveryFeeClp)}
                            </span>
                          </div>
                          <p
                            className={`text-[11px] leading-snug ${
                              form.deliveryType === 'metro' ? 'text-on-primary/85' : 'text-muted'
                            }`}
                          >
                            Entrega en estación de Metro con recargo adicional.
                          </p>
                        </div>
                      </button>
                    </div>

                    {form.deliveryType === 'usach' ? (
                      <div className="p-3.5 bg-canvas border border-line text-xs text-ink-secondary leading-relaxed">
                        <p className="font-semibold text-ink">
                          Retiro en {USACH_DELIVERY_LABEL} · Sin recargo ($0)
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted">
                          Coordinaremos el punto exacto dentro o en acceso U. de Santiago por WhatsApp.
                        </p>
                      </div>
                    ) : (
                      <div>
                        <label
                          htmlFor="checkout-metro"
                          className="block text-xs text-muted mb-1"
                        >
                          Estación de Metro a convenir (recargo +{formatClp(metroDeliveryFeeClp)})
                        </label>
                        <input
                          id="checkout-metro"
                          type="text"
                          value={form.metroStation}
                          onChange={(e) => {
                            setForm({ ...form, metroStation: e.target.value });
                            clearFieldError('metroStation');
                          }}
                          placeholder="Ej. Metro Los Leones, Baquedano o Ñuñoa"
                          className="w-full px-3.5 py-2.5 text-sm bg-card text-ink placeholder:text-subtle border border-input focus:outline-none focus:border-primary"
                        />
                        {formErrors.metroStation && (
                          <p className="text-xs text-error mt-1">{formErrors.metroStation}</p>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="checkout-date"
                          className="block text-xs text-muted mb-1"
                        >
                          Fecha de entrega
                        </label>
                        <input
                          id="checkout-date"
                          type="date"
                          value={form.deliveryDate}
                          onChange={(e) => {
                            setForm({ ...form, deliveryDate: e.target.value });
                            clearFieldError('deliveryDate');
                          }}
                          className="w-full px-3.5 py-2.5 text-sm bg-card text-ink border border-input focus:outline-none focus:border-primary"
                        />
                        {formErrors.deliveryDate && (
                          <p className="text-xs text-error mt-1">{formErrors.deliveryDate}</p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="checkout-time"
                          className="block text-xs text-muted mb-1"
                        >
                          Hora programada
                        </label>
                        <select
                          id="checkout-time"
                          value={form.deliveryTime}
                          onChange={(e) => {
                            setForm({ ...form, deliveryTime: e.target.value });
                            clearFieldError('deliveryTime');
                          }}
                          className="w-full px-3.5 py-2.5 text-sm bg-card text-ink border border-input focus:outline-none focus:border-primary"
                        >
                          {DELIVERY_TIME_SLOTS.map((slot) => (
                            <option key={slot} value={slot}>
                              {slot} hrs
                            </option>
                          ))}
                        </select>
                        {formErrors.deliveryTime && (
                          <p className="text-xs text-error mt-1">{formErrors.deliveryTime}</p>
                        )}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="checkout-notes"
                        className="block text-xs text-muted mb-1"
                      >
                        Referencia adicional (opcional)
                      </label>
                      <input
                        id="checkout-notes"
                        type="text"
                        value={form.deliveryNotes}
                        onChange={(e) => setForm({ ...form, deliveryNotes: e.target.value })}
                        placeholder="Ej. Cambio de andén o referencia de salida"
                        className="w-full px-3.5 py-2.5 text-sm bg-card text-ink placeholder:text-subtle border border-input focus:outline-none focus:border-primary"
                      />
                    </div>
                  </div>
                </form>
              )}

              {step === 'confirmed' && confirmedOrder && (
                <div className="space-y-6">
                  <div className="p-5 bg-accent-soft border border-line-accent space-y-2">
                    <div className="flex items-center gap-2 text-accent-ink">
                      <CheckCircle2 className="w-5 h-5" />
                      <span className="text-sm font-semibold">
                        Pedido #{confirmedOrder.orderNumber} preparado
                      </span>
                    </div>
                    <p className="text-xs text-ink-secondary leading-relaxed">
                      Si no se abrió automáticamente, presiona el botón de WhatsApp para enviar el
                      resumen completo de tu pedido al chat de FioStyle.cl.
                    </p>
                  </div>

                  <div className="p-4 bg-canvas border border-line space-y-2 text-xs text-ink-secondary">
                    <div className="flex justify-between">
                      <span>Total del pedido</span>
                      <span className="font-mono font-semibold text-ink tabular-nums">
                        {formatClp(confirmedOrder.totalClp)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Medio de pago</span>
                      <span className="font-medium text-ink">
                        {confirmedOrder.paymentMethod === 'transferencia'
                          ? 'Transferencia bancaria'
                          : 'Efectivo'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="shrink-0">Entrega</span>
                      <span className="font-medium text-ink text-right">
                        {confirmedOrder.deliveryType === 'usach'
                          ? `${USACH_DELIVERY_LABEL} · Sin recargo ($0)`
                          : `Metro a convenir (+${formatClp(confirmedOrder.deliveryFeeClp)})${confirmedOrder.metroStation ? ` · ${confirmedOrder.metroStation}` : ''}`}
                      </span>
                    </div>
                    {confirmedOrder.deliveryDate && (
                      <div className="flex justify-between">
                        <span>Fecha y horario</span>
                        <span className="font-mono text-ink">
                          {confirmedOrder.deliveryDate} · {confirmedOrder.deliveryTime}
                        </span>
                      </div>
                    )}
                    {confirmedOrder.paymentMethod === 'efectivo' && (
                      <div className="flex justify-between">
                        <span>Efectivo</span>
                        <span className="font-medium text-ink">
                          {confirmedOrder.exactPayment
                            ? 'Pago exacto'
                            : `Vuelto: ${formatClp(confirmedOrder.changeDueClp)}`}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-3">
                    {(() => {
                      const mobile = isMobileDevice();
                      return (
                        <>
                          <a
                            href={mobile ? confirmedOrder.whatsappAppUrl : confirmedOrder.whatsappUrl}
                            target={mobile ? undefined : '_blank'}
                            rel={mobile ? undefined : 'noopener noreferrer'}
                            data-testid="confirmed-whatsapp-link"
                            className="w-full py-3.5 px-5 bg-primary text-on-primary text-sm font-medium flex items-center justify-center gap-2 hover:bg-primary-hover transition-colors"
                          >
                            <MessageCircle className="w-4 h-4" />
                            <span>
                              {mobile ? 'Abrir en la app de WhatsApp' : 'Ir al chat de WhatsApp'}
                            </span>
                            <ExternalLink className="w-4 h-4" />
                          </a>

                          {mobile && (
                            <a
                              href={confirmedOrder.whatsappUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              data-testid="confirmed-whatsapp-web-link"
                              className="block w-full text-center py-1.5 text-xs text-muted underline underline-offset-2 hover:text-ink transition-colors"
                            >
                              ¿No se abrió la app? Abrir en WhatsApp Web
                            </a>
                          )}
                        </>
                      );
                    })()}

                    <button
                      type="button"
                      onClick={handleCopyMessage}
                      className="w-full py-2.5 px-4 bg-card border border-input text-xs font-medium text-ink flex items-center justify-center gap-2 hover:bg-canvas transition-colors cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{copied ? 'Mensaje copiado al portapapeles' : 'Copiar resumen del pedido'}</span>
                    </button>

                    {showCreateAccountInvite && (
                      <div
                        data-testid="confirmed-rewards-signin-invite"
                        className="p-4 bg-accent-soft border border-line-accent space-y-2.5"
                      >
                        <div className="flex items-start gap-2.5">
                          <Award className="w-4 h-4 text-accent-ink shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <p className="text-xs font-semibold text-ink">
                              Inicia sesión para acumular y canjear puntos y recompensas
                            </p>
                            <p className="text-xs text-ink-secondary leading-relaxed">
                              Crea o abre tu perfil con Google para recibir 50 puntos de bienvenida,
                              canjear descuentos y ver el historial de todos tus pedidos.
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={onPromptSignIn}
                          className="w-full py-2 px-3 bg-card border border-primary text-xs font-semibold text-primary hover:bg-primary hover:text-on-primary transition-colors cursor-pointer"
                        >
                          {needsRegistration ? 'Completar mi perfil' : 'Iniciar sesión con Google'}
                        </button>
                      </div>
                    )}

                    <div className="p-3.5 bg-canvas border border-line space-y-1.5">
                      <p className="text-[11px] font-medium text-muted">
                        Vista previa del mensaje para WhatsApp:
                      </p>
                      <pre className="whitespace-pre-wrap font-sans text-xs text-ink-secondary leading-relaxed">
                        {confirmedOrder.whatsappMessage}
                      </pre>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer Totals & CTA */}
            {step !== 'confirmed' && items.length > 0 && (
              <div className="px-6 py-5 border-t border-line bg-canvas space-y-3">
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between text-muted">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums">{formatClp(totals.subtotalClp)}</span>
                  </div>
                  {totals.tierDiscountClp > 0 && (
                    <div className="flex justify-between text-accent-ink">
                      <span>Descuento {customerTier?.title} ({discountPercent}%)</span>
                      <span className="font-mono tabular-nums">-{formatClp(totals.tierDiscountClp)}</span>
                    </div>
                  )}
                  {totals.redemptionDiscountClp > 0 && activeRedemption && (
                    <div className="flex justify-between text-accent-ink">
                      <span>Cupón {activeRedemption.code}</span>
                      <span className="font-mono tabular-nums">
                        -{formatClp(totals.redemptionDiscountClp)}
                      </span>
                    </div>
                  )}
                  {step === 'checkout' ? (
                    <div className="flex justify-between text-muted">
                      <span>
                        {form.deliveryType === 'usach'
                          ? 'Entrega en U. de Santiago (USACH)'
                          : 'Recargo entrega en Metro a convenir'}
                      </span>
                      <span className="font-mono tabular-nums">
                        {checkoutTotals.deliveryFeeClp > 0
                          ? `+${formatClp(checkoutTotals.deliveryFeeClp)}`
                          : 'Sin recargo ($0)'}
                      </span>
                    </div>
                  ) : (
                    <div className="flex justify-between text-xs text-muted">
                      <span>Entrega</span>
                      <span>
                        USACH sin recargo · Metro +{formatClp(metroDeliveryFeeClp)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-base font-semibold text-ink pt-1 border-t border-line">
                    <span>Total</span>
                    <span data-testid="cart-total-amount" className="font-mono tabular-nums">
                      {formatClp(effectiveTotalClp)}
                    </span>
                  </div>
                </div>

                {step === 'cart' ? (
                  <div className="space-y-2">
                    <button
                      type="button"
                      data-testid="proceed-to-checkout-btn"
                      onClick={() => setStep('checkout')}
                      className="w-full py-3.5 px-5 bg-primary text-on-primary text-sm font-medium flex items-center justify-center gap-2 hover:bg-primary-hover transition-colors cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Comprar por WhatsApp</span>
                    </button>
                    <p className="text-[11px] text-center text-muted">
                      En el siguiente paso eliges medio de pago y entrega (USACH sin recargo o Metro a convenir).
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {(formErrors.cart || Object.keys(formErrors).length > 0) && (
                      <p role="alert" className="text-xs text-error text-center">
                        {formErrors.cart || 'Revisa los campos marcados arriba para continuar.'}
                      </p>
                    )}
                    {showCreateAccountInvite && (
                      <button
                        type="button"
                        data-testid="checkout-footer-signin-invite"
                        onClick={onPromptSignIn}
                        className="w-full py-2 px-3 bg-accent-soft border border-line-accent text-xs font-medium text-ink flex items-center justify-center gap-1.5 hover:border-primary transition-colors cursor-pointer"
                      >
                        <Award className="w-3.5 h-3.5 text-accent-ink shrink-0" />
                        <span>Inicia sesión para canjear puntos y recompensas</span>
                      </button>
                    )}
                    <button
                      type="submit"
                      form="whatsapp-checkout-form"
                      disabled={submitting}
                      className="w-full py-3.5 px-5 bg-primary text-on-primary text-sm font-medium flex items-center justify-center gap-2 hover:bg-primary-hover disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>{submitting ? 'Abriendo WhatsApp...' : 'Confirmar y enviar por WhatsApp'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
