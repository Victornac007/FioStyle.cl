import {
  ADMIN_EMAILS,
  type CartItem,
  type CatalogViewMode,
  type CheckoutFormInput,
  type CheckoutValidationResult,
  type DeliveryType,
  type FinanceEntry,
  type FinancialSummary,
  type Order,
  type OrderItem,
  type Product,
  type ProductCost,
  type ProductVariant,
  type RewardBenefit,
  type RewardRedemption,
  type StoreConfig,
  type WhatsAppRoutingMode,
} from '../types/store';

export function isVerifiedAdminEmail(email?: string | null, emailVerified?: boolean): boolean {
  if (!emailVerified || !email) return false;
  const normalized = email.trim().toLowerCase();
  return ADMIN_EMAILS.includes(normalized);
}

export function formatClp(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return '$' + safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function formatClpInputValue(amount: number, allowEmptyZero = false): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  if (safe === 0 && allowEmptyZero) return '';
  return safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function parseClpInput(raw: string | number): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? Math.min(50000000, Math.max(0, Math.round(raw))) : 0;
  }
  const digits = raw.replace(/\D+/g, '');
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  if (!Number.isFinite(parsed)) return 0;
  return Math.min(50000000, Math.max(0, parsed));
}

export function generateSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '') || 'id';
  const randomPart = Math.random().toString(36).slice(2, 8);
  return `${cleanPrefix}-${Date.now().toString(36)}-${randomPart}`;
}

export function generateOrderNumber(): string {
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `FIO-${suffix}`;
}

export function calculateCartTotals(
  items: CartItem[],
  discountPercent = 0,
  discountAmountClp = 0,
): {
  itemCount: number;
  subtotalClp: number;
  discountClp: number;
  totalClp: number;
} {
  const itemCount = items.reduce((sum, item) => sum + Math.max(0, item.quantity), 0);
  const subtotalClp = items.reduce(
    (sum, item) => sum + Math.max(0, item.priceClp) * Math.max(0, item.quantity),
    0,
  );
  const percentDiscount =
    discountPercent > 0 ? Math.round((subtotalClp * Math.min(discountPercent, 100)) / 100) : 0;
  const rawDiscount = Math.max(percentDiscount, Math.max(0, Math.round(discountAmountClp)));
  const discountClp = Math.min(subtotalClp, rawDiscount);
  const totalClp = Math.max(0, subtotalClp - discountClp);

  return { itemCount, subtotalClp, discountClp, totalClp };
}

export function calculateChangeDue(
  totalClp: number,
  exactPayment: boolean,
  cashBillAmountClp: number,
): { changeDueClp: number; error: string | null } {
  if (exactPayment) {
    return { changeDueClp: 0, error: null };
  }
  if (!Number.isFinite(cashBillAmountClp) || cashBillAmountClp <= 0) {
    return { changeDueClp: 0, error: 'Indica con qué monto en efectivo pagarás.' };
  }
  if (cashBillAmountClp < totalClp) {
    return {
      changeDueClp: 0,
      error: `El monto ingresado debe ser igual o mayor al total (${formatClp(totalClp)}).`,
    };
  }
  return { changeDueClp: Math.round(cashBillAmountClp - totalClp), error: null };
}

export const DEFAULT_METRO_DELIVERY_FEE_CLP = 2000;
export const USACH_DELIVERY_LABEL = 'U. de Santiago (USACH)';

export function resolveMetroDeliveryFeeClp(
  config?: Pick<StoreConfig, 'metroDeliveryFeeClp'> | null,
): number {
  const raw = config?.metroDeliveryFeeClp;
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return DEFAULT_METRO_DELIVERY_FEE_CLP;
  }
  return Math.min(100000, Math.max(0, Math.round(raw)));
}

export function calculateDeliveryFeeClp(
  deliveryType: DeliveryType,
  config?: Pick<StoreConfig, 'metroDeliveryFeeClp'> | null,
): number {
  return deliveryType === 'metro' ? resolveMetroDeliveryFeeClp(config) : 0;
}

