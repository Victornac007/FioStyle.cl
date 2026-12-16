import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { MotionConfig } from 'motion/react';
import { AuthAccountModal } from './components/AuthAccountModal';
import { CartDrawer } from './components/CartDrawer';
import { CustomerProfileView } from './components/CustomerProfileView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/Navbar';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProductDetailModal } from './components/ProductDetailModal';
import { StorefrontView } from './components/StorefrontView';
import { AdminDashboard } from './components/admin/AdminDashboard';
import {
  DEFAULT_STORE_CONFIG,
  SEED_FINANCES,
  SEED_PRODUCT_COSTS,
  SEED_PRODUCTS,
  SEED_REWARDS,
} from './data/seedData';
import {
  auth,
  isVerifiedAdminEmail,
  signInWithGooglePopup,
  signOutUser,
} from './lib/firebase';
import {
  addFinanceEntry,
  cancelCustomerOrder,
  checkAdminMembership,
  createCustomerProfile,
  createOrderRecord,
  deleteFinanceEntry,
  deleteProductAndCost,
  deleteRewardBenefit,
  deleteShoppingBagAsAdmin,
  fetchUserProfile,
  markRedemptionAsUsed,
  redeemRewardWithPoints,
  saveProductWithCost,
  saveRewardBenefit,
  saveStoreConfig,
  seedInitialStoreDataAsAdmin,
  subscribeFinances,
  subscribeOrders,
  subscribeProductCosts,
  subscribePublicProducts,
  subscribeRewardRedemptions,
  subscribeRewards,
  subscribeShoppingBags,
  subscribeStoreConfig,
  subscribeUserProfile,
  updateCustomerProfile,
  updateOrderStatusAsAdmin,
  updateProductFeatured,
  updateProductQuickStock,
  updateProductVariantsAndStock,
  updateShoppingBagStatusAsAdmin,
  upsertShoppingBagSession,
} from './services/storeService';
import type {
  CartItem,
  DeliveryType,
  FinanceEntry,
  Order,
  PaymentMethod,
  Product,
  ProductCost,
  ProductVariant,
  RewardBenefit,
  RewardRedemption,
  ShoppingBagRecord,
  StoreConfig,
  StoreThemeId,
  UserProfile,
} from './types/store';
import {
  isValidColorMode,
  isValidStoreThemeId,
  resolveInitialColorMode,
  resolveStoreTheme,
  type ColorMode,
} from './data/themes';
import {
  appendLocalOrderBackup,
  calculateBagDiscountSummary,
  calculateCheckoutSummary,
  formatChileanWhatsAppDigits,
  generateSafeId,
  getCartItemKey,
  getCustomerTier,
  getWelcomeDiscountTier,
  LOCAL_ORDER_BACKUPS_STORAGE_KEY,
  mergeSizeVariantsIntoFeatures,
  resolveEffectiveWhatsAppNumber,
  resolveMetroDeliveryFeeClp,
  SECONDARY_WHATSAPP_NUMBER,
  USACH_DELIVERY_LABEL,
} from './utils/storeLogic';

interface BagSessionMeta {
  bagId: string;
  sessionToken: string;
  syncedInCloud: boolean;
}

interface CheckoutBagDraft {
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  paymentMethod: PaymentMethod;
  deliveryType: DeliveryType;
  metroStation: string;
}

function createFreshBagSession(): BagSessionMeta {
  const randomSuffix = Math.random().toString(36).slice(2, 12);
  return {
    bagId: generateSafeId('bag'),
    sessionToken: `tok_${Date.now().toString(36)}_${randomSuffix}_fiostyle`,
    syncedInCloud: false,
  };
}

function loadStoredBagSession(): BagSessionMeta {
  if (typeof window === 'undefined') return createFreshBagSession();
  try {
    const raw = window.localStorage.getItem('fiostyle_bag_session');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<BagSessionMeta>;
      if (
        typeof parsed.bagId === 'string' &&
        /^[a-zA-Z0-9_-]{4,128}$/.test(parsed.bagId) &&
        typeof parsed.sessionToken === 'string' &&
        /^[a-zA-Z0-9_-]{16,64}$/.test(parsed.sessionToken)
      ) {
        return {
          bagId: parsed.bagId,
          sessionToken: parsed.sessionToken,
          syncedInCloud: Boolean(parsed.syncedInCloud),
        };
      }
    }
  } catch {
    // Ignore storage error
  }
  return createFreshBagSession();
}

function loadStoredCartItems(): CartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem('fiostyle_cart_items');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CartItem =>
        Boolean(item) &&
        typeof item.productId === 'string' &&
        typeof item.title === 'string' &&
        typeof item.priceClp === 'number' &&
        typeof item.quantity === 'number' &&
        item.quantity > 0,
    );
  } catch {
    return [];
  }
}

