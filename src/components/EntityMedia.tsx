import { useState } from 'react';
import { Shield, User } from 'lucide-react';

interface ClubCrestProps {
  src: string | null | undefined;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const CREST_SIZES = {
  xs: 'w-5 h-5',
  sm: 'w-6 h-6',
  md: 'w-9 h-9',
  lg: 'w-12 h-12',
  xl: 'w-16 h-16',
};

export function ClubCrest({ src, name, size = 'md', className = '' }: ClubCrestProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`${CREST_SIZES[size]} rounded-md bg-white/[0.05] border border-white/10 flex items-center justify-center shrink-0 text-slate-400 ${className}`}
        title={name}
      >
        <Shield className="w-1/2 h-1/2 stroke-[1.75]" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={`${name} crest`}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`${CREST_SIZES[size]} object-contain shrink-0 select-none ${className}`}
    />
  );
}

interface PlayerPortraitProps {
  src: string | null | undefined;
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const PORTRAIT_SIZES = {
  sm: 'w-9 h-9',
  md: 'w-12 h-12',
  lg: 'w-16 h-16',
  xl: 'w-24 h-28',
};

export function PlayerPortrait({ src, name, size = 'md', className = '' }: PlayerPortraitProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`${PORTRAIT_SIZES[size]} rounded-lg bg-[#141A22] border border-white/10 flex items-center justify-center shrink-0 text-slate-500 ${className}`}
        title={name}
      >
        <User className="w-1/2 h-1/2 stroke-[1.5]" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`${PORTRAIT_SIZES[size]} rounded-lg object-cover object-top bg-[#141A22] border border-white/10 shrink-0 select-none ${className}`}
    />
  );
}