export function validateCheckoutForm(
  input: CheckoutFormInput,
  totalClp: number,
  itemCount: number,
): CheckoutValidationResult {
  const errors: CheckoutValidationResult['errors'] = {};

  if (itemCount <= 0 || totalClp <= 0) {
    errors.cart = 'Tu bolsa está vacía. Agrega al menos un producto.';
  }

  if (!input.customerName.trim() || input.customerName.trim().length < 2) {
    errors.customerName = 'Ingresa tu nombre completo.';
  }

  const digitsPhone = input.customerPhone.replace(/\D/g, '');
  if (digitsPhone.length < 8) {
    errors.customerPhone = 'Ingresa un teléfono de contacto válido (ej. +56 9 1234 5678).';
  }

  if (input.deliveryType === 'metro' && !input.metroStation.trim()) {
    errors.metroStation = 'Indica la estación de Metro a convenir para la entrega.';
  }
  if (!input.deliveryDate.trim()) {
    errors.deliveryDate = 'Selecciona la fecha de entrega programada.';
  }
  if (!input.deliveryTime.trim()) {
    errors.deliveryTime = 'Selecciona el bloque horario de entrega.';
  }

  let changeDueClp = 0;

  if (input.paymentMethod === 'efectivo') {
    const changeResult = calculateChangeDue(totalClp, input.exactPayment, input.cashBillAmountClp);
    if (changeResult.error) {
      errors.cashBillAmountClp = changeResult.error;
    } else {
      changeDueClp = changeResult.changeDueClp;
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    changeDueClp,
  };
}

export function buildWhatsAppOrderMessage(
  order: Pick<
    Order,
    | 'orderNumber'
    | 'customerName'
    | 'customerPhone'
    | 'items'
    | 'subtotalClp'
    | 'discountClp'
    | 'deliveryType'
    | 'deliveryFeeClp'
    | 'totalClp'
    | 'paymentMethod'
    | 'metroStation'
    | 'deliveryDate'
    | 'deliveryTime'
    | 'deliveryNotes'
    | 'exactPayment'
    | 'cashBillAmountClp'
    | 'changeDueClp'
  >,
  storeConfig: Pick<StoreConfig, 'storeName'>,
): string {
  const deliveryFee = Math.max(0, Math.round(order.deliveryFeeClp ?? 0));
  const lines: string[] = [
    `Hola ${storeConfig.storeName}, quiero confirmar mi pedido *#${order.orderNumber}*:`,
    '',
    '*Productos:*',
    ...order.items.map((item) => {
      const variantLabel = item.variantName ? ` [${item.variantName}]` : '';
      return `• ${item.quantity}x ${item.title}${variantLabel} (${formatClp(item.priceClp * item.quantity)})`;
    }),
    '',
    `Subtotal: ${formatClp(order.subtotalClp)}`,
  ];

  if (order.discountClp > 0) {
    lines.push(`Descuento Club: -${formatClp(order.discountClp)}`);
  }

  if (order.deliveryType === 'usach') {
    lines.push('Entrega en U. de Santiago (USACH): Sin recargo ($0)');
  } else if (deliveryFee > 0) {
    lines.push(`Recargo entrega en Metro a convenir: +${formatClp(deliveryFee)}`);
  }

  lines.push(`*Total a pagar: ${formatClp(order.totalClp)}*`);
  lines.push('');
  lines.push(`*Cliente:* ${order.customerName}`);
  lines.push(`*Teléfono:* ${order.customerPhone}`);

  if (order.paymentMethod === 'transferencia') {
    lines.push('*Medio de pago:* Transferencia bancaria');
  } else {
    lines.push('*Medio de pago:* Efectivo');
    if (order.exactPayment) {
      lines.push('*Efectivo:* Pago exacto (sin vuelto)');
    } else {
      lines.push(
        `*Efectivo:* Pago con ${formatClp(order.cashBillAmountClp)} (necesito vuelto de ${formatClp(order.changeDueClp)})`,
      );
    }
  }

  if (order.deliveryType === 'usach') {
    lines.push(`*Modalidad de entrega:* ${USACH_DELIVERY_LABEL} (Sin recargo)`);
  } else if (order.deliveryType === 'metro') {
    lines.push(
      `*Modalidad de entrega:* Metro a convenir (${deliveryFee > 0 ? `recargo +${formatClp(deliveryFee)}` : 'con recargo adicional'})`,
    );
    if (order.metroStation.trim()) {
      lines.push(`*Estación de Metro:* ${order.metroStation.trim()}`);
    }
  } else if (order.metroStation.trim()) {
    lines.push(`*Entrega (Metro cercano):* ${order.metroStation.trim()}`);
  }

  if (order.deliveryDate.trim()) {
    lines.push(`*Fecha programada:* ${order.deliveryDate.trim()}`);
  }
  if (order.deliveryTime.trim()) {
    lines.push(`*Horario:* ${order.deliveryTime.trim()}`);
  }
  if (order.deliveryNotes.trim()) {
    lines.push(`*Referencia:* ${order.deliveryNotes.trim()}`);
  }

  if (order.paymentMethod === 'transferencia') {
    lines.push('Quedo atento/a para enviar el comprobante y coordinar la entrega.');
  }

  return lines.join('\n');
}

export const OFFICIAL_WHATSAPP_NUMBER = '56950392469';
export const SECONDARY_WHATSAPP_NUMBER = '56921932384';
const LEGACY_PLACEHOLDER_WHATSAPP = '56998765432';

export function resolveEffectiveWhatsAppNumber(raw?: string | null): string {
  const cleanDigits = (raw ?? '').replace(/\D/g, '');
  if (!cleanDigits || cleanDigits === LEGACY_PLACEHOLDER_WHATSAPP) {
    return OFFICIAL_WHATSAPP_NUMBER;
  }
  return formatChileanWhatsAppDigits(cleanDigits) || OFFICIAL_WHATSAPP_NUMBER;
}

export function normalizeScheduleTime(raw?: string | null, fallback = '14:00'): string {
  const trimmed = (raw ?? '').trim();
  return /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(trimmed) ? trimmed : fallback;
}

export function parseTimeToMinutes(hhmm?: string | null, fallbackMinutes = 840): number {
  const trimmed = (hhmm ?? '').trim();
  const match = /^([01][0-9]|2[0-3]):([0-5][0-9])$/.exec(trimmed);
  if (!match) return fallbackMinutes;
  return Number.parseInt(match[1], 10) * 60 + Number.parseInt(match[2], 10);
}

export function getSantiagoMinutesOfDay(date: Date = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/Santiago',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const hourStr = parts.find((p) => p.type === 'hour')?.value ?? '00';
    const minStr = parts.find((p) => p.type === 'minute')?.value ?? '00';
    const hour = Number.parseInt(hourStr, 10) % 24;
    const minute = Number.parseInt(minStr, 10) % 60;
    return hour * 60 + minute;
  } catch {
    return date.getHours() * 60 + date.getMinutes();
  }
}

export function isTimeWithinScheduleWindow(
  minutesOfDay: number,
  startHhmm: string,
  endHhmm: string,
): boolean {
  const start = parseTimeToMinutes(startHhmm, 840);
  const end = parseTimeToMinutes(endHhmm, 1260);
  if (start === end) return false;
  if (start < end) {
    return minutesOfDay >= start && minutesOfDay < end;
  }
  return minutesOfDay >= start || minutesOfDay < end;
}

export interface ActiveWhatsAppRoute {
  activeTarget: 'primary' | 'secondary';
  number: string;
  displayNumber: string;
  label: string;
  mode: WhatsAppRoutingMode;
}

