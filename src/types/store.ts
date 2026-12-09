export const ADMIN_EMAILS: readonly string[] = [
  'ostosjesus8@gmail.com',
  'gutierrezfiorela654@gmail.com',
  'victornac38@gmail.com',
  'carmenvherrera01@gmail.com',
];

export type StoreThemeId =
  | 'fiostyle-espresso'
  | 'compras-premium'
  | 'moda-rosa'
  | 'azul-marino';

export const STORE_THEME_IDS: readonly StoreThemeId[] = [
  'fiostyle-espresso',
  'compras-premium',
  'moda-rosa',
  'azul-marino',
];

export const SCHEMA_LIMITS = {
  PRODUCT_TITLE_MAX: 120,
  PRODUCT_SKU_MAX: 40,
  PRODUCT_CATEGORY_MAX: 40,
  PRODUCT_DESC_MAX: 1200,
  PRODUCT_FEATURES_MAX: 12,
  PRODUCT_FEATURE_LEN_MAX: 160,
  PRODUCT_IMAGES_MAX: 6,
  PRODUCT_VARIANTS_MAX: 24,
  PRODUCT_IMAGE_STR_MAX: 175000,
  ORDER_ITEMS_MAX: 25,
  NOTES_MAX: 300,
  POLICY_MAX: 6000,
  METRO_POLICY_MAX: 4000,
  INSTAGRAM_CAPTION_MAX: 500,
  REWARD_TITLE_MAX: 100,
  REWARD_DESC_MAX: 400,
  FINANCE_DESC_MAX: 240,
} as const;

export type CatalogViewMode = 'large' | 'compact';
export type ProductCategory = 'Todos' | 'Tops' | 'Blusas' | 'Vestidos' | 'Básicos';

export interface ProductVariant {
  id: string;
  name: string;
  sku: string;
  priceClp: number;
  stock: number;
  colorHex?: string;
  imageIndex?: number;
}

export interface Product {
  id: string;
  title: string;
  sku: string;
  category: string;
  description: string;
  features: string[];
  priceClp: number;
  stock: number;
  minStock: number;
  images: string[];
  variants?: ProductVariant[];
  featured: boolean;
  active: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductCost {
  productId: string;
  unitCostClp: number;
  supplier: string;
  updatedAt?: unknown;
}

export type WhatsAppRoutingMode = 'manual_primary' | 'manual_secondary' | 'schedule';

export type DeliveryType = 'usach' | 'metro';

export interface StoreConfig {
  storeName: string;
  instagramHandle: string;
  whatsappNumber: string;
  whatsappPrimaryLabel?: string;
  whatsappSecondaryNumber?: string;
  whatsappSecondaryLabel?: string;
  whatsappRoutingMode?: WhatsAppRoutingMode;
  whatsappScheduleSecondaryStart?: string;
  whatsappScheduleSecondaryEnd?: string;
  bankTransferInstructions: string;
  warrantyPolicy: string;
  returnsPolicy: string;
  metroDeliveryPolicy: string;
  metroDeliveryFeeClp?: number;
  pointsPerThousandClp: number;
  themeId?: StoreThemeId;
  updatedAt?: unknown;
}

export interface RewardBenefit {
  id: string;
  title: string;
  description: string;
  type: 'tier' | 'perk';
  pointsRequired: number;
  discountPercent: number;
  discountAmountClp: number;
  active: boolean;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type RewardRedemptionStatus = 'disponible' | 'usada' | 'expirada';

export interface RewardRedemption {
  id: string;
  userId: string;
  rewardId: string;
  rewardTitle: string;
  code: string;
  pointsSpent: number;
  discountPercent: number;
  discountAmountClp: number;
  status: RewardRedemptionStatus;
  usedOrderNumber: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InstagramPost {
  id: string;
  caption: string;
  imageUrl: string;
  permalink: string;
  linkedProductId: string;
  likesCount: number;
  featured: boolean;
  publishedLabel: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  phone: string;
  preferredMetroStation: string;
  role: 'customer' | 'admin';
  points: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CartItem {
  productId: string;
  variantId?: string;
  variantName?: string;
  title: string;
  sku: string;
  priceClp: number;
  quantity: number;
  maxStock: number;
  image: string;
}

export type PaymentMethod = 'transferencia' | 'efectivo';
export type OrderStatus = 'pendiente' | 'confirmado' | 'entregado' | 'cancelado';

export interface OrderItem {
  productId: string;
  variantId?: string;
  variantName?: string;
  title: string;
  sku: string;
  priceClp: number;
  quantity: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  items: OrderItem[];
  subtotalClp: number;
  discountClp: number;
  totalClp: number;
  paymentMethod: PaymentMethod;
  deliveryType?: DeliveryType;
  deliveryFeeClp?: number;
  metroStation: string;
  deliveryDate: string;
  deliveryTime: string;
  deliveryNotes: string;
  exactPayment: boolean;
  cashBillAmountClp: number;
  changeDueClp: number;
  status: OrderStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ShoppingBagStatus = 'abierta' | 'contactada' | 'concretada' | 'vacia';

export interface ShoppingBagRecord {
  id: string;
  sessionToken: string;
  userId: string;
  hasAccount: boolean;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  items: OrderItem[];
  itemCount: number;
  subtotalClp: number;
  discountClp: number;
  totalClp: number;
  paymentMethod: PaymentMethod;
  metroStation: string;
  convertedOrderNumber: string;
  status: ShoppingBagStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type FinanceEntryType = 'ingreso' | 'gasto';

export interface FinanceEntry {
  id: string;
  type: FinanceEntryType;
  category: string;
  description: string;
  amountClp: number;
  dateIso: string;
  referenceOrderId: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CheckoutFormInput {
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  paymentMethod: PaymentMethod;
  deliveryType: DeliveryType;
  metroStation: string;
  deliveryDate: string;
  deliveryTime: string;
  deliveryNotes: string;
  exactPayment: boolean;
  cashBillAmountClp: number;
}

export interface CheckoutValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof CheckoutFormInput | 'cart', string>>;
  changeDueClp: number;
}

export interface FinancialSummary {
  totalRevenueClp: number;
  totalExpensesClp: number;
  estimatedCogsClp: number;
  netProfitClp: number;
  inventoryRetailValueClp: number;
  inventoryCostValueClp: number;
  lowStockCount: number;
  pendingOrdersCount: number;
  completedOrdersCount: number;
}
