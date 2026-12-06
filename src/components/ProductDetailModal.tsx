import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronLeft, ChevronRight, Minus, Plus, ShoppingBag, X } from 'lucide-react';
import type { Product, ProductVariant } from '../types/store';
import {
  formatClp,
  getEffectiveProductStock,
  resolveSelectedVariant,
} from '../utils/storeLogic';
import { SafeImage } from './SafeImage';

interface ProductDetailModalProps {
  product: Product | null;
  onClose: () => void;
  onAddToCart: (product: Product, quantity: number, variant?: ProductVariant | null) => void;
}

export function ProductDetailModal({
  product,
  onClose,
  onAddToCart,
}: ProductDetailModalProps) {
  const [slideIndex, setSlideIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);

  useEffect(() => {
    const initialVariant = product ? resolveSelectedVariant(product) : null;
    setSelectedVariantId(initialVariant?.id ?? null);
    setSlideIndex(
      initialVariant &&
        typeof initialVariant.imageIndex === 'number' &&
        product &&
        initialVariant.imageIndex >= 0 &&
        initialVariant.imageIndex < product.images.length
        ? initialVariant.imageIndex
        : 0,
    );
    setQuantity(1);
  }, [product?.id]);

  useEffect(() => {
    if (!product) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && product.images.length > 1) {
        setSlideIndex((prev) => (prev + 1) % product.images.length);
      }
      if (e.key === 'ArrowLeft' && product.images.length > 1) {
        setSlideIndex((prev) => (prev - 1 + product.images.length) % product.images.length);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [product, onClose]);

  if (!product) return null;

  const images = product.images.length > 0 ? product.images : [''];
  const currentImage = images[Math.min(slideIndex, images.length - 1)];
  const variants = product.variants ?? [];
  const activeVariant =
    variants.length > 0 ? resolveSelectedVariant(product, selectedVariantId) : null;
  const effectivePrice = activeVariant ? activeVariant.priceClp : product.priceClp;
  const effectiveStock = activeVariant ? activeVariant.stock : getEffectiveProductStock(product);
  const effectiveSku = activeVariant?.sku || product.sku;
  const outOfStock = effectiveStock <= 0;

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/55"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pdp-title"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.98 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-5xl max-h-[90vh] overflow-y-auto bg-card border border-line shadow-2xl grid grid-cols-1 lg:grid-cols-12"
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar detalle del producto"
            className="absolute top-4 right-4 z-20 p-2 bg-card/95 border border-line text-ink hover:bg-surface transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Left: Interactive Multi-Photo Carousel */}
          <div className="lg:col-span-6 bg-surface flex flex-col">
            <div className="relative aspect-[3/4] max-h-[540px] w-full overflow-hidden bg-surface">
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${product.id}-${slideIndex}`}
                  initial={{ opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="w-full h-full"
                >
                  <SafeImage
                    src={currentImage}
                    alt={`${product.title} — vista ${slideIndex + 1}`}
                    fallbackTitle={product.title}
                    className="w-full h-full object-cover object-top"
                  />
                </motion.div>
              </AnimatePresence>

              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setSlideIndex((prev) => (prev - 1 + images.length) % images.length)
                    }
                    aria-label="Foto anterior"
                    className="absolute left-3 top-1/2 -translate-y-1/2 p-2.5 bg-card/90 border border-line text-ink hover:bg-card transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSlideIndex((prev) => (prev + 1) % images.length)}
                    aria-label="Siguiente foto"
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2.5 bg-card/90 border border-line text-ink hover:bg-card transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <div className="absolute bottom-3 right-3 px-2.5 py-1 bg-primary/90 text-on-primary text-xs font-mono tabular-nums">
                    {slideIndex + 1} / {images.length}
                  </div>
                </>
              )}
            </div>

            {images.length > 1 && (
              <div className="p-4 flex items-center gap-3 overflow-x-auto bg-canvas border-t border-line">
                {images.map((img, idx) => (
                  <button
                    key={`${product.id}-thumb-${idx}`}
                    type="button"
                    onClick={() => setSlideIndex(idx)}
                    aria-label={`Ver foto ${idx + 1} de ${product.title}`}
                    className={`relative w-16 h-20 shrink-0 overflow-hidden border transition-all cursor-pointer ${
                      idx === slideIndex
                        ? 'border-primary ring-1 ring-primary'
                        : 'border-line opacity-70 hover:opacity-100'
                    }`}
                  >
                    <SafeImage
                      src={img}
                      alt={`Miniatura ${idx + 1}`}
                      className="w-full h-full object-cover object-top"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Contiguous Purchase Module */}
          <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted mb-3">
                <span>{product.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{effectiveSku}</span>
                <span aria-hidden="true">·</span>
                <span className={outOfStock ? 'text-error font-medium' : 'text-accent-ink font-medium'}>
                  {outOfStock
                    ? 'Agotado'
                    : effectiveStock <= product.minStock
                      ? `Últimas ${effectiveStock} uds`
                      : `${effectiveStock} disponibles`}
                </span>
              </div>

              <h2 id="pdp-title" className="font-serif text-3xl sm:text-4xl font-medium text-ink mb-3 leading-tight">
                {product.title}
              </h2>

              <p className="font-mono text-2xl font-medium text-ink tabular-nums mb-5">
                {formatClp(effectivePrice)}
              </p>

              <p className="text-sm text-muted leading-relaxed mb-6">
                {product.description}
              </p>

              {variants.length > 0 && (
                <div className="border-t border-line pt-5 mb-6 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-ink">Variante / Talla</span>
                    {activeVariant && (
                      <span className="text-muted">{activeVariant.name}</span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {variants.map((variant) => {
                      const isSelected = activeVariant?.id === variant.id;
                      const variantOut = variant.stock <= 0;
                      return (
                        <button
                          key={variant.id}
                          type="button"
                          onClick={() => {
                            setSelectedVariantId(variant.id);
                            setQuantity(1);
                            if (
                              typeof variant.imageIndex === 'number' &&
                              variant.imageIndex >= 0 &&
                              variant.imageIndex < images.length
                            ) {
                              setSlideIndex(variant.imageIndex);
                            }
                          }}
                          aria-pressed={isSelected}
                          className={`inline-flex items-center gap-2 px-3 py-2 text-xs font-medium border transition-colors cursor-pointer ${
                            isSelected
                              ? 'border-primary bg-primary text-on-primary'
                              : 'border-line bg-canvas text-ink hover:border-primary'
                          } ${variantOut ? 'opacity-60' : ''}`}
                        >
                          {variant.colorHex && (
                            <svg
                              className="w-3 h-3 shrink-0"
                              viewBox="0 0 12 12"
                              aria-hidden="true"
                            >
                              <circle
                                cx="6"
                                cy="6"
                                r="5"
                                fill={variant.colorHex}
                                stroke="currentColor"
                                strokeOpacity="0.3"
                              />
                            </svg>
                          )}
                          <span>{variant.name}</span>
                          {variantOut && (
                            <span className="text-[10px] opacity-80">(Agotado)</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {product.features.length > 0 && (
                <div className="border-t border-line pt-5">
                  <h3 className="text-xs font-semibold text-ink mb-3">
                    Características principales
                  </h3>
                  <ul className="space-y-2">
                    {product.features.map((feat, i) => (
                      <li key={i} className="flex items-start gap-2.5 text-sm text-ink-secondary">
                        <Check className="w-4 h-4 text-accent-ink shrink-0 mt-0.5" strokeWidth={2} />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="border-t border-line pt-5 space-y-4">
              {!outOfStock && (
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-ink">Cantidad</span>
                  <div className="inline-flex items-center border border-line">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      aria-label="Disminuir cantidad"
                      className="p-2.5 text-ink hover:bg-surface transition-colors cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="px-4 font-mono text-sm tabular-nums text-ink">{quantity}</span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.min(effectiveStock, q + 1))}
                      aria-label="Aumentar cantidad"
                      className="p-2.5 text-ink hover:bg-surface transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={outOfStock}
                onClick={() => {
                  onAddToCart(product, quantity, activeVariant);
                  onClose();
                }}
                className="w-full py-3.5 px-6 bg-primary text-on-primary text-sm font-medium flex items-center justify-center gap-2 hover:bg-primary-hover disabled:bg-surface disabled:text-muted disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>
                  {outOfStock
                    ? 'Variante agotada'
                    : `Agregar a la bolsa — ${formatClp(effectivePrice * quantity)}`}
                </span>
              </button>

              <p className="text-xs text-muted leading-relaxed">
                Pago por transferencia bancaria o efectivo en estaciones de Metro de Santiago.
                Coordinación directa por WhatsApp al finalizar.
              </p>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