export function resolveActiveWhatsAppRoute(
  config: Pick<
    StoreConfig,
    | 'whatsappNumber'
    | 'whatsappPrimaryLabel'
    | 'whatsappSecondaryNumber'
    | 'whatsappSecondaryLabel'
    | 'whatsappRoutingMode'
    | 'whatsappScheduleSecondaryStart'
    | 'whatsappScheduleSecondaryEnd'
  >,
  now: Date = new Date(),
): ActiveWhatsAppRoute {
  const primaryNumber = resolveEffectiveWhatsAppNumber(config.whatsappNumber);
  const secondaryDigits = formatChileanWhatsAppDigits(
    config.whatsappSecondaryNumber || SECONDARY_WHATSAPP_NUMBER,
  );
  const secondaryNumber = secondaryDigits || SECONDARY_WHATSAPP_NUMBER;
  const primaryLabel = (config.whatsappPrimaryLabel ?? '').trim() || 'Contacto 1';
  const secondaryLabel = (config.whatsappSecondaryLabel ?? '').trim() || 'Contacto 2';
  const mode: WhatsAppRoutingMode =
    config.whatsappRoutingMode === 'manual_secondary' ||
    config.whatsappRoutingMode === 'schedule' ||
    config.whatsappRoutingMode === 'manual_primary'
      ? config.whatsappRoutingMode
      : 'manual_primary';

  if (mode === 'manual_secondary') {
    return {
      activeTarget: 'secondary',
      number: secondaryNumber,
      displayNumber: formatWhatsAppDisplayNumber(secondaryNumber),
      label: secondaryLabel,
      mode,
    };
  }

  if (mode === 'schedule') {
    const start = normalizeScheduleTime(config.whatsappScheduleSecondaryStart, '14:00');
    const end = normalizeScheduleTime(config.whatsappScheduleSecondaryEnd, '21:00');
    const minutesNow = getSantiagoMinutesOfDay(now);
    if (isTimeWithinScheduleWindow(minutesNow, start, end)) {
      return {
        activeTarget: 'secondary',
        number: secondaryNumber,
        displayNumber: formatWhatsAppDisplayNumber(secondaryNumber),
        label: secondaryLabel,
        mode,
      };
    }
  }

  return {
    activeTarget: 'primary',
    number: primaryNumber,
    displayNumber: formatWhatsAppDisplayNumber(primaryNumber),
    label: primaryLabel,
    mode,
  };
}

export function formatWhatsAppDisplayNumber(raw?: string | null): string {
  const digits = resolveEffectiveWhatsAppNumber(raw);
  if (digits.length === 11 && digits.startsWith('569')) {
    return `+56 9 ${digits.slice(3, 7)} ${digits.slice(7, 11)}`;
  }
  return `+${digits}`;
}

export function buildQuickCartWhatsAppMessage(
  items: CartItem[],
  totals: { subtotalClp: number; discountClp: number; totalClp: number },
  storeConfig: Pick<StoreConfig, 'storeName'>,
  customerTierTitle?: string | null,
  customerName?: string | null,
): string {
  const lines: string[] = [
    `Hola ${storeConfig.storeName}, quiero realizar la compra de mi carrito:`,
    '',
    '*Productos seleccionados:*',
    ...items.map((item) => {
      const variantLabel = item.variantName ? ` [${item.variantName}]` : '';
      const skuLabel = item.sku ? ` (SKU: ${item.sku})` : '';
      return `• ${item.quantity}x ${item.title}${variantLabel}${skuLabel} — ${formatClp(item.priceClp * item.quantity)}`;
    }),
    '',
    `Subtotal: ${formatClp(totals.subtotalClp)}`,
  ];

  if (totals.discountClp > 0) {
    lines.push(
      `Descuento ${customerTierTitle || 'Club FioStyle'}: -${formatClp(totals.discountClp)}`,
    );
  }

  lines.push(`*Total a pagar: ${formatClp(totals.totalClp)}*`);

  if (customerName && customerName.trim()) {
    lines.push('');
    lines.push(`*Cliente:* ${customerName.trim()}`);
  }

  lines.push('');
  lines.push('Quedo atento/a para confirmar stock y coordinar el pago y entrega.');

  return lines.join('\n');
}

export function isMobileDevice(
  userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : '',
  maxTouchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0,
  coarsePointer =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false,
): boolean {
  const ua = userAgent || '';
  if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(ua)) {
    return true;
  }
  if (/Macintosh/i.test(ua) && maxTouchPoints > 1) {
    return true;
  }
  if (/Linux/i.test(ua) && maxTouchPoints > 0 && coarsePointer) {
    return true;
  }
  return false;
}

export function buildWhatsAppUrl(whatsappNumber: string, message: string): string {
  const cleanDigits = resolveEffectiveWhatsAppNumber(whatsappNumber);
  return `https://wa.me/${cleanDigits}?text=${encodeURIComponent(message)}`;
}

export function buildWhatsAppAppUrl(whatsappNumber: string, message: string): string {
  const cleanDigits = resolveEffectiveWhatsAppNumber(whatsappNumber);
  return `whatsapp://send?phone=${cleanDigits}&text=${encodeURIComponent(message)}`;
}

export function getPreferredWhatsAppUrl(
  whatsappNumber: string,
  message: string,
  mobile = isMobileDevice(),
): string {
  return mobile
    ? buildWhatsAppAppUrl(whatsappNumber, message)
    : buildWhatsAppUrl(whatsappNumber, message);
}

export function launchWhatsAppChat(options: {
  appUrl: string;
  webUrl: string;
  mobile?: boolean;
}): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const mobile = options.mobile ?? isMobileDevice();
  if (mobile && options.appUrl) {
    window.location.href = options.appUrl;
    return;
  }
  const launcher = document.createElement('a');
  launcher.href = options.webUrl;
  launcher.target = '_blank';
  launcher.rel = 'noopener noreferrer';
  launcher.className = 'hidden';
  document.body.appendChild(launcher);
  launcher.click();
  document.body.removeChild(launcher);
}

export function calculatePointsEarned(totalClp: number, pointsPerThousandClp = 1): number {
  if (!Number.isFinite(totalClp) || totalClp <= 0 || pointsPerThousandClp <= 0) return 0;
  return Math.floor((totalClp / 1000) * pointsPerThousandClp);
}

export function getCustomerTier(points: number, rewards: RewardBenefit[]): RewardBenefit | null {
  const activeTiers = rewards
    .filter((r) => r.type === 'tier' && r.active)
    .sort((a, b) => a.pointsRequired - b.pointsRequired);

  if (activeTiers.length === 0) return null;

  let current = activeTiers[0];
  for (const tier of activeTiers) {
    if (points >= tier.pointsRequired) {
      current = tier;
    }
  }
  return current;
}

