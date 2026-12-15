import { useEffect, useRef, useState } from 'react';
import {
   Camera,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  SCHEMA_LIMITS,
  type Product,
  type ProductCost,
  type ProductVariant,
} from '../../types/store';
import {
  captureVideoFrameToDataUrl,
  compressImageFileToDataUrl,
  reframeImageDataUrl,
  rotateImageDataUrl,
  type ImageFitMode,
} from '../../utils/imageCapture';
import {
  extractDisplayFeatures,
  formatClp,
  generateSafeId,
  getProductSizeVariants,
  STANDARD_GARMENT_SIZES,
  upsertStandardSizeVariant,
} from '../../utils/storeLogic';
import { ClpAmountInput } from '../ClpAmountInput';
import { SafeImage } from '../SafeImage';

interface CameraProductFormProps {
  editingProduct: Product | null;
  editingCost: ProductCost | null;
  onCancel: () => void;
  onSave: (payload: {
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
  }) => Promise<void>;
}

export function CameraProductForm({
  editingProduct,
  editingCost,
  onCancel,
  onSave,
}: CameraProductFormProps) {
  const [title, setTitle] = useState(editingProduct?.title || '');
  const [sku, setSku] = useState(
    editingProduct?.sku || `FIO-${Math.floor(100 + Math.random() * 900)}`,
  );
  const [category, setCategory] = useState(editingProduct?.category || 'Tops');
  const [description, setDescription] = useState(editingProduct?.description || '');
  const [priceClp, setPriceClp] = useState(editingProduct?.priceClp || 18990);
  const [unitCostClp, setUnitCostClp] = useState(editingCost?.unitCostClp || 7800);
  const [supplier, setSupplier] = useState(editingCost?.supplier || '');
  const [stock, setStock] = useState(editingProduct?.stock ?? 5);
  const [minStock, setMinStock] = useState(editingProduct?.minStock ?? 2);
  const [featured, setFeatured] = useState(editingProduct?.featured ?? true);
  const [active, setActive] = useState(editingProduct?.active ?? true);

  const [features, setFeatures] = useState<string[]>(() => {
    const clean = extractDisplayFeatures(editingProduct?.features);
    return clean.length > 0 ? clean : [''];
  });
  const [variants, setVariants] = useState<ProductVariant[]>(() => {
    if (editingProduct) {
      return getProductSizeVariants(editingProduct);
    }
    const baseSku = `FIO-${Math.floor(100 + Math.random() * 900)}`;
    return [
      {
        id: generateSafeId('talla'),
        name: 'Talla S',
        sku: `${baseSku}-S`,
        priceClp: 18990,
        stock: 3,
        imageIndex: 0,
      },
      {
        id: generateSafeId('talla'),
        name: 'Talla M',
        sku: `${baseSku}-M`,
        priceClp: 18990,
        stock: 3,
        imageIndex: 0,
      },
      {
        id: generateSafeId('talla'),
        name: 'Talla L',
        sku: `${baseSku}-L`,
        priceClp: 18990,
        stock: 2,
        imageIndex: 0,
      },
    ];
  });
  const [images, setImages] = useState<string[]>(editingProduct?.images || []);
  const [previewIdx, setPreviewIdx] = useState(0);

  useEffect(() => {
    if (editingProduct) {
      setTitle(editingProduct.title || '');
      setSku(editingProduct.sku || `FIO-${Math.floor(100 + Math.random() * 900)}`);
      setCategory(editingProduct.category || 'Tops');
      setDescription(editingProduct.description || '');
      setPriceClp(editingProduct.priceClp || 18990);
      setUnitCostClp(editingCost?.unitCostClp || 7800);
      setSupplier(editingCost?.supplier || '');
      setStock(editingProduct.stock ?? 5);
      setMinStock(editingProduct.minStock ?? 2);
      setFeatured(editingProduct.featured ?? true);
      setActive(editingProduct.active ?? true);
      const clean = extractDisplayFeatures(editingProduct.features);
      setFeatures(clean.length > 0 ? clean : ['']);
      setVariants(getProductSizeVariants(editingProduct));
      setImages(editingProduct.images || []);
      setPreviewIdx(0);
    }
  }, [editingProduct?.id]);

  // Camera state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadFitMode, setUploadFitMode] = useState<ImageFitMode>('contain-centered');
  const [isReframing, setIsReframing] = useState(false);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const startCamera = async (mode: 'environment' | 'user' = facingMode) => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Tu navegador no permite abrir la cámara en vivo aquí. Usa el botón "Subir foto" para tomar o elegir una foto desde tu dispositivo.',
      );
      return;
    }
    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: mode }, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 60);
    } catch {
      setCameraError(
        'No se pudo acceder a la cámara (permiso denegado o sin cámara disponible). Puedes usar "Subir foto" como alternativa.',
      );
    }
  };

  const handleCapturePhoto = () => {
    if (!videoRef.current) return;
    if (images.length >= SCHEMA_LIMITS.PRODUCT_IMAGES_MAX) {
      setCameraError(`Máximo ${SCHEMA_LIMITS.PRODUCT_IMAGES_MAX} fotos por producto.`);
      return;
    }
    try {
      const dataUrl = captureVideoFrameToDataUrl(videoRef.current, uploadFitMode);
      setImages((prev) => {
        const next = [...prev, dataUrl];
        setPreviewIdx(next.length - 1);
        return next;
      });
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Error al capturar foto.');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setCameraError(null);

    const remaining = SCHEMA_LIMITS.PRODUCT_IMAGES_MAX - images.length;
    const toProcess = files.slice(0, Math.max(0, remaining));
    if (toProcess.length === 0) {
      setCameraError(`Máximo ${SCHEMA_LIMITS.PRODUCT_IMAGES_MAX} fotos por producto.`);
      return;
    }

    try {
      const compressed = await Promise.all(
        toProcess.map((f) => compressImageFileToDataUrl(f, uploadFitMode)),
      );
      setImages((prev) => {
        const next = [...prev, ...compressed];
        setPreviewIdx(next.length - 1);
        return next;
      });
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'No se pudo cargar la imagen.');
    } finally {
      e.target.value = '';
    }
  };

  const handleRotateActiveImage = async () => {
    const current = images[previewIdx];
    if (!current || isReframing) return;
    setIsReframing(true);
    setCameraError(null);
    try {
      const rotated = await rotateImageDataUrl(current);
      setImages((prev) => {
        const copy = [...prev];
        copy[previewIdx] = rotated;
        return copy;
      });
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'No se pudo rotar la foto.');
    } finally {
      setIsReframing(false);
    }
  };

  const handleReframeActiveImage = async (mode: ImageFitMode) => {
    const current = images[previewIdx];
    if (!current || isReframing) return;
    setIsReframing(true);
    setCameraError(null);
    try {
      const reframed = await reframeImageDataUrl(current, mode);
      setImages((prev) => {
        const copy = [...prev];
        copy[previewIdx] = reframed;
        return copy;
      });
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'No se pudo reencuadrar la foto.');
    } finally {
      setIsReframing(false);
    }
  };

  const moveImage = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= images.length) return;
    setImages((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
    setPreviewIdx(target);
  };

  const removeImage = (idx: number) => {
    setImages((prev) => {
      const copy = prev.filter((_, i) => i !== idx);
      setPreviewIdx(Math.max(0, Math.min(previewIdx, copy.length - 1)));
      return copy;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (images.length === 0) {
      setFormError('Toma o sube al menos 1 fotografía para identificar el producto.');
      return;
    }
    if (title.trim().length < 2) {
      setFormError('Ingresa un título válido para el producto.');
      return;
    }
    if (description.trim().length < 5) {
      setFormError('Agrega una breve descripción del producto.');
      return;
    }

    const validVariants = variants.filter((v) => v.name.trim().length > 0);
    const totalVariantStock =
      validVariants.length > 0
        ? validVariants.reduce((sum, v) => sum + Math.max(0, Number(v.stock) || 0), 0)
        : Math.max(0, Number(stock) || 0);

    stopCamera();
    setSaving(true);
    try {
      await onSave({
        id: editingProduct?.id,
        title: title.trim(),
        sku: sku.trim(),
        category: category.trim() || 'Tops',
        description: description.trim(),
        features: features.map((f) => f.trim()).filter(Boolean),
        priceClp: Math.max(0, Number(priceClp) || 0),
        unitCostClp: Math.max(0, Number(unitCostClp) || 0),
        supplier: supplier.trim(),
        stock: totalVariantStock,
        minStock: Math.max(0, Number(minStock) || 0),
        images,
        variants: validVariants,
        hadVariants: Boolean(editingProduct?.variants?.length),
        featured,
        active,
      });
    } catch {
      setFormError(
        'Error al guardar el producto. Verifica tu sesión de administrador y que las reglas de Firestore estén actualizadas.',
      );
    } finally {
      setSaving(false);
    }
  };

  const hasVariants = variants.length > 0;
  const combinedVariantStock = variants.reduce(
    (sum, v) => sum + Math.max(0, Number(v.stock) || 0),
    0,
  );
  const unitMargin = Math.max(0, priceClp - unitCostClp);
  const marginPercent = priceClp > 0 ? Math.round((unitMargin / priceClp) * 100) : 0;

  return (
    <div className="bg-card border border-line p-6 sm:p-8">
      <div className="flex items-center justify-between gap-4 pb-5 mb-6 border-b border-line">
        <div>
          <h3 className="font-serif text-2xl font-medium text-ink">
            {editingProduct ? `Editar: ${editingProduct.title}` : 'Nueva prenda con cámara'}
          </h3>
          <p className="text-xs text-muted mt-1">
            Toma la foto principal de la prenda y agrega hasta {SCHEMA_LIMITS.PRODUCT_IMAGES_MAX}{' '}
            fotos para su carrusel comercial.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            stopCamera();
            onCancel();
          }}
          aria-label="Cerrar formulario de producto"
          className="p-2 text-muted hover:text-ink cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Camera Capture & Carousel Builder */}
        <div className="lg:col-span-5 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {!cameraOpen ? (
              <button
                type="button"
                onClick={() => void startCamera(facingMode)}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-on-primary text-xs font-medium hover:bg-primary-hover transition-colors cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>Abrir cámara</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleCapturePhoto}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-on-primary text-xs font-medium hover:bg-primary-hover cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Capturar foto ({images.length}/{SCHEMA_LIMITS.PRODUCT_IMAGES_MAX})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = facingMode === 'environment' ? 'user' : 'environment';
                    setFacingMode(next);
                    void startCamera(next);
                  }}
                  aria-label="Cambiar cámara frontal o trasera"
                  className="p-2.5 border border-input text-ink hover:bg-canvas cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="px-3 py-2.5 text-xs text-muted hover:text-ink cursor-pointer"
                >
                  Cerrar cámara
                </button>
              </>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <label
                data-testid="upload-gallery-photo-label"
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-on-primary text-xs font-medium hover:bg-primary-hover transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Subir fotos de galería</span>
                <input
                  data-testid="upload-gallery-photo-input"
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              <div className="inline-flex items-center border border-input text-xs divide-x divide-line bg-canvas">
                <button
                  type="button"
                  onClick={() => setUploadFitMode('contain-centered')}
                  className={`px-3 py-2 cursor-pointer transition-colors ${
                    uploadFitMode === 'contain-centered'
                      ? 'bg-card font-medium text-ink shadow-xs'
                      : 'text-muted hover:text-ink'
                  }`}
                  title="Conserva el 100% de la prenda centrada en formato 3:4 sin cortar bordes"
                >
                  Prenda completa
                </button>
                <button
                  type="button"
                  onClick={() => setUploadFitMode('cover-centered')}
                  className={`px-3 py-2 cursor-pointer transition-colors ${
                    uploadFitMode === 'cover-centered'
                      ? 'bg-card font-medium text-ink shadow-xs'
                      : 'text-muted hover:text-ink'
                  }`}
                  title="Llena todo el marco 3:4 centrado en el producto"
                >
                  Llenar marco
                </button>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-muted">
            {uploadFitMode === 'contain-centered'
              ? '✓ Modo activo: Prenda completa centrada en 3:4 (sin recortar mangas, escotes ni ruedos).'
              : '✓ Modo activo: Llenar marco 3:4 con centrado simétrico.'}
          </p>

          {cameraError && (
            <p className="text-xs text-warning bg-warning/10 border border-warning/30 p-3">
              {cameraError}
            </p>
          )}

          {/* Live Camera Viewfinder */}
          {cameraOpen && (
            <div className="relative aspect-[3/4] max-h-[380px] bg-black overflow-hidden border border-ink">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className="w-full h-full object-cover object-center"
              />
            </div>
          )}

          {/* Live Carousel Preview */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-muted">
              <span>Carrusel de la prenda ({images.length}/{SCHEMA_LIMITS.PRODUCT_IMAGES_MAX})</span>
              {images.length > 0 && <span>Foto 1 = Portada principal</span>}
            </div>

            <div className="aspect-[3/4] max-h-[380px] bg-surface border border-line overflow-hidden flex items-center justify-center relative">
              {images[previewIdx] ? (
                <SafeImage
                  src={images[previewIdx]}
                  alt={`Vista previa foto ${previewIdx + 1}`}
                  className="w-full h-full object-contain object-center"
                />
              ) : (
                <div className="text-center p-6 text-subtle">
                  <Camera className="w-8 h-8 mx-auto mb-2 opacity-50" strokeWidth={1.25} />
                  <p className="text-xs">Toma o sube la primera foto para identificar la prenda</p>
                </div>
              )}
            </div>

            {images[previewIdx] && (
              <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-canvas border border-line text-xs">
                <span className="text-[11px] font-medium text-muted">
                  Ajuste foto {previewIdx + 1}:
                </span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    disabled={isReframing}
                    onClick={() => handleReframeActiveImage('contain-centered')}
                    className="px-2.5 py-1 border border-input text-[11px] hover:bg-surface text-ink transition-colors cursor-pointer disabled:opacity-50"
                    title="Ajusta la foto completa al centro con márgenes neutros"
                  >
                    Centrar prenda
                  </button>
                  <button
                    type="button"
                    disabled={isReframing}
                    onClick={() => handleReframeActiveImage('cover-centered')}
                    className="px-2.5 py-1 border border-input text-[11px] hover:bg-surface text-ink transition-colors cursor-pointer disabled:opacity-50"
                    title="Llena el marco 3:4 centrado simétricamente"
                  >
                    Llenar marco
                  </button>
                  <button
                    type="button"
                    disabled={isReframing}
                    onClick={handleRotateActiveImage}
                    className="px-2.5 py-1 border border-input text-[11px] hover:bg-surface text-ink inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                    title="Gira la foto 90 grados si se tomó de lado"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Rotar 90°</span>
                  </button>
                </div>
              </div>
            )}

            {images.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {images.map((img, idx) => (
                  <div
                    key={idx}
                    className={`border p-1 bg-card ${
                      idx === previewIdx ? 'border-primary' : 'border-line'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setPreviewIdx(idx)}
                      className="block w-full aspect-[3/4] overflow-hidden bg-surface cursor-pointer"
                    >
                      <SafeImage src={img} alt={`Foto ${idx + 1}`} className="w-full h-full object-cover object-center" />
                    </button>
                    <div className="flex items-center justify-between pt-1">
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => moveImage(idx, -1)}
                          disabled={idx === 0}
                          aria-label={`Mover foto ${idx + 1} a la izquierda`}
                          className="p-0.5 text-muted hover:text-ink disabled:opacity-30 cursor-pointer"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveImage(idx, 1)}
                          disabled={idx === images.length - 1}
                          aria-label={`Mover foto ${idx + 1} a la derecha`}
                          className="p-0.5 text-muted hover:text-ink disabled:opacity-30 cursor-pointer"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeImage(idx)}
                        aria-label={`Eliminar foto ${idx + 1}`}
                        className="p-0.5 text-subtle hover:text-error cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Product Metadata, Features & Inventory Costing */}
        <div className="lg:col-span-7 space-y-4">
          {formError && (
            <div className="p-3 bg-error/10 border border-error/30 text-xs text-error">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="prod-title" className="block text-xs text-muted mb-1">
                Título de la prenda
              </label>
              <input
                id="prod-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Top Asimétrico Drapeado"
                className="w-full px-3.5 py-2.5 text-sm bg-card text-ink placeholder:text-subtle border border-input focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label htmlFor="prod-sku" className="block text-xs text-muted mb-1">
                Código SKU
              </label>
              <input
                id="prod-sku"
                type="text"
                required
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-card text-ink border border-input focus:outline-none focus:border-primary"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="prod-cat" className="block text-xs text-muted mb-1">
                Categoría
              </label>
              <input
                id="prod-cat"
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                list="product-categories"
                className="w-full px-3.5 py-2.5 text-sm bg-card text-ink border border-input focus:outline-none focus:border-primary"
              />
              <datalist id="product-categories">
                <option value="Tops" />
                <option value="Blusas" />
                <option value="Vestidos" />
                <option value="Básicos" />
                <option value="Abrigos" />
              </datalist>
            </div>

            <div>
              <label htmlFor="prod-price" className="block text-xs text-muted mb-1">
                Precio venta (CLP)
              </label>
              <ClpAmountInput
                id="prod-price"
                min={0}
                required
                value={priceClp}
                onChange={setPriceClp}
                placeholder="Ej. 18.990"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-card text-ink placeholder:text-subtle border border-input focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label htmlFor="prod-cost" className="block text-xs text-muted mb-1">
                Costo unitario (solo admin)
              </label>
              <ClpAmountInput
                id="prod-cost"
                min={0}
                value={unitCostClp}
                onChange={setUnitCostClp}
                placeholder="Ej. 7.800"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-card text-ink placeholder:text-subtle border border-input focus:outline-none focus:border-primary"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="prod-stock" className="block text-xs text-muted mb-1">
                {hasVariants ? 'Stock total (variantes)' : 'Stock actual'}
              </label>
              <input
                id="prod-stock"
                type="number"
                min={0}
                required
                readOnly={hasVariants}
                value={hasVariants ? combinedVariantStock : stock}
                onChange={(e) => setStock(Number(e.target.value) || 0)}
                className={`w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-input focus:outline-none focus:border-primary ${
                  hasVariants ? 'bg-surface text-muted cursor-not-allowed' : 'bg-card text-ink'
                }`}
              />
            </div>

            <div>
              <label htmlFor="prod-min-stock" className="block text-xs text-muted mb-1">
                Alerta stock mínimo
              </label>
              <input
                id="prod-min-stock"
                type="number"
                min={0}
                value={minStock}
                onChange={(e) => setMinStock(Number(e.target.value) || 0)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-card text-ink border border-input focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label htmlFor="prod-supplier" className="block text-xs text-muted mb-1">
                Proveedor (privado)
              </label>
              <input
                id="prod-supplier"
                type="text"
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
                placeholder="Ej. Taller Patronato"
                className="w-full px-3.5 py-2.5 text-sm bg-card text-ink placeholder:text-subtle border border-input focus:outline-none focus:border-primary"
              />
            </div>
          </div>

          <p className="text-xs text-accent-ink font-mono tabular-nums bg-accent-soft border border-line-accent px-3.5 py-2">
            Margen unitario estimado: {formatClp(unitMargin)} ({marginPercent}%)
          </p>

          <div>
            <label htmlFor="prod-desc" className="block text-xs text-muted mb-1">
              Descripción comercial
            </label>
            <textarea
              id="prod-desc"
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe telas, calce, colores disponibles y ocasiones de uso..."
              className="w-full px-3.5 py-2.5 text-sm bg-card text-ink placeholder:text-subtle border border-input focus:outline-none focus:border-primary"
            />
          </div>

          {/* Dynamic Features Builder */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-ink">
                Características (tallas, telas y detalles)
              </span>
              {features.length < SCHEMA_LIMITS.PRODUCT_FEATURES_MAX && (
                <button
                  type="button"
                  onClick={() => setFeatures((prev) => [...prev, ''])}
                  className="inline-flex items-center gap-1 text-xs text-accent-ink font-medium hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Agregar característica</span>
                </button>
              )}
            </div>

            <div className="space-y-2">
              {features.map((feat, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={feat}
                    onChange={(e) =>
                      setFeatures((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                    }
                    placeholder={`Característica ${idx + 1} (ej. Tela modal doble capa, tallas S a L)`}
                    className="flex-1 px-3 py-2 text-xs bg-card text-ink placeholder:text-subtle border border-input focus:outline-none focus:border-primary"
                  />
                  {features.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setFeatures((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label={`Quitar característica ${idx + 1}`}
                      className="p-2 text-subtle hover:text-error cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Product Sizes & Stock per Size Builder */}
          <div className="space-y-3 border-t border-line pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs font-semibold text-ink block">
                  Administrar tallas y stock por talla
                </span>
                <span className="text-[11px] text-muted">
                  Las tallas con stock 0 aparecen automáticamente en opaco y deshabilitadas para las clientas.
                </span>
              </div>
              {variants.length < SCHEMA_LIMITS.PRODUCT_VARIANTS_MAX && (
                <button
                  type="button"
                  onClick={() =>
                    setVariants((prev) => [
                      ...prev,
                      {
                        id: generateSafeId('talla'),
                        name: '',
                        sku: `${sku.trim() || 'FIO'}-T${prev.length + 1}`,
                        priceClp: Math.max(0, Number(priceClp) || 0),
                        stock: 3,
                        colorHex: '#472A00',
                        imageIndex: 0,
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-xs text-accent-ink font-medium hover:underline cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Agregar talla personalizada</span>
                </button>
              )}
            </div>

            {/* Quick Standard Size Preset Chips */}
            <div className="flex flex-wrap items-center gap-1.5 bg-surface p-2.5 border border-line-soft">
              <span className="text-[11px] font-medium text-muted mr-1">
                Agregar talla rápida:
              </span>
              {STANDARD_GARMENT_SIZES.map((sizeLabel) => {
                const exists = variants.some(
                  (v) => v.name.trim().toLowerCase() === sizeLabel.toLowerCase(),
                );
                return (
                  <button
                    key={sizeLabel}
                    type="button"
                    disabled={exists || variants.length >= SCHEMA_LIMITS.PRODUCT_VARIANTS_MAX}
                    onClick={() =>
                      setVariants((prev) =>
                        upsertStandardSizeVariant(prev, sizeLabel, sku, priceClp, 3),
                      )
                    }
                    className={`px-2.5 py-1 text-xs font-medium border transition-colors ${
                      exists
                        ? 'border-line-soft bg-canvas text-subtle opacity-60 cursor-default'
                        : 'border-line bg-card text-ink hover:border-primary hover:text-accent-ink cursor-pointer'
                    }`}
                  >
                    {exists ? `✓ ${sizeLabel}` : `+ ${sizeLabel}`}
                  </button>
                );
              })}
            </div>

            {variants.length > 0 && (
              <div className="space-y-2.5">
                {variants.map((variant, idx) => {
                  const isOut = variant.stock <= 0;
                  return (
                    <div
                      key={variant.id}
                      data-testid={`form-size-row-${idx}`}
                      className={`p-3 border space-y-2.5 transition-colors ${
                        isOut ? 'bg-surface/70 border-line-soft' : 'bg-canvas border-line'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-1 min-w-[180px]">
                          <input
                            type="text"
                            value={variant.name}
                            onChange={(e) =>
                              setVariants((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, name: e.target.value } : item,
                                ),
                              )
                            }
                            placeholder={`Talla ${idx + 1} (ej. Talla S o Mantequilla · Talla S)`}
                            aria-label={`Nombre de la talla ${idx + 1}`}
                            className="flex-1 px-3 py-1.5 text-xs font-medium bg-card text-ink placeholder:text-subtle border border-input focus:outline-none focus:border-primary"
                          />
                          <span
                            className={`text-[11px] font-medium whitespace-nowrap ${
                              isOut ? 'text-error' : 'text-accent-ink'
                            }`}
                          >
                            {isOut ? 'Agotada (opaca)' : `${variant.stock} disp.`}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setVariants((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? { ...item, stock: item.stock > 0 ? 0 : 3 }
                                    : item,
                                ),
                              )
                            }
                            className={`px-2.5 py-1 text-[11px] font-medium border transition-colors cursor-pointer ${
                              isOut
                                ? 'border-primary text-primary bg-card hover:bg-primary hover:text-on-primary'
                                : 'border-line text-muted bg-card hover:border-error hover:text-error'
                            }`}
                          >
                            {isOut ? 'Reponer (+3)' : 'Marcar agotada (0)'}
                          </button>

                          <label className="inline-flex items-center gap-1.5 px-2 py-1 bg-card border border-input text-[11px] text-muted cursor-pointer">
                            <span>Color</span>
                            <input
                              type="color"
                              value={variant.colorHex || '#472A00'}
                              onChange={(e) =>
                                setVariants((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, colorHex: e.target.value } : item,
                                  ),
                                )
                              }
                              aria-label={`Color de la talla ${idx + 1}`}
                              className="w-5 h-5 p-0 border-0 bg-transparent cursor-pointer"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setVariants((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label={`Eliminar talla ${idx + 1}`}
                            className="p-1.5 text-subtle hover:text-error cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <div>
                          <label className="block text-[11px] text-muted mb-1">
                            Stock de esta talla
                          </label>
                          <div className="flex items-center border border-input bg-card">
                            <button
                              type="button"
                              onClick={() =>
                                setVariants((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? { ...item, stock: Math.max(0, item.stock - 1) }
                                      : item,
                                  ),
                                )
                              }
                              aria-label={`Restar stock a talla ${variant.name || idx + 1}`}
                              className="px-2 py-1.5 text-ink hover:bg-surface cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <input
                              type="number"
                              min={0}
                              value={variant.stock}
                              onChange={(e) =>
                                setVariants((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? {
                                          ...item,
                                          stock: Math.max(0, Number(e.target.value) || 0),
                                        }
                                      : item,
                                  ),
                                )
                              }
                              aria-label={`Stock de talla ${variant.name || idx + 1}`}
                              className="w-full px-1.5 py-1.5 text-center text-xs font-mono tabular-nums bg-card text-ink focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setVariants((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, stock: item.stock + 1 } : item,
                                  ),
                                )
                              }
                              aria-label={`Sumar stock a talla ${variant.name || idx + 1}`}
                              className="px-2 py-1.5 text-ink hover:bg-surface cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] text-muted mb-1">Precio CLP</label>
                          <ClpAmountInput
                            min={0}
                            value={variant.priceClp}
                            onChange={(nextPrice) =>
                              setVariants((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, priceClp: nextPrice } : item,
                                ),
                              )
                            }
                            placeholder="Ej. 18.990"
                            ariaLabel={`Precio CLP de la talla ${idx + 1}`}
                            className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-card text-ink placeholder:text-subtle border border-input focus:outline-none focus:border-primary"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-muted mb-1">SKU talla</label>
                          <input
                            type="text"
                            value={variant.sku}
                            onChange={(e) =>
                              setVariants((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, sku: e.target.value } : item,
                                ),
                              )
                            }
                            className="w-full px-2.5 py-1.5 text-xs font-mono bg-card text-ink border border-input focus:outline-none focus:border-primary"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-muted mb-1">Foto asociada</label>
                          <select
                            value={variant.imageIndex ?? 0}
                            onChange={(e) =>
                              setVariants((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? { ...item, imageIndex: Number(e.target.value) || 0 }
                                    : item,
                                ),
                              )
                            }
                            className="w-full px-2.5 py-1.5 text-xs bg-card text-ink border border-input focus:outline-none focus:border-primary"
                          >
                            {Array.from({ length: Math.max(1, images.length) }).map((_, imgIdx) => (
                              <option key={imgIdx} value={imgIdx}>
                                {imgIdx === 0 ? 'Foto 1 (Portada)' : `Foto ${imgIdx + 1}`}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-2 text-xs text-ink">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={featured}
                onChange={(e) => setFeatured(e.target.checked)}
                className="accent-primary"
              />
              <span>Destacar en portada</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="accent-primary"
              />
              <span>Visible en la tienda</span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-line">
            <button
              type="button"
              onClick={() => {
                stopCamera();
                onCancel();
              }}
              className="px-4 py-2.5 text-xs font-medium text-muted hover:text-ink cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 bg-primary text-on-primary text-sm font-medium hover:bg-primary-hover disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Guardando prenda...' : editingProduct ? 'Actualizar prenda' : 'Publicar en catálogo'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
