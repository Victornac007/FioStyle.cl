import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendLocalOrderBackup,
  buildAbandonedBagReminderMessage,
  buildHeroShowcaseSlides,
  buildQuickCartWhatsAppMessage,
  buildRawWhatsAppAppUrl,
  buildRawWhatsAppChatUrl,
  buildWhatsAppAppUrl,
  buildWhatsAppOrderMessage,
  buildWhatsAppUrl,
  calculateBagDiscountSummary,
  calculateCartTotals,
  calculateChangeDue,
  calculateCheckoutSummary,
  calculateDeliveryFeeClp,
  calculateFinancialSummary,
  calculatePointsEarned,
  deductProductStockForOrderItem,
  DEFAULT_METRO_DELIVERY_FEE_CLP,
  encodeSizeVariantsFeature,
  evaluateRedeemablePerks,
  extractDisplayFeatures,
  formatChileanWhatsAppDigits,
  formatClp,
  formatClpInputValue,
  formatWhatsAppDisplayNumber,
  generateRedemptionCode,
  getBestSellerProducts,
  getCartItemKey,
  getCustomerTier,
  getEffectiveProductPriceRange,
  getEffectiveProductStock,
  getHeroSlotPair,
  getNextCustomerTierProgress,
  getPreferredRawWhatsAppUrl,
  getPreferredWhatsAppUrl,
  getProductSizeVariants,
  getRecordTimeMs,
  getWelcomeDiscountTier,
  isMobileDevice,
  isTimeWithinScheduleWindow,
  isVariantInStock,
  isVerifiedAdminEmail,
  mergeSizeVariantsIntoFeatures,
  normalizeScheduleTime,
  OFFICIAL_WHATSAPP_NUMBER,
  partitionCustomerOrders,
  parseClpInput,
  resolveActiveWhatsAppRoute,
  resolveBestSellerCardImage,
  resolveCatalogViewMode,
  resolveEffectiveWhatsAppNumber,
  resolveExplicitlySelectedVariant,
  resolveMetroDeliveryFeeClp,
  resolveSelectedVariant,
  SECONDARY_WHATSAPP_NUMBER,
  STANDARD_GARMENT_SIZES,
  updateVariantStockInList,
  upsertStandardSizeVariant,
  USACH_DELIVERY_LABEL,
  validateCheckoutForm,
} from './storeLogic';
import { calculateAspectFitDimensions } from './imageCapture';
import { SEED_FINANCES, SEED_PRODUCT_COSTS, SEED_PRODUCTS, SEED_REWARDS } from '../data/seedData';
import {
  DEFAULT_STORE_THEME,
  STORE_THEMES,
  isValidColorMode,
  isValidStoreThemeId,
  resolveInitialColorMode,
  resolveStoreTheme,
} from '../data/themes';
import type { Order } from '../types/store';

test('formatClp formats Chilean pesos with thousands separators', () => {
  assert.equal(formatClp(89900), '$89.900');
  assert.equal(formatClp(0), '$0');
  assert.equal(formatClp(1250000), '$1.250.000');
});

test('calculateCartTotals computes subtotal, discount, and net total', () => {
  const totals = calculateCartTotals(
    [
      { productId: 'p1', title: 'Tote', sku: 'S1', priceClp: 50000, quantity: 2, maxStock: 5, image: '' },
      { productId: 'p2', title: 'Vela', sku: 'S2', priceClp: 20000, quantity: 1, maxStock: 10, image: '' },
    ],
    10,
    0,
  );
  assert.equal(totals.itemCount, 3);
  assert.equal(totals.subtotalClp, 120000);
  assert.equal(totals.discountClp, 12000);
  assert.equal(totals.totalClp, 108000);
});

test('calculateChangeDue handles exact payment, valid bill, and insufficient bill', () => {
  assert.deepEqual(calculateChangeDue(28900, true, 0), { changeDueClp: 0, error: null });
  assert.deepEqual(calculateChangeDue(28900, false, 40000), { changeDueClp: 11100, error: null });
  const low = calculateChangeDue(28900, false, 20000);
  assert.equal(low.changeDueClp, 0);
  assert.ok(low.error && low.error.includes('$28.900'));
});

test('validateCheckoutForm handles USACH free delivery vs Metro a convenir surcharge and cash bill calculation', () => {
  const validUsach = validateCheckoutForm(
    {
      customerName: 'Camila Rojas',
      customerPhone: '+56 9 8123 4567',
      customerEmail: 'camila@example.com',
      paymentMethod: 'transferencia',
      deliveryType: 'usach',
      metroStation: '',
      deliveryDate: '2026-12-08',
      deliveryTime: '17:00 - 18:00',
      deliveryNotes: '',
      exactPayment: true,
      cashBillAmountClp: 0,
    },
    28900,
    1,
  );
  assert.equal(validUsach.valid, true);
  assert.equal(validUsach.errors.metroStation, undefined);

  const invalidMetro = validateCheckoutForm(
    {
      customerName: 'Camila Rojas',
      customerPhone: '+56 9 8123 4567',
      customerEmail: 'camila@example.com',
      paymentMethod: 'transferencia',
      deliveryType: 'metro',
      metroStation: '',
      deliveryDate: '',
      deliveryTime: '',
      deliveryNotes: '',
      exactPayment: true,
      cashBillAmountClp: 0,
    },
    30900,
    1,
  );
  assert.equal(invalidMetro.valid, false);
  assert.ok(invalidMetro.errors.metroStation);
  assert.ok(invalidMetro.errors.deliveryDate);
  assert.ok(invalidMetro.errors.deliveryTime);
  assert.equal(invalidMetro.errors.cashBillAmountClp, undefined);

  const validTransfer = validateCheckoutForm(
    {
      customerName: 'Camila Rojas',
      customerPhone: '+56 9 8123 4567',
      customerEmail: 'camila@example.com',
      paymentMethod: 'transferencia',
      deliveryType: 'metro',
      metroStation: 'Metro Los Leones, salida Providencia',
      deliveryDate: '2026-12-08',
      deliveryTime: '17:00 - 18:00',
      deliveryNotes: '',
      exactPayment: true,
      cashBillAmountClp: 0,
    },
    30900,
    1,
  );
  assert.equal(validTransfer.valid, true);
  assert.equal(validTransfer.changeDueClp, 0);

  const invalidCash = validateCheckoutForm(
    {
      customerName: 'Camila Rojas',
      customerPhone: '+56 9 8123 4567',
      customerEmail: 'camila@example.com',
      paymentMethod: 'efectivo',
      deliveryType: 'metro',
      metroStation: '',
      deliveryDate: '',
      deliveryTime: '',
      deliveryNotes: '',
      exactPayment: false,
      cashBillAmountClp: 10000,
    },
    30900,
    1,
  );
  assert.equal(invalidCash.valid, false);
  assert.ok(invalidCash.errors.metroStation);
  assert.ok(invalidCash.errors.deliveryDate);
  assert.ok(invalidCash.errors.deliveryTime);
  assert.ok(invalidCash.errors.cashBillAmountClp);

  const validCash = validateCheckoutForm(
    {
      customerName: 'Camila Rojas',
      customerPhone: '+56 9 8123 4567',
      customerEmail: 'camila@example.com',
      paymentMethod: 'efectivo',
      deliveryType: 'metro',
      metroStation: 'L1 · Los Leones',
      deliveryDate: '2026-12-08',
      deliveryTime: '17:00 - 18:00',
      deliveryNotes: 'Salida Nueva Providencia',
      exactPayment: false,
      cashBillAmountClp: 40000,
    },
    30900,
    1,
  );
  assert.equal(validCash.valid, true);
  assert.equal(validCash.changeDueClp, 9100);
});