export function calculateFinancialSummary(
  products: Product[],
  productCosts: Record<string, ProductCost>,
  orders: Order[],
  finances: FinanceEntry[],
): FinancialSummary {
  const orderRevenue = orders
    .filter((o) => o.status === 'confirmado' || o.status === 'entregado')
    .reduce((sum, o) => sum + o.totalClp, 0);

  const manualIncome = finances
    .filter((f) => f.type === 'ingreso' && !f.referenceOrderId)
    .reduce((sum, f) => sum + f.amountClp, 0);

  const totalRevenueClp = orderRevenue + manualIncome;

  const totalExpensesClp = finances
    .filter((f) => f.type === 'gasto')
    .reduce((sum, f) => sum + f.amountClp, 0);

  const estimatedCogsClp = orders
    .filter((o) => o.status === 'confirmado' || o.status === 'entregado')
    .reduce((sum, order) => {
      const orderCogs = order.items.reduce((itemSum, item) => {
        const unitCost = productCosts[item.productId]?.unitCostClp ?? Math.round(item.priceClp * 0.45);
        return itemSum + unitCost * item.quantity;
      }, 0);
      return sum + orderCogs;
    }, 0);

  const netProfitClp = totalRevenueClp - totalExpensesClp - estimatedCogsClp;

  const inventoryRetailValueClp = products.reduce(
    (sum, p) => sum + Math.max(0, p.priceClp) * getEffectiveProductStock(p),
    0,
  );

  const inventoryCostValueClp = products.reduce((sum, p) => {
    const unitCost = productCosts[p.id]?.unitCostClp ?? Math.round(p.priceClp * 0.45);
    return sum + unitCost * getEffectiveProductStock(p);
  }, 0);

  const lowStockCount = products.filter((p) => p.active && getEffectiveProductStock(p) <= p.minStock).length;
  const pendingOrdersCount = orders.filter((o) => o.status === 'pendiente').length;
  const completedOrdersCount = orders.filter(
    (o) => o.status === 'confirmado' || o.status === 'entregado',
  ).length;

  return {
    totalRevenueClp,
    totalExpensesClp,
    estimatedCogsClp,
    netProfitClp,
    inventoryRetailValueClp,
    inventoryCostValueClp,
    lowStockCount,
    pendingOrdersCount,
    completedOrdersCount,
  };
}

export interface HeroShowcaseSlide {
  product: Product;
  image: string;
}

export function buildHeroShowcaseSlides(products: Product[]): HeroShowcaseSlide[] {
  const ordered = [...products]
    .filter((product) => product.active)
    .sort((a, b) => {
      const featDiff = Number(b.featured) - Number(a.featured);
      if (featDiff !== 0) return featDiff;
      return a.title.localeCompare(b.title, 'es');
    });

  const slides: HeroShowcaseSlide[] = [];
  for (const product of ordered) {
    const primaryImage = product.images?.find((img) => typeof img === 'string' && img.trim().length > 0);
    if (primaryImage) {
      slides.push({ product, image: primaryImage });
    }
  }

  if (slides.length === 1) {
    const onlyProduct = slides[0].product;
    const validImages = (onlyProduct.images ?? []).filter(
      (img) => typeof img === 'string' && img.trim().length > 0,
    );
    if (validImages.length > 1) {
      return validImages.map((image) => ({ product: onlyProduct, image }));
    }
  }

  return slides;
}

export function getHeroSlotPair(
  slides: HeroShowcaseSlide[],
  tick: number,
): { primary: HeroShowcaseSlide | null; secondary: HeroShowcaseSlide | null } {
  if (slides.length === 0) {
    return { primary: null, secondary: null };
  }

  const normalizedTick = Number.isFinite(tick) ? Math.trunc(tick) : 0;
  const primaryIndex = ((normalizedTick % slides.length) + slides.length) % slides.length;
  const primary = slides[primaryIndex];

  if (slides.length === 1) {
    const altImage = primary.product.images.find(
      (img) => typeof img === 'string' && img.trim().length > 0 && img !== primary.image,
    );
    return {
      primary,
      secondary: altImage ? { product: primary.product, image: altImage } : null,
    };
  }

  const offset = Math.max(1, Math.floor(slides.length / 2));
  const secondaryIndex = (primaryIndex + offset) % slides.length;
  return {
    primary,
    secondary: slides[secondaryIndex],
  };
}

export function getCartItemKey(item: Pick<CartItem, 'productId' | 'variantId'>): string {
  return `${item.productId}::${item.variantId || 'default'}`;
}

export const STANDARD_GARMENT_SIZES: readonly string[] = [
  'Talla XS',
  'Talla S',
  'Talla M',
  'Talla L',
  'Talla XL',
  'Talla Única',
];

export const SIZE_VARIANTS_FEATURE_PREFIX = 'Tallas y stock:';

export function isSizeVariantsFeatureLine(line: string): boolean {
  return (line ?? '')
    .trim()
    .toLowerCase()
    .startsWith(SIZE_VARIANTS_FEATURE_PREFIX.toLowerCase());
}

function isLegacyNaturalSizeFeatureLine(line: string): boolean {
  const trimmed = (line ?? '').trim();
  if (!trimmed || isSizeVariantsFeatureLine(trimmed)) return false;
  return (
    /^(?:tallas?\b|últimas\s+unidades\s+en\s+tallas?\b|ultimas\s+unidades\s+en\s+tallas?\b)/i.test(
      trimmed,
    ) && /\b(XXS|XS|S|M|L|XL|Única|Unica)\b/i.test(trimmed)
  );
}

export function extractDisplayFeatures(features: string[] | undefined): string[] {
  if (!Array.isArray(features)) return [];
  return features
    .map((f) => (f ?? '').trim())
    .filter((f) => f.length > 0 && !isSizeVariantsFeatureLine(f));
}