function StoreApp() {
  // Auth state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [needsRegistration, setNeedsRegistration] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Live Firestore collections (fallback gracefully to deterministic seed data until admin seeds cloud)
  const [cloudProducts, setCloudProducts] = useState<Product[]>([]);
  const [localProductOverrides, setLocalProductOverrides] = useState<Record<string, Product>>({});
  const [cloudProductCosts, setCloudProductCosts] = useState<Record<string, ProductCost>>({});
  const [cloudConfig, setCloudConfig] = useState<StoreConfig | null>(null);
  const [cloudRewards, setCloudRewards] = useState<RewardBenefit[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [rewardRedemptions, setRewardRedemptions] = useState<RewardRedemption[]>([]);
  const [redemptionsPermissionDenied, setRedemptionsPermissionDenied] = useState(false);
  const [selectedRedemptionId, setSelectedRedemptionId] = useState<string | null>(null);
  const [shoppingBags, setShoppingBags] = useState<ShoppingBagRecord[]>([]);
  const [shoppingBagsPermissionDenied, setShoppingBagsPermissionDenied] = useState(false);
  const [cloudFinances, setCloudFinances] = useState<FinanceEntry[]>([]);

  // Navigation & Overlays
  const [activeView, setActiveView] = useState<'store' | 'profile' | 'admin'>('store');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedProductVariantId, setSelectedProductVariantId] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [reopenCartAfterAuth, setReopenCartAfterAuth] = useState(false);
  const [cartItems, setCartItems] = useState<CartItem[]>(loadStoredCartItems);
  const [bagSession, setBagSession] = useState<BagSessionMeta>(loadStoredBagSession);
  const [checkoutDraft, setCheckoutDraft] = useState<CheckoutBagDraft>({
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    paymentMethod: 'transferencia',
    deliveryType: 'usach',
    metroStation: '',
  });
  const lastSyncedBagSigRef = useRef<string>('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [optimisticTheme, setOptimisticTheme] = useState<StoreThemeId | null>(null);
  const [cachedTheme] = useState<StoreThemeId | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const cached = window.localStorage.getItem('fiostyle_theme_cache');
      return isValidStoreThemeId(cached) ? cached : null;
    } catch {
      return null;
    }
  });

  const baseProducts = cloudProducts.length > 0 ? cloudProducts : SEED_PRODUCTS;
  const products = useMemo(
    () => baseProducts.map((p) => localProductOverrides[p.id] ?? p),
    [baseProducts, localProductOverrides],
  );
  const productCosts =
    Object.keys(cloudProductCosts).length > 0 ? cloudProductCosts : SEED_PRODUCT_COSTS;
  const [optimisticConfig, setOptimisticConfig] = useState<StoreConfig | null>(null);
  const storeConfig: StoreConfig = useMemo(() => {
    const base = optimisticConfig || cloudConfig || DEFAULT_STORE_CONFIG;
    return {
      ...DEFAULT_STORE_CONFIG,
      ...base,
      whatsappNumber: resolveEffectiveWhatsAppNumber(base.whatsappNumber),
      whatsappPrimaryLabel:
        base.whatsappPrimaryLabel?.trim() || DEFAULT_STORE_CONFIG.whatsappPrimaryLabel,
      whatsappSecondaryNumber:
        formatChileanWhatsAppDigits(base.whatsappSecondaryNumber || SECONDARY_WHATSAPP_NUMBER) ||
        SECONDARY_WHATSAPP_NUMBER,
      whatsappSecondaryLabel:
        base.whatsappSecondaryLabel?.trim() || DEFAULT_STORE_CONFIG.whatsappSecondaryLabel,
      whatsappRoutingMode: base.whatsappRoutingMode || DEFAULT_STORE_CONFIG.whatsappRoutingMode,
      whatsappScheduleSecondaryStart:
        base.whatsappScheduleSecondaryStart || DEFAULT_STORE_CONFIG.whatsappScheduleSecondaryStart,
      whatsappScheduleSecondaryEnd:
        base.whatsappScheduleSecondaryEnd || DEFAULT_STORE_CONFIG.whatsappScheduleSecondaryEnd,
      metroDeliveryFeeClp: resolveMetroDeliveryFeeClp(base),
    };
  }, [optimisticConfig, cloudConfig]);
  const rewards = cloudRewards.length > 0 ? cloudRewards : SEED_REWARDS;
  const finances = cloudFinances.length > 0 ? cloudFinances : SEED_FINANCES;

  const [colorMode, setColorMode] = useState<ColorMode>(() => {
    if (typeof window === 'undefined') return 'light';
    const urlMode = new URLSearchParams(window.location.search).get('mode');
    if (isValidColorMode(urlMode)) return urlMode;
    try {
      const stored = window.localStorage.getItem('fiostyle_color_mode');
      const prefersDark =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches;
      return resolveInitialColorMode(stored, prefersDark);
    } catch {
      return 'light';
    }
  });

  const urlPreviewTheme: StoreThemeId | null = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('theme');
    return isValidStoreThemeId(raw) ? raw : null;
  }, []);

  const activeTheme: StoreThemeId = useMemo(() => {
    if (urlPreviewTheme) return urlPreviewTheme;
    if (optimisticTheme) return optimisticTheme;
    if (cloudConfig?.themeId) return resolveStoreTheme(cloudConfig.themeId);
    if (cachedTheme) return cachedTheme;
    return resolveStoreTheme(DEFAULT_STORE_CONFIG.themeId);
  }, [urlPreviewTheme, optimisticTheme, cloudConfig?.themeId, cachedTheme]);

  // Apply active theme CSS variables and color mode override on <html>
  useEffect(() => {
    document.documentElement.dataset.theme = activeTheme;
    if (!urlPreviewTheme) {
      try {
        window.localStorage.setItem('fiostyle_theme_cache', activeTheme);
      } catch {
        // Ignore storage errors in restricted contexts
      }
    }
  }, [activeTheme, urlPreviewTheme]);

  useEffect(() => {
    document.documentElement.dataset.colorMode = colorMode;
    try {
      window.localStorage.setItem('fiostyle_color_mode', colorMode);
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }, [colorMode]);

  const handleToggleColorMode = () => {
    setColorMode((prev) => {
      const next: ColorMode = prev === 'dark' ? 'light' : 'dark';
      return next;
    });
  };

  // Clear local optimistic override once Firestore confirms the saved theme
  useEffect(() => {
    if (cloudConfig?.themeId && optimisticTheme && cloudConfig.themeId === optimisticTheme) {
      setOptimisticTheme(null);
    }
  }, [cloudConfig?.themeId, optimisticTheme]);

  const handleSelectStoreTheme = async (themeId: StoreThemeId) => {
    setOptimisticTheme(themeId);
    try {
      await saveStoreConfig({
        ...storeConfig,
        themeId,
      });
    } catch {
      // Keep local preview/selection active even if external Firestore rules have not been republished yet.
    }
  };

  const handleSaveStoreConfig = async (cfg: StoreConfig) => {
    setOptimisticConfig(cfg);
    const res = await saveStoreConfig(cfg);
    if (!res?.rulesSyncPending) {
      setOptimisticConfig(null);
    }
    return res;
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2600);
  };

  // 1. Auth state listener + automatic Admin vs Customer role resolution
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthError(null);

      if (!user) {
        setIsAdmin(false);
        setUserProfile(null);
        setNeedsRegistration(false);
        setActiveView('store');
        setAuthReady(true);
        return;
      }

      try {
        const adminByEmail = isVerifiedAdminEmail(user.email, user.emailVerified);
        const adminByDoc = adminByEmail ? true : await checkAdminMembership(user.uid);
        setIsAdmin(adminByDoc);

        const profile = await fetchUserProfile(user.uid);
        if (profile) {
          setUserProfile(profile);
          setNeedsRegistration(false);
        } else if (adminByDoc) {
          // Admin automatically enters with permissions without forced customer onboarding
          setUserProfile(null);
          setNeedsRegistration(false);
        } else {
          // First-time customer -> guide straight into customer account registration
          setUserProfile(null);
          setNeedsRegistration(true);
          setAccountOpen(true);
        }
      } catch {
        setAuthError('No pudimos verificar tu perfil en este momento.');
      } finally {
        setAuthReady(true);
      }
    });

    return unsub;
  }, []);

  // 2. Public live Firestore listeners (catalog, policies, rewards)
  useEffect(() => {
    if (!authReady) return;
    const unsubProducts = subscribePublicProducts(isAdmin, setCloudProducts);
    const unsubConfig = subscribeStoreConfig(setCloudConfig);
    const unsubRewards = subscribeRewards(isAdmin, setCloudRewards);

    return () => {
      unsubProducts();
      unsubConfig();
      unsubRewards();
    };
  }, [authReady, isAdmin]);

  // 3. Authenticated scoped listeners (profile, orders, redemptions; costs, bags & finances for admin only)
  useEffect(() => {
    if (!authReady || !firebaseUser?.uid) {
      setOrders([]);
      setRewardRedemptions([]);
      setRedemptionsPermissionDenied(false);
      setSelectedRedemptionId(null);
      setShoppingBags([]);
      setShoppingBagsPermissionDenied(false);
      setCloudProductCosts({});
      setCloudFinances([]);
      return;
    }

    const unsubProfile = subscribeUserProfile(firebaseUser.uid, (profile) => {
      setUserProfile(profile);
      if (profile) {
        setNeedsRegistration(false);
      }
    });
    const unsubOrders = subscribeOrders(firebaseUser.uid, isAdmin, setOrders);
    const unsubRedemptions = subscribeRewardRedemptions(
      firebaseUser.uid,
      isAdmin,
      setRewardRedemptions,
      setRedemptionsPermissionDenied,
    );
    let unsubCosts: (() => void) | undefined;
    let unsubFin: (() => void) | undefined;
    let unsubBags: (() => void) | undefined;

    if (isAdmin) {
      unsubCosts = subscribeProductCosts(setCloudProductCosts);
      unsubFin = subscribeFinances(setCloudFinances);
      unsubBags = subscribeShoppingBags(setShoppingBags, setShoppingBagsPermissionDenied);
    } else {
      setShoppingBags([]);
      setShoppingBagsPermissionDenied(false);
    }

    return () => {
      unsubProfile();
      unsubOrders();
      unsubRedemptions();
      unsubCosts?.();
      unsubFin?.();
      unsubBags?.();
    };
  }, [authReady, firebaseUser?.uid, isAdmin]);

  const customerTier = useMemo(
    () => getCustomerTier(userProfile?.points ?? 0, rewards),
    [userProfile?.points, rewards],
  );

  const welcomeTier = useMemo(() => getWelcomeDiscountTier(rewards), [rewards]);

  const myRedemptions = useMemo(
    () =>
      firebaseUser?.uid
        ? rewardRedemptions.filter((r) => r.userId === firebaseUser.uid)
        : [],
    [firebaseUser?.uid, rewardRedemptions],
  );

  const availableRedemptions = useMemo(
    () => myRedemptions.filter((r) => r.status === 'disponible'),
    [myRedemptions],
  );

  const activeRedemption = useMemo(
    () => availableRedemptions.find((r) => r.id === selectedRedemptionId) ?? null,
    [availableRedemptions, selectedRedemptionId],
  );

  useEffect(() => {
    if (selectedRedemptionId && !activeRedemption) {
      setSelectedRedemptionId(null);
    }
  }, [selectedRedemptionId, activeRedemption]);

  const cartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems],
  );

  // Persist local cart items & bag session metadata
  useEffect(() => {
    try {
      window.localStorage.setItem('fiostyle_cart_items', JSON.stringify(cartItems));
    } catch {
      // Ignore storage errors
    }
  }, [cartItems]);

  useEffect(() => {
    try {
      window.localStorage.setItem('fiostyle_bag_session', JSON.stringify(bagSession));
    } catch {
      // Ignore storage errors
    }
  }, [bagSession]);

  // Reopen bag automatically with discount applied once customer signs in/registers from the bag
  useEffect(() => {
    if (reopenCartAfterAuth && firebaseUser && !needsRegistration && userProfile) {
      setReopenCartAfterAuth(false);
      setAccountOpen(false);
      setCartOpen(true);
      const disc = customerTier?.discountPercent ?? welcomeTier.discountPercent;
      setToastMessage(
        disc > 0
          ? `¡Perfil listo! Tu ${disc}% de descuento directo ya está aplicado en tu bolsa.`
          : '¡Perfil listo! Tus datos ya están cargados en tu bolsa.',
      );
      setTimeout(() => setToastMessage(null), 3200);
    }
  }, [
    reopenCartAfterAuth,
    firebaseUser,
    needsRegistration,
    userProfile,
    customerTier?.discountPercent,
    welcomeTier.discountPercent,
  ]);

  // Debounced Firestore sync for open/abandoned bags (both guests & signed-in customers)
  useEffect(() => {
    if (!authReady) return;
    if (cartItems.length === 0 && !bagSession.syncedInCloud) return;

    const discountPct = userProfile && customerTier ? customerTier.discountPercent : 0;
    const baseTotals = calculateBagDiscountSummary(cartItems, discountPct, activeRedemption);
    const totals = calculateCheckoutSummary(baseTotals, checkoutDraft.deliveryType, storeConfig);
    const effectiveUserId = firebaseUser?.uid || 'guest';
    const hasAccount = Boolean(userProfile);
    const effectiveName = (
      checkoutDraft.customerName ||
      userProfile?.displayName ||
      firebaseUser?.displayName ||
      ''
    ).trim();
    const effectivePhone = (checkoutDraft.customerPhone || userProfile?.phone || '').trim();
    const effectiveEmail = (
      checkoutDraft.customerEmail ||
      userProfile?.email ||
      firebaseUser?.email ||
      ''
    ).trim();
    const effectiveMetro =
      checkoutDraft.deliveryType === 'usach'
        ? USACH_DELIVERY_LABEL
        : (
            checkoutDraft.metroStation ||
            userProfile?.preferredMetroStation ||
            ''
          ).trim();

    const payload: Omit<ShoppingBagRecord, 'id' | 'createdAt' | 'updatedAt'> = {
      sessionToken: bagSession.sessionToken,
      userId: effectiveUserId,
      hasAccount,
      customerName: effectiveName,
      customerPhone: effectivePhone,
      customerEmail: effectiveEmail,
      items: cartItems.map((item) => ({
        productId: item.productId,
        ...(item.variantId ? { variantId: item.variantId } : {}),
        ...(item.variantName ? { variantName: item.variantName } : {}),
        title: item.title,
        sku: item.sku,
        priceClp: item.priceClp,
        quantity: item.quantity,
      })),
      itemCount: totals.itemCount,
      subtotalClp: totals.subtotalClp,
      discountClp: totals.discountClp,
      totalClp: totals.totalClp,
      paymentMethod: checkoutDraft.paymentMethod,
      metroStation: effectiveMetro,
      convertedOrderNumber: '',
      status: cartItems.length > 0 ? 'abierta' : 'vacia',
    };

    const sig = JSON.stringify({ bagId: bagSession.bagId, ...payload });
    if (sig === lastSyncedBagSigRef.current) return;

    const timer = window.setTimeout(() => {
      void upsertShoppingBagSession(bagSession.bagId, bagSession.syncedInCloud, payload)
        .then((res) => {
          lastSyncedBagSigRef.current = sig;
          if (cartItems.length === 0) {
            const fresh = createFreshBagSession();
            lastSyncedBagSigRef.current = '';
            setBagSession(fresh);
            return;
          }
          if (res.createdNewId) {
            setBagSession((prev) => ({
              ...prev,
              bagId: res.createdNewId!,
              syncedInCloud: true,
            }));
          } else if (!bagSession.syncedInCloud) {
            setBagSession((prev) => ({ ...prev, syncedInCloud: true }));
          }
        })
        .catch(() => {
          // Non-blocking background sync for abandoned bags
        });
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [
    authReady,
    cartItems,
    bagSession.bagId,
    bagSession.sessionToken,
    bagSession.syncedInCloud,
    firebaseUser?.uid,
    firebaseUser?.displayName,
    firebaseUser?.email,
    userProfile,
    customerTier,
    activeRedemption,
    checkoutDraft,
    storeConfig,
  ]);

  const handleCheckoutDraftChange = useCallback((draft: CheckoutBagDraft) => {
    setCheckoutDraft((prev) => {
      if (
        prev.customerName === draft.customerName &&
        prev.customerPhone === draft.customerPhone &&
        prev.customerEmail === draft.customerEmail &&
        prev.paymentMethod === draft.paymentMethod &&
        prev.deliveryType === draft.deliveryType &&
        prev.metroStation === draft.metroStation
      ) {
        return prev;
      }
      return draft;
    });
  }, []);

  const handleAddToCart = (
    product: Product,
    quantity = 1,
    variant?: ProductVariant | null,
  ) => {
    const activeVariant = variant && variant.stock > 0 ? variant : null;
    if (!activeVariant) {
      setSelectedProduct(product);
      setSelectedProductVariantId(null);
      showToast('Selecciona la talla disponible de la prenda antes de agregarla a tu bolsa.');
      return;
    }

    const availableStock = activeVariant.stock;
    if (availableStock <= 0) return;

    const cartKey = getCartItemKey({
      productId: product.id,
      variantId: activeVariant.id,
    });
    const unitPrice = activeVariant.priceClp;
    const effectiveSku = activeVariant.sku || product.sku;
    const variantImage =
      typeof activeVariant.imageIndex === 'number' &&
      product.images[activeVariant.imageIndex]
        ? product.images[activeVariant.imageIndex]
        : product.images[0] || '';

    setCartItems((prev) => {
      const existing = prev.find((i) => getCartItemKey(i) === cartKey);
      if (existing) {
        const nextQty = Math.min(availableStock, existing.quantity + quantity);
        return prev.map((i) => (getCartItemKey(i) === cartKey ? { ...i, quantity: nextQty } : i));
      }
      return [
        ...prev,
        {
          productId: product.id,
          variantId: activeVariant.id,
          variantName: activeVariant.name,
          title: product.title,
          sku: effectiveSku,
          priceClp: unitPrice,
          quantity: Math.min(availableStock, quantity),
          maxStock: availableStock,
          image: variantImage,
        },
      ];
    });
    showToast(`"${product.title} (${activeVariant.name})" agregado a tu bolsa.`);
  };

  const handleUpdateCartQty = (cartKey: string, qty: number) => {
    if (qty <= 0) {
      setCartItems((prev) => prev.filter((i) => getCartItemKey(i) !== cartKey));
      return;
    }
    setCartItems((prev) =>
      prev.map((i) => (getCartItemKey(i) === cartKey ? { ...i, quantity: qty } : i)),
    );
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    try {
      const cred = await signInWithGooglePopup();
      if (isVerifiedAdminEmail(cred.user.email, cred.user.emailVerified)) {
        setAccountOpen(false);
        setActiveView('admin');
        showToast('Sesión de administrador iniciada.');
      }
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'fiostyle.vercel.app';
        setAuthError(
          `El dominio "${host}" aún no está autorizado en Firebase Authentication (Configuración → Dominios autorizados).`,
        );
      } else {
        setAuthError('No se completó el inicio de sesión con Google.');
      }
    }
  };

  const handleCompleteRegistration = async (data: {
    displayName: string;
    phone: string;
    preferredMetroStation: string;
  }) => {
    if (!firebaseUser) return;
    await createCustomerProfile({
      uid: firebaseUser.uid,
      email: firebaseUser.email || '',
      displayName: data.displayName,
      phone: data.phone,
      preferredMetroStation: data.preferredMetroStation,
      role: 'customer',
    });
    const created = await fetchUserProfile(firebaseUser.uid);
    setUserProfile(created);
    setNeedsRegistration(false);
  };

  const handleUpdateProfile = async (data: {
    displayName: string;
    phone: string;
    preferredMetroStation: string;
  }) => {
    if (!firebaseUser) return;
    if (!userProfile && isAdmin) {
      await createCustomerProfile({
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        displayName: data.displayName || firebaseUser.displayName || 'Administradora FioStyle',
        phone: data.phone,
        preferredMetroStation: data.preferredMetroStation,
        role: 'admin',
      });
    } else {
      await updateCustomerProfile(firebaseUser.uid, data);
    }
    const updated = await fetchUserProfile(firebaseUser.uid);
    setUserProfile(updated);
    showToast('Datos de tu perfil guardados.');
  };

  const handleOpenAccountOrProfile = () => {
    if (firebaseUser && !needsRegistration) {
      setActiveView('profile');
      return;
    }
    setAccountOpen(true);
  };

  const handleRedeemReward = async (reward: RewardBenefit): Promise<RewardRedemption> => {
    if (!firebaseUser) {
      throw new Error('Debes iniciar sesión para canjear promociones.');
    }
    const created = await redeemRewardWithPoints(
      firebaseUser.uid,
      userProfile?.points ?? 0,
      reward,
    );
    showToast(`Promoción canjeada: código ${created.code} listo para tu bolsa.`);
    return created;
  };

  const handleCancelCustomerOrder = async (orderId: string) => {
    await cancelCustomerOrder(orderId);
    showToast('Pedido cancelado correctamente.');
  };

  const handleSignOut = async () => {
    await signOutUser();
    setAccountOpen(false);
    setActiveView('store');
    showToast('Sesión cerrada.');
  };

  const myOrders = useMemo(
    () =>
      firebaseUser?.uid
        ? isAdmin
          ? orders.filter((o) => o.userId === firebaseUser.uid)
          : orders
        : [],
    [firebaseUser?.uid, isAdmin, orders],
  );

  return (
    <MotionConfig reducedMotion="never">
      <div className="min-h-screen bg-canvas text-ink transition-colors duration-200">
        <Navbar
          storeName={storeConfig.storeName}
          cartCount={cartCount}
          isAuthenticated={Boolean(firebaseUser)}
          isAdmin={isAdmin}
          activeView={activeView}
          colorMode={colorMode}
          onToggleColorMode={handleToggleColorMode}
          onNavigateView={setActiveView}
          onOpenCart={() => setCartOpen(true)}
          onOpenAccount={handleOpenAccountOrProfile}
        />

        {activeView === 'admin' && isAdmin && firebaseUser ? (
          <AdminDashboard
            adminUid={firebaseUser.uid}
            adminEmail={firebaseUser.email || ''}
            hasCloudProducts={cloudProducts.length > 0}
            products={products}
            productCosts={productCosts}
            orders={orders}
            shoppingBags={shoppingBags}
            shoppingBagsPermissionDenied={shoppingBagsPermissionDenied}
            finances={finances}
            rewards={rewards}
            storeConfig={storeConfig}
            activeTheme={activeTheme}
            onSelectTheme={handleSelectStoreTheme}
            onPreviewStorefront={() => setActiveView('store')}
            onSeedCloudStore={() => seedInitialStoreDataAsAdmin(firebaseUser.uid)}
            onSaveProduct={async (payload) => {
              const savedId = await saveProductWithCost(firebaseUser.uid, payload);
              if (savedId) {
                setLocalProductOverrides((prev) => {
                  if (!(savedId in prev)) return prev;
                  const next = { ...prev };
                  delete next[savedId];
                  return next;
                });
              }
            }}
            onQuickStockChange={(productId, newStock) =>
              updateProductQuickStock(productId, newStock)
            }
            onUpdateProductVariants={async (product, nextVariants) => {
              const nextStock = nextVariants.reduce((sum, v) => sum + Math.max(0, v.stock), 0);
              const nextFeatures = mergeSizeVariantsIntoFeatures(product.features, nextVariants);
              setLocalProductOverrides((prev) => ({
                ...prev,
                [product.id]: {
                  ...product,
                  stock: nextStock,
                  features: nextFeatures,
                  variants: nextVariants,
                },
              }));
              if (cloudProducts.some((cp) => cp.id === product.id)) {
                await updateProductVariantsAndStock(
                  product.id,
                  nextVariants,
                  product.sku,
                  product.priceClp,
                  product.images.length,
                  product.features,
                );
                setLocalProductOverrides((prev) => {
                  if (!(product.id in prev)) return prev;
                  const next = { ...prev };
                  delete next[product.id];
                  return next;
                });
              }
            }}
            onToggleProductFeatured={async (product, featured) => {
              setLocalProductOverrides((prev) => ({
                ...prev,
                [product.id]: {
                  ...product,
                  featured,
                },
              }));
              if (cloudProducts.some((cp) => cp.id === product.id)) {
                await updateProductFeatured(product.id, featured);
                setLocalProductOverrides((prev) => {
                  if (!(product.id in prev)) return prev;
                  const next = { ...prev };
                  delete next[product.id];
                  return next;
                });
              }
            }}
            onDeleteProduct={(productId) => deleteProductAndCost(productId)}
            onUpdateOrderStatus={(order, status) =>
              updateOrderStatusAsAdmin(
                order,
                status,
                firebaseUser.uid,
                products,
                storeConfig.pointsPerThousandClp,
              )
            }
            onUpdateBagStatus={(bagId, status) => updateShoppingBagStatusAsAdmin(bagId, status)}
            onDeleteBag={(bagId) => deleteShoppingBagAsAdmin(bagId)}
            onAddFinance={(entry) => addFinanceEntry(firebaseUser.uid, entry)}
            onDeleteFinance={(entryId) => deleteFinanceEntry(entryId)}
            onSaveStoreConfig={handleSaveStoreConfig}
            onSaveReward={(rew) => saveRewardBenefit(rew)}
            onDeleteReward={(rewId) => deleteRewardBenefit(rewId)}
          />
        ) : activeView === 'profile' && firebaseUser && !needsRegistration ? (
          <CustomerProfileView
            firebaseUserEmail={firebaseUser.email || ''}
            firebaseDisplayName={firebaseUser.displayName || ''}
            userProfile={userProfile}
            isAdmin={isAdmin}
            orders={myOrders}
            rewards={rewards}
            redemptions={myRedemptions}
            redemptionsPermissionDenied={redemptionsPermissionDenied}
            activeRedemptionId={selectedRedemptionId}
            storeConfig={storeConfig}
            cartCount={cartCount}
            onBackToStore={() => setActiveView('store')}
            onOpenCart={() => setCartOpen(true)}
            onOpenAdminPanel={() => setActiveView('admin')}
            onSignOut={handleSignOut}
            onUpdateProfile={handleUpdateProfile}
            onRedeemReward={handleRedeemReward}
            onApplyRedemptionToBag={(redemption) => {
              setSelectedRedemptionId(redemption.id);
              setCartOpen(true);
              showToast(`Promoción ${redemption.code} aplicada a tu bolsa.`);
            }}
            onCancelOrder={handleCancelCustomerOrder}
          />
        ) : (
          <StorefrontView
            products={products}
            orders={orders}
            rewards={rewards}
            storeConfig={storeConfig}
            activeTheme={activeTheme}
            isAuthenticated={Boolean(firebaseUser)}
            userProfile={userProfile}
            onSelectProduct={(product, variantId) => {
              setSelectedProduct(product);
              setSelectedProductVariantId(variantId ?? null);
            }}
            onQuickAdd={(p, variant) => handleAddToCart(p, 1, variant)}
            onOpenAccount={handleOpenAccountOrProfile}
          />
        )}

        <ProductDetailModal
          product={
            selectedProduct
              ? products.find((p) => p.id === selectedProduct.id) ?? selectedProduct
              : null
          }
          initialVariantId={selectedProductVariantId}
          onClose={() => {
            setSelectedProduct(null);
            setSelectedProductVariantId(null);
          }}
          onAddToCart={handleAddToCart}
        />

        <CartDrawer
          open={cartOpen}
          items={cartItems}
          storeConfig={storeConfig}
          userProfile={userProfile}
          customerTier={customerTier}
          welcomeTier={welcomeTier}
          availableRedemptions={availableRedemptions}
          selectedRedemptionId={selectedRedemptionId}
          onSelectRedemption={setSelectedRedemptionId}
          isAuthenticated={Boolean(firebaseUser)}
          needsRegistration={needsRegistration}
          authUserId={firebaseUser?.uid || null}
          onClose={() => setCartOpen(false)}
          onUpdateQty={handleUpdateCartQty}
          onRemoveItem={(cartKey) =>
            setCartItems((prev) => prev.filter((i) => getCartItemKey(i) !== cartKey))
          }
          onClearCart={() => setCartItems([])}
          onDraftChange={handleCheckoutDraftChange}
          onPersistOrder={async (payload, usedRedemptionId) => {
            let persistedInCloud = false;
            try {
              await createOrderRecord(payload);
              persistedInCloud = true;
            } catch {
              // Persist a compact local backup so the customer is never blocked from
              // sending their order via WhatsApp if Firestore rules or connectivity fail.
              try {
                const updated = appendLocalOrderBackup(
                  window.localStorage.getItem(LOCAL_ORDER_BACKUPS_STORAGE_KEY),
                  payload,
                );
                window.localStorage.setItem(LOCAL_ORDER_BACKUPS_STORAGE_KEY, updated);
              } catch {
                // Ignore restricted storage contexts
              }
            }

            if (persistedInCloud) {
              const secondaryTasks: Array<Promise<unknown>> = [];
              if (usedRedemptionId) {
                secondaryTasks.push(
                  markRedemptionAsUsed(usedRedemptionId, payload.orderNumber).catch(
                    () => undefined,
                  ),
                );
                setSelectedRedemptionId(null);
              }
              if (bagSession.syncedInCloud) {
                secondaryTasks.push(
                  upsertShoppingBagSession(bagSession.bagId, true, {
                    sessionToken: bagSession.sessionToken,
                    userId: payload.userId,
                    hasAccount: Boolean(userProfile),
                    customerName: payload.customerName,
                    customerPhone: payload.customerPhone,
                    customerEmail: payload.customerEmail,
                    items: payload.items,
                    itemCount: payload.items.reduce((sum, i) => sum + i.quantity, 0),
                    subtotalClp: payload.subtotalClp,
                    discountClp: payload.discountClp,
                    totalClp: payload.totalClp,
                    paymentMethod: payload.paymentMethod,
                    metroStation: payload.metroStation,
                    convertedOrderNumber: payload.orderNumber,
                    status: 'concretada',
                  }).catch(() => undefined),
                );
              }
              if (secondaryTasks.length > 0) {
                void Promise.all(secondaryTasks);
              }
            }

            lastSyncedBagSigRef.current = '';
            setBagSession(createFreshBagSession());
            return { persistedInCloud };
          }}
          onPromptSignIn={() => {
            setReopenCartAfterAuth(true);
            setCartOpen(false);
            setAccountOpen(true);
          }}
        />

        <AuthAccountModal
          open={accountOpen}
          firebaseUser={firebaseUser}
          userProfile={userProfile}
          needsRegistration={needsRegistration}
          isAdmin={isAdmin}
          rewards={rewards}
          customerOrders={myOrders}
          pendingBagDiscountPercent={cartItems.length > 0 ? welcomeTier.discountPercent : 0}
          authError={authError}
          onClose={() => {
            setReopenCartAfterAuth(false);
            setAccountOpen(false);
          }}
          onGoogleSignIn={handleGoogleSignIn}
          onSignOut={handleSignOut}
          onCompleteRegistration={handleCompleteRegistration}
          onUpdateProfile={handleUpdateProfile}
          onOpenProfile={() => {
            setAccountOpen(false);
            setActiveView('profile');
          }}
          onOpenAdminPanel={() => setActiveView('admin')}
        />

        {/* Offline connectivity indicator */}
        <OfflineIndicator />

        {/* Quiet Bottom Toast Notification */}
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-5 py-3 bg-primary text-on-primary text-xs font-medium shadow-lg"
          >
            {toastMessage}
          </div>
        )}
      </div>
    </MotionConfig>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StoreApp />
    </ErrorBoundary>
  );
}