test('buildWhatsAppOrderMessage and buildWhatsAppUrl include Metro delivery details for both transfer and cash', () => {
  const transferMsg = buildWhatsAppOrderMessage(
    {
      orderNumber: 'FIO-4020',
      customerName: 'Camila Rojas',
      customerPhone: '+56 9 8123 4567',
      items: [{ productId: 'p1', title: 'Top Asimétrico Drapeado', sku: 'FIO-TP-001', priceClp: 28900, quantity: 1 }],
      subtotalClp: 28900,
      discountClp: 0,
      totalClp: 28900,
      paymentMethod: 'transferencia',
      metroStation: 'Metro Baquedano, salida Bustamante',
      deliveryDate: '2026-12-08',
      deliveryTime: '17:00 - 18:00',
      deliveryNotes: '',
      exactPayment: true,
      cashBillAmountClp: 0,
      changeDueClp: 0,
    },
    { storeName: 'FioStyle.cl' },
  );
  assert.ok(transferMsg.includes('Transferencia bancaria'));
  assert.ok(transferMsg.includes('Metro Baquedano, salida Bustamante'));
  assert.ok(transferMsg.includes('17:00 - 18:00'));

  const msg = buildWhatsAppOrderMessage(
    {
      orderNumber: 'FIO-4021',
      customerName: 'Camila Rojas',
      customerPhone: '+56 9 8123 4567',
      items: [{ productId: 'p1', title: 'Top Asimétrico Drapeado', sku: 'FIO-TP-001', priceClp: 28900, quantity: 1 }],
      subtotalClp: 28900,
      discountClp: 0,
      totalClp: 28900,
      paymentMethod: 'efectivo',
      metroStation: 'L1 · Los Leones',
      deliveryDate: '2026-12-08',
      deliveryTime: '17:00 - 18:00',
      deliveryNotes: 'Cambio de andén',
      exactPayment: false,
      cashBillAmountClp: 40000,
      changeDueClp: 11100,
    },
    { storeName: 'FioStyle.cl' },
  );

  assert.ok(msg.includes('FIO-4021'));
  assert.ok(msg.includes('FioStyle.cl'));
  assert.ok(msg.includes('L1 · Los Leones'));
  assert.ok(msg.includes('17:00 - 18:00'));
  assert.ok(msg.includes('$40.000'));
  assert.ok(msg.includes('$11.100'));

  const url = buildWhatsAppUrl('+56 9 5039 2469', msg);
  assert.ok(url.startsWith('https://wa.me/56950392469?text='));
});

test('loyalty points and customer tier progression work accurately', () => {
  assert.equal(calculatePointsEarned(89900, 1), 89);
  assert.equal(getCustomerTier(50, SEED_REWARDS)?.title, 'Nivel Esencial');
  assert.equal(getCustomerTier(180, SEED_REWARDS)?.title, 'Nivel Fio Lover');
  assert.equal(getCustomerTier(450, SEED_REWARDS)?.title, 'Nivel Embajadora FS');
});

test('calculateFinancialSummary aggregates revenue, COGS, expenses, and low stock', () => {
  const sampleOrders: Order[] = [
    {
      id: 'ord-1',
      orderNumber: 'FIO-1001',
      userId: 'u1',
      customerName: 'Sofía Pérez',
      customerPhone: '+56911112222',
      customerEmail: 'sofia@test.cl',
      items: [{ productId: 'prod-top-asimetrico', title: 'Top Asimétrico Drapeado', sku: 'FIO-TP-001', priceClp: 18990, quantity: 1 }],
      subtotalClp: 18990,
      discountClp: 0,
      totalClp: 18990,
      paymentMethod: 'transferencia',
      metroStation: '',
      deliveryDate: '',
      deliveryTime: '',
      deliveryNotes: '',
      exactPayment: true,
      cashBillAmountClp: 0,
      changeDueClp: 0,
      status: 'confirmado',
    },
  ];
  const summary = calculateFinancialSummary(SEED_PRODUCTS, SEED_PRODUCT_COSTS, sampleOrders, SEED_FINANCES);
  assert.equal(summary.totalRevenueClp, 18990 + 248900);
  assert.equal(summary.totalExpensesClp, 86000 + 25000);
  assert.equal(summary.estimatedCogsClp, 7800);
  assert.equal(summary.netProfitClp, 18990 + 248900 - 111000 - 7800);
  assert.equal(summary.lowStockCount, 1); // prod-top-animal-print has stock 2 <= minStock 3
});

test('isVerifiedAdminEmail authorizes all 4 admin emails only when verified and rejects others', () => {
  const authorized = [
    'ostosjesus8@gmail.com',
    'gutierrezfiorela654@gmail.com',
    'victornac38@gmail.com',
    'carmenvherrera01@gmail.com',
  ];

  for (const email of authorized) {
    assert.equal(isVerifiedAdminEmail(email, true), true);
    assert.equal(isVerifiedAdminEmail(`  ${email.toUpperCase()}  `, true), true);
    assert.equal(isVerifiedAdminEmail(email, false), false);
    assert.equal(isVerifiedAdminEmail(email, undefined), false);
  }

  assert.equal(isVerifiedAdminEmail('cliente@gmail.com', true), false);
  assert.equal(isVerifiedAdminEmail('', true), false);
  assert.equal(isVerifiedAdminEmail(null, true), false);
});

