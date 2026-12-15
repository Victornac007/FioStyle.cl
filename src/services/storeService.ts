import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  DEFAULT_STORE_CONFIG,
  SEED_FINANCES,
  SEED_INSTAGRAM_POSTS,
  SEED_PRODUCT_COSTS,
  SEED_PRODUCTS,
  SEED_REWARDS,
} from '../data/seedData';
import { resolveStoreTheme } from '../data/themes';
import {
  SCHEMA_LIMITS,
  type FinanceEntry,
  type InstagramPost,
  type Order,
  type OrderStatus,
  type Product,
  type ProductCost,
  type ProductVariant,
  type RewardBenefit,
  type RewardRedemption,
  type ShoppingBagRecord,
  type ShoppingBagStatus,
  type StoreConfig,
  type UserProfile,
} from '../types/store';
import {
  calculatePointsEarned,
  deductProductStockForOrderItem,
  formatChileanWhatsAppDigits,
  generateRedemptionCode,
  generateSafeId,
  getRecordTimeMs,
  mergeSizeVariantsIntoFeatures,
  normalizeScheduleTime,
  resolveActiveWhatsAppRoute,
  resolveEffectiveWhatsAppNumber,
  resolveMetroDeliveryFeeClp,
  SECONDARY_WHATSAPP_NUMBER,
} from '../utils/storeLogic';

function clampStr(value: string, max: number): string {
  return (value ?? '').trim().slice(0, max);
}

