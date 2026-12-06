import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { MotionConfig } from 'motion/react';
import { AuthAccountModal } from './components/AuthAccountModal';
import { CartDrawer } from './components/CartDrawer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/Navbar';
import { ProductDetailModal } from './components/ProductDetailModal';
import { StorefrontView } from './components/StorefrontView';
import { AdminDashboard } from './components/admin/AdminDashboard';
import {
  DEFAULT_STORE_CONFIG,
  SEED_FINANCES,
  SEED_INSTAGRAM_POSTS,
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
  checkAdminMembership,
  createCustomerProfile,
  createOrderRecord,
  deleteFinanceEntry,
  deleteInstagramPost,
  deleteProductAndCost,
  deleteRewardBenefit,
  fetchUserProfile,
  saveInstagramPost,
  saveProductWithCost,
  saveRewardBenefit,
  saveStoreConfig,
  seedInitialStoreDataAsAdmin,
  subscribeFinances,
  subscribeInstagramPosts,
  subscribeOrders,
  subscribeProductCosts,
  subscribePublicProducts,
  subscribeRewards,
  subscribeStoreConfig,
  updateCustomerProfile,
  updateOrderStatusAsAdmin,
  updateProductQuickStock,
} from './services/storeService';
import type {
  CartItem,
  FinanceEntry,
  InstagramPost,
  Order,
  Product,
  ProductCost,
  ProductVariant,
  RewardBenefit,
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
  getCartItemKey,
  getCustomerTier,
  resolveEffectiveWhatsAppNumber,
  resolveSelectedVariant,
} from './utils/storeLogic';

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
  const [cloudProductCosts, setCloudProductCosts] = useState<Record<string, ProductCost>>({});
  const [cloudConfig, setCloudConfig] = useState<StoreConfig | null>(null);
  const [cloudRewards, setCloudRewards] = useState<RewardBenefit[]>([]);
  const [cloudInstagram, setCloudInstagram] = useState<InstagramPost[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [cloudFinances, setCloudFinances] = useState<FinanceEntry[]>([]);

  // Navigation & Overlays
  const [activeView, setActiveView] = useState<'store' | 'admin'>('store');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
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

  const products = cloudProducts.length > 0 ? cloudProducts : SEED_PRODUCTS;
  const productCosts =
    Object.keys(cloudProductCosts).length > 0 ? cloudProductCosts : SEED_PRODUCT_COSTS;
  const storeConfig: StoreConfig = useMemo(() => {
    const base = cloudConfig || DEFAULT_STORE_CONFIG;
    return {
      ...base,
      whatsappNumber: resolveEffectiveWhatsAppNumber(base.whatsappNumber),
    };
  }, [cloudConfig]);
  const rewards = cloudRewards.length > 0 ? cloudRewards : SEED_REWARDS;
  const instagramPosts = cloudInstagram.length > 0 ? cloudInstagram : SEED_INSTAGRAM_POSTS;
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
    await saveStoreConfig({
      ...storeConfig,
      themeId,
    });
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

  // 2. Public live Firestore listeners (catalog, policies, rewards, Instagram)
  useEffect(() => {
    if (!authReady) return;
    const unsubProducts = subscribePublicProducts(isAdmin, setCloudProducts);
    const unsubConfig = subscribeStoreConfig(setCloudConfig);
    const unsubRewards = subscribeRewards(isAdmin, setCloudRewards);
    const unsubIg = subscribeInstagramPosts(isAdmin, setCloudInstagram);

    return () => {
      unsubProducts();
      unsubConfig();
      unsubRewards();
      unsubIg();
    };
  }, [authReady, isAdmin]);

  // 3. Authenticated scoped listeners (orders for owner/admin; costs & finances for admin only)
  useEffect(() => {
    if (!authReady || !firebaseUser?.uid) {
      setOrders([]);
      setCloudProductCosts({});
      setCloudFinances([]);
      return;
    }

    const unsubOrders = subscribeOrders(firebaseUser.uid, isAdmin, setOrders);
    let unsubCosts: (() => void) | undefined;
    let unsubFin: (() => void) | undefined;

    if (isAdmin) {
      unsubCosts = subscribeProductCosts(setCloudProductCosts);
      unsubFin = subscribeFinances(setCloudFinances);
    }

    return () => {
      unsubOrders();
      unsubCosts?.();
      unsubFin?.();
    };
  }, [authReady, firebaseUser?.uid, isAdmin]);

  const customerTier = useMemo(
    () => getCustomerTier(userProfile?.points ?? 0, rewards),
    [userProfile?.points, rewards],
  );

  const cartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems],
  );

  const handleAddToCart = (
    product: Product,
    quantity = 1,
    variant?: ProductVariant | null,
  ) => {
    const activeVariant = variant ?? resolveSelectedVariant(product);
    const availableStock = activeVariant ? activeVariant.stock : product.stock;
    if (availableStock <= 0) return;

    const cartKey = getCartItemKey({
      productId: product.id,
      variantId: activeVariant?.id,
    });
    const unitPrice = activeVariant ? activeVariant.priceClp : product.priceClp;
    const effectiveSku = activeVariant?.sku || product.sku;
    const variantImage =
      activeVariant &&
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
          ...(activeVariant
            ? { variantId: activeVariant.id, variantName: activeVariant.name }
            : {}),
          title: product.title,
          sku: effectiveSku,
          priceClp: unitPrice,
          quantity: Math.min(availableStock, quantity),
          maxStock: availableStock,
          image: variantImage,
        },
      ];
    });
    showToast(
      activeVariant
        ? `"${product.title} (${activeVariant.name})" agregado a tu bolsa.`
        : `"${product.title}" agregado a tu bolsa.`,
    );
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
    await updateCustomerProfile(firebaseUser.uid, data);
    const updated = await fetchUserProfile(firebaseUser.uid);
    setUserProfile(updated);
  };

  const handleSignOut = async () => {
    await signOutUser();
    setAccountOpen(false);
    setActiveView('store');
    showToast('Sesión cerrada.');
  };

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
          onOpenAccount={() => setAccountOpen(true)}
        />

        {activeView === 'admin' && isAdmin && firebaseUser ? (
          <AdminDashboard
            adminUid={firebaseUser.uid}
            adminEmail={firebaseUser.email || ''}
            hasCloudProducts={cloudProducts.length > 0}
            products={products}
            productCosts={productCosts}
            orders={orders}
            finances={finances}
            rewards={rewards}
            instagramPosts={instagramPosts}
            storeConfig={storeConfig}
            activeTheme={activeTheme}
            onSelectTheme={handleSelectStoreTheme}
            onPreviewStorefront={() => setActiveView('store')}
            onSeedCloudStore={() => seedInitialStoreDataAsAdmin(firebaseUser.uid)}
            onSaveProduct={async (payload) => {
              await saveProductWithCost(firebaseUser.uid, payload);
            }}
            onQuickStockChange={(productId, newStock) =>
              updateProductQuickStock(productId, newStock)
            }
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
            onAddFinance={(entry) => addFinanceEntry(firebaseUser.uid, entry)}
            onDeleteFinance={(entryId) => deleteFinanceEntry(entryId)}
            onSaveStoreConfig={(cfg) => saveStoreConfig(cfg)}
            onSaveReward={(rew) => saveRewardBenefit(rew)}
            onDeleteReward={(rewId) => deleteRewardBenefit(rewId)}
            onSaveInstagramPost={(post) => saveInstagramPost(post)}
            onDeleteInstagramPost={(postId) => deleteInstagramPost(postId)}
          />
        ) : (
          <StorefrontView
            products={products}
            instagramPosts={instagramPosts}
            rewards={rewards}
            storeConfig={storeConfig}
            activeTheme={activeTheme}
            isAuthenticated={Boolean(firebaseUser)}
            isAdmin={isAdmin}
            userProfile={userProfile}
            onSelectProduct={setSelectedProduct}
            onQuickAdd={(p, variant) => handleAddToCart(p, 1, variant)}
            onOpenAccount={() => setAccountOpen(true)}
            onOpenAdmin={() => setActiveView('admin')}
          />
        )}

        <ProductDetailModal
          product={selectedProduct}
          onClose={() => setSelectedProduct(null)}
          onAddToCart={handleAddToCart}
        />

        <CartDrawer
          open={cartOpen}
          items={cartItems}
          storeConfig={storeConfig}
          userProfile={userProfile}
          customerTier={customerTier}
          isAuthenticated={Boolean(firebaseUser)}
          onClose={() => setCartOpen(false)}
          onUpdateQty={handleUpdateCartQty}
          onRemoveItem={(cartKey) =>
            setCartItems((prev) => prev.filter((i) => getCartItemKey(i) !== cartKey))
          }
          onClearCart={() => setCartItems([])}
          onPersistOrder={async (payload) => {
            await createOrderRecord(payload);
          }}
          onPromptSignIn={() => {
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
          customerOrders={orders}
          authError={authError}
          onClose={() => setAccountOpen(false)}
          onGoogleSignIn={handleGoogleSignIn}
          onSignOut={handleSignOut}
          onCompleteRegistration={handleCompleteRegistration}
          onUpdateProfile={handleUpdateProfile}
          onOpenAdminPanel={() => setActiveView('admin')}
        />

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
