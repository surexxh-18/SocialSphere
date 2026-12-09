import React from 'react';

interface AvatarProps {
  name: string;
  color?: string;
  isOnline?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export function Avatar({ name, color = '#197278', isOnline, size = 'md' }: AvatarProps) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || '?';

  const sizeClass =
    size === 'sm'
      ? 'w-8 h-8 text-xs'
      : size === 'lg'
        ? 'w-12 h-12 text-base'
        : 'w-10 h-10 text-sm';

  const dotSize = size === 'sm' ? 'w-2.5 h-2.5' : 'w-3 h-3';

  return (
    <div className="relative inline-flex shrink-0">
      <div
        className={`${sizeClass} rounded-full flex items-center justify-center font-bold text-cc-cream shadow-sm select-none ring-2 ring-white/20`}
        style={{
          background: `linear-gradient(135deg, ${color}, #283d3b)`,
        }}
      >
        {initials}
      </div>
      {typeof isOnline === 'boolean' && (
        <span
          title={isOnline ? 'Online' : 'Offline'}
          className={`absolute bottom-0 right-0 ${dotSize} rounded-full ring-2 ring-white dark:ring-cc-darkPanel ${
            isOnline ? 'bg-emerald-400' : 'bg-gray-400 dark:bg-cc-tealGreen'
          }`}
        />
      )}
    </div>
  );
}
