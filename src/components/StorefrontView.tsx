import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  ExternalLink,
  Heart,
  Instagram,
  Plus,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { FIOSTYLE_ASSETS } from '../data/seedData';
import type {
  InstagramPost,
  Product,
  RewardBenefit,
  StoreConfig,
  StoreThemeId,
  UserProfile,
} from '../types/store';
import { formatClp } from '../utils/storeLogic';
import { SafeImage } from './SafeImage';

interface StorefrontViewProps {
  products: Product[];
  instagramPosts: InstagramPost[];
  rewards: RewardBenefit[];
  storeConfig: StoreConfig;
  activeTheme: StoreThemeId;
  isAuthenticated: boolean;
  isAdmin: boolean;
  userProfile: UserProfile | null;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
  onOpenAccount: () => void;
  onOpenAdmin: () => void;
}

export function StorefrontView({
  products,
  instagramPosts,
  rewards,
  storeConfig,
  activeTheme,
  isAuthenticated,
  isAdmin,
  userProfile,
  onSelectProduct,
  onQuickAdd,
  onOpenAccount,
  onOpenAdmin,
}: StorefrontViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('Todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc'>('featured');
  const [selectedIgPost, setSelectedIgPost] = useState<InstagramPost | null>(null);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(products.map((p) => p.category))).filter(Boolean);
    return ['Todos', ...unique];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (!p.active) return false;
      const matchesCat = selectedCategory === 'Todos' || p.category === selectedCategory;
      const matchesSearch =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });

    if (sortBy === 'price-asc') {
      return [...list].sort((a, b) => a.priceClp - b.priceClp);
    }
    if (sortBy === 'price-desc') {
      return [...list].sort((a, b) => b.priceClp - a.priceClp);
    }
    return [...list].sort((a, b) => Number(b.featured) - Number(a.featured));
  }, [products, selectedCategory, searchQuery, sortBy]);

  const activeTiers = useMemo(
    () =>
      rewards
        .filter((r) => r.active && r.type === 'tier')
        .sort((a, b) => a.pointsRequired - b.pointsRequired),
    [rewards],
  );

  const activePerks = useMemo(
    () =>
      rewards
        .filter((r) => r.active && r.type === 'perk')
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [rewards],
  );

  const visibleIgPosts = useMemo(
    () => instagramPosts.filter((p) => p.featured).slice(0, 4),
    [instagramPosts],
  );

  return (
    <main id="inicio">
      {/* 1. Editorial Split Storefront Hero */}
      <section className="border-b border-line bg-card transition-colors duration-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-between gap-8 py-2">
            <div className="space-y-5">
              <div className="space-y-2.5">
                <p className="text-xs font-medium text-accent-ink tracking-wide">
                  Santiago de Chile · Moda Femenina & Básicos
                </p>
                <div className="w-10 h-0.5 bg-accent" aria-hidden="true" />
              </div>
              <h1 className="font-serif text-[clamp(2.5rem,4.4vw,3.75rem)] leading-[1.06] font-medium tracking-tight text-ink">
                Prendas versátiles con sello propio.
              </h1>
              <p className="text-base text-muted leading-relaxed max-w-md">
                Tops drapeados, blusas estructuradas y vestidos de corte limpio en tonos crema,
                mantequilla y marino. Compra directo por WhatsApp con transferencia o entrega
                coordinada en estaciones de Metro de Santiago.
              </p>
            </div>

            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-3">
                <a
                  href="#catalogo"
                  className="inline-flex items-center gap-2 px-6 py-3.5 bg-primary text-on-primary text-sm font-medium hover:bg-primary-hover transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Explorar colección</span>
                  <ArrowRight className="w-4 h-4" />
                </a>

                {isAdmin ? (
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="inline-flex items-center gap-2 px-5 py-3.5 border border-primary text-primary text-sm font-medium hover:bg-primary hover:text-on-primary transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Panel de Administrador</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenAccount}
                    className="inline-flex items-center gap-2 px-5 py-3.5 border border-input text-ink text-sm font-medium hover:border-primary hover:text-accent-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>
                      {isAuthenticated
                        ? `Club FioStyle · ${userProfile?.points ?? 0} pts`
                        : 'Iniciar sesión con Google'}
                    </span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted pt-3 border-t border-line-soft">
                <span className="whitespace-nowrap">Pago por WhatsApp</span>
                <span aria-hidden="true">·</span>
                <span className="whitespace-nowrap">Metro Stgo. L1–L6</span>
                <span aria-hidden="true">·</span>
                <span className="whitespace-nowrap">Garantía 6 meses</span>
              </div>
            </div>
          </div>

          {/* Asymmetric FioStyle.cl Lookbook & Monogram Collage */}
          <div className="lg:col-span-7 grid grid-cols-12 gap-3 min-h-[380px] lg:min-h-[480px]">
            <div className="col-span-7 overflow-hidden bg-surface">
              <SafeImage
                src={FIOSTYLE_ASSETS.topAsimetricoButter}
                alt="Top Asimétrico Drapeado en amarillo mantequilla de FioStyle.cl"
                fallbackTitle={storeConfig.storeName}
                className="w-full h-full object-cover object-top"
              />
            </div>
            <div className="col-span-5 grid grid-rows-2 gap-3">
              {activeTheme === 'fiostyle-espresso' ? (
                <div className="overflow-hidden bg-[#472A00] flex items-center justify-center">
                  <SafeImage
                    src={FIOSTYLE_ASSETS.brandTile}
                    alt="Monograma oficial FS FioStyle.cl en tono café espresso"
                    fallbackTitle="FS · FioStyle.cl"
                    className="w-full h-full object-contain"
                  />
                </div>
              ) : (
                <div className="overflow-hidden bg-monogram-bg text-monogram-ink p-5 flex items-center justify-center border border-line/40">
                  <div className="w-full h-full border border-accent/55 flex flex-col items-center justify-center text-center px-3 py-4">
                    <span className="font-serif text-5xl sm:text-6xl font-medium leading-none tracking-tight text-accent">
                      FS
                    </span>
                    <span className="w-8 h-px bg-accent/60 my-2.5" aria-hidden="true" />
                    <span className="font-serif italic text-lg tracking-wide text-monogram-ink">
                      {storeConfig.storeName}
                    </span>
                  </div>
                </div>
              )}
              <div className="overflow-hidden bg-surface">
                <SafeImage
                  src={FIOSTYLE_ASSETS.blusaCasualMarfil}
                  alt="Blusa Casual-Formal estructurada en crema marfil FioStyle.cl"
                  fallbackTitle={storeConfig.storeName}
                  className="w-full h-full object-cover object-top"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Dynamic Catalog */}
      <section id="catalogo" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <p className="text-xs text-accent-ink font-medium mb-2">Catálogo en tiempo real</p>
            <h2 className="font-serif text-3xl sm:text-4xl font-medium text-ink">
              Colección disponible
            </h2>
          </div>

          {/* Search & Sort Controls */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar prenda o código..."
                aria-label="Buscar productos en el catálogo"
                className="w-full sm:w-64 pl-10 pr-4 py-2.5 text-sm bg-card text-ink placeholder:text-subtle border border-line focus:outline-none focus:border-primary"
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'featured' | 'price-asc' | 'price-desc')}
              aria-label="Ordenar catálogo"
              className="px-3.5 py-2.5 text-sm bg-card text-ink border border-line focus:outline-none focus:border-primary"
            >
              <option value="featured">Destacados</option>
              <option value="price-asc">Precio: menor a mayor</option>
              <option value="price-desc">Precio: mayor a menor</option>
            </select>
          </div>
        </div>

        {/* Interactive Category Segmented Filter Bar */}
        <div
          role="tablist"
          aria-label="Filtrar por categoría"
          className="flex flex-wrap items-center gap-1.5 p-1 bg-surface w-fit mb-10"
        >
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={selectedCategory === cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-card text-ink shadow-xs'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {filteredProducts.length === 0 ? (
          <div className="py-16 text-center bg-card border border-line p-8">
            <p className="font-serif text-xl text-ink mb-2">
              No encontramos prendas con ese filtro
            </p>
            <p className="text-sm text-muted mb-5">
              Prueba con otra categoría o limpia tu búsqueda para ver toda la colección.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('Todos');
                setSearchQuery('');
              }}
              className="px-5 py-2.5 bg-primary text-on-primary text-xs font-medium hover:bg-primary-hover transition-colors cursor-pointer"
            >
              Ver todo el catálogo
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
            {filteredProducts.map((product) => {
              const outOfStock = product.stock <= 0;
              return (
                <motion.article
                  key={product.id}
                  layout
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  className="group bg-card border border-line flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => onSelectProduct(product)}
                      aria-label={`Ver detalles y carrusel de ${product.title}`}
                      className="block w-full aspect-[3/4] bg-surface overflow-hidden text-left cursor-pointer"
                    >
                      <SafeImage
                        src={product.images[0] || ''}
                        alt={product.title}
                        fallbackTitle={product.title}
                        className="w-full h-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                      />
                    </button>

                    <div className="p-5 pb-4">
                      <div className="flex items-center justify-between gap-2 text-xs text-muted mb-2">
                        <span>
                          {product.category}
                          <span aria-hidden="true"> · </span>
                          {outOfStock
                            ? 'Agotado'
                            : product.stock <= product.minStock
                              ? `Últimas ${product.stock} uds`
                              : `${product.stock} disponibles`}
                        </span>
                        {product.images.length > 1 && (
                          <span className="font-mono text-[11px] text-subtle">
                            {product.images.length} fotos
                          </span>
                        )}
                      </div>

                      <h3 className="text-base font-semibold text-ink mb-1.5 leading-snug">
                        <button
                          type="button"
                          onClick={() => onSelectProduct(product)}
                          className="text-left hover:text-accent-ink hover:underline underline-offset-4 cursor-pointer"
                        >
                          {product.title}
                        </button>
                      </h3>

                      <p className="text-xs text-muted line-clamp-2 leading-relaxed">
                        {product.description}
                      </p>
                    </div>
                  </div>

                  <div className="px-5 py-4 border-t border-line-soft flex items-center justify-between gap-3">
                    <span className="font-mono text-base font-medium text-ink tabular-nums">
                      {formatClp(product.priceClp)}
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectProduct(product)}
                        className="px-3 py-2 text-xs font-medium text-muted hover:text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Detalles
                      </button>
                      <button
                        type="button"
                        disabled={outOfStock}
                        onClick={() => onQuickAdd(product)}
                        aria-label={`Agregar ${product.title} a la bolsa`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-primary text-on-primary text-xs font-medium hover:bg-primary-hover disabled:bg-surface disabled:text-muted disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{outOfStock ? 'Agotado' : 'Agregar'}</span>
                      </button>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Real-Time Integrated Instagram Feed */}
      <section id="instagram" className="bg-card border-y border-line transition-colors duration-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <div className="flex items-center gap-2 text-xs text-muted mb-2">
                <Instagram className="w-3.5 h-3.5 text-accent-ink" />
                <span>{storeConfig.instagramHandle} · Actualizaciones en vivo</span>
              </div>
              <h2 className="font-serif text-3xl sm:text-4xl font-medium text-ink">
                Desde nuestro Instagram
              </h2>
            </div>

            <a
              href={`https://www.instagram.com/${storeConfig.instagramHandle.replace(/^@/, '')}/`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-ink hover:text-ink hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Seguir a {storeConfig.instagramHandle}</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {visibleIgPosts.map((post) => {
              const linked = products.find((p) => p.id === post.linkedProductId);
              return (
                <article
                  key={post.id}
                  className="bg-canvas border border-line flex flex-col justify-between group"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => setSelectedIgPost(post)}
                      aria-label={`Ver publicación de Instagram: ${post.caption.slice(0, 40)}`}
                      className="block w-full aspect-[3/4] overflow-hidden bg-surface cursor-pointer"
                    >
                      <SafeImage
                        src={post.imageUrl}
                        alt={post.caption}
                        fallbackTitle={storeConfig.instagramHandle}
                        className="w-full h-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                      />
                    </button>
                    <div className="p-4">
                      <div className="flex items-center justify-between text-xs text-muted mb-2">
                        <span>{post.publishedLabel}</span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <Heart className="w-3 h-3 text-accent-ink" />
                          {post.likesCount}
                        </span>
                      </div>
                      <p className="text-xs text-ink-secondary leading-relaxed line-clamp-3">
                        {post.caption}
                      </p>
                    </div>
                  </div>

                  {linked && (
                    <div className="px-4 py-3 border-t border-line flex items-center justify-between gap-2 bg-card">
                      <span className="text-xs font-medium text-ink truncate">
                        {linked.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectProduct(linked)}
                        className="text-xs font-medium text-accent-ink hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Ver prenda
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. Club FioStyle — Editable Rewards & Benefits + Guarantees & Returns */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20 space-y-20">
        {/* Club FioStyle Benefits */}
        <div id="beneficios">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div>
              <p className="text-xs text-muted mb-2">
                Programa de fidelidad · {storeConfig.pointsPerThousandClp} punto por cada $1.000 CLP
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-medium text-ink">
                Club FioStyle: beneficios y recompensas
              </h2>
            </div>

            {!isAuthenticated && (
              <button
                type="button"
                onClick={onOpenAccount}
                className="px-5 py-2.5 bg-primary text-on-primary text-xs font-medium hover:bg-primary-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Crear cuenta y recibir 50 pts
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            {/* Tiers */}
            <div className="lg:col-span-7 divide-y divide-line border-t border-b border-line">
              {activeTiers.map((tier, idx) => (
                <div
                  key={tier.id}
                  className="py-6 flex flex-col sm:flex-row sm:items-baseline justify-between gap-4"
                >
                  <div className="space-y-1.5 max-w-lg">
                    <h3 className="text-base font-semibold text-ink">
                      0{idx + 1}. {tier.title}
                    </h3>
                    <p className="text-sm text-muted leading-relaxed">{tier.description}</p>
                  </div>
                  <div className="sm:text-right shrink-0">
                    <p className="font-mono text-sm font-medium text-ink tabular-nums">
                      {tier.pointsRequired === 0 ? 'Desde el registro' : `${tier.pointsRequired} pts`}
                    </p>
                    {tier.discountPercent > 0 && (
                      <p className="font-mono text-xs text-accent-ink font-medium mt-0.5 tabular-nums">
                        {tier.discountPercent}% dto. automático
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Redeemable Perks */}
            <div className="lg:col-span-5 bg-card border border-line p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <h3 className="font-serif text-2xl font-medium text-ink mb-2">
                  Canjes activos
                </h3>
                <p className="text-xs text-muted mb-6">
                  Acumula puntos con cada pedido confirmado y aplícalos directo en tu próxima compra.
                </p>

                <ul className="divide-y divide-line-soft">
                  {activePerks.map((perk) => (
                    <li key={perk.id} className="py-4 first:pt-0 last:pb-0">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-sm font-medium text-ink">{perk.title}</span>
                        <span className="font-mono text-xs font-semibold text-accent-ink whitespace-nowrap shrink-0 tabular-nums">
                          {perk.pointsRequired} pts
                        </span>
                      </div>
                      <p className="text-xs text-muted mt-1 leading-relaxed">
                        {perk.description}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>

        {/* Editable Guarantees, Returns & Metro Delivery Policies */}
        <div id="garantias" className="border-t border-line pt-16">
          <div className="mb-10">
            <p className="text-xs text-accent-ink font-medium mb-2">Transparencia y respaldo</p>
            <h2 className="font-serif text-3xl sm:text-4xl font-medium text-ink">
              Políticas de garantía, devoluciones y entregas
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-ink">01. Garantía legal</h3>
              <p className="text-sm text-muted leading-relaxed whitespace-pre-line">
                {storeConfig.warrantyPolicy}
              </p>
            </div>
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-ink">02. Cambios y devoluciones</h3>
              <p className="text-sm text-muted leading-relaxed whitespace-pre-line">
                {storeConfig.returnsPolicy}
              </p>
            </div>
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-ink">
                03. Entregas en Metro de Santiago
              </h3>
              <p className="text-sm text-muted leading-relaxed whitespace-pre-line">
                {storeConfig.metroDeliveryPolicy}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Editorial Footer */}
      <footer className="bg-card border-t border-line transition-colors duration-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-muted">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <img
              src={FIOSTYLE_ASSETS.logo}
              alt={`Logo ${storeConfig.storeName}`}
              className="w-7 h-7 rounded-full object-cover border border-line"
            />
            <span className="font-serif text-base text-ink">{storeConfig.storeName}</span>
            <span aria-hidden="true">·</span>
            <span>Santiago de Chile</span>
            <span aria-hidden="true">·</span>
            <a
              href={`https://www.instagram.com/${storeConfig.instagramHandle.replace(/^@/, '')}/`}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-accent-ink"
            >
              {storeConfig.instagramHandle}
            </a>
          </div>
          <div className="flex items-center gap-5">
            <a href="#catalogo" className="hover:text-ink">
              Catálogo
            </a>
            <a href="#beneficios" className="hover:text-ink">
              Club FioStyle
            </a>
            <a href="#garantias" className="hover:text-ink">
              Garantías
            </a>
            <button
              type="button"
              onClick={isAdmin ? onOpenAdmin : onOpenAccount}
              className="hover:text-ink cursor-pointer"
            >
              {isAdmin ? 'Panel Admin' : 'Mi cuenta'}
            </button>
          </div>
        </div>
      </footer>

      {/* Instagram Post Lightbox */}
      {selectedIgPost && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55"
          role="dialog"
          aria-modal="true"
          aria-label="Publicación de Instagram"
          onClick={() => setSelectedIgPost(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl bg-card border border-line grid grid-cols-1 md:grid-cols-2 overflow-hidden shadow-2xl"
          >
            <div className="aspect-[3/4] max-h-[520px] bg-surface">
              <SafeImage
                src={selectedIgPost.imageUrl}
                alt={selectedIgPost.caption}
                className="w-full h-full object-cover object-top"
              />
            </div>
            <div className="p-6 flex flex-col justify-between gap-6">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="text-xs font-semibold text-ink">
                    {storeConfig.instagramHandle} · {selectedIgPost.publishedLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedIgPost(null)}
                    aria-label="Cerrar publicación de Instagram"
                    className="p-1 text-muted hover:text-ink cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-sm text-ink-secondary leading-relaxed">{selectedIgPost.caption}</p>
              </div>

              <div className="space-y-3 border-t border-line-soft pt-4">
                {(() => {
                  const prod = products.find((p) => p.id === selectedIgPost.linkedProductId);
                  if (!prod) return null;
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedIgPost(null);
                        onSelectProduct(prod);
                      }}
                      className="w-full py-2.5 px-4 bg-primary text-on-primary text-xs font-medium hover:bg-primary-hover transition-colors cursor-pointer"
                    >
                      Ver {prod.title} ({formatClp(prod.priceClp)})
                    </button>
                  );
                })()}
                <a
                  href={
                    selectedIgPost.permalink ||
                    `https://www.instagram.com/${storeConfig.instagramHandle.replace(/^@/, '')}/`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 border border-input text-xs font-medium text-ink flex items-center justify-center gap-2 hover:bg-canvas"
                >
                  <span>Abrir en Instagram</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