export function encodeSizeVariantsFeature(variants: ProductVariant[]): string {
  const valid = variants.filter((v) => (v.name ?? '').trim().length > 0);
  if (valid.length === 0) return '';
  const parts: string[] = [];
  for (const v of valid) {
    const cleanName = v.name.trim().replace(/[|()]/g, '').slice(0, 28);
    const safeStock = Math.max(0, Math.round(Number(v.stock) || 0));
    const entry = `${cleanName} (${safeStock})`;
    const candidate = `${SIZE_VARIANTS_FEATURE_PREFIX} ${[...parts, entry].join(' | ')}`;
    if (candidate.length <= 160) {
      parts.push(entry);
    }
  }
  return parts.length > 0 ? `${SIZE_VARIANTS_FEATURE_PREFIX} ${parts.join(' | ')}` : '';
}

export function mergeSizeVariantsIntoFeatures(
  features: string[] | undefined,
  variants: ProductVariant[],
): string[] {
  const baseFeatures = (features ?? [])
    .map((f) => (f ?? '').trim().slice(0, 160))
    .filter(
      (f) =>
        f.length > 0 &&
        !isSizeVariantsFeatureLine(f) &&
        !(variants.length > 0 && isLegacyNaturalSizeFeatureLine(f)),
    )
    .slice(0, 11);

  const encoded = encodeSizeVariantsFeature(variants);
  if (!encoded) {
    return baseFeatures;
  }
  return [...baseFeatures, encoded];
}

function slugifySizeToken(label: string, fallbackIndex: number): string {
  const slug = label
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  return slug || `t${fallbackIndex + 1}`;
}

function parseExplicitSizeVariantsFromFeatures(product: Product): ProductVariant[] {
  if (!Array.isArray(product.features)) return [];
  const line = product.features.find((f) => isSizeVariantsFeatureLine(f));
  if (!line) return [];

  const rawBody = line.trim().slice(SIZE_VARIANTS_FEATURE_PREFIX.length).trim();
  if (!rawBody) return [];

  const basePrice = Math.max(0, Math.round(Number(product.priceClp) || 0));
  const baseSku = (product.sku || 'FIO').trim();
  const segments = rawBody
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);

  const parsed: ProductVariant[] = [];
  segments.forEach((seg, idx) => {
    const match = seg.match(/^(.+?)\s*\((\d+)\)$/);
    const name = (match ? match[1] : seg).trim();
    if (!name) return;
    const stock = match ? Math.max(0, Math.round(Number(match[2]) || 0)) : 0;
    const slug = slugifySizeToken(name, idx);
    const skuSuffix = slug.replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 8) || `T${idx + 1}`;
    parsed.push({
      id: `${product.id}-sz-${slug}`,
      name,
      sku: `${baseSku}-${skuSuffix}`,
      priceClp: basePrice,
      stock,
      imageIndex: 0,
    });
  });

  return parsed;
}

function parseLegacyNaturalSizeVariantsFromFeatures(product: Product): ProductVariant[] {
  if (!Array.isArray(product.features)) return [];
  const line = product.features.find((f) => isLegacyNaturalSizeFeatureLine(f));
  if (!line) return [];

  const matches = line.match(/\b(XXS|XS|S|M|L|XL|Única|Unica)\b/gi);
  if (!matches || matches.length === 0) return [];

  const uniqueTokens: string[] = [];
  for (const token of matches) {
    const normalized =
      token.toLowerCase() === 'unica' || token.toLowerCase() === 'única'
        ? 'Talla Única'
        : `Talla ${token.toUpperCase()}`;
    if (!uniqueTokens.includes(normalized)) {
      uniqueTokens.push(normalized);
    }
  }

  if (uniqueTokens.length === 0) return [];

  const total = Math.max(0, Math.round(Number(product.stock) || 0));
  const basePrice = Math.max(0, Math.round(Number(product.priceClp) || 0));
  const baseSku = (product.sku || 'FIO').trim();
  const count = uniqueTokens.length;
  const basePerSize = Math.floor(total / count);
  const remainder = total % count;

  return uniqueTokens.map((name, idx) => {
    const slug = slugifySizeToken(name, idx);
    const skuSuffix = slug.replace(/^talla-/, '').toUpperCase().slice(0, 8) || `T${idx + 1}`;
    return {
      id: `${product.id}-sz-${slug}`,
      name,
      sku: `${baseSku}-${skuSuffix}`,
      priceClp: basePrice,
      stock: basePerSize + (idx < remainder ? 1 : 0),
      imageIndex: 0,
    };
  });
}

export function getProductSizeVariants(product: Product): ProductVariant[] {
  if (product.variants && product.variants.length > 0) {
    return product.variants;
  }
  const explicitFromFeatures = parseExplicitSizeVariantsFromFeatures(product);
  if (explicitFromFeatures.length > 0) {
    return explicitFromFeatures;
  }
  const naturalFromFeatures = parseLegacyNaturalSizeVariantsFromFeatures(product);
  if (naturalFromFeatures.length > 0) {
    return naturalFromFeatures;
  }

  const total = Math.max(0, Math.round(Number(product.stock) || 0));
  const basePrice = Math.max(0, Math.round(Number(product.priceClp) || 0));
  const baseSku = (product.sku || 'FIO').trim();
  const sStock = Math.ceil(total / 3);
  const mStock = Math.ceil(Math.max(0, total - sStock) / 2);
  const lStock = Math.max(0, total - sStock - mStock);

  return [
    {
      id: `${product.id}-talla-s`,
      name: 'Talla S',
      sku: `${baseSku}-S`,
      priceClp: basePrice,
      stock: sStock,
      imageIndex: 0,
    },
    {
      id: `${product.id}-talla-m`,
      name: 'Talla M',
      sku: `${baseSku}-M`,
      priceClp: basePrice,
      stock: mStock,
      imageIndex: 0,
    },
    {
      id: `${product.id}-talla-l`,
      name: 'Talla L',
      sku: `${baseSku}-L`,
      priceClp: basePrice,
      stock: lStock,
      imageIndex: 0,
    },
  ];
}

export function isVariantInStock(
  variant: Pick<ProductVariant, 'stock'> | null | undefined,
): boolean {
  return Boolean(variant && Number.isFinite(variant.stock) && variant.stock > 0);
}