test('store themes expose 4 profiles and resolveStoreTheme validates safely', () => {
  assert.equal(STORE_THEMES.length, 4);
  assert.equal(isValidStoreThemeId('fiostyle-espresso'), true);
  assert.equal(isValidStoreThemeId('compras-premium'), true);
  assert.equal(isValidStoreThemeId('moda-rosa'), true);
  assert.equal(isValidStoreThemeId('azul-marino'), true);
  assert.equal(isValidStoreThemeId('unknown-theme'), false);

  assert.equal(resolveStoreTheme('compras-premium'), 'compras-premium');
  assert.equal(resolveStoreTheme('moda-rosa'), 'moda-rosa');
  assert.equal(resolveStoreTheme('azul-marino'), 'azul-marino');
  assert.equal(resolveStoreTheme(undefined), DEFAULT_STORE_THEME);
  assert.equal(resolveStoreTheme('malicious'), DEFAULT_STORE_THEME);
});

test('color mode helpers validate and resolve stored or OS preference', () => {
  assert.equal(isValidColorMode('light'), true);
  assert.equal(isValidColorMode('dark'), true);
  assert.equal(isValidColorMode('auto'), false);

  assert.equal(resolveInitialColorMode('dark', false), 'dark');
  assert.equal(resolveInitialColorMode('light', true), 'light');
  assert.equal(resolveInitialColorMode(null, true), 'dark');
  assert.equal(resolveInitialColorMode(null, false), 'light');
  assert.equal(resolveInitialColorMode('invalid', true), 'dark');
});

test('buildHeroShowcaseSlides and getHeroSlotPair rotate distinct active catalog products', () => {
  const slides = buildHeroShowcaseSlides(SEED_PRODUCTS);
  assert.equal(slides.length, SEED_PRODUCTS.length);

  const seenPrimaryIds = new Set<string>();
  for (let tick = 0; tick < slides.length; tick++) {
    const pair = getHeroSlotPair(slides, tick);
    assert.ok(pair.primary);
    assert.ok(pair.secondary);
    assert.notEqual(pair.primary.product.id, pair.secondary.product.id);
    seenPrimaryIds.add(pair.primary.product.id);
  }
  assert.equal(seenPrimaryIds.size, slides.length);

  const inactiveFiltered = buildHeroShowcaseSlides(
    SEED_PRODUCTS.map((p, idx) => ({ ...p, active: idx < 2 })),
  );
  assert.equal(inactiveFiltered.length, 2);

  const singleMultiImage = buildHeroShowcaseSlides([SEED_PRODUCTS[0]]);
  assert.equal(singleMultiImage.length, SEED_PRODUCTS[0].images.length);

  const emptyPair = getHeroSlotPair([], 0);
  assert.deepEqual(emptyPair, { primary: null, secondary: null });
});

test('product variants compute effective stock, price range, composite cart keys, and stock deduction', () => {
  const variantProduct = SEED_PRODUCTS[0];
  assert.ok(variantProduct.variants && variantProduct.variants.length >= 2);

  assert.equal(getEffectiveProductStock(variantProduct), 11);
  assert.deepEqual(getEffectiveProductPriceRange(variantProduct), {
    minPriceClp: 18990,
    maxPriceClp: 18990,
    hasRange: false,
  });
  assert.deepEqual(
    getEffectiveProductPriceRange({
      ...variantProduct,
      variants: [
        { ...variantProduct.variants[0], priceClp: 18990 },
        { ...variantProduct.variants[1], priceClp: 21990 },
      ],
    }),
    {
      minPriceClp: 18990,
      maxPriceClp: 21990,
      hasRange: true,
    },
  );

  const firstVar = variantProduct.variants[0];
  const secondVar = variantProduct.variants[1];
  assert.notEqual(
    getCartItemKey({ productId: variantProduct.id, variantId: firstVar.id }),
    getCartItemKey({ productId: variantProduct.id, variantId: secondVar.id }),
  );
  assert.equal(resolveSelectedVariant(variantProduct, secondVar.id)?.id, secondVar.id);
  assert.equal(resolveSelectedVariant(variantProduct, 'missing-var')?.id, firstVar.id);

  const deducted = deductProductStockForOrderItem(variantProduct, {
    variantId: secondVar.id,
    quantity: 2,
  });
  assert.equal(deducted.nextStock, 9);
  assert.equal(deducted.nextVariants?.find((v) => v.id === secondVar.id)?.stock, secondVar.stock - 2);
  assert.equal(deducted.nextVariants?.find((v) => v.id === firstVar.id)?.stock, firstVar.stock);

  const waMsg = buildWhatsAppOrderMessage(
    {
      orderNumber: 'FIO-7788',
      customerName: 'Daniela Soto',
      customerPhone: '+56 9 7777 8888',
      items: [
        {
          productId: variantProduct.id,
          variantId: secondVar.id,
          variantName: secondVar.name,
          title: variantProduct.title,
          sku: secondVar.sku,
          priceClp: secondVar.priceClp,
          quantity: 1,
        },
      ],
      subtotalClp: secondVar.priceClp,
      discountClp: 0,
      totalClp: secondVar.priceClp,
      paymentMethod: 'transferencia',
      metroStation: '',
      deliveryDate: '',
      deliveryTime: '',
      deliveryNotes: '',
      exactPayment: true,
      cashBillAmountClp: 0,
      changeDueClp: 0,
    },
    { storeName: 'FioStyle.cl' },
  );
  assert.ok(waMsg.includes(`[${secondVar.name}]`));
});

test('resolveCatalogViewMode defaults to compact and accepts large or compact', () => {
  assert.equal(resolveCatalogViewMode('large'), 'large');
  assert.equal(resolveCatalogViewMode('compact'), 'compact');
  assert.equal(resolveCatalogViewMode(null), 'compact');
  assert.equal(resolveCatalogViewMode('invalid'), 'compact');
});

