import React, { useState } from 'react';
import {
  Crown,
  Eye,
  Flame,
  Moon,
  Shield,
  Skull,
  Sparkles,
  Star,
  Sword,
  Zap,
} from 'lucide-react';
import { AVATAR_CATALOG, type AvatarDef } from '../shared/economy.ts';

const SymbolIcon: React.FC<{ symbol: AvatarDef['symbol']; className?: string }> = ({
  symbol,
  className,
}) => {
  switch (symbol) {
    case 'moon':
      return <Moon className={className} />;
    case 'wolf':
      return <Zap className={className} />;
    case 'crown':
      return <Crown className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'eye':
      return <Eye className={className} />;
    case 'skull':
      return <Skull className={className} />;
    case 'dagger':
      return <Sword className={className} />;
    case 'star':
      return <Star className={className} />;
    case 'lantern':
    default:
      return <Sparkles className={className} />;
  }
};

export const OwnedAvatarBadge: React.FC<{
  avatarId: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  alive?: boolean;
  isHuman?: boolean;
}> = ({ avatarId, size = 'md', alive = true, isHuman = false }) => {
  const def = AVATAR_CATALOG.find((a) => a.id === avatarId) ?? AVATAR_CATALOG[0];
  const [imgFailed, setImgFailed] = useState(false);

  const dims =
    size === 'sm'
      ? 'h-9 w-9'
      : size === 'lg'
      ? 'h-14 w-14'
      : size === 'xl'
      ? 'h-16 w-16'
      : 'h-11 w-11';
  const iconDims =
    size === 'sm'
      ? 'h-4 w-4'
      : size === 'lg'
      ? 'h-6 w-6'
      : size === 'xl'
      ? 'h-7 w-7'
      : 'h-5 w-5';

  const showImg = Boolean(def.imagePath) && !imgFailed;

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br ${def.bgClass} ${dims} ${
        alive ? '' : 'grayscale opacity-50'
      }`}
      style={{
        boxShadow: isHuman
          ? '0 0 0 2px var(--accent-primary)'
          : `0 0 0 1.5px ${def.ringColor}`,
        color: def.glyphColor,
      }}
      title={def.name}
    >
      {showImg ? (
        <img
          src={def.imagePath!}
          alt={def.name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <SymbolIcon symbol={def.symbol} className={iconDims} />
      )}
      {!alive && (
        <span
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center rounded-full bg-black/55 text-lg font-bold text-red-400"
        >
          ×
        </span>
      )}
    </div>
  );
};