export function getEffectiveProductStock(product: Product): number {
  if (product.variants && product.variants.length > 0) {
    return product.variants.reduce((sum, v) => sum + Math.max(0, Number(v.stock) || 0), 0);
  }
  const explicitFromFeatures = parseExplicitSizeVariantsFromFeatures(product);
  if (explicitFromFeatures.length > 0) {
    return explicitFromFeatures.reduce((sum, v) => sum + Math.max(0, Number(v.stock) || 0), 0);
  }
  return Math.max(0, Number(product.stock) || 0);
}

export function getEffectiveProductPriceRange(product: Product): {
  minPriceClp: number;
  maxPriceClp: number;
  hasRange: boolean;
} {
  if (product.variants && product.variants.length > 0) {
    const prices = product.variants.map((v) => Math.max(0, Number(v.priceClp) || 0));
    const minPriceClp = Math.min(...prices);
    const maxPriceClp = Math.max(...prices);
    return { minPriceClp, maxPriceClp, hasRange: minPriceClp !== maxPriceClp };
  }
  const base = Math.max(0, Number(product.priceClp) || 0);
  return { minPriceClp: base, maxPriceClp: base, hasRange: false };
}

export function resolveSelectedVariant(
  product: Product,
  variantId?: string | null,
): ProductVariant | null {
  const variants = product.variants ?? [];
  if (variants.length === 0) return null;
  if (variantId) {
    const matched = variants.find((v) => v.id === variantId);
    if (matched) return matched;
  }
  return variants.find((v) => v.stock > 0) || variants[0];
}

export function resolveExplicitlySelectedVariant(
  product: Product,
  selectedVariantId?: string | null,
): ProductVariant | null {
  if (!selectedVariantId) return null;
  const variants = getProductSizeVariants(product);
  const matched = variants.find((v) => v.id === selectedVariantId);
  if (!matched || matched.stock <= 0) return null;
  return matched;
}

export function updateVariantStockInList(
  variants: ProductVariant[],
  variantId: string,
  nextStock: number,
): ProductVariant[] {
  const safeNextStock = Math.max(0, Math.round(Number(nextStock) || 0));
  return variants.map((v) =>
    v.id === variantId ? { ...v, stock: safeNextStock } : v,
  );
}

export function upsertStandardSizeVariant(
  variants: ProductVariant[],
  sizeLabel: string,
  baseSku: string,
  basePriceClp: number,
  defaultStock = 3,
): ProductVariant[] {
  const cleanLabel = sizeLabel.trim();
  if (!cleanLabel) return variants;
  const normalizedTarget = cleanLabel.toLowerCase();
  const existingIndex = variants.findIndex(
    (v) => v.name.trim().toLowerCase() === normalizedTarget,
  );
  if (existingIndex >= 0) {
    return variants;
  }
  const suffix = cleanLabel
    .replace(/^talla\s+/i, '')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(0, 8) || `T${variants.length + 1}`;
  const cleanBaseSku = (baseSku || 'FIO').trim();
  return [
    ...variants,
    {
      id: generateSafeId('talla'),
      name: cleanLabel,
      sku: `${cleanBaseSku}-${suffix}`,
      priceClp: Math.max(0, Math.round(Number(basePriceClp) || 0)),
      stock: Math.max(0, Math.round(Number(defaultStock) || 0)),
      imageIndex: 0,
    },
  ];
}

export function deductProductStockForOrderItem(
  product: Product,
  item: Pick<OrderItem, 'variantId' | 'quantity'>,
): { nextStock: number; nextVariants?: ProductVariant[] } {
  const qty = Math.max(0, Number(item.quantity) || 0);
  const effectiveVariants = getProductSizeVariants(product);
  const hasMatch = Boolean(
    item.variantId && effectiveVariants.some((v) => v.id === item.variantId),
  );
  if (hasMatch) {
    const nextVariants = effectiveVariants.map((v) =>
      v.id === item.variantId ? { ...v, stock: Math.max(0, v.stock - qty) } : v,
    );
    const nextStock = nextVariants.reduce((sum, v) => sum + Math.max(0, v.stock), 0);
    return { nextStock, nextVariants };
  }
  return { nextStock: Math.max(0, product.stock - qty) };
}

export function resolveCatalogViewMode(value: unknown): CatalogViewMode {
  return value === 'large' || value === 'compact' ? value : 'compact';
}

export function getWelcomeDiscountTier(rewards: RewardBenefit[]): {
  title: string;
  discountPercent: number;
} {
  const activeTiers = rewards
    .filter((r) => r.type === 'tier' && r.active && r.discountPercent > 0)
    .sort((a, b) => a.pointsRequired - b.pointsRequired);

  if (activeTiers.length > 0) {
    return {
      title: activeTiers[0].title,
      discountPercent: activeTiers[0].discountPercent,
    };
  }
  return {
    title: 'Nivel Esencial',
    discountPercent: 5,
  };
}

export function formatChileanWhatsAppDigits(rawPhone?: string | null): string {
  const digits = (rawPhone ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 9 && digits.startsWith('9')) {
    return `56${digits}`;
  }
  if (digits.length === 8) {
    return `569${digits}`;
  }
  return digits;
}

export function buildRawWhatsAppChatUrl(phone: string, message: string): string {
  const cleanDigits = formatChileanWhatsAppDigits(phone);
  if (!cleanDigits) return '';
  return `https://wa.me/${cleanDigits}?text=${encodeURIComponent(message)}`;
}

export function buildRawWhatsAppAppUrl(phone: string, message: string): string {
  const cleanDigits = formatChileanWhatsAppDigits(phone);
  if (!cleanDigits) return '';
  return `whatsapp://send?phone=${cleanDigits}&text=${encodeURIComponent(message)}`;
}

export function getPreferredRawWhatsAppUrl(
  phone: string,
  message: string,
  mobile = isMobileDevice(),
): string {
  return mobile ? buildRawWhatsAppAppUrl(phone, message) : buildRawWhatsAppChatUrl(phone, message);
}

