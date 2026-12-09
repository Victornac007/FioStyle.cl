import { Check, ExternalLink, Palette } from 'lucide-react';
import { STORE_THEMES } from '../../data/themes';
import type { StoreThemeId } from '../../types/store';

interface ThemeSelectorSectionProps {
  activeTheme: StoreThemeId;
  savingTheme: boolean;
  onSelectTheme: (themeId: StoreThemeId) => Promise<void>;
  onPreviewStorefront: () => void;
}

const SWATCH_CLASS_MAP: Record<
  StoreThemeId,
  {
    light: { label: string; bgClass: string }[];
    dark: { label: string; bgClass: string }[];
    previewFrame: string;
    previewSurface: string;
    previewPrimary: string;
    previewAccent: string;
    previewInk: string;
  }
> = {
  'fiostyle-espresso': {
    light: [
      { label: 'Fondo', bgClass: 'bg-[#FAF6F0]' },
      { label: 'Superficie', bgClass: 'bg-[#F2EAE0]' },
      { label: 'Primario', bgClass: 'bg-[#472A00]' },
      { label: 'Acento', bgClass: 'bg-[#6E4B1F]' },
      { label: 'Texto', bgClass: 'bg-[#2A1B0E]' },
    ],
    dark: [
      { label: 'Fondo oscuro', bgClass: 'bg-[#171310]' },
      { label: 'Superficie oscura', bgClass: 'bg-[#251F1A]' },
      { label: 'Primario oscuro', bgClass: 'bg-[#DEC4A1]' },
      { label: 'Acento oscuro', bgClass: 'bg-[#C7A474]' },
      { label: 'Texto oscuro', bgClass: 'bg-[#F4EDE4]' },
    ],
    previewFrame: 'bg-[#FAF6F0] border-[#E5DDD2]',
    previewSurface: 'bg-[#F2EAE0]',
    previewPrimary: 'bg-[#472A00] text-[#FAF6F0]',
    previewAccent: 'bg-[#6E4B1F]',
    previewInk: 'text-[#2A1B0E]',
  },
  'compras-premium': {
    light: [
      { label: 'Fondo', bgClass: 'bg-[#FAF7F2]' },
      { label: 'Superficie', bgClass: 'bg-[#E9E1D3]' },
      { label: 'Primario', bgClass: 'bg-[#2A2A2A]' },
      { label: 'Acento', bgClass: 'bg-[#C2A878]' },
      { label: 'Texto', bgClass: 'bg-[#0F0F0F]' },
    ],
    dark: [
      { label: 'Fondo oscuro', bgClass: 'bg-[#161616]' },
      { label: 'Superficie oscura', bgClass: 'bg-[#242424]' },
      { label: 'Primario oscuro', bgClass: 'bg-[#E8E8E8]' },
      { label: 'Acento oscuro', bgClass: 'bg-[#BFA980]' },
      { label: 'Texto oscuro', bgClass: 'bg-[#EEEEEE]' },
    ],
    previewFrame: 'bg-[#FAF7F2] border-[#DFD6C7]',
    previewSurface: 'bg-[#E9E1D3]',
    previewPrimary: 'bg-[#2A2A2A] text-[#FAF7F2]',
    previewAccent: 'bg-[#C2A878]',
    previewInk: 'text-[#0F0F0F]',
  },
  'moda-rosa': {
    light: [
      { label: 'Fondo', bgClass: 'bg-[#FFFAF9]' },
      { label: 'Superficie', bgClass: 'bg-[#F6E3E0]' },
      { label: 'Primario', bgClass: 'bg-[#1E1A1D]' },
      { label: 'Acento', bgClass: 'bg-[#E8A5A0]' },
      { label: 'Texto', bgClass: 'bg-[#141113]' },
    ],
    dark: [
      { label: 'Fondo oscuro', bgClass: 'bg-[#161616]' },
      { label: 'Superficie oscura', bgClass: 'bg-[#242424]' },
      { label: 'Primario oscuro', bgClass: 'bg-[#ECE6EA]' },
      { label: 'Acento oscuro', bgClass: 'bg-[#E1A8A4]' },
      { label: 'Texto oscuro', bgClass: 'bg-[#EFEEEF]' },
    ],
    previewFrame: 'bg-[#FFFAF9] border-[#EED5D1]',
    previewSurface: 'bg-[#F6E3E0]',
    previewPrimary: 'bg-[#1E1A1D] text-[#FFFAF9]',
    previewAccent: 'bg-[#E8A5A0]',
    previewInk: 'text-[#141113]',
  },
  'azul-marino': {
    light: [
      { label: 'Fondo', bgClass: 'bg-[#102354]' },
      { label: 'Superficie', bgClass: 'bg-[#172D66]' },
      { label: 'Primario', bgClass: 'bg-[#D6B686]' },
      { label: 'Acento', bgClass: 'bg-[#E2C598]' },
      { label: 'Texto', bgClass: 'bg-[#F5F7FC]' },
    ],
    dark: [
      { label: 'Fondo oscuro', bgClass: 'bg-[#0A1636]' },
      { label: 'Superficie oscura', bgClass: 'bg-[#11224E]' },
      { label: 'Primario oscuro', bgClass: 'bg-[#DEC092]' },
      { label: 'Acento oscuro', bgClass: 'bg-[#E6CCA0]' },
      { label: 'Texto oscuro', bgClass: 'bg-[#F5F7FC]' },
    ],
    previewFrame: 'bg-[#102354] border-[#263E7A]',
    previewSurface: 'bg-[#172D66]',
    previewPrimary: 'bg-[#D6B686] text-[#101B36]',
    previewAccent: 'bg-[#E2C598]',
    previewInk: 'text-[#F5F7FC]',
  },
};