test('WhatsApp helpers normalize legacy placeholder to +56 9 5039 2469 and format full cart message', () => {
  assert.equal(resolveEffectiveWhatsAppNumber('56998765432'), OFFICIAL_WHATSAPP_NUMBER);
  assert.equal(resolveEffectiveWhatsAppNumber('+56 9 5039 2469'), '56950392469');
  assert.equal(resolveEffectiveWhatsAppNumber(''), OFFICIAL_WHATSAPP_NUMBER);
  assert.equal(formatWhatsAppDisplayNumber('56950392469'), '+56 9 5039 2469');

  const msg = buildQuickCartWhatsAppMessage(
    [
      {
        productId: 'prod-top-asimetrico',
        variantId: 'var-top-marf-m',
        variantName: 'Crema Marfil · M/L',
        title: 'Top Asimétrico Drapeado',
        sku: 'FIO-TP-001-MAR',
        priceClp: 18990,
        quantity: 2,
        maxStock: 5,
        image: '',
      },
    ],
    { subtotalClp: 37980, discountClp: 3798, totalClp: 34182 },
    { storeName: 'FioStyle.cl' },
    'Nivel Esencial',
    'Carmen Herrera',
  );

  assert.ok(msg.includes('2x Top Asimétrico Drapeado [Crema Marfil · M/L]'));
  assert.ok(msg.includes('FIO-TP-001-MAR'));
  assert.ok(msg.includes('$37.980'));
  assert.ok(msg.includes('-$3.798'));
  assert.ok(msg.includes('$34.182'));
  assert.ok(msg.includes('Carmen Herrera'));

  const url = buildWhatsAppUrl('+56 9 5039 2469', msg);
  assert.ok(url.startsWith('https://wa.me/56950392469?text='));
});

test('welcome tier, Chilean phone normalization, abandoned bag reminder, and timestamp helpers work accurately', () => {
  const welcome = getWelcomeDiscountTier(SEED_REWARDS);
  assert.equal(welcome.title, 'Nivel Esencial');
  assert.equal(welcome.discountPercent, 5);
  assert.deepEqual(getWelcomeDiscountTier([]), { title: 'Nivel Esencial', discountPercent: 5 });

  assert.equal(formatChileanWhatsAppDigits('912345678'), '56912345678');
  assert.equal(formatChileanWhatsAppDigits('12345678'), '56912345678');
  assert.equal(formatChileanWhatsAppDigits('+56 9 8765 4321'), '56987654321');
  assert.equal(formatChileanWhatsAppDigits(''), '');

  const guestMsg = buildAbandonedBagReminderMessage(
    {
      customerName: 'Valentina',
      hasAccount: false,
      items: [{ title: 'Top Asimétrico Drapeado', variantName: 'Negro · S/M', quantity: 1 }],
      totalClp: 18990,
    },
    'FioStyle.cl',
  );
  assert.ok(guestMsg.includes('Hola Valentina'));
  assert.ok(guestMsg.includes('Top Asimétrico Drapeado [Negro · S/M]'));
  assert.ok(guestMsg.includes('$18.990'));
  assert.ok(guestMsg.includes('creando') || guestMsg.includes('creas tu cuenta'));

  const memberMsg = buildAbandonedBagReminderMessage(
    {
      customerName: 'Sofía',
      hasAccount: true,
      items: [{ title: 'Body Rib', quantity: 2 }],
      totalClp: 35980,
    },
    'FioStyle.cl',
  );
  assert.ok(memberMsg.includes('Hola Sofía'));
  assert.equal(memberMsg.includes('creas tu cuenta'), false);

  const rawUrl = buildRawWhatsAppChatUrl('912345678', guestMsg);
  assert.ok(rawUrl.startsWith('https://wa.me/56912345678?text='));
  assert.equal(buildRawWhatsAppChatUrl('', guestMsg), '');

  assert.equal(getRecordTimeMs(null), 0);
  assert.equal(getRecordTimeMs(1700000000000), 1700000000000);
  assert.equal(getRecordTimeMs({ seconds: 1700000000 }), 1700000000000);
  assert.equal(getRecordTimeMs({ toMillis: () => 1700000001234 }), 1700000001234);
  assert.equal(getRecordTimeMs('2026-12-06T12:00:00.000Z'), Date.parse('2026-12-06T12:00:00.000Z'));
});

test('customer tier progress, redeemable perk evaluation, order partitioning, and voucher discounts work cleanly', () => {
  const startProgress = getNextCustomerTierProgress(50, SEED_REWARDS);
  assert.equal(startProgress.currentTier?.title, 'Nivel Esencial');
  assert.equal(startProgress.nextTier?.title, 'Nivel Fio Lover');
  assert.equal(startProgress.pointsRemaining, 100);
  assert.equal(startProgress.progressPercent, 33);

  const topProgress = getNextCustomerTierProgress(500, SEED_REWARDS);
  assert.equal(topProgress.currentTier?.title, 'Nivel Embajadora FS');
  assert.equal(topProgress.nextTier, null);
  assert.equal(topProgress.pointsRemaining, 0);
  assert.equal(topProgress.progressPercent, 100);

  const evaluated = evaluateRedeemablePerks(85, SEED_REWARDS);
  assert.equal(evaluated.length, 4);
  assert.equal(evaluated[0].canRedeem, true); // 50 pts welcome perk
  assert.equal(evaluated[1].canRedeem, true); // 80 pts delivery perk
  assert.equal(evaluated[2].canRedeem, false); // 100 pts bonus
  assert.equal(evaluated[2].pointsMissing, 15);

  const code = generateRedemptionCode();
  assert.match(code, /^FIO-[A-Z0-9]{4}$/);

  const summary = calculateBagDiscountSummary(
    [
      {
        productId: 'p1',
        title: 'Blusa Marfil',
        sku: 'FIO-BL-002',
        priceClp: 30000,
        quantity: 1,
        maxStock: 5,
        image: '',
      },
    ],
    5,
    {
      rewardTitle: 'Bono $5.000',
      code: 'FIO-AB12',
      discountPercent: 0,
      discountAmountClp: 5000,
    },
  );
  assert.equal(summary.subtotalClp, 30000);
  assert.equal(summary.tierDiscountClp, 1500);
  assert.equal(summary.redemptionDiscountClp, 5000);
  assert.equal(summary.discountClp, 6500);
  assert.equal(summary.totalClp, 23500);

  const orders: Order[] = [
    {
      id: 'o1',
      orderNumber: 'FIO-1001',
      userId: 'u1',
      customerName: 'Carmen',
      customerPhone: '+56911112222',
      customerEmail: 'c@test.cl',
      items: [],
      subtotalClp: 20000,
      discountClp: 0,
      totalClp: 20000,
      paymentMethod: 'transferencia',
      metroStation: 'Metro Los Leones',
      deliveryDate: '2026-12-07',
      deliveryTime: '17:00 - 18:00',
      deliveryNotes: '',
      exactPayment: true,
      cashBillAmountClp: 0,
      changeDueClp: 0,
      status: 'entregado',
    },
    {
      id: 'o2',
      orderNumber: 'FIO-1002',
      userId: 'u1',
      customerName: 'Carmen',
      customerPhone: '+56911112222',
      customerEmail: 'c@test.cl',
      items: [],
      subtotalClp: 15000,
      discountClp: 0,
      totalClp: 15000,
      paymentMethod: 'efectivo',
      metroStation: 'Metro Tobalaba',
      deliveryDate: '2026-12-08',
      deliveryTime: '18:00 - 19:00',
      deliveryNotes: '',
      exactPayment: true,
      cashBillAmountClp: 0,
      changeDueClp: 0,
      status: 'pendiente',
    },
    {
      id: 'o3',
      orderNumber: 'FIO-1003',
      userId: 'u1',
      customerName: 'Carmen',
      customerPhone: '+56911112222',
      customerEmail: 'c@test.cl',
      items: [],
      subtotalClp: 10000,
      discountClp: 0,
      totalClp: 10000,
      paymentMethod: 'transferencia',
      metroStation: 'Metro Baquedano',
      deliveryDate: '2026-12-09',
      deliveryTime: '12:00 - 13:00',
      deliveryNotes: '',
      exactPayment: true,
      cashBillAmountClp: 0,
      changeDueClp: 0,
      status: 'cancelado',
    },
  ];
  const partitioned = partitionCustomerOrders(orders, 1);
  assert.equal(partitioned.completedPurchases.length, 1);
  assert.equal(partitioned.pendingOrders.length, 1);
  assert.equal(partitioned.cancelledOrders.length, 1);
  assert.equal(partitioned.totalSpentClp, 20000);
  assert.equal(partitioned.pointsEarnedConfirmed, 20);
  assert.equal(partitioned.pointsPendingConfirmation, 15);
});