export function buildAbandonedBagReminderMessage(
  bag: {
    customerName: string;
    hasAccount: boolean;
    items: Array<{ title: string; variantName?: string; quantity: number }>;
    totalClp: number;
  },
  storeName = 'FioStyle.cl',
): string {
  const greetingName = bag.customerName.trim() ? ` ${bag.customerName.trim()}` : '';
  const itemsText = bag.items
    .map((item) => {
      const variant = item.variantName ? ` [${item.variantName}]` : '';
      return `• ${item.quantity}x ${item.title}${variant}`;
    })
    .join('\n');

  const lines = [
    `Hola${greetingName}, te escribimos de ${storeName}.`,
    'Vimos que dejaste estas prendas guardadas en tu bolsa de compras:',
    '',
    itemsText,
    '',
    `Total estimado: ${formatClp(bag.totalClp)}`,
  ];

  if (!bag.hasAccount) {
    lines.push(
      'Si creas tu cuenta en nuestra tienda antes de pedir, obtienes un descuento directo inmediato en tu bolsa.',
    );
  }

  lines.push('¿Te ayudamos a coordinar tu pago y entrega cerca de tu estación de Metro?');
  return lines.join('\n');
}

export function getRecordTimeMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof value === 'object' && value !== null) {
    const maybeTs = value as { toMillis?: () => number; seconds?: number };
    if (typeof maybeTs.toMillis === 'function') return maybeTs.toMillis();
    if (typeof maybeTs.seconds === 'number') return maybeTs.seconds * 1000;
  }
  return 0;
}

export function generateRedemptionCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `FIO-${suffix}`;
}

export interface CustomerTierProgress {
  currentTier: RewardBenefit | null;
  nextTier: RewardBenefit | null;
  pointsRemaining: number;
  progressPercent: number;
}

export function getNextCustomerTierProgress(
  points: number,
  rewards: RewardBenefit[],
): CustomerTierProgress {
  const safePoints = Math.max(0, Number.isFinite(points) ? Math.floor(points) : 0);
  const activeTiers = rewards
    .filter((r) => r.type === 'tier' && r.active)
    .sort((a, b) => a.pointsRequired - b.pointsRequired);

  if (activeTiers.length === 0) {
    return { currentTier: null, nextTier: null, pointsRemaining: 0, progressPercent: 100 };
  }

  let currentIndex = 0;
  for (let i = 0; i < activeTiers.length; i++) {
    if (safePoints >= activeTiers[i].pointsRequired) {
      currentIndex = i;
    }
  }

  const currentTier = activeTiers[currentIndex];
  const nextTier = activeTiers[currentIndex + 1] ?? null;
  if (!nextTier) {
    return {
      currentTier,
      nextTier: null,
      pointsRemaining: 0,
      progressPercent: 100,
    };
  }

  const floorPts = currentTier.pointsRequired;
  const span = Math.max(1, nextTier.pointsRequired - floorPts);
  const gainedInSpan = Math.max(0, safePoints - floorPts);
  const progressPercent = Math.min(100, Math.round((gainedInSpan / span) * 100));
  const pointsRemaining = Math.max(0, nextTier.pointsRequired - safePoints);

  return {
    currentTier,
    nextTier,
    pointsRemaining,
    progressPercent,
  };
}

export interface RedeemablePerkEvaluation {
  reward: RewardBenefit;
  canRedeem: boolean;
  pointsMissing: number;
  progressPercent: number;
}

export function evaluateRedeemablePerks(
  points: number,
  rewards: RewardBenefit[],
): RedeemablePerkEvaluation[] {
  const safePoints = Math.max(0, Number.isFinite(points) ? Math.floor(points) : 0);
  return rewards
    .filter((r) => r.type === 'perk' && r.active)
    .sort((a, b) => a.pointsRequired - b.pointsRequired || a.sortOrder - b.sortOrder)
    .map((reward) => {
      const req = Math.max(0, reward.pointsRequired);
      const canRedeem = safePoints >= req;
      const pointsMissing = Math.max(0, req - safePoints);
      const progressPercent =
        req <= 0 ? 100 : Math.min(100, Math.round((safePoints / req) * 100));
      return { reward, canRedeem, pointsMissing, progressPercent };
    });
}

export interface CustomerOrderPartition {
  completedPurchases: Order[];
  pendingOrders: Order[];
  cancelledOrders: Order[];
  totalSpentClp: number;
  pointsEarnedConfirmed: number;
  pointsPendingConfirmation: number;
}

export function partitionCustomerOrders(
  orders: Order[],
  pointsPerThousandClp = 1,
): CustomerOrderPartition {
  const completedPurchases: Order[] = [];
  const pendingOrders: Order[] = [];
  const cancelledOrders: Order[] = [];

  for (const order of orders) {
    if (order.status === 'confirmado' || order.status === 'entregado') {
      completedPurchases.push(order);
    } else if (order.status === 'pendiente') {
      pendingOrders.push(order);
    } else {
      cancelledOrders.push(order);
    }
  }

  const totalSpentClp = completedPurchases.reduce(
    (sum, o) => sum + Math.max(0, o.totalClp),
    0,
  );
  const pointsEarnedConfirmed = completedPurchases.reduce(
    (sum, o) => sum + calculatePointsEarned(o.totalClp, pointsPerThousandClp),
    0,
  );
  const pointsPendingConfirmation = pendingOrders.reduce(
    (sum, o) => sum + calculatePointsEarned(o.totalClp, pointsPerThousandClp),
    0,
  );

  return {
    completedPurchases,
    pendingOrders,
    cancelledOrders,
    totalSpentClp,
    pointsEarnedConfirmed,
    pointsPendingConfirmation,
  };
}

