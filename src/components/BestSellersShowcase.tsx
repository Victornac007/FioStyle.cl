import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import type { BestSellerEntry } from '../utils/storeLogic';
import {
  formatClp,
  getEffectiveProductPriceRange,
  getEffectiveProductStock,
  getProductSizeVariants,
  resolveBestSellerCardImage,
} from '../utils/storeLogic';
import type { Product } from '../types/store';
import { SafeImage } from './SafeImage';

interface BestSellersShowcaseProps {
  storeName: string;
  bestSellers: BestSellerEntry[];
  onSelectProduct: (product: Product) => void;
}

const EDITORIAL_EASE = [0.16, 1, 0.3, 1] as const;
const SPOTLIGHT_INTERVAL_MS = 2800;

const SHOWCASE_GRID_VARIANTS = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.09,
      delayChildren: 0.06,
    },
  },
};

const SHOWCASE_CARD_VARIANTS = {
  hidden: {
    opacity: 0,
    y: 22,
    scale: 0.96,
  },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.55,
      ease: EDITORIAL_EASE,
    },
  },
};

export function BestSellersShowcase({
  storeName,
  bestSellers,
  onSelectProduct,
}: BestSellersShowcaseProps) {
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  // Preload alternate lookbook angles so crossfades are instant on mobile & desktop
  useEffect(() => {
    if (typeof window === 'undefined') return;
    for (const { product } of bestSellers) {
      for (const imgUrl of product.images ?? []) {
        if (typeof imgUrl === 'string' && imgUrl.trim().length > 0) {
          const img = new window.Image();
          img.src = imgUrl;
        }
      }
    }
  }, [bestSellers]);

  useEffect(() => {
    if (bestSellers.length <= 1 || isPaused) return;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const id = window.setInterval(() => {
      setSpotlightIndex((prev) => (prev + 1) % bestSellers.length);
    }, SPOTLIGHT_INTERVAL_MS);

    return () => window.clearInterval(id);
  }, [bestSellers.length, isPaused]);

  const activeSpotlight = bestSellers.length > 0 ? spotlightIndex % bestSellers.length : 0;

  return (
    <section
      id="mas-vendidos"
      data-testid="best-sellers-section"
      className="scroll-mt-16 bg-card border-y border-line transition-colors duration-200 overflow-x-clip"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16 lg:py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 mb-6 sm:mb-10">
          <div className="space-y-1.5 sm:space-y-2">
            <motion.p
              initial={{ opacity: 0, x: -12 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ duration: 0.5, ease: EDITORIAL_EASE }}
              className="text-xs font-medium text-accent-ink"
            >
              Vitrina destacada · Favoritas de {storeName}
            </motion.p>
            <motion.div
              initial={{ scaleX: 0 }}
              whileInView={{ scaleX: 1 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ duration: 0.65, delay: 0.08, ease: EDITORIAL_EASE }}
              className="w-12 h-0.5 bg-accent origin-left"
              aria-hidden="true"
            />
            <motion.h2
              initial={{ opacity: 0, y: 8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.45, delay: 0.04, ease: EDITORIAL_EASE }}
              className="font-serif text-2xl sm:text-4xl font-medium text-ink"
            >
              Lo más vendido
            </motion.h2>
          </div>

          <a
            href="#catalogo"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-accent-ink hover:text-ink hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <span>Ver colección completa</span>
            <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </a>
        </div>

        {bestSellers.length === 0 ? (
          <div className="bg-canvas border border-line p-10 text-center text-sm text-muted">
            Pronto verás aquí las prendas más elegidas de nuestra colección.
          </div>
        ) : (
          <motion.div
            data-testid="best-sellers-grid"
            variants={SHOWCASE_GRID_VARIANTS}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.1 }}
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => setIsPaused(false)}
            onFocus={() => setIsPaused(true)}
            onBlur={() => setIsPaused(false)}
            className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5 lg:gap-6"
          >
            {bestSellers.map(({ product, rank, unitsSold }, idx) => {
              const effectiveStock = getEffectiveProductStock(product);
              const isOutOfStock = effectiveStock <= 0;
              const sizeVariants = getProductSizeVariants(product);
              const priceRange = getEffectiveProductPriceRange(product);
              const availableSizeLabels = sizeVariants
                .filter((v) => v.stock > 0)
                .map((v) => v.name.replace(/^Talla\s+/i, ''));
              const isSpotlighted = idx === activeSpotlight;
              const displayImage = resolveBestSellerCardImage(product, isSpotlighted);

              return (
                <motion.article
                  key={product.id}
                  data-testid={`best-seller-card-${rank}`}
                  data-spotlight={isSpotlighted ? 'true' : 'false'}
                  variants={SHOWCASE_CARD_VARIANTS}
                  whileHover={{ y: -4 }}
                  whileTap={{ scale: 0.985 }}
                  transition={{ duration: 0.18, ease: EDITORIAL_EASE }}
                  className={`bg-canvas border flex flex-col justify-between group min-w-0 transition-shadow duration-300 ${
                    isSpotlighted
                      ? 'border-line-accent shadow-md'
                      : 'border-line hover:border-line-accent hover:shadow-sm'
                  }`}
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => onSelectProduct(product)}
                      aria-label={`Ver prenda top ${rank}: ${product.title}`}
                      className="relative block w-full aspect-[4/5] sm:aspect-[3/4] overflow-hidden bg-surface cursor-pointer text-left"
                    >
                      <AnimatePresence mode="sync" initial={false}>
                        <motion.div
                          key={`${product.id}::${displayImage}`}
                          initial={{ opacity: 0.15, scale: 1.04 }}
                          animate={{ opacity: 1, scale: isSpotlighted ? 1.02 : 1 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.7, ease: EDITORIAL_EASE }}
                          className="absolute inset-0"
                        >
                          <SafeImage
                            src={displayImage}
                            alt={product.title}
                            fallbackTitle={product.title}
                            className="w-full h-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                          />
                        </motion.div>
                      </AnimatePresence>
                    </button>

                    {/* Subtle spotlight sweep underline (compositor transform only) */}
                    <div className="h-0.5 w-full bg-line-soft overflow-hidden" aria-hidden="true">
                      {isSpotlighted && !isPaused ? (
                        <motion.div
                          key={`sweep-${product.id}-${activeSpotlight}`}
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: 1 }}
                          transition={{
                            duration: SPOTLIGHT_INTERVAL_MS / 1000,
                            ease: 'linear',
                          }}
                          className="h-full w-full bg-accent origin-left"
                        />
                      ) : (
                        <div
                          className={`h-full w-full origin-left transition-transform duration-300 ${
                            isSpotlighted ? 'bg-accent scale-x-100' : 'bg-transparent scale-x-0'
                          }`}
                        />
                      )}
                    </div>

                    <div className="p-2.5 sm:p-4 space-y-1 sm:space-y-2">
                      <div className="flex items-center justify-between gap-1.5 text-[11px] sm:text-xs text-muted">
                        <span className="truncate">
                          <strong className="font-mono text-accent-ink">0{rank}</strong> ·{' '}
                          {product.category}
                        </span>
                        <span className="font-mono tabular-nums shrink-0">
                          {unitsSold > 0
                            ? `${unitsSold} vend.`
                            : isOutOfStock
                              ? 'Agot.'
                              : `${effectiveStock} disp.`}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectProduct(product)}
                        className="w-full text-left font-serif text-[15px] sm:text-xl font-medium text-ink leading-snug line-clamp-2 min-h-[2.6em] hover:text-accent-ink transition-colors cursor-pointer"
                      >
                        {product.title}
                      </button>

                      <p className="text-[11px] sm:text-xs text-muted truncate">
                        {availableSizeLabels.length > 0
                          ? `Tallas: ${availableSizeLabels.join(' · ')}`
                          : 'Sin tallas disp.'}
                      </p>
                    </div>
                  </div>

                  <div className="px-2.5 py-2 sm:px-4 sm:py-3 border-t border-line-soft flex items-center justify-between gap-1.5 sm:gap-3 bg-card">
                    <span className="font-mono text-sm sm:text-base font-medium text-ink tabular-nums">
                      {formatClp(priceRange.minPriceClp)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectProduct(product)}
                      className="px-2.5 sm:px-3.5 py-2 min-h-[38px] bg-primary text-on-primary text-[11px] sm:text-xs font-medium hover:bg-primary-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {isOutOfStock ? 'Ver prenda' : 'Elegir talla'}
                    </button>
                  </div>
                </motion.article>
              );
            })}
          </motion.div>
        )}
      </div>
    </section>
  );
}