test('parseClpInput and formatClpInputValue support Chilean peso values such as 18990 and 18.990', () => {
  assert.equal(parseClpInput('18990'), 18990);
  assert.equal(parseClpInput('18.990'), 18990);
  assert.equal(parseClpInput('$18.990'), 18990);
  assert.equal(parseClpInput('24 990'), 24990);
  assert.equal(parseClpInput('14,990'), 14990);
  assert.equal(parseClpInput(''), 0);
  assert.equal(parseClpInput(18990), 18990);
  assert.equal(formatClpInputValue(18990), '18.990');
  assert.equal(formatClpInputValue(0, true), '');
  assert.equal(formatClpInputValue(0, false), '0');
});

test('dual WhatsApp switch and schedule routing direct orders to primary or secondary number (921932384)', () => {
  assert.equal(SECONDARY_WHATSAPP_NUMBER, '56921932384');
  assert.equal(resolveEffectiveWhatsAppNumber('921932384'), '56921932384');
  assert.equal(normalizeScheduleTime('25:99', '14:00'), '14:00');

  const baseConfig = {
    whatsappNumber: '56950392469',
    whatsappPrimaryLabel: 'Fiorela',
    whatsappSecondaryNumber: '921932384',
    whatsappSecondaryLabel: 'Pareja',
    whatsappScheduleSecondaryStart: '14:00',
    whatsappScheduleSecondaryEnd: '21:00',
  };

  const manualPrimary = resolveActiveWhatsAppRoute({
    ...baseConfig,
    whatsappRoutingMode: 'manual_primary',
  });
  assert.equal(manualPrimary.activeTarget, 'primary');
  assert.equal(manualPrimary.number, '56950392469');

  const manualSecondary = resolveActiveWhatsAppRoute({
    ...baseConfig,
    whatsappRoutingMode: 'manual_secondary',
  });
  assert.equal(manualSecondary.activeTarget, 'secondary');
  assert.equal(manualSecondary.number, '56921932384');
  assert.equal(manualSecondary.displayNumber, '+56 9 2193 2384');

  // Same-day window 14:00 - 21:00
  assert.equal(isTimeWithinScheduleWindow(13 * 60 + 59, '14:00', '21:00'), false);
  assert.equal(isTimeWithinScheduleWindow(14 * 60, '14:00', '21:00'), true);
  assert.equal(isTimeWithinScheduleWindow(20 * 60 + 59, '14:00', '21:00'), true);
  assert.equal(isTimeWithinScheduleWindow(21 * 60, '14:00', '21:00'), false);

  // Overnight window 21:00 - 09:00
  assert.equal(isTimeWithinScheduleWindow(22 * 60, '21:00', '09:00'), true);
  assert.equal(isTimeWithinScheduleWindow(8 * 60 + 30, '21:00', '09:00'), true);
  assert.equal(isTimeWithinScheduleWindow(12 * 60, '21:00', '09:00'), false);

  // Check real Date evaluation against America/Santiago (UTC-3 in December)
  const santiago15h = new Date('2026-12-06T18:30:00.000Z'); // 15:30 Santiago
  const santiago10h = new Date('2026-12-06T13:30:00.000Z'); // 10:30 Santiago
  assert.equal(
    resolveActiveWhatsAppRoute({ ...baseConfig, whatsappRoutingMode: 'schedule' }, santiago15h)
      .number,
    '56921932384',
  );
  assert.equal(
    resolveActiveWhatsAppRoute({ ...baseConfig, whatsappRoutingMode: 'schedule' }, santiago10h)
      .number,
    '56950392469',
  );
});