export function calculateBagDiscountSummary(
  items: CartItem[],
  tierDiscountPercent = 0,
  appliedRedemption: Pick<
    RewardRedemption,
    'discountPercent' | 'discountAmountClp' | 'rewardTitle' | 'code'
  > | null = null,
): {
  itemCount: number;
  subtotalClp: number;
  tierDiscountClp: number;
  redemptionDiscountClp: number;
  discountClp: number;
  totalClp: number;
} {
  const base = calculateCartTotals(items, tierDiscountPercent, 0);
  const tierDiscountClp = base.discountClp;
  if (!appliedRedemption || base.subtotalClp <= 0) {
    return {
      itemCount: base.itemCount,
      subtotalClp: base.subtotalClp,
      tierDiscountClp,
      redemptionDiscountClp: 0,
      discountClp: tierDiscountClp,
      totalClp: base.totalClp,
    };
  }

  const remainingAfterTier = Math.max(0, base.subtotalClp - tierDiscountClp);
  const pctVoucher =
    appliedRedemption.discountPercent > 0
      ? Math.round((remainingAfterTier * Math.min(appliedRedemption.discountPercent, 100)) / 100)
      : 0;
  const fixedVoucher = Math.max(0, Math.round(appliedRedemption.discountAmountClp));
  const rawVoucher = Math.max(pctVoucher, fixedVoucher);
  const redemptionDiscountClp = Math.min(remainingAfterTier, rawVoucher);
  const discountClp = Math.min(base.subtotalClp, tierDiscountClp + redemptionDiscountClp);
  const totalClp = Math.max(0, base.subtotalClp - discountClp);

  return {
    itemCount: base.itemCount,
    subtotalClp: base.subtotalClp,
    tierDiscountClp,
    redemptionDiscountClp,
    discountClp,
    totalClp,
  };
}

export function calculateCheckoutSummary(
  bagSummary: {
    itemCount: number;
    subtotalClp: number;
    tierDiscountClp: number;
    redemptionDiscountClp: number;
    discountClp: number;
    totalClp: number;
  },
  deliveryType: DeliveryType,
  config?: Pick<StoreConfig, 'metroDeliveryFeeClp'> | null,
): {
  itemCount: number;
  subtotalClp: number;
  tierDiscountClp: number;
  redemptionDiscountClp: number;
  discountClp: number;
  deliveryFeeClp: number;
  totalClp: number;
} {
  const deliveryFeeClp =
    bagSummary.subtotalClp > 0 ? calculateDeliveryFeeClp(deliveryType, config) : 0;
  return {
    ...bagSummary,
    deliveryFeeClp,
    totalClp: bagSummary.totalClp + deliveryFeeClp,
  };
}

export const LOCAL_ORDER_BACKUPS_STORAGE_KEY = 'fiostyle_local_order_backups_v1';

export interface LocalOrderBackupEntry {
  orderNumber: string;
  userId: string;
  customerName: string;
  customerPhone: string;
  totalClp: number;
  paymentMethod: Order['paymentMethod'];
  deliveryType?: DeliveryType;
  metroStation: string;
  deliveryDate: string;
  deliveryTime: string;
  savedAtIso: string;
}

export function appendLocalOrderBackup(
  existingRaw: string | null,
  order: Pick<
    Order,
    | 'orderNumber'
    | 'userId'
    | 'customerName'
    | 'customerPhone'
    | 'totalClp'
    | 'paymentMethod'
    | 'deliveryType'
    | 'metroStation'
    | 'deliveryDate'
    | 'deliveryTime'
  >,
  nowIso = new Date().toISOString(),
  maxEntries = 20,
): string {
  let existing: LocalOrderBackupEntry[] = [];
  if (existingRaw) {
    try {
      const parsed = JSON.parse(existingRaw);
      if (Array.isArray(parsed)) {
        existing = parsed.filter(
          (entry): entry is LocalOrderBackupEntry =>
            typeof entry === 'object' && entry !== null && typeof entry.orderNumber === 'string',
        );
      }
    } catch {
      existing = [];
    }
  }

  const nextEntry: LocalOrderBackupEntry = {
    orderNumber: order.orderNumber,
    userId: order.userId,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    totalClp: order.totalClp,
    paymentMethod: order.paymentMethod,
    ...(order.deliveryType ? { deliveryType: order.deliveryType } : {}),
    metroStation: order.metroStation,
    deliveryDate: order.deliveryDate,
    deliveryTime: order.deliveryTime,
    savedAtIso: nowIso,
  };

  const deduped = existing.filter((entry) => entry.orderNumber !== nextEntry.orderNumber);
  return JSON.stringify([nextEntry, ...deduped].slice(0, Math.max(1, maxEntries)));
}

export interface BestSellerEntry {
  product: Product;
  rank: number;
  unitsSold: number;
}

export function getBestSellerProducts(
  products: Product[],
  orders: Array<Pick<Order, 'status' | 'items'>> = [],
  limit = 4,
): BestSellerEntry[] {
  const safeLimit = Math.max(0, Math.trunc(limit));
  if (safeLimit === 0) return [];

  const unitsByProductId = new Map<string, number>();
  for (const order of orders) {
    if (order.status === 'cancelado') continue;
    for (const item of order.items ?? []) {
      const qty = Math.max(0, Math.round(Number(item.quantity) || 0));
      if (!item.productId || qty <= 0) continue;
      unitsByProductId.set(item.productId, (unitsByProductId.get(item.productId) ?? 0) + qty);
    }
  }

  return products
    .map((product, index) => ({
      product,
      index,
      inStock: getEffectiveProductStock(product) > 0,
      unitsSold: unitsByProductId.get(product.id) ?? 0,
    }))
    .filter((entry) => entry.product.active)
    .sort((a, b) => {
      const stockDiff = Number(b.inStock) - Number(a.inStock);
      if (stockDiff !== 0) return stockDiff;
      const salesDiff = b.unitsSold - a.unitsSold;
      if (salesDiff !== 0) return salesDiff;
      const featuredDiff = Number(b.product.featured) - Number(a.product.featured);
      if (featuredDiff !== 0) return featuredDiff;
      return a.index - b.index;
    })
    .slice(0, safeLimit)
    .map((entry, idx) => ({
      product: entry.product,
      rank: idx + 1,
      unitsSold: entry.unitsSold,
    }));
}

export function resolveBestSellerCardImage(
  product: Pick<Product, 'images'>,
  isSpotlighted: boolean,
): string {
  const validImages = (product.images ?? []).filter(
    (img) => typeof img === 'string' && img.trim().length > 0,
  );
  if (validImages.length === 0) return '';
  if (isSpotlighted && validImages.length > 1) {
    return validImages[1];
  }
  return validImages[0];
}

