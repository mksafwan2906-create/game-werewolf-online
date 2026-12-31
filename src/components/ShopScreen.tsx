import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Clock,
  Compass,
  Gem,
  Info,
  LetterText,
  Lock,
  ShoppingBag,
  Star,
  Ticket,
  UserCheck,
  X,
} from 'lucide-react';
import {
  AVATAR_CATALOG,
  DAILY_AD_DURATION_SECONDS,
  DAILY_AD_STAR_AMOUNT,
  DAILY_FREE_STAR_AMOUNT,
  POWER_UP_DEFS,
  SHOP_PACKAGES,
  type PowerUpId,
  type ShopPackageDef,
} from '../shared/economy.ts';
import type {
  FactRewardClaimResult,
  FactRewardSessionView,
  PublicUserProfile,
} from '../shared/types.ts';
import { api } from '../utils/api.ts';
import { soundEngine } from '../utils/audio.ts';
import { OwnedAvatarBadge } from './AvatarBadge.tsx';
import { CurrencyBar, formatCountdown } from './CurrencyBar.tsx';
import { FactRewardModal } from './FactRewardModal.tsx';
import { BG_NIGHT_PATH } from './RoleArt.tsx';

type ShopTab = 'STAR' | 'DIAMOND' | 'ADS_TICKET' | 'POWERUPS' | 'DAILY' | 'AVATARS';

interface ShopScreenProps {
  user: PublicUserProfile;
  initialTab?: ShopTab;
  onBack: () => void;
  onUserUpdated: (user: PublicUserProfile) => void;
}