export function ThemeSelectorSection({
  activeTheme,
  savingTheme,
  onSelectTheme,
  onPreviewStorefront,
}: ThemeSelectorSectionProps) {
  return (
    <section className="space-y-6">
      <div className="bg-card border border-line p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs text-accent-ink font-medium">
            <Palette className="w-4 h-4" />
            <span>Identidad visual en tiempo real · Modo claro y oscuro automático</span>
          </div>
          <h2 className="font-serif text-2xl sm:text-3xl font-medium text-ink">
            Paletas de color de la tienda
          </h2>
          <p className="text-xs text-muted max-w-2xl leading-relaxed">
            Elige el perfil de colores que mejor represente a FioStyle.cl. Al aplicarlo, se guarda
            en la nube y se actualiza al instante para todas las clientas, adaptándose también al
            modo claro u oscuro de cada dispositivo.
          </p>
        </div>

        <button
          type="button"
          onClick={onPreviewStorefront}
          className="inline-flex items-center gap-2 px-4 py-2.5 border border-primary text-xs font-medium text-primary hover:bg-primary hover:text-on-primary transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Ver tienda en vivo</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {STORE_THEMES.map((theme) => {
          const isSelected = activeTheme === theme.id;
          const swatches = SWATCH_CLASS_MAP[theme.id];

          return (
            <article
              key={theme.id}
              className={`bg-card border p-6 flex flex-col justify-between gap-6 transition-colors ${
                isSelected ? 'border-primary ring-1 ring-primary' : 'border-line'
              }`}
            >
              <div className="space-y-5">
                {/* Mini storefront swatch composition */}
                <div className={`border p-4 space-y-3 ${swatches.previewFrame}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`font-serif text-base font-medium ${swatches.previewInk}`}>
                      FioStyle.cl
                    </span>
                    <span className={`px-2.5 py-1 text-[10px] font-medium ${swatches.previewPrimary}`}>
                      Bolsa (2)
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className={`h-14 ${swatches.previewSurface}`} />
                    <div className={`h-14 ${swatches.previewSurface} flex items-end p-1.5`}>
                      <div className={`h-1.5 w-8 ${swatches.previewAccent}`} />
                    </div>
                    <div className={`h-14 ${swatches.previewPrimary} flex items-center justify-center`}>
                      <span className="font-serif text-sm tracking-wide">FS</span>
                    </div>
                  </div>
                </div>

                {/* Metadata & Title */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-muted">{theme.tagline}</span>
                    {isSelected && (
                      <span className="inline-flex items-center gap-1 text-accent-ink font-semibold whitespace-nowrap shrink-0">
                        <Check className="w-3.5 h-3.5" />
                        Activa
                      </span>
                    )}
                  </div>
                  <h3 className="font-serif text-2xl font-medium text-ink">{theme.name}</h3>
                  <p className="text-xs text-muted leading-relaxed">{theme.description}</p>
                </div>

                {/* Light & Dark Swatch Bars */}
                <div className="space-y-3 pt-2 border-t border-line-soft">
                  <div>
                    <p className="text-[11px] font-medium text-muted mb-1.5">Modo claro</p>
                    <div className="grid grid-cols-5 gap-1.5">
                      {swatches.light.map((s) => (
                        <div key={s.label} className="space-y-1">
                          <div
                            title={s.label}
                            className={`h-7 border border-line ${s.bgClass}`}
                          />
                          <span className="block text-[10px] text-subtle truncate">{s.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="text-[11px] font-medium text-muted mb-1.5">Modo oscuro automático</p>
                    <div className="grid grid-cols-5 gap-1.5">
                      {swatches.dark.map((s) => (
                        <div
                          key={s.label}
                          title={s.label}
                          className={`h-4 border border-line ${s.bgClass}`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={savingTheme || isSelected}
                onClick={() => void onSelectTheme(theme.id)}
                className={`w-full py-3 px-4 text-xs font-medium transition-colors whitespace-nowrap ${
                  isSelected
                    ? 'bg-surface text-muted cursor-default'
                    : 'bg-primary text-on-primary hover:bg-primary-hover cursor-pointer disabled:opacity-60'
                }`}
              >
                {isSelected
                  ? 'Paleta activa en la tienda'
                  : savingTheme
                    ? 'Aplicando paleta...'
                    : `Aplicar ${theme.name}`}
              </button>
            </article>
          );
        })}
      </div>
    </section>
  );
}
