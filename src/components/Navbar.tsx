import { useState } from 'react';
import { motion } from 'motion/react';
import { Menu, Moon, ShoppingBag, Sun, X } from 'lucide-react';
import { FIOSTYLE_ASSETS } from '../data/seedData';
import type { ColorMode } from '../data/themes';

interface NavbarProps {
  storeName: string;
  cartCount: number;
  isAuthenticated: boolean;
  isAdmin: boolean;
  activeView: 'store' | 'admin';
  colorMode: ColorMode;
  onToggleColorMode: () => void;
  onNavigateView: (view: 'store' | 'admin') => void;
  onOpenCart: () => void;
  onOpenAccount: () => void;
}

export function Navbar({
  storeName,
  cartCount,
  isAuthenticated,
  isAdmin,
  activeView,
  colorMode,
  onToggleColorMode,
  onNavigateView,
  onOpenCart,
  onOpenAccount,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSectionLink = (hash: string) => {
    setMobileMenuOpen(false);
    if (activeView !== 'store') {
      onNavigateView('store');
      setTimeout(() => {
        const el = document.querySelector(hash);
        el?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      const el = document.querySelector(hash);
      el?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <motion.header
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="sticky top-0 z-40 bg-canvas/95 backdrop-blur-md border-b border-line transition-colors duration-200"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 md:gap-8">
        {/* Zone 1: Brand Emblem + Wordmark (single anchor, single line) */}
        <a
          href="#inicio"
          onClick={(e) => {
            e.preventDefault();
            onNavigateView('store');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="inline-flex items-center gap-2 sm:gap-2.5 whitespace-nowrap shrink-0 group"
        >
          <img
            src={FIOSTYLE_ASSETS.logo}
            alt={`Logo ${storeName}`}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover border border-line shrink-0"
          />
          <span className="font-serif text-xl sm:text-2xl font-medium tracking-tight text-ink group-hover:text-accent-ink transition-colors">
            {storeName}
          </span>
        </a>

        {/* Zone 2: 5 concise single-line navigation links */}
        <nav
          aria-label="Navegación principal"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-muted"
        >
          <button
            type="button"
            onClick={() => handleSectionLink('#catalogo')}
            className="hover:text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Catálogo
          </button>
          <button
            type="button"
            onClick={() => handleSectionLink('#instagram')}
            className="hover:text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Instagram
          </button>
          <button
            type="button"
            onClick={() => handleSectionLink('#beneficios')}
            className="hover:text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Beneficios
          </button>
          <button
            type="button"
            onClick={() => handleSectionLink('#garantias')}
            className="hover:text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Garantías
          </button>
          {isAdmin ? (
            <button
              type="button"
              onClick={() => onNavigateView(activeView === 'admin' ? 'store' : 'admin')}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'admin'
                  ? 'text-accent-ink underline underline-offset-4'
                  : 'text-ink hover:text-accent-ink'
              }`}
            >
              {activeView === 'admin' ? 'Ver tienda' : 'Panel Admin'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAccount}
              className="hover:text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAuthenticated ? 'Mi cuenta' : 'Ingresar'}
            </button>
          )}
        </nav>

        {/* Zone 3: Color mode toggle + primary Bag action */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onToggleColorMode}
            aria-label={colorMode === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            aria-pressed={colorMode === 'dark'}
            title={colorMode === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium border border-line bg-card text-ink hover:bg-surface transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {colorMode === 'dark' ? (
              <Sun className="w-3.5 h-3.5 text-accent-ink" strokeWidth={1.75} />
            ) : (
              <Moon className="w-3.5 h-3.5 text-ink" strokeWidth={1.75} />
            )}
            <span className="hidden lg:inline">
              {colorMode === 'dark' ? 'Claro' : 'Oscuro'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            aria-label={`Abrir bolsa de compras con ${cartCount} productos`}
            className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 text-xs font-medium bg-primary text-on-primary hover:bg-primary-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Bolsa</span>
            <span className="font-mono tabular-nums">({cartCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={mobileMenuOpen}
            className="md:hidden p-2 text-ink hover:bg-surface transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Navegación móvil"
          className="md:hidden border-t border-line bg-card px-4 py-4 flex flex-col gap-3 text-sm font-medium text-ink"
        >
          <button
            type="button"
            onClick={() => handleSectionLink('#catalogo')}
            className="text-left py-2 border-b border-line-soft"
          >
            Catálogo
          </button>
          <button
            type="button"
            onClick={() => handleSectionLink('#instagram')}
            className="text-left py-2 border-b border-line-soft"
          >
            Instagram
          </button>
          <button
            type="button"
            onClick={() => handleSectionLink('#beneficios')}
            className="text-left py-2 border-b border-line-soft"
          >
            Beneficios y Club
          </button>
          <button
            type="button"
            onClick={() => handleSectionLink('#garantias')}
            className="text-left py-2 border-b border-line-soft"
          >
            Garantías y devoluciones
          </button>
          {isAdmin ? (
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigateView(activeView === 'admin' ? 'store' : 'admin');
              }}
              className="text-left py-2 text-accent-ink font-semibold"
            >
              {activeView === 'admin' ? 'Volver a la tienda' : 'Abrir Panel de Administrador'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenAccount();
              }}
              className="text-left py-2"
            >
              {isAuthenticated ? 'Mi cuenta y pedidos' : 'Iniciar sesión con Google'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onToggleColorMode();
              setMobileMenuOpen(false);
            }}
            className="flex items-center justify-between py-2 border-t border-line-soft text-muted hover:text-ink"
          >
            <span>Apariencia de la tienda</span>
            <span className="inline-flex items-center gap-1.5 text-ink font-medium">
              {colorMode === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-accent-ink" />
                  <span>Cambiar a claro</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  <span>Cambiar a oscuro</span>
                </>
              )}
            </span>
          </button>
        </nav>
      )}
    </motion.header>
  );
}