export const ShopScreen: React.FC<ShopScreenProps> = ({
  user,
  initialTab = 'STAR',
  onBack,
  onUserUpdated,
}) => {
  const [tab, setTab] = useState<ShopTab>(initialTab);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [externalModal, setExternalModal] = useState<{
    title: string;
    body: string;
    detail: string;
  } | null>(null);
  const [factSession, setFactSession] = useState<FactRewardSessionView | null>(null);

  const serverOffsetMs = useMemo(
    () => user.luckyWheel.serverNow - Date.now(),
    [user.luckyWheel.serverNow],
  );
  const [nowLocal, setNowLocal] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowLocal(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const flash = (kind: 'ok' | 'err', text: string) => {
    setNotice({ kind, text });
  };

  const handleBuyPackage = async (pkg: ShopPackageDef) => {
    soundEngine.playSfx('click');
    if (pkg.priceType === 'MYR') {
      setExternalModal({
        title: `Pembelian ${pkg.title} (${pkg.priceLabel})`,
        body: 'Pakej ini menggunakan pembayaran wang sebenar yang memerlukan sambungan gerbang pembayaran rasmi (contoh: Stripe, Billplz atau ToyyibPay) pada pelayan.',
        detail:
          'Untuk keselamatan dan mengelakkan transaksi palsu, tiada caj dikenakan dan tiada mata wang ditambah buat masa ini.',
      });
      return;
    }

    setBusyId(pkg.id);
    setNotice(null);
    try {
      const res = await api.purchaseShopPackage(pkg.id);
      onUserUpdated(res.user);
      soundEngine.playSfx('purchase');
      flash('ok', res.message);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Pembelian gagal.');
    } finally {
      setBusyId(null);
    }
  };

  const handleBuyPowerUp = async (powerUpId: PowerUpId) => {
    soundEngine.playSfx('click');
    setBusyId(powerUpId);
    setNotice(null);
    try {
      const res = await api.buyPowerUp(powerUpId, 1);
      onUserUpdated(res.user);
      soundEngine.playSfx('purchase');
      flash('ok', res.message);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Pembelian gagal.');
    } finally {
      setBusyId(null);
    }
  };

  const handleClaimDaily = async (slot: 'FREE' | 'AD_TICKET' | 'FACT_REWARD') => {
    soundEngine.playSfx('click');
    if (slot === 'FACT_REWARD') {
      setBusyId('daily_FACT_REWARD');
      setNotice(null);
      try {
        const session = await api.startFactReward('DAILY_STAR');
        setFactSession(session);
      } catch (err) {
        flash('err', err instanceof Error ? err.message : 'Gagal memulakan sesi bacaan fakta.');
      } finally {
        setBusyId(null);
      }
      return;
    }

    setBusyId(`daily_${slot}`);
    setNotice(null);
    try {
      const res = await api.claimDailyStar(slot);
      onUserUpdated(res.user);
      soundEngine.playSfx('reward');
      flash('ok', res.message);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Tuntutan gagal.');
    } finally {
      setBusyId(null);
    }
  };

  const handleFactClaimed = (result: FactRewardClaimResult) => {
    setFactSession(null);
    onUserUpdated(result.user);
    flash('ok', result.message);
  };

  const handleFactCancelled = (msg: string) => {
    setFactSession(null);
    flash('err', msg);
  };

  const handleBuyAvatar = async (avatarId: string) => {
    soundEngine.playSfx('click');
    setBusyId(`av_${avatarId}`);
    setNotice(null);
    try {
      const res = await api.buyAvatar(avatarId);
      onUserUpdated(res.user);
      soundEngine.playSfx('purchase');
      flash('ok', res.message);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Gagal membeli avatar.');
    } finally {
      setBusyId(null);
    }
  };

  const handleEquipAvatar = async (avatarId: string) => {
    soundEngine.playSfx('click');
    setBusyId(`eq_${avatarId}`);
    setNotice(null);
    try {
      const res = await api.equipAvatar(avatarId);
      onUserUpdated(res.user);
      flash('ok', res.message);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Gagal menukar avatar.');
    } finally {
      setBusyId(null);
    }
  };

  const renderPackageGrid = (category: 'STAR' | 'DIAMOND' | 'ADS_TICKET') => {
    const items = SHOP_PACKAGES.filter((p) => p.category === category);
    const accent =
      category === 'STAR'
        ? { border: 'border-amber-500/35', icon: 'text-amber-400', glow: 'from-amber-950/35' }
        : category === 'DIAMOND'
        ? { border: 'border-sky-500/35', icon: 'text-sky-400', glow: 'from-sky-950/35' }
        : { border: 'border-purple-500/35', icon: 'text-purple-400', glow: 'from-purple-950/35' };

    return (
      <div className="grid gap-5 md:grid-cols-3">
        {items.map((pkg) => {
          const isDiamondBuy = pkg.priceType === 'DIAMOND';
          const canAfford = !isDiamondBuy || user.diamonds >= pkg.priceValue;
          const busy = busyId === pkg.id;

          return (
            <div
              key={pkg.id}
              className={`flex flex-col justify-between rounded-2xl border ${accent.border} bg-gradient-to-b ${accent.glow} via-[var(--bg-surface)] to-[var(--bg-surface)] p-6`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-black/40">
                    {category === 'STAR' && <Star className={`h-6 w-6 fill-amber-400 ${accent.icon}`} />}
                    {category === 'DIAMOND' && <Gem className={`h-6 w-6 ${accent.icon}`} />}
                    {category === 'ADS_TICKET' && <Ticket className={`h-6 w-6 ${accent.icon}`} />}
                  </span>
                  <span className="text-xs font-semibold text-[var(--text-muted)]">
                    {isDiamondBuy ? 'Tukar Mata Wang' : 'Wang Sebenar'}
                  </span>
                </div>

                <h3 className="mt-5 font-display text-2xl font-bold tabular-nums text-white">
                  {pkg.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {pkg.description}
                </p>
              </div>

              <div className="mt-6 border-t border-white/10 pt-4">
                <div className="mb-3 flex items-center justify-between text-xs">
                  <span className="text-[var(--text-muted)]">Harga</span>
                  <span className="font-display text-base font-bold tabular-nums text-white">
                    {pkg.priceLabel}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={busy || (isDiamondBuy && !canAfford)}
                  onClick={() => handleBuyPackage(pkg)}
                  className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-bold tracking-[0.12em] transition-colors ${
                    isDiamondBuy
                      ? canAfford
                        ? 'bg-[var(--accent-primary)] text-[#0a0a0f] hover:bg-[var(--accent-primary-hover)]'
                        : 'cursor-not-allowed bg-white/10 text-[var(--text-muted)]'
                      : 'border border-white/20 bg-black/40 text-white hover:border-[var(--accent-primary)]'
                  } disabled:opacity-60`}
                >
                  {isDiamondBuy ? (
                    busy ? 'MEMPROSES...' : canAfford ? `BELI (${pkg.priceLabel})` : 'DIAMOND TIDAK CUKUP'
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5" />
                      {`BAYAR ${pkg.priceLabel}`}
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const tabs: Array<{ id: ShopTab; label: string }> = [
    { id: 'STAR', label: 'Beli Star' },
    { id: 'DIAMOND', label: 'Beli Diamond' },
    { id: 'ADS_TICKET', label: 'Ads Ticket' },
    { id: 'POWERUPS', label: 'Power-Ups' },
    { id: 'DAILY', label: 'Daily Star' },
    { id: 'AVATARS', label: 'Avatar Shop' },
  ];

  const dailyCountdown = formatCountdown(user.dailyClaims.nextDailyResetAt, serverOffsetMs, nowLocal);

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <img
        src={BG_NIGHT_PATH}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="pointer-events-none fixed inset-0 h-full w-full object-cover opacity-22"
      />
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-b from-black/80 via-[#09090e]/88 to-black/96" />

      <div className="relative z-10 mx-auto max-w-6xl px-5 py-6 sm:px-8 sm:py-8">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => {
                soundEngine.playSfx('click');
                onBack();
              }}
              aria-label="Kembali"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-white hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <h1 className="flex items-center gap-2 font-display text-2xl font-bold tracking-wider text-white">
                <ShoppingBag className="h-5 w-5 text-[var(--accent-primary)]" />
                SHOP
              </h1>
              <p className="text-xs text-[var(--text-secondary)]">
                Beli mata wang, Power-ups, avatar dan tuntut ganjaran Star harian.
              </p>
            </div>
          </div>

          <CurrencyBar user={user} />
        </header>

        {/* Sub-tab navigation */}
        <nav
          aria-label="Kategori kedai"
          className="mb-6 flex flex-wrap gap-1.5 rounded-xl bg-black/40 p-1.5"
        >
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                soundEngine.playSfx('click');
                setTab(t.id);
                setNotice(null);
              }}
              className={`whitespace-nowrap shrink-0 rounded-lg px-4 py-2 text-xs font-semibold tracking-wider transition-colors ${
                tab === t.id
                  ? 'bg-[var(--accent-primary)] text-[#0a0a0f]'
                  : 'text-[var(--text-secondary)] hover:bg-white/5 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>

        {notice && (
          <div
            role="status"
            className={`mb-5 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
              notice.kind === 'ok'
                ? 'border-emerald-500/45 bg-emerald-950/35 text-emerald-200'
                : 'border-red-500/45 bg-red-950/35 text-red-200'
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Tutup pemberitahuan"
              className="opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* STAR / DIAMOND / ADS TICKET */}
        {(tab === 'STAR' || tab === 'DIAMOND' || tab === 'ADS_TICKET') && (
          <div className="space-y-5">
            {renderPackageGrid(tab)}
            <p className="flex items-start gap-2 text-xs leading-relaxed text-[var(--text-muted)]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
              <span>
                Kotak rawak tidak boleh dibeli menggunakan wang sebenar atau Diamond yang dibeli
                dengan wang sebenar. Semua baki disimpan dan disahkan oleh pelayan.
              </span>
            </p>
          </div>
        )}

        {/* POWER-UPS */}
        {tab === 'POWERUPS' && (
          <div className="grid gap-5 md:grid-cols-2">
            {(['directionArrow', 'wordClue'] as PowerUpId[]).map((id) => {
              const def = POWER_UP_DEFS[id];
              const owned = user.inventory[id] ?? 0;
              const canAfford = user.stars >= def.starPrice;
              const busy = busyId === id;

              return (
                <div
                  key={id}
                  className="flex flex-col justify-between rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]">
                        {id === 'directionArrow' ? (
                          <Compass className="h-6 w-6" />
                        ) : (
                          <LetterText className="h-6 w-6" />
                        )}
                      </span>
                      <span className="text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
                        Dimiliki: <strong className="text-white">{owned}</strong>
                      </span>
                    </div>

                    <h3 className="mt-4 font-display text-xl font-bold text-white">{def.name}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                      {def.shortDesc}
                    </p>
                    <p className="mt-3 text-xs text-[var(--text-muted)]">
                      Boleh digunakan semasa giliran malam aktif anda untuk semua role yang mempunyai
                      sasaran.
                    </p>
                  </div>

                  <div className="mt-6 flex items-center justify-between gap-4 border-t border-white/10 pt-4">
                    <div className="flex items-center gap-1.5 text-amber-300">
                      <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                      <span className="font-display text-lg font-bold tabular-nums">
                        {def.starPrice}
                      </span>
                      <span className="text-xs text-amber-200/75">Star</span>
                    </div>
                    <button
                      type="button"
                      disabled={busy || !canAfford}
                      onClick={() => handleBuyPowerUp(id)}
                      className="rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 text-xs font-bold tracking-wider text-[#0a0a0f] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {busy ? 'MEMBELI...' : canAfford ? 'BELI ×1' : 'STAR TIDAK CUKUP'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* DAILY STAR CLAIM */}
        {tab === 'DAILY' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/35 px-5 py-3.5 text-xs">
              <span className="text-[var(--text-secondary)]">
                Status tuntutan harian menggunakan masa pelayan (MYT).
              </span>
              <span className="flex items-center gap-1.5 font-semibold tabular-nums text-[var(--accent-primary)]">
                <Clock className="h-3.5 w-3.5" />
                Reset seterusnya: {dailyCountdown}
              </span>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              {/* Reward 1: Free 30 Star */}
              <div className="flex flex-col justify-between rounded-2xl border border-amber-500/40 bg-gradient-to-b from-amber-950/30 to-[var(--bg-surface)] p-6">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold tracking-wider text-amber-300">
                      Tuntutan Pertama
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">
                      {user.dailyClaims.starFreeClaimed ? 'Sudah Dituntut' : 'Percuma'}
                    </span>
                  </div>
                  <div className="mt-4 flex items-center gap-3">
                    <Star className="h-9 w-9 fill-amber-400 text-amber-400" />
                    <div>
                      <h3 className="font-display text-2xl font-bold tabular-nums text-white">
                        +{DAILY_FREE_STAR_AMOUNT} Star
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)]">
                        Percuma sekali setiap hari tanpa sebarang syarat.
                      </p>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={user.dailyClaims.starFreeClaimed || busyId === 'daily_FREE'}
                  onClick={() => handleClaimDaily('FREE')}
                  className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-3 text-xs font-bold tracking-[0.14em] text-[#0a0a0f] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {user.dailyClaims.starFreeClaimed ? (
                    <>
                      <Check className="h-4 w-4" />
                      SUDAH DITUNTUT HARI INI
                    </>
                  ) : busyId === 'daily_FREE' ? (
                    'MENUNTUT...'
                  ) : (
                    'TUNTUT PERCUMA'
                  )}
                </button>
              </div>

              {/* Reward 2: +30 Star via 30s Fact Reward or 1 Ads Ticket */}
              <div className="flex flex-col justify-between rounded-2xl border border-purple-500/40 bg-gradient-to-b from-purple-950/30 to-[var(--bg-surface)] p-6">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold tracking-wider text-purple-300">
                      Tuntutan Kedua
                    </span>
                    <span
                      className={`text-xs font-semibold ${
                        user.dailyClaims.starAdClaimed
                          ? 'text-emerald-300'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {user.dailyClaims.starAdClaimed
                        ? 'SELESAI'
                        : `Fact Reward ${DAILY_AD_DURATION_SECONDS} saat`}
                    </span>
                  </div>
                  <div className="mt-4 flex items-center gap-3">
                    <Star className="h-9 w-9 fill-amber-400 text-amber-400" />
                    <div>
                      <h3 className="font-display text-2xl font-bold tabular-nums text-white">
                        +{DAILY_AD_STAR_AMOUNT} Star
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)]">
                        Baca satu fakta menarik selama {DAILY_AD_DURATION_SECONDS} saat atau guna 1
                        Ads Ticket.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={user.dailyClaims.starAdClaimed || busyId === 'daily_FACT_REWARD'}
                    onClick={() => handleClaimDaily('FACT_REWARD')}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-purple-400/50 bg-black/40 px-4 py-3 text-xs font-semibold text-white transition-colors hover:border-purple-300 hover:bg-purple-950/40 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-purple-300" />
                    {user.dailyClaims.starAdClaimed
                      ? 'SELESAI'
                      : busyId === 'daily_FACT_REWARD'
                      ? 'MEMULAKAN...'
                      : 'BACA FAKTA'}
                  </button>
                  <button
                    type="button"
                    disabled={
                      user.dailyClaims.starAdClaimed ||
                      user.adsTickets < 1 ||
                      busyId === 'daily_AD_TICKET'
                    }
                    onClick={() => handleClaimDaily('AD_TICKET')}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-purple-600 px-4 py-3 text-xs font-bold text-white transition-colors hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Ticket className="h-3.5 w-3.5" />
                    {user.dailyClaims.starAdClaimed ? 'SELESAI' : 'GUNA 1 TIKET'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* AVATAR SHOP */}
        {tab === 'AVATARS' && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {AVATAR_CATALOG.map((av) => {
              const owned = user.ownedAvatars.includes(av.id);
              const equipped = user.selectedAvatarId === av.id;
              const canAfford = user.stars >= av.starPrice;

              return (
                <div
                  key={av.id}
                  className={`flex flex-col justify-between rounded-2xl border p-5 transition-colors ${
                    equipped
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/10'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                  }`}
                >
                  <div className="flex items-start gap-4">
                    <OwnedAvatarBadge avatarId={av.id} size="lg" isHuman={equipped} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="truncate font-display text-base font-bold text-white">
                          {av.name}
                        </h3>
                        {owned && (
                          <span className="shrink-0 text-[11px] font-semibold tracking-wider text-emerald-300">
                            OWNED
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {av.description}
                      </p>
                      <p className="mt-2 text-xs tabular-nums text-amber-300">
                        {av.starPrice === 0 ? 'Percuma' : `${av.starPrice} Star`}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-white/10">
                    {owned ? (
                      <button
                        type="button"
                        disabled={equipped || busyId === `eq_${av.id}`}
                        onClick={() => handleEquipAvatar(av.id)}
                        className={`flex w-full items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-xs font-semibold tracking-wider transition-colors ${
                          equipped
                            ? 'bg-[var(--accent-primary)]/20 text-[var(--accent-primary)] cursor-default'
                            : 'border border-white/20 bg-black/35 text-white hover:border-[var(--accent-primary)]'
                        }`}
                      >
                        {equipped ? (
                          <>
                            <UserCheck className="h-3.5 w-3.5" />
                            SEDANG DIGUNAKAN
                          </>
                        ) : busyId === `eq_${av.id}` ? (
                          'MENUKAR...'
                        ) : (
                          'GUNA AVATAR'
                        )}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!canAfford || busyId === `av_${av.id}`}
                        onClick={() => handleBuyAvatar(av.id)}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 py-2.5 text-xs font-bold tracking-wider text-[#0a0a0f] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <Star className="h-3.5 w-3.5 fill-current" />
                        {busyId === `av_${av.id}`
                          ? 'MEMBELI...'
                          : canAfford
                          ? `BELI (${av.starPrice} STAR)`
                          : 'STAR TIDAK CUKUP'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Honest external provider notice modal (always dismissible!) */}
      {externalModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 shadow-2xl animate-rise-fade">
            <button
              type="button"
              onClick={() => setExternalModal(null)}
              aria-label="Tutup dialog"
              className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-black/40 text-[var(--text-secondary)] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
            <h2 className="pr-8 font-display text-lg font-bold text-white">
              {externalModal.title}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
              {externalModal.body}
            </p>
            <p className="mt-3 rounded-lg border border-white/10 bg-black/35 p-3 text-xs leading-relaxed text-amber-200/90">
              {externalModal.detail}
            </p>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setExternalModal(null)}
                className="rounded-lg bg-[var(--accent-primary)] px-5 py-2.5 text-xs font-bold tracking-wider text-[#0a0a0f]"
              >
                FAHAM
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Full-screen 30-second Fact Reward reading session */}
      {factSession && (
        <FactRewardModal
          session={factSession}
          onClaimed={handleFactClaimed}
          onCancelled={handleFactCancelled}
        />
      )}
    </div>
  );
};