test('USACH delivery has no surcharge while Metro a convenir adds configurable surcharge', () => {
  assert.equal(resolveMetroDeliveryFeeClp(null), DEFAULT_METRO_DELIVERY_FEE_CLP);
  assert.equal(resolveMetroDeliveryFeeClp({ metroDeliveryFeeClp: 2500 }), 2500);
  assert.equal(calculateDeliveryFeeClp('usach', { metroDeliveryFeeClp: 2500 }), 0);
  assert.equal(calculateDeliveryFeeClp('metro', { metroDeliveryFeeClp: 2500 }), 2500);

  const bagSummary = calculateBagDiscountSummary(
    [
      {
        productId: 'p1',
        title: 'Top Asimétrico',
        sku: 'FIO-TP-001',
        priceClp: 18990,
        quantity: 1,
        maxStock: 5,
        image: '',
      },
    ],
    0,
    null,
  );

  const usachTotals = calculateCheckoutSummary(bagSummary, 'usach', { metroDeliveryFeeClp: 2500 });
  assert.equal(usachTotals.deliveryFeeClp, 0);
  assert.equal(usachTotals.totalClp, 18990);

  const metroTotals = calculateCheckoutSummary(bagSummary, 'metro', { metroDeliveryFeeClp: 2500 });
  assert.equal(metroTotals.deliveryFeeClp, 2500);
  assert.equal(metroTotals.totalClp, 21490);

  const usachWaMsg = buildWhatsAppOrderMessage(
    {
      orderNumber: 'FIO-8801',
      customerName: 'Sofía Muñoz',
      customerPhone: '+56 9 5555 4444',
      items: [{ productId: 'p1', title: 'Top Asimétrico', sku: 'FIO-TP-001', priceClp: 18990, quantity: 1 }],
      subtotalClp: 18990,
      discountClp: 0,
      deliveryType: 'usach',
      deliveryFeeClp: 0,
      totalClp: 18990,
      paymentMethod: 'transferencia',
      metroStation: USACH_DELIVERY_LABEL,
      deliveryDate: '2026-12-09',
      deliveryTime: '14:00 - 15:00',
      deliveryNotes: '',
      exactPayment: true,
      cashBillAmountClp: 0,
      changeDueClp: 0,
    },
    { storeName: 'FioStyle.cl' },
  );
  assert.ok(usachWaMsg.includes('U. de Santiago (USACH)'));
  assert.ok(usachWaMsg.includes('Sin recargo'));

  const metroWaMsg = buildWhatsAppOrderMessage(
    {
      orderNumber: 'FIO-8802',
      customerName: 'Sofía Muñoz',
      customerPhone: '+56 9 5555 4444',
      items: [{ productId: 'p1', title: 'Top Asimétrico', sku: 'FIO-TP-001', priceClp: 18990, quantity: 1 }],
      subtotalClp: 18990,
      discountClp: 0,
      deliveryType: 'metro',
      deliveryFeeClp: 2500,
      totalClp: 21490,
      paymentMethod: 'efectivo',
      metroStation: 'Metro Baquedano',
      deliveryDate: '2026-12-09',
      deliveryTime: '17:00 - 18:00',
      deliveryNotes: '',
      exactPayment: false,
      cashBillAmountClp: 30000,
      changeDueClp: 8510,
    },
    { storeName: 'FioStyle.cl' },
  );
  assert.ok(metroWaMsg.includes('+$2.500'));
  assert.ok(metroWaMsg.includes('$21.490'));
  assert.ok(metroWaMsg.includes('Metro Baquedano'));
  assert.ok(metroWaMsg.includes('$8.510'));
});

test('mobile devices open native whatsapp:// deep link directly while desktop uses wa.me web link', () => {
  assert.equal(
    isMobileDevice(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
      5,
      true,
    ),
    true,
  );
  assert.equal(
    isMobileDevice(
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36',
      5,
      true,
    ),
    true,
  );
  // iPhone / iPad with "Request Desktop Website" enabled
  assert.equal(
    isMobileDevice(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
      5,
      true,
    ),
    true,
  );
  // Android Chrome with "Desktop site" enabled
  assert.equal(
    isMobileDevice(
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
      5,
      true,
    ),
    true,
  );
  // Desktop browsers
  assert.equal(
    isMobileDevice(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
      0,
      false,
    ),
    false,
  );
  assert.equal(
    isMobileDevice(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
      0,
      false,
    ),
    false,
  );

  const appUrl = buildWhatsAppAppUrl('+56 9 5039 2469', 'Hola pedido #FIO-123');
  assert.equal(
    appUrl,
    'whatsapp://send?phone=56950392469&text=Hola%20pedido%20%23FIO-123',
  );

  const preferredMobile = getPreferredWhatsAppUrl('921932384', 'Hola', true);
  assert.equal(preferredMobile, 'whatsapp://send?phone=56921932384&text=Hola');

  const preferredDesktop = getPreferredWhatsAppUrl('921932384', 'Hola', false);
  assert.equal(preferredDesktop, 'https://wa.me/56921932384?text=Hola');

  const rawAppUrl = buildRawWhatsAppAppUrl('9 8765 4321', 'Recordatorio bolsa');
  assert.equal(
    rawAppUrl,
    'whatsapp://send?phone=56987654321&text=Recordatorio%20bolsa',
  );
  assert.equal(buildRawWhatsAppAppUrl('', 'Hola'), '');
  assert.equal(
    getPreferredRawWhatsAppUrl('+56 9 8765 4321', 'Hola', true),
    'whatsapp://send?phone=56987654321&text=Hola',
  );
  assert.equal(
    getPreferredRawWhatsAppUrl('+56 9 8765 4321', 'Hola', false),
    'https://wa.me/56987654321?text=Hola',
  );
});

test('appendLocalOrderBackup stores deduplicated bounded order backups safely', () => {
  const first = appendLocalOrderBackup(
    'not-valid-json',
    {
      orderNumber: 'FIO-1001',
      userId: 'guest',
      customerName: 'Camila Soto',
      customerPhone: '+56 9 1111 2222',
      totalClp: 10990,
      paymentMethod: 'transferencia',
      deliveryType: 'usach',
      metroStation: 'U. de Santiago (USACH)',
      deliveryDate: '2026-12-10',
      deliveryTime: '17:00 - 18:00',
    },
    '2026-12-09T01:00:00.000Z',
    2,
  );
  const parsedFirst = JSON.parse(first);
  assert.equal(parsedFirst.length, 1);
  assert.equal(parsedFirst[0].orderNumber, 'FIO-1001');
  assert.equal(parsedFirst[0].totalClp, 10990);

  const second = appendLocalOrderBackup(
    first,
    {
      orderNumber: 'FIO-1002',
      userId: 'guest',
      customerName: 'Sofía Pérez',
      customerPhone: '+56 9 3333 4444',
      totalClp: 20990,
      paymentMethod: 'efectivo',
      deliveryType: 'metro',
      metroStation: 'Metro Los Leones',
      deliveryDate: '2026-12-11',
      deliveryTime: '18:00 - 19:00',
    },
    '2026-12-09T02:00:00.000Z',
    2,
  );
  const third = appendLocalOrderBackup(
    second,
    {
      orderNumber: 'FIO-1003',
      userId: 'guest',
      customerName: 'Valentina Díaz',
      customerPhone: '+56 9 5555 6666',
      totalClp: 15990,
      paymentMethod: 'transferencia',
      deliveryType: 'usach',
      metroStation: 'U. de Santiago (USACH)',
      deliveryDate: '2026-12-12',
      deliveryTime: '16:00 - 17:00',
    },
    '2026-12-09T03:00:00.000Z',
    2,
  );
  const parsedThird = JSON.parse(third);
  assert.equal(parsedThird.length, 2);
  assert.equal(parsedThird[0].orderNumber, 'FIO-1003');
  assert.equal(parsedThird[1].orderNumber, 'FIO-1002');
});