function sanitizeSku(raw: string): string {
  const cleaned = raw.replace(/[^A-Za-z0-9_-]/g, '').slice(0, SCHEMA_LIMITS.PRODUCT_SKU_MAX);
  return cleaned.length >= 2 ? cleaned : `FIO-${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

export function subscribePublicProducts(
  isAdmin: boolean,
  onData: (products: Product[]) => void,
): Unsubscribe {
  const path = 'products';
  const q = isAdmin
    ? query(collection(db, path), limit(80))
    : query(collection(db, path), where('active', '==', true), limit(80));

  return onSnapshot(
    q,
    (snap) => {
      const items: Product[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Product, 'id'>),
      }));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeStoreConfig(onData: (config: StoreConfig | null) => void): Unsubscribe {
  const path = 'store_config/main';
  return onSnapshot(
    doc(db, 'store_config', 'main'),
    (snap) => {
      if (snap.exists()) {
        onData(snap.data() as StoreConfig);
      } else {
        onData(null);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    },
  );
}

export function subscribeRewards(
  isAdmin: boolean,
  onData: (rewards: RewardBenefit[]) => void,
): Unsubscribe {
  const path = 'rewards';
  const q = isAdmin
    ? query(collection(db, path), limit(40))
    : query(collection(db, path), where('active', '==', true), limit(40));

  return onSnapshot(
    q,
    (snap) => {
      const list: RewardBenefit[] = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<RewardBenefit, 'id'>) }))
        .sort((a, b) => a.sortOrder - b.sortOrder);
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeInstagramPosts(
  isAdmin: boolean,
  onData: (posts: InstagramPost[]) => void,
): Unsubscribe {
  const path = 'instagram_posts';
  const q = isAdmin
    ? query(collection(db, path), limit(30))
    : query(collection(db, path), where('featured', '==', true), limit(20));

  return onSnapshot(
    q,
    (snap) => {
      const list: InstagramPost[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<InstagramPost, 'id'>),
      }));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeProductCosts(
  onData: (costs: Record<string, ProductCost>) => void,
): Unsubscribe {
  const path = 'product_costs';
  const q = query(collection(db, path), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const map: Record<string, ProductCost> = {};
      snap.docs.forEach((d) => {
        map[d.id] = d.data() as ProductCost;
      });
      onData(map);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeOrders(
  userId: string,
  isAdmin: boolean,
  onData: (orders: Order[]) => void,
): Unsubscribe {
  const path = 'orders';
  const q = isAdmin
    ? query(collection(db, path), limit(100))
    : query(collection(db, path), where('userId', '==', userId), limit(50));

  return onSnapshot(
    q,
    (snap) => {
      const list: Order[] = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Order, 'id'>),
        }))
        .sort((a, b) => getRecordTimeMs(b.createdAt) - getRecordTimeMs(a.createdAt));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeShoppingBags(
  onData: (bags: ShoppingBagRecord[]) => void,
  onPermissionDenied?: (denied: boolean) => void,
): Unsubscribe {
  const path = 'shopping_bags';
  const q = query(collection(db, path), limit(100));

  return onSnapshot(
    q,
    (snap) => {
      onPermissionDenied?.(false);
      const list: ShoppingBagRecord[] = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ShoppingBagRecord, 'id'>),
        }))
        .sort((a, b) => getRecordTimeMs(b.updatedAt) - getRecordTimeMs(a.updatedAt));
      onData(list);
    },
    (error) => {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code === 'permission-denied') {
        onData([]);
        onPermissionDenied?.(true);
        return;
      }
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeFinances(onData: (entries: FinanceEntry[]) => void): Unsubscribe {
  const path = 'finances';
  const q = query(collection(db, path), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      const list: FinanceEntry[] = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<FinanceEntry, 'id'>) }))
        .sort((a, b) => (b.dateIso || '').localeCompare(a.dateIso || ''));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as UserProfile) : null);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    },
  );
}

export function subscribeRewardRedemptions(
  userId: string,
  isAdmin: boolean,
  onData: (redemptions: RewardRedemption[]) => void,
  onPermissionDenied?: (denied: boolean) => void,
): Unsubscribe {
  const path = 'reward_redemptions';
  const q = isAdmin
    ? query(collection(db, path), limit(100))
    : query(collection(db, path), where('userId', '==', userId), limit(50));

  return onSnapshot(
    q,
    (snap) => {
      onPermissionDenied?.(false);
      const list: RewardRedemption[] = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<RewardRedemption, 'id'>) }))
        .sort((a, b) => getRecordTimeMs(b.createdAt) - getRecordTimeMs(a.createdAt));
      onData(list);
    },
    (error) => {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code === 'permission-denied') {
        onData([]);
        onPermissionDenied?.(true);
        return;
      }
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function redeemRewardWithPoints(
  uid: string,
  currentPoints: number,
  reward: RewardBenefit,
): Promise<RewardRedemption> {
  if (reward.pointsRequired <= 0 || currentPoints < reward.pointsRequired) {
    throw new Error('No tienes puntos suficientes para canjear esta promoción.');
  }

  const redemptionId = generateSafeId('red');
  const code = generateRedemptionCode();
  const path = `reward_redemptions/${redemptionId}`;

  const docPayload = {
    userId: uid,
    rewardId: reward.id,
    rewardTitle: clampStr(reward.title, SCHEMA_LIMITS.REWARD_TITLE_MAX),
    code,
    pointsSpent: Math.max(1, Math.round(reward.pointsRequired)),
    discountPercent: Math.max(0, Math.min(100, Math.round(reward.discountPercent))),
    discountAmountClp: Math.max(0, Math.round(reward.discountAmountClp)),
    status: 'disponible' as const,
    usedOrderNumber: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      points: Math.max(0, Math.round(currentPoints - reward.pointsRequired)),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'reward_redemptions', redemptionId), docPayload);
    await batch.commit();

    return {
      id: redemptionId,
      userId: uid,
      rewardId: reward.id,
      rewardTitle: docPayload.rewardTitle,
      code,
      pointsSpent: docPayload.pointsSpent,
      discountPercent: docPayload.discountPercent,
      discountAmountClp: docPayload.discountAmountClp,
      status: 'disponible',
      usedOrderNumber: '',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function markRedemptionAsUsed(
  redemptionId: string,
  orderNumber: string,
): Promise<void> {
  const path = `reward_redemptions/${redemptionId}`;
  try {
    await updateDoc(doc(db, 'reward_redemptions', redemptionId), {
      status: 'usada',
      usedOrderNumber: clampStr(orderNumber, 32),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelCustomerOrder(orderId: string): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status: 'cancelado',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createCustomerProfile(input: {
  uid: string;
  email: string;
  displayName: string;
  phone: string;
  preferredMetroStation: string;
  role: 'customer' | 'admin';
}): Promise<void> {
  const path = `users/${input.uid}`;
  try {
    await setDoc(doc(db, 'users', input.uid), {
      uid: input.uid,
      email: clampStr(input.email, 160),
      displayName: clampStr(input.displayName, 100) || 'Cliente',
      phone: clampStr(input.phone, 30),
      preferredMetroStation: clampStr(input.preferredMetroStation, 100),
      role: input.role,
      points: input.role === 'admin' ? 0 : 50,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCustomerProfile(
  uid: string,
  updates: { displayName: string; phone: string; preferredMetroStation: string },
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: clampStr(updates.displayName, 100),
      phone: clampStr(updates.phone, 30),
      preferredMetroStation: clampStr(updates.preferredMetroStation, 100),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function checkAdminMembership(uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function saveProductWithCost(
  adminUid: string,
  payload: {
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
  },
): Promise<string> {
  const productId = payload.id || generateSafeId('prod');
  const cleanFeatures = payload.features
    .map((f) => clampStr(f, SCHEMA_LIMITS.PRODUCT_FEATURE_LEN_MAX))
    .filter(Boolean)
    .slice(0, SCHEMA_LIMITS.PRODUCT_FEATURES_MAX);
  const cleanImages = payload.images
    .filter((img) => img && img.length <= SCHEMA_LIMITS.PRODUCT_IMAGE_STR_MAX)
    .slice(0, SCHEMA_LIMITS.PRODUCT_IMAGES_MAX);
  const cleanSku = sanitizeSku(payload.sku);

  const cleanVariants: ProductVariant[] = (payload.variants ?? [])
    .filter((v) => clampStr(v.name, 60).length > 0)
    .slice(0, SCHEMA_LIMITS.PRODUCT_VARIANTS_MAX)
    .map((v, idx) => ({
      id: v.id || generateSafeId('var'),
      name: clampStr(v.name, 60),
      sku: sanitizeSku(v.sku || `${cleanSku}-V${idx + 1}`),
      priceClp: Math.max(0, Math.round(Number(v.priceClp) || payload.priceClp)),
      stock: Math.max(0, Math.round(Number(v.stock) || 0)),
      ...(v.colorHex && /^#[0-9A-Fa-f]{6}$/.test(v.colorHex) ? { colorHex: v.colorHex } : {}),
      ...(typeof v.imageIndex === 'number' && v.imageIndex >= 0 && v.imageIndex < cleanImages.length
        ? { imageIndex: Math.trunc(v.imageIndex) }
        : {}),
    }));

  const mergedFeatures = mergeSizeVariantsIntoFeatures(cleanFeatures, cleanVariants);

  const effectiveStock =
    cleanVariants.length > 0
      ? cleanVariants.reduce((sum, v) => sum + v.stock, 0)
      : Math.max(0, Math.round(payload.stock));

  const productRef = doc(db, 'products', productId);
  const costRef = doc(db, 'product_costs', productId);

  try {
    if (payload.id) {
      await updateDoc(productRef, {
        title: clampStr(payload.title, SCHEMA_LIMITS.PRODUCT_TITLE_MAX),
        sku: cleanSku,
        category: clampStr(payload.category, SCHEMA_LIMITS.PRODUCT_CATEGORY_MAX),
        description: clampStr(payload.description, SCHEMA_LIMITS.PRODUCT_DESC_MAX),
        features: mergedFeatures,
        priceClp: Math.max(0, Math.round(payload.priceClp)),
        stock: effectiveStock,
        minStock: Math.max(0, Math.round(payload.minStock)),
        images: cleanImages,
        featured: Boolean(payload.featured),
        active: Boolean(payload.active),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(productRef, {
        title: clampStr(payload.title, SCHEMA_LIMITS.PRODUCT_TITLE_MAX),
        sku: cleanSku,
        category: clampStr(payload.category, SCHEMA_LIMITS.PRODUCT_CATEGORY_MAX),
        description: clampStr(payload.description, SCHEMA_LIMITS.PRODUCT_DESC_MAX),
        features: mergedFeatures,
        priceClp: Math.max(0, Math.round(payload.priceClp)),
        stock: effectiveStock,
        minStock: Math.max(0, Math.round(payload.minStock)),
        images: cleanImages,
        featured: Boolean(payload.featured),
        active: Boolean(payload.active),
        createdBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await setDoc(costRef, {
      productId,
      unitCostClp: Math.max(0, Math.round(payload.unitCostClp)),
      supplier: clampStr(payload.supplier, 120),
      updatedAt: serverTimestamp(),
    });
    return productId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `products/${productId}`);
  }
}

export async function updateProductQuickStock(
  productId: string,
  stock: number,
  priceClp?: number,
): Promise<void> {
  const path = `products/${productId}`;
  try {
    const updates: Record<string, unknown> = {
      stock: Math.max(0, Math.round(stock)),
      updatedAt: serverTimestamp(),
    };
    if (typeof priceClp === 'number') {
      updates.priceClp = Math.max(0, Math.round(priceClp));
    }
    await updateDoc(doc(db, 'products', productId), updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateProductFeatured(
  productId: string,
  featured: boolean,
): Promise<void> {
  const path = `products/${productId}`;
  try {
    await updateDoc(doc(db, 'products', productId), {
      featured: Boolean(featured),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateProductVariantsAndStock(
  productId: string,
  variants: ProductVariant[],
  baseSku: string,
  basePriceClp: number,
  imageCount = 1,
  currentFeatures: string[] = [],
): Promise<{ variants: ProductVariant[]; stock: number; features: string[] }> {
  const path = `products/${productId}`;
  const cleanSku = sanitizeSku(baseSku);
  const safeImageCount = Math.max(1, imageCount);
  const cleanVariants: ProductVariant[] = variants
    .filter((v) => clampStr(v.name, 60).length > 0)
    .slice(0, SCHEMA_LIMITS.PRODUCT_VARIANTS_MAX)
    .map((v, idx) => ({
      id: v.id || generateSafeId('var'),
      name: clampStr(v.name, 60),
      sku: sanitizeSku(v.sku || `${cleanSku}-T${idx + 1}`),
      priceClp: Math.max(0, Math.round(Number(v.priceClp) || basePriceClp)),
      stock: Math.max(0, Math.round(Number(v.stock) || 0)),
      ...(v.colorHex && /^#[0-9A-Fa-f]{6}$/.test(v.colorHex) ? { colorHex: v.colorHex } : {}),
      ...(typeof v.imageIndex === 'number' && v.imageIndex >= 0 && v.imageIndex < safeImageCount
        ? { imageIndex: Math.trunc(v.imageIndex) }
        : {}),
    }));
  const totalStock = cleanVariants.reduce((sum, v) => sum + v.stock, 0);
  const mergedFeatures = mergeSizeVariantsIntoFeatures(currentFeatures, cleanVariants);

  try {
    await updateDoc(doc(db, 'products', productId), {
      features: mergedFeatures,
      stock: totalStock,
      updatedAt: serverTimestamp(),
    });
    return { variants: cleanVariants, stock: totalStock, features: mergedFeatures };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProductAndCost(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
    await deleteDoc(doc(db, 'product_costs', productId)).catch(() => undefined);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveStoreConfig(config: StoreConfig): Promise<{ rulesSyncPending?: boolean }> {
  const path = 'store_config/main';
  const primaryNumber = resolveEffectiveWhatsAppNumber(config.whatsappNumber).slice(0, 20);
  const secondaryDigits = formatChileanWhatsAppDigits(
    config.whatsappSecondaryNumber || SECONDARY_WHATSAPP_NUMBER,
  );
  const secondaryNumber = (secondaryDigits || SECONDARY_WHATSAPP_NUMBER).slice(0, 20);
  const routingMode =
    config.whatsappRoutingMode === 'manual_secondary' ||
    config.whatsappRoutingMode === 'schedule' ||
    config.whatsappRoutingMode === 'manual_primary'
      ? config.whatsappRoutingMode
      : 'manual_primary';
  const scheduleStart = normalizeScheduleTime(config.whatsappScheduleSecondaryStart, '14:00');
  const scheduleEnd = normalizeScheduleTime(config.whatsappScheduleSecondaryEnd, '21:00');

  const basePayload = {
    storeName: clampStr(config.storeName, 80) || 'FioStyle.cl',
    instagramHandle: clampStr(config.instagramHandle, 60) || '@fiostyle.cl',
    whatsappNumber: primaryNumber,
    bankTransferInstructions: clampStr(config.bankTransferInstructions, 1500),
    warrantyPolicy: clampStr(config.warrantyPolicy, SCHEMA_LIMITS.POLICY_MAX),
    returnsPolicy: clampStr(config.returnsPolicy, SCHEMA_LIMITS.POLICY_MAX),
    metroDeliveryPolicy: clampStr(config.metroDeliveryPolicy, SCHEMA_LIMITS.METRO_POLICY_MAX),
    pointsPerThousandClp: Math.max(0, Math.min(100, Number(config.pointsPerThousandClp) || 1)),
    themeId: resolveStoreTheme(config.themeId),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'store_config', 'main'), {
      ...basePayload,
      metroDeliveryFeeClp: resolveMetroDeliveryFeeClp(config),
      whatsappPrimaryLabel: clampStr(config.whatsappPrimaryLabel || 'Contacto 1', 60) || 'Contacto 1',
      whatsappSecondaryNumber: secondaryNumber,
      whatsappSecondaryLabel:
        clampStr(config.whatsappSecondaryLabel || 'Contacto 2', 60) || 'Contacto 2',
      whatsappRoutingMode: routingMode,
      whatsappScheduleSecondaryStart: scheduleStart,
      whatsappScheduleSecondaryEnd: scheduleEnd,
    });
    return { rulesSyncPending: false };
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code === 'permission-denied') {
      try {
        const activeRoute = resolveActiveWhatsAppRoute({
          ...config,
          whatsappNumber: primaryNumber,
          whatsappSecondaryNumber: secondaryNumber,
          whatsappRoutingMode: routingMode,
          whatsappScheduleSecondaryStart: scheduleStart,
          whatsappScheduleSecondaryEnd: scheduleEnd,
        });
        await setDoc(doc(db, 'store_config', 'main'), {
          ...basePayload,
          whatsappNumber: activeRoute.number.slice(0, 20),
        });
        return { rulesSyncPending: true };
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.WRITE, path);
      }
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveRewardBenefit(reward: Omit<RewardBenefit, 'createdAt' | 'updatedAt'> & { isNew?: boolean }): Promise<void> {
  const rewardId = reward.id || generateSafeId('rew');
  const path = `rewards/${rewardId}`;
  try {
    if (reward.isNew) {
      await setDoc(doc(db, 'rewards', rewardId), {
        title: clampStr(reward.title, SCHEMA_LIMITS.REWARD_TITLE_MAX),
        description: clampStr(reward.description, SCHEMA_LIMITS.REWARD_DESC_MAX),
        type: reward.type,
        pointsRequired: Math.max(0, Math.round(reward.pointsRequired)),
        discountPercent: Math.max(0, Math.min(100, Math.round(reward.discountPercent))),
        discountAmountClp: Math.max(0, Math.round(reward.discountAmountClp)),
        active: Boolean(reward.active),
        sortOrder: Math.max(0, Math.round(reward.sortOrder)),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'rewards', rewardId), {
        title: clampStr(reward.title, SCHEMA_LIMITS.REWARD_TITLE_MAX),
        description: clampStr(reward.description, SCHEMA_LIMITS.REWARD_DESC_MAX),
        type: reward.type,
        pointsRequired: Math.max(0, Math.round(reward.pointsRequired)),
        discountPercent: Math.max(0, Math.min(100, Math.round(reward.discountPercent))),
        discountAmountClp: Math.max(0, Math.round(reward.discountAmountClp)),
        active: Boolean(reward.active),
        sortOrder: Math.max(0, Math.round(reward.sortOrder)),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteRewardBenefit(rewardId: string): Promise<void> {
  const path = `rewards/${rewardId}`;
  try {
    await deleteDoc(doc(db, 'rewards', rewardId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveInstagramPost(
  post: Omit<InstagramPost, 'createdAt' | 'updatedAt'> & { isNew?: boolean },
): Promise<void> {
  const postId = post.id || generateSafeId('ig');
  const path = `instagram_posts/${postId}`;
  try {
    if (post.isNew) {
      await setDoc(doc(db, 'instagram_posts', postId), {
        caption: clampStr(post.caption, SCHEMA_LIMITS.INSTAGRAM_CAPTION_MAX),
        imageUrl: post.imageUrl.slice(0, SCHEMA_LIMITS.PRODUCT_IMAGE_STR_MAX),
        permalink: clampStr(post.permalink, 300),
        linkedProductId: clampStr(post.linkedProductId, 128),
        likesCount: Math.max(0, Math.round(post.likesCount)),
        featured: Boolean(post.featured),
        publishedLabel: clampStr(post.publishedLabel, 40) || 'Ahora',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'instagram_posts', postId), {
        caption: clampStr(post.caption, SCHEMA_LIMITS.INSTAGRAM_CAPTION_MAX),
        imageUrl: post.imageUrl.slice(0, SCHEMA_LIMITS.PRODUCT_IMAGE_STR_MAX),
        permalink: clampStr(post.permalink, 300),
        linkedProductId: clampStr(post.linkedProductId, 128),
        likesCount: Math.max(0, Math.round(post.likesCount)),
        featured: Boolean(post.featured),
        publishedLabel: clampStr(post.publishedLabel, 40) || 'Actualizado',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteInstagramPost(postId: string): Promise<void> {
  const path = `instagram_posts/${postId}`;
  try {
    await deleteDoc(doc(db, 'instagram_posts', postId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createOrderRecord(order: Omit<Order, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
  const orderId = generateSafeId('ord');
  const path = `orders/${orderId}`;
  const deliveryFeeClp =
    typeof order.deliveryFeeClp === 'number' ? Math.max(0, Math.round(order.deliveryFeeClp)) : 0;
  const baseOrderPayload = {
    orderNumber: order.orderNumber.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32),
    userId: order.userId,
    customerName: clampStr(order.customerName, 100),
    customerPhone: clampStr(order.customerPhone, 30),
    customerEmail: clampStr(order.customerEmail, 160),
    items: order.items.slice(0, SCHEMA_LIMITS.ORDER_ITEMS_MAX).map((item) => ({
      productId: item.productId,
      title: clampStr(item.title, SCHEMA_LIMITS.PRODUCT_TITLE_MAX),
      sku: clampStr(item.sku, SCHEMA_LIMITS.PRODUCT_SKU_MAX),
      priceClp: Math.max(0, Math.round(item.priceClp)),
      quantity: Math.max(1, Math.round(item.quantity)),
      ...(item.variantId ? { variantId: clampStr(item.variantId, 80) } : {}),
      ...(item.variantName ? { variantName: clampStr(item.variantName, 60) } : {}),
    })),
    subtotalClp: Math.max(0, Math.round(order.subtotalClp)),
    discountClp: Math.max(0, Math.round(order.discountClp)),
    totalClp: Math.max(0, Math.round(order.totalClp)),
    paymentMethod: order.paymentMethod,
    metroStation: clampStr(order.metroStation, 120),
    deliveryDate: clampStr(order.deliveryDate, 20),
    deliveryTime: clampStr(order.deliveryTime, 20),
    deliveryNotes: clampStr(order.deliveryNotes, SCHEMA_LIMITS.NOTES_MAX),
    exactPayment: Boolean(order.exactPayment),
    cashBillAmountClp: Math.max(0, Math.round(order.cashBillAmountClp)),
    changeDueClp: Math.max(0, Math.round(order.changeDueClp)),
    status: 'pendiente' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'orders', orderId), {
      ...baseOrderPayload,
      ...(order.deliveryType ? { deliveryType: order.deliveryType } : {}),
      ...(typeof order.deliveryFeeClp === 'number' ? { deliveryFeeClp } : {}),
    });
    return orderId;
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code === 'permission-denied') {
      try {
        const deliveryTag =
          order.deliveryType === 'usach'
            ? 'Entrega U. de Santiago (Sin recargo)'
            : order.deliveryType === 'metro'
              ? `Metro a convenir (recargo +$${deliveryFeeClp})`
              : '';
        await setDoc(doc(db, 'orders', orderId), {
          ...baseOrderPayload,
          deliveryNotes: clampStr(
            [order.deliveryNotes, deliveryTag].filter(Boolean).join(' · '),
            SCHEMA_LIMITS.NOTES_MAX,
          ),
        });
        return orderId;
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.CREATE, path);
      }
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateOrderStatusAsAdmin(
  order: Order,
  newStatus: OrderStatus,
  adminUid: string,
  products: Product[],
  pointsPerThousandClp: number,
): Promise<void> {
  const path = `orders/${order.id}`;
  try {
    await updateDoc(doc(db, 'orders', order.id), {
      status: newStatus,
      updatedAt: serverTimestamp(),
    });

    // When transitioning from pendiente -> confirmado, deduct variant/product stock and award loyalty points
    if (order.status === 'pendiente' && newStatus === 'confirmado') {
      for (const item of order.items) {
        const product = products.find((p) => p.id === item.productId);
        if (product) {
          const { nextStock, nextVariants } = deductProductStockForOrderItem(product, item);
          const nextFeatures = nextVariants
            ? mergeSizeVariantsIntoFeatures(product.features || [], nextVariants)
            : product.features || [];
          await updateDoc(doc(db, 'products', product.id), {
            stock: nextStock,
            features: nextFeatures,
            updatedAt: serverTimestamp(),
          });
        }
      }

      if (order.userId && order.userId !== 'guest' && order.userId !== adminUid) {
        const userSnap = await getDoc(doc(db, 'users', order.userId));
        if (userSnap.exists()) {
          const currentPoints = Number((userSnap.data() as UserProfile).points) || 0;
          const earned = calculatePointsEarned(order.totalClp, pointsPerThousandClp);
          if (earned > 0) {
            await updateDoc(doc(db, 'users', order.userId), {
              points: currentPoints + earned,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function upsertShoppingBagSession(
  bagId: string,
  isCreatedInCloud: boolean,
  payload: Omit<ShoppingBagRecord, 'id' | 'createdAt' | 'updatedAt'>,
): Promise<{ createdNewId?: string }> {
  const sanitizedItems = payload.items.slice(0, SCHEMA_LIMITS.ORDER_ITEMS_MAX).map((item) => ({
    productId: item.productId,
    title: clampStr(item.title, SCHEMA_LIMITS.PRODUCT_TITLE_MAX),
    sku: clampStr(item.sku, SCHEMA_LIMITS.PRODUCT_SKU_MAX),
    priceClp: Math.max(0, Math.round(item.priceClp)),
    quantity: Math.max(1, Math.round(item.quantity)),
    ...(item.variantId ? { variantId: clampStr(item.variantId, 80) } : {}),
    ...(item.variantName ? { variantName: clampStr(item.variantName, 60) } : {}),
  }));

  const mutableFields = {
    userId: payload.userId || 'guest',
    hasAccount: Boolean(payload.hasAccount),
    customerName: clampStr(payload.customerName, 100),
    customerPhone: clampStr(payload.customerPhone, 30),
    customerEmail: clampStr(payload.customerEmail, 160),
    items: sanitizedItems,
    itemCount: Math.max(0, Math.min(100, Math.round(payload.itemCount))),
    subtotalClp: Math.max(0, Math.round(payload.subtotalClp)),
    discountClp: Math.max(0, Math.round(payload.discountClp)),
    totalClp: Math.max(0, Math.round(payload.totalClp)),
    paymentMethod: payload.paymentMethod === 'efectivo' ? 'efectivo' : 'transferencia',
    metroStation: clampStr(payload.metroStation, 120),
    convertedOrderNumber: clampStr(payload.convertedOrderNumber, 32),
    status: payload.status,
  };

  if (!isCreatedInCloud) {
    await setDoc(doc(db, 'shopping_bags', bagId), {
      sessionToken: payload.sessionToken,
      ...mutableFields,
      status: 'abierta',
      convertedOrderNumber: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {};
  }

  try {
    await updateDoc(doc(db, 'shopping_bags', bagId), {
      ...mutableFields,
      updatedAt: serverTimestamp(),
    });
    return {};
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code === 'not-found' && payload.status === 'abierta') {
      const freshBagId = generateSafeId('bag');
      await setDoc(doc(db, 'shopping_bags', freshBagId), {
        sessionToken: payload.sessionToken,
        ...mutableFields,
        status: 'abierta',
        convertedOrderNumber: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { createdNewId: freshBagId };
    }
    throw error;
  }
}

export async function updateShoppingBagStatusAsAdmin(
  bagId: string,
  status: ShoppingBagStatus,
): Promise<void> {
  const path = `shopping_bags/${bagId}`;
  try {
    await updateDoc(doc(db, 'shopping_bags', bagId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteShoppingBagAsAdmin(bagId: string): Promise<void> {
  const path = `shopping_bags/${bagId}`;
  try {
    await deleteDoc(doc(db, 'shopping_bags', bagId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addFinanceEntry(
  adminUid: string,
  entry: {
    type: 'ingreso' | 'gasto';
    category: string;
    description: string;
    amountClp: number;
    dateIso: string;
    referenceOrderId?: string;
  },
): Promise<void> {
  const entryId = generateSafeId('fin');
  const path = `finances/${entryId}`;
  try {
    await setDoc(doc(db, 'finances', entryId), {
      type: entry.type,
      category: clampStr(entry.category, 60),
      description: clampStr(entry.description, SCHEMA_LIMITS.FINANCE_DESC_MAX),
      amountClp: Math.max(1, Math.round(entry.amountClp)),
      dateIso: clampStr(entry.dateIso, 20),
      referenceOrderId: clampStr(entry.referenceOrderId || '', 128),
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteFinanceEntry(entryId: string): Promise<void> {
  const path = `finances/${entryId}`;
  try {
    await deleteDoc(doc(db, 'finances', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedInitialStoreDataAsAdmin(adminUid: string): Promise<void> {
  const path = 'batch_seed';
  try {
    const batch = writeBatch(db);

    batch.set(doc(db, 'store_config', 'main'), {
      ...DEFAULT_STORE_CONFIG,
      updatedAt: serverTimestamp(),
    });

    for (const product of SEED_PRODUCTS) {
      const { id, variants, ...rest } = product;
      batch.set(doc(db, 'products', id), {
        ...rest,
        features: mergeSizeVariantsIntoFeatures(rest.features, variants || []),
        createdBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const cost = SEED_PRODUCT_COSTS[id];
      if (cost) {
        batch.set(doc(db, 'product_costs', id), {
          ...cost,
          updatedAt: serverTimestamp(),
        });
      }
    }

    for (const reward of SEED_REWARDS) {
      const { id, ...rest } = reward;
      batch.set(doc(db, 'rewards', id), {
        ...rest,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const post of SEED_INSTAGRAM_POSTS) {
      const { id, ...rest } = post;
      batch.set(doc(db, 'instagram_posts', id), {
        ...rest,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const entry of SEED_FINANCES) {
      const { id, ...rest } = entry;
      batch.set(doc(db, 'finances', id), {
        ...rest,
        createdBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
