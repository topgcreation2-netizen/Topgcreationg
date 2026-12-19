import React, { useState } from 'react';

interface HostAvatarProps {
  name: string;
  photoUrl?: string;
  isOnline?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const AVATAR_TONES = [
  'bg-[#E8F0FE] text-[#1A73E8]',
  'bg-[#E6F4EA] text-[#137333]',
  'bg-[#FEF7E0] text-[#B06000]',
  'bg-[#FCE8E6] text-[#C5221F]',
  'bg-[#E0F2FE] text-[#0369A1]',
  'bg-[#F3E8FF] text-[#6B21A8]',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'TG';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function getToneIndex(name: string): number {
  let sum = 0;
  for (let i = 0; i < name.length; i++) sum += name.charCodeAt(i);
  return sum % AVATAR_TONES.length;
}

const SIZE_CLASSES: Record<NonNullable<HostAvatarProps['size']>, { box: string; dot: string; text: string }> = {
  sm: { box: 'w-10 h-10', dot: 'w-2.5 h-2.5 right-0 bottom-0', text: 'text-xs' },
  md: { box: 'w-14 h-14', dot: 'w-3.5 h-3.5 right-0 bottom-0', text: 'text-sm' },
  lg: { box: 'w-16 h-16', dot: 'w-4 h-4 right-0.5 bottom-0.5', text: 'text-base' },
  xl: { box: 'w-24 h-24', dot: 'w-4 h-4 right-1 bottom-1', text: 'text-2xl' },
};

export const HostAvatar: React.FC<HostAvatarProps> = ({
  name,
  photoUrl,
  isOnline,
  size = 'md',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const dims = SIZE_CLASSES[size];
  const tone = AVATAR_TONES[getToneIndex(name)];
  const showImage = Boolean(photoUrl && !imgFailed);

  return (
    <div className={`relative shrink-0 ${dims.box}`}>
      {showImage ? (
        <img
          src={photoUrl}
          alt={`${name} profile photo`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="w-full h-full rounded-full object-cover border border-[#E5E7EB]"
        />
      ) : (
        <div
          className={`w-full h-full rounded-full flex items-center justify-center font-bold border border-[#E5E7EB] select-none ${tone} ${dims.text}`}
          aria-label={name}
        >
          {getInitials(name)}
        </div>
      )}
      {isOnline !== undefined && (
        <span
          title={isOnline ? 'Online now' : 'Offline'}
          className={`absolute rounded-full border-2 border-white ${dims.dot} ${
            isOnline ? 'bg-[#25D366]' : 'bg-[#9CA3AF]'
          }`}
        />
      )}
    </div>
  );
};