test('garment size variants enforce explicit customer selection, disable out-of-stock sizes, and support admin stock updates', () => {
  assert.ok(STANDARD_GARMENT_SIZES.includes('Talla S'));
  assert.ok(STANDARD_GARMENT_SIZES.includes('Talla M'));
  assert.ok(STANDARD_GARMENT_SIZES.includes('Talla L'));

  const firstProduct = SEED_PRODUCTS[0];
  const sizes = getProductSizeVariants(firstProduct);
  assert.ok(sizes.length >= 3);

  const inStockSize = sizes.find((v) => v.stock > 0);
  const outOfStockSize = sizes.find((v) => v.stock === 0);
  assert.ok(inStockSize, 'Expected at least one in-stock size variant');
  assert.ok(outOfStockSize, 'Expected at least one out-of-stock (0 stock) size variant');

  assert.equal(isVariantInStock(inStockSize), true);
  assert.equal(isVariantInStock(outOfStockSize), false);
  assert.equal(isVariantInStock(null), false);

  // Customer must explicitly select a size: null/empty selection returns null
  assert.equal(resolveExplicitlySelectedVariant(firstProduct, null), null);
  assert.equal(resolveExplicitlySelectedVariant(firstProduct, undefined), null);
  assert.equal(resolveExplicitlySelectedVariant(firstProduct, ''), null);

  // Selecting an out-of-stock size is rejected (returns null)
  assert.equal(resolveExplicitlySelectedVariant(firstProduct, outOfStockSize.id), null);

  // Selecting an available size resolves that exact size variant
  assert.equal(
    resolveExplicitlySelectedVariant(firstProduct, inStockSize.id)?.id,
    inStockSize.id,
  );

  // Legacy product without explicit variants or size feature line derives Talla S, Talla M, Talla L deterministically
  const legacyProduct = {
    ...firstProduct,
    id: 'prod-legacy',
    sku: 'FIO-LEG-01',
    stock: 5,
    features: ['Tela suave respirable', 'Costuras reforzadas'],
    variants: undefined,
  };
  const derivedSizes = getProductSizeVariants(legacyProduct);
  assert.equal(derivedSizes.length, 3);
  assert.deepEqual(
    derivedSizes.map((v) => v.name),
    ['Talla S', 'Talla M', 'Talla L'],
  );
  assert.equal(
    derivedSizes.reduce((sum, v) => sum + v.stock, 0),
    5,
  );

  // Cloud Firestore product without top-level variants key parses natural-language "Tallas XS, S, M y L" feature
  const cloudBlusaProduct = {
    ...firstProduct,
    id: 'prod-blusa-casual-formal',
    sku: 'FIO-BL-001',
    priceClp: 10990,
    stock: 6,
    features: [
      'Colores: Amarillo Pastel, rosa pastel, blanco y negro',
      'Cortes princesa que estructuran el torso',
      'Tallas XS, S, M y L',
    ],
    variants: undefined,
  };
  const naturalParsed = getProductSizeVariants(cloudBlusaProduct);
  assert.deepEqual(
    naturalParsed.map((v) => v.name),
    ['Talla XS', 'Talla S', 'Talla M', 'Talla L'],
  );
  assert.equal(
    naturalParsed.reduce((sum, v) => sum + v.stock, 0),
    6,
  );

  // Encoding per-size stock into features persists 0-stock sizes cleanly without top-level variants field
  const updatedCloudSizes = updateVariantStockInList(naturalParsed, naturalParsed[3].id, 0);
  const mergedFeatures = mergeSizeVariantsIntoFeatures(cloudBlusaProduct.features, updatedCloudSizes);
  assert.ok(mergedFeatures.some((f) => f.startsWith('Tallas y stock:')));
  assert.equal(extractDisplayFeatures(mergedFeatures).length, 2);
  assert.equal(
    encodeSizeVariantsFeature(updatedCloudSizes),
    'Tallas y stock: Talla XS (2) | Talla S (2) | Talla M (1) | Talla L (0)',
  );

  const reloadedCloudProduct = {
    ...cloudBlusaProduct,
    stock: 5,
    features: mergedFeatures,
    variants: undefined,
  };
  const parsedReloaded = getProductSizeVariants(reloadedCloudProduct);
  assert.deepEqual(
    parsedReloaded.map((v) => ({ name: v.name, stock: v.stock })),
    [
      { name: 'Talla XS', stock: 2 },
      { name: 'Talla S', stock: 2 },
      { name: 'Talla M', stock: 1 },
      { name: 'Talla L', stock: 0 },
    ],
  );
  assert.equal(getEffectiveProductStock(reloadedCloudProduct), 5);

  // Admin per-size stock update and 1-click out-of-stock / replenish
  const zeroed = updateVariantStockInList(sizes, inStockSize.id, 0);
  assert.equal(zeroed.find((v) => v.id === inStockSize.id)?.stock, 0);

  const replenished = updateVariantStockInList(zeroed, outOfStockSize.id, 4);
  assert.equal(replenished.find((v) => v.id === outOfStockSize.id)?.stock, 4);

  // Admin upsert standard size variant
  const withXl = upsertStandardSizeVariant(sizes, 'Talla XL', firstProduct.sku, firstProduct.priceClp, 3);
  assert.equal(withXl.length, sizes.length + 1);
  assert.equal(withXl[withXl.length - 1].name, 'Talla XL');
  assert.equal(withXl[withXl.length - 1].stock, 3);
});

