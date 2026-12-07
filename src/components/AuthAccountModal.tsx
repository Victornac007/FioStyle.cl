import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Award, LogOut, ShieldCheck, UserCheck, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import { SANTIAGO_METRO_LINES } from '../data/metroSantiago';
import { FIOSTYLE_ASSETS } from '../data/seedData';
import type { Order, RewardBenefit, UserProfile } from '../types/store';
import { formatClp, getCustomerTier } from '../utils/storeLogic';

interface AuthAccountModalProps {
  open: boolean;
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  needsRegistration: boolean;
  isAdmin: boolean;
  rewards: RewardBenefit[];
  customerOrders: Order[];
  pendingBagDiscountPercent?: number;
  authError: string | null;
  onClose: () => void;
  onGoogleSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onCompleteRegistration: (data: {
    displayName: string;
    phone: string;
    preferredMetroStation: string;
  }) => Promise<void>;
  onUpdateProfile: (data: {
    displayName: string;
    phone: string;
    preferredMetroStation: string;
  }) => Promise<void>;
  onOpenProfile?: () => void;
  onOpenAdminPanel: () => void;
}

export function AuthAccountModal({
  open,
  firebaseUser,
  userProfile,
  needsRegistration,
  isAdmin,
  rewards,
  customerOrders,
  pendingBagDiscountPercent = 0,
  authError,
  onClose,
  onGoogleSignIn,
  onSignOut,
  onCompleteRegistration,
  onUpdateProfile,
  onOpenProfile,
  onOpenAdminPanel,
}: AuthAccountModalProps) {
  const [displayName, setDisplayName] = useState(
    userProfile?.displayName || firebaseUser?.displayName || '',
  );
  const [phone, setPhone] = useState(userProfile?.phone || '');
  const [metro, setMetro] = useState(
    userProfile?.preferredMetroStation || 'L1 · Los Leones',
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    setDisplayName(userProfile?.displayName || firebaseUser?.displayName || '');
    setPhone(userProfile?.phone || '');
    setMetro(userProfile?.preferredMetroStation || 'L1 · Los Leones');
  }, [userProfile, firebaseUser, open]);

  const handleGoogleClick = async () => {
    setSigningIn(true);
    setFeedback(null);
    try {
      await onGoogleSignIn();
    } finally {
      setSigningIn(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (displayName.trim().length < 2) {
      setFeedback('Ingresa tu nombre completo.');
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      await onCompleteRegistration({
        displayName: displayName.trim(),
        phone: phone.trim(),
        preferredMetroStation: metro,
      });
      setFeedback('Cuenta de cliente creada con 50 puntos de bienvenida.');
    } catch {
      setFeedback('No se pudo guardar tu perfil. Intenta nuevamente.');
    } finally {
      setSaving(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await onUpdateProfile({
        displayName: displayName.trim() || userProfile?.displayName || '',
        phone: phone.trim(),
        preferredMetroStation: metro,
      });
      setFeedback('Datos actualizados correctamente.');
    } catch {
      setFeedback('Error al actualizar tus datos.');
    } finally {
      setSaving(false);
    }
  };

  const currentTier = getCustomerTier(userProfile?.points ?? 0, rewards);
  const perks = rewards.filter((r) => r.type === 'perk' && r.active);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          role="dialog"
          aria-modal="true"
          aria-label="Acceso y cuenta de cliente"
          onClick={needsRegistration ? undefined : onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[88vh] overflow-y-auto bg-card border border-line shadow-2xl p-6 sm:p-8"
          >
            <div className="flex items-start justify-between gap-4 mb-6">
              <div className="flex items-start gap-3">
                <img
                  src={FIOSTYLE_ASSETS.logo}
                  alt="Logo FioStyle.cl"
                  className="w-10 h-10 rounded-full object-cover border border-line shrink-0 mt-0.5"
                />
                <div>
                  <h2 className="font-serif text-2xl font-medium text-ink">
                    {!firebaseUser && 'Ingresa con tu cuenta de Google'}
                    {firebaseUser && needsRegistration && 'Completa tu cuenta de cliente'}
                    {firebaseUser &&
                      !needsRegistration &&
                      (isAdmin ? 'Cuenta de Administrador' : 'Mi Cuenta · Club FioStyle')}
                  </h2>
                  <p className="text-xs text-muted mt-1">
                    {!firebaseUser &&
                      'Ingresa con tu correo de Google para activar tus puntos y descuentos del Club FioStyle.'}
                    {firebaseUser &&
                      needsRegistration &&
                      'Registra tus datos de contacto para acumular 50 puntos de bienvenida y agilizar tus pedidos.'}
                    {firebaseUser && !needsRegistration && firebaseUser.email}
                  </p>
                </div>
              </div>
              {!needsRegistration && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Cerrar ventana de cuenta"
                  className="p-1.5 text-muted hover:text-ink cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>

            {authError && (
              <div className="mb-5 p-3.5 bg-error/10 border border-error/30 text-xs text-error">
                {authError}
              </div>
            )}

            {/* 1. Unauthenticated: Google Sign-In */}
            {!firebaseUser && (
              <div className="space-y-6">
                <div className="p-5 bg-canvas border border-line space-y-2 text-sm text-ink-secondary">
                  <p className="font-medium text-ink">
                    {pendingBagDiscountPercent > 0
                      ? `Activa ${pendingBagDiscountPercent}% de descuento directo en tu bolsa`
                      : 'Tu perfil de clienta en Club FioStyle'}
                  </p>
                  <p className="text-xs leading-relaxed">
                    Al crear tu perfil con Google recibes 50 puntos de bienvenida, descuento directo
                    en tu bolsa y acceso a tu historial de compras y pedidos, saldo de puntos y
                    promociones para canjear.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={signingIn}
                  onClick={handleGoogleClick}
                  className="w-full py-3.5 px-5 bg-primary text-on-primary text-sm font-medium flex items-center justify-center gap-3 hover:bg-primary-hover disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="currentColor"
                      d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.48-1.71 4.35-5.27 4.35-3.17 0-5.76-2.63-5.76-5.87s2.59-5.87 5.76-5.87c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.18 14.69 3.25 12.17 3.25 7.21 3.25 3.2 7.26 3.2 12.22s4.01 8.97 8.97 8.97c5.18 0 8.61-3.64 8.61-8.77 0-.59-.06-1.04-.15-1.32z"
                    />
                  </svg>
                  <span>{signingIn ? 'Conectando con Google...' : 'Continuar con Google'}</span>
                </button>
              </div>
            )}

            {/* 2. First-time Customer Registration */}
            {firebaseUser && needsRegistration && (
              <form onSubmit={handleRegisterSubmit} className="space-y-4">
                <div>
                  <label htmlFor="reg-name" className="block text-xs text-muted mb-1">
                    Nombre completo
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Tu nombre y apellido"
                    className="w-full px-3.5 py-2.5 text-sm bg-card text-ink placeholder:text-subtle border border-input focus:outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label htmlFor="reg-phone" className="block text-xs text-muted mb-1">
                    WhatsApp / Teléfono
                  </label>
                  <input
                    id="reg-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+56 9 1234 5678"
                    className="w-full px-3.5 py-2.5 text-sm bg-card text-ink placeholder:text-subtle border border-input focus:outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label htmlFor="reg-metro" className="block text-xs text-muted mb-1">
                    Estación de Metro frecuente (Santiago)
                  </label>
                  <select
                    id="reg-metro"
                    value={metro}
                    onChange={(e) => setMetro(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-card text-ink border border-input focus:outline-none focus:border-primary"
                  >
                    {SANTIAGO_METRO_LINES.map((group) => (
                      <optgroup key={group.line} label={group.line}>
                        {group.stations.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                {feedback && <p className="text-xs text-accent-ink">{feedback}</p>}

                <div className="flex items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="px-4 py-2.5 text-xs text-muted hover:text-ink cursor-pointer"
                  >
                    Cerrar sesión
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-6 py-2.5 bg-primary text-on-primary text-sm font-medium hover:bg-primary-hover disabled:opacity-60 cursor-pointer"
                  >
                    {saving ? 'Creando cuenta...' : 'Crear mi cuenta de cliente'}
                  </button>
                </div>
              </form>
            )}

            {/* 3. Signed-in Account View (Admin or Customer) */}
            {firebaseUser && !needsRegistration && (
              <div className="space-y-6">
                {isAdmin ? (
                  <div className="p-5 bg-accent-soft border border-line-accent space-y-3">
                    <div className="flex items-center gap-2 text-accent-ink">
                      <ShieldCheck className="w-5 h-5" />
                      <span className="text-sm font-semibold">Permisos de Administrador activos</span>
                    </div>
                    <p className="text-xs text-ink-secondary leading-relaxed">
                      Tienes acceso completo al panel de FioStyle.cl para capturar prendas con cámara,
                      elegir la paleta de colores, controlar stock, finanzas, pedidos, Instagram,
                      políticas y recompensas.
                    </p>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenAdminPanel();
                        }}
                        className="px-5 py-2.5 bg-primary text-on-primary text-xs font-medium hover:bg-primary-hover transition-colors cursor-pointer"
                      >
                        Ir al Panel de Administrador
                      </button>
                      {onOpenProfile && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenProfile();
                          }}
                          className="px-4 py-2.5 border border-input bg-card text-xs font-medium text-ink hover:bg-canvas transition-colors cursor-pointer"
                        >
                          Ver mi perfil de cliente
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Loyalty Summary */}
                    <div className="p-5 bg-canvas border border-line space-y-4">
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <div className="flex items-center gap-1.5 text-xs text-accent-ink font-medium mb-1">
                            <Award className="w-4 h-4" />
                            <span>{currentTier?.title || 'Socia Club FioStyle'}</span>
                          </div>
                          <p className="font-mono text-2xl font-medium text-ink tabular-nums">
                            {userProfile?.points ?? 0} pts
                          </p>
                        </div>
                        <div className="text-right text-xs text-muted max-w-[220px]">
                          {currentTier && currentTier.discountPercent > 0
                            ? `${currentTier.discountPercent}% de descuento automático en tu bolsa`
                            : 'Suma puntos en cada compra confirmada'}
                        </div>
                      </div>
                      {onOpenProfile && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenProfile();
                          }}
                          className="w-full py-2.5 px-4 bg-primary text-on-primary text-xs font-medium inline-flex items-center justify-center gap-2 hover:bg-primary-hover transition-colors cursor-pointer"
                        >
                          <UserCheck className="w-4 h-4" />
                          <span>Ver mi perfil: compras, pedidos, puntos y canjes</span>
                        </button>
                      )}
                    </div>

                    {/* Available Perks */}
                    {perks.length > 0 && (
                      <div>
                        <h3 className="text-xs font-semibold text-ink mb-2.5">
                          Recompensas disponibles
                        </h3>
                        <div className="divide-y divide-line-soft border border-line">
                          {perks.map((perk) => {
                            const unlocked = (userProfile?.points ?? 0) >= perk.pointsRequired;
                            return (
                              <div
                                key={perk.id}
                                className="p-3.5 flex items-center justify-between gap-3 text-xs"
                              >
                                <div>
                                  <p className="font-medium text-ink">{perk.title}</p>
                                  <p className="text-muted mt-0.5">{perk.description}</p>
                                </div>
                                <span
                                  className={`font-mono whitespace-nowrap shrink-0 ${
                                    unlocked ? 'text-accent-ink font-semibold' : 'text-subtle'
                                  }`}
                                >
                                  {perk.pointsRequired} pts
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Recent Orders */}
                    <div>
                      <h3 className="text-xs font-semibold text-ink mb-2.5">
                        Mis pedidos ({customerOrders.length})
                      </h3>
                      {customerOrders.length === 0 ? (
                        <p className="text-xs text-muted p-4 bg-canvas border border-line">
                          Aún no tienes pedidos registrados con tu cuenta.
                        </p>
                      ) : (
                        <div className="divide-y divide-line-soft border border-line">
                          {customerOrders.slice(0, 5).map((ord) => (
                            <div
                              key={ord.id}
                              className="p-3.5 flex items-center justify-between gap-4 text-xs"
                            >
                              <div>
                                <p className="font-mono font-medium text-ink">
                                  #{ord.orderNumber} · {ord.status}
                                </p>
                                <p className="text-muted mt-0.5">
                                  {ord.paymentMethod === 'efectivo'
                                    ? 'Efectivo'
                                    : 'Transferencia bancaria'}
                                  {ord.deliveryType === 'usach'
                                    ? ' · U. de Santiago (Sin recargo)'
                                    : ord.deliveryType === 'metro'
                                      ? ` · Metro a convenir (+${formatClp(ord.deliveryFeeClp ?? 0)})${ord.metroStation ? ` · ${ord.metroStation}` : ''}`
                                      : ord.metroStation
                                        ? ` · ${ord.metroStation}`
                                        : ''}
                                </p>
                              </div>
                              <span className="font-mono font-medium text-ink tabular-nums">
                                {formatClp(ord.totalClp)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Editable profile */}
                    <form onSubmit={handleProfileSave} className="border-t border-line pt-5 space-y-3">
                      <h3 className="text-xs font-semibold text-ink">Actualizar mis datos</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="Nombre completo"
                          aria-label="Nombre completo"
                          className="px-3 py-2 text-xs bg-card text-ink placeholder:text-subtle border border-input focus:outline-none focus:border-primary"
                        />
                        <input
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="Teléfono"
                          aria-label="Teléfono"
                          className="px-3 py-2 text-xs bg-card text-ink placeholder:text-subtle border border-input focus:outline-none focus:border-primary"
                        />
                      </div>
                      <select
                        value={metro}
                        onChange={(e) => setMetro(e.target.value)}
                        aria-label="Estación de Metro preferida"
                        className="w-full px-3 py-2 text-xs bg-card text-ink border border-input focus:outline-none focus:border-primary"
                      >
                        {SANTIAGO_METRO_LINES.map((g) => (
                          <optgroup key={g.line} label={g.line}>
                            {g.stations.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                      {feedback && <p className="text-xs text-accent-ink">{feedback}</p>}
                      <button
                        type="submit"
                        disabled={saving}
                        className="px-4 py-2 bg-primary text-on-primary text-xs font-medium hover:bg-primary-hover cursor-pointer"
                      >
                        {saving ? 'Guardando...' : 'Guardar cambios'}
                      </button>
                    </form>
                  </>
                )}

                <div className="border-t border-line pt-4 flex justify-end">
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex items-center gap-2 text-xs font-medium text-muted hover:text-error transition-colors cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Cerrar sesión</span>
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
