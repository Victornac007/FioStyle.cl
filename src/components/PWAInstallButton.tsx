import { useState } from 'react';
import { Download, Share2, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'nav' | 'drawer' | 'footer' | 'banner';
  className?: string;
}

export function PWAInstallButton({ variant = 'nav', className = '' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // If already installed as a standalone app, hide prompt
  if (isInstalled) {
    return null;
  }

  // Handle direct click
  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  const buttonContent = (
    <>
      <Download className="w-3.5 h-3.5 shrink-0" />
      <span>Instalar App</span>
    </>
  );

  return (
    <>
      {variant === 'drawer' ? (
        <button
          type="button"
          onClick={handleClick}
          className={`w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-medium border border-line bg-card hover:bg-surface text-ink transition-colors cursor-pointer ${className}`}
        >
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-accent-ink" />
            <span>Descargar como App</span>
          </div>
          <span className="text-[11px] text-accent-ink font-semibold">Instalar</span>
        </button>
      ) : variant === 'footer' ? (
        <button
          type="button"
          onClick={handleClick}
          className={`inline-flex items-center gap-1.5 text-xs text-muted hover:text-ink transition-colors cursor-pointer ${className}`}
        >
          <Download className="w-3.5 h-3.5" />
          <span>Descargar app</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          title="Descargar FioStyle.cl como aplicación en tu celular o computador"
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 border border-line hover:border-line-accent text-xs font-medium text-ink bg-card hover:bg-surface transition-colors cursor-pointer ${className}`}
        >
          {buttonContent}
        </button>
      )}

      {/* Guided Installation Modal (for iOS Safari or when browser ambient prompt hasn't triggered yet) */}
      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <div className="relative w-full max-w-sm bg-card border border-line p-6 shadow-xl space-y-4">
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              aria-label="Cerrar ventana de instalación"
              className="absolute top-4 right-4 p-1.5 text-muted hover:text-ink transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-lg bg-surface border border-line flex items-center justify-center overflow-hidden shrink-0">
                <img
                  src="/pwa-192x192.png"
                  alt="Logo FioStyle.cl"
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <h3 id="pwa-install-title" className="font-serif text-lg font-medium text-ink leading-tight">
                  Descargar FioStyle.cl
                </h3>
                <p className="text-[11px] text-muted">Acceso directo sin abrir el navegador</p>
              </div>
            </div>

            <div className="text-xs text-muted leading-relaxed space-y-2.5 pt-1">
              {isIOS ? (
                <>
                  <p className="font-medium text-ink">Cómo instalar en tu iPhone o iPad:</p>
                  <ol className="space-y-2 list-decimal list-inside pl-1 text-[11px]">
                    <li>
                      Toca el botón <strong className="text-ink inline-flex items-center gap-1"><Share2 className="w-3 h-3 inline" /> Compartir</strong> en la barra inferior de Safari.
                    </li>
                    <li>
                      Baja en las opciones y selecciona <strong className="text-ink">«Agregar a pantalla de inicio»</strong>.
                    </li>
                    <li>
                      Toca <strong className="text-ink">«Agregar»</strong> arriba a la derecha.
                    </li>
                  </ol>
                </>
              ) : (
                <>
                  <p className="font-medium text-ink">Cómo instalar en Android o PC:</p>
                  <ol className="space-y-2 list-decimal list-inside pl-1 text-[11px]">
                    <li>
                      Toca los tres puntos de menú <strong className="text-ink">(⋮)</strong> en la esquina de tu navegador.
                    </li>
                    <li>
                      Selecciona <strong className="text-ink">«Instalar aplicación»</strong> o <strong className="text-ink">«Agregar a la pantalla principal»</strong>.
                    </li>
                    <li>
                      ¡Listo! Tendrás el ícono de FioStyle junto a tus demás aplicaciones.
                    </li>
                  </ol>
                </>
              )}
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full py-2 bg-primary text-on-primary text-xs font-medium hover:bg-primary-hover transition-colors cursor-pointer"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