test('getBestSellerProducts ranks active in-stock garments by sales volume and featured priority', () => {
  const catalog = SEED_PRODUCTS.map((p, idx) => ({
    ...p,
    active: idx !== 4, // deactivate 5th product to verify active filtering
    featured: idx === 1 || idx === 3,
    stock: idx === 0 ? 0 : p.stock,
    variants:
      idx === 0 && p.variants
        ? p.variants.map((v) => ({ ...v, stock: 0 }))
        : p.variants,
  }));

  // Without orders (guest view), in-stock featured garments lead and out-of-stock are demoted
  const guestBest = getBestSellerProducts(catalog, [], 4);
  assert.equal(guestBest.length, 4);
  assert.equal(guestBest[0].rank, 1);
  assert.equal(guestBest[0].product.id, catalog[1].id);
  assert.equal(guestBest[1].product.id, catalog[3].id);
  assert.equal(
    guestBest.some((b) => b.product.id === catalog[4].id),
    false,
    'Inactive product must not appear in best sellers',
  );
  assert.equal(
    guestBest.some((b) => b.product.id === catalog[0].id),
    false,
    'Out-of-stock item is excluded from top 4 when >=4 in-stock garments exist',
  );
  const fullRanked = getBestSellerProducts(catalog, [], catalog.length);
  assert.equal(
    fullRanked[fullRanked.length - 1].product.id,
    catalog[0].id,
    'Out-of-stock item is demoted behind all in-stock items',
  );

  // With confirmed orders and one cancelled order, non-cancelled sales lead the ranking
  const ordersForRanking: Order[] = [
    {
      id: 'ord-r1',
      orderNumber: 'FIO-9001',
      userId: 'u1',
      customerName: 'Camila',
      customerPhone: '+56911112222',
      customerEmail: 'c@test.cl',
      items: [
        {
          productId: catalog[2].id,
          title: catalog[2].title,
          sku: catalog[2].sku,
          priceClp: catalog[2].priceClp,
          quantity: 4,
        },
        {
          productId: catalog[3].id,
          title: catalog[3].title,
          sku: catalog[3].sku,
          priceClp: catalog[3].priceClp,
          quantity: 2,
        },
      ],
      subtotalClp: 50000,
      discountClp: 0,
      totalClp: 50000,
      paymentMethod: 'transferencia',
      metroStation: '',
      deliveryDate: '',
      deliveryTime: '',
      deliveryNotes: '',
      exactPayment: true,
      cashBillAmountClp: 0,
      changeDueClp: 0,
      status: 'confirmado',
    },
    {
      id: 'ord-r2',
      orderNumber: 'FIO-9002',
      userId: 'u2',
      customerName: 'Valentina',
      customerPhone: '+56933334444',
      customerEmail: 'v@test.cl',
      items: [
        {
          productId: catalog[1].id,
          title: catalog[1].title,
          sku: catalog[1].sku,
          priceClp: catalog[1].priceClp,
          quantity: 10,
        },
      ],
      subtotalClp: 90000,
      discountClp: 0,
      totalClp: 90000,
      paymentMethod: 'transferencia',
      metroStation: '',
      deliveryDate: '',
      deliveryTime: '',
      deliveryNotes: '',
      exactPayment: true,
      cashBillAmountClp: 0,
      changeDueClp: 0,
      status: 'cancelado',
    },
  ];

  const ranked = getBestSellerProducts(catalog, ordersForRanking, 4);
  assert.equal(ranked[0].product.id, catalog[2].id);
  assert.equal(ranked[0].unitsSold, 4);
  assert.equal(ranked[1].product.id, catalog[3].id);
  assert.equal(ranked[1].unitsSold, 2);
  assert.equal(ranked[2].product.id, catalog[1].id);
  assert.equal(ranked[2].unitsSold, 0);

  // Best-seller spotlight image helper uses alternate angle when spotlighted and available
  assert.equal(
    resolveBestSellerCardImage({ images: ['img-front.jpg', 'img-worn.jpg'] }, false),
    'img-front.jpg',
  );
  assert.equal(
    resolveBestSellerCardImage({ images: ['img-front.jpg', 'img-worn.jpg'] }, true),
    'img-worn.jpg',
  );
  assert.equal(
    resolveBestSellerCardImage({ images: ['img-only.jpg'] }, true),
    'img-only.jpg',
  );
  assert.equal(resolveBestSellerCardImage({ images: [] }, true), '');
});

test('calculateAspectFitDimensions centers and prevents clipping for square, landscape, and portrait images', () => {
  // 1. Square image (1:1, e.g. 1000x1000) in contain-centered mode -> 100% visible, centered horizontally
  const squareContain = calculateAspectFitDimensions(1000, 1000, 3 / 4, 'contain-centered', 680);
  assert.equal(squareContain.targetWidth, 510);
  assert.equal(squareContain.targetHeight, 680);
  assert.equal(squareContain.drawWidth, 510);
  assert.equal(squareContain.drawHeight, 510);
  assert.equal(squareContain.drawX, 0);
  assert.equal(squareContain.drawY, 85); // (680 - 510) / 2 = 85 centered vertically!
  assert.equal(squareContain.isCropped, false);

  // 2. Landscape image (16:9, e.g. 1920x1080) in contain-centered mode -> 100% visible, centered vertically
  const landscapeContain = calculateAspectFitDimensions(1920, 1080, 3 / 4, 'contain-centered', 680);
  assert.equal(landscapeContain.targetWidth, 510);
  assert.equal(landscapeContain.targetHeight, 680);
  assert.equal(landscapeContain.drawWidth, 510);
  assert.equal(landscapeContain.drawHeight, Math.round(510 * (1080 / 1920))); // 287
  assert.equal(landscapeContain.drawX, 0);
  assert.equal(landscapeContain.drawY, Math.round((680 - 287) / 2)); // 197 centered!
  assert.equal(landscapeContain.isCropped, false);

  // 3. Square image in cover-centered mode -> symmetrically cropped from center, not top
  const squareCover = calculateAspectFitDimensions(1000, 1000, 3 / 4, 'cover-centered', 680);
  assert.equal(squareCover.targetWidth, 510);
  assert.equal(squareCover.targetHeight, 680);
  assert.equal(squareCover.drawHeight, 680);
  assert.equal(squareCover.drawWidth, 680);
  assert.equal(squareCover.drawX, -85); // Symmetrical horizontal crop from center: (510 - 680)/2
  assert.equal(squareCover.drawY, 0);
  assert.equal(squareCover.isCropped, true);
});



