import React from 'react';

export interface StickerDefinition {
  id: string;
  label: string;
  bg: string;
  accent: string;
  animation: 'animate-sticker-bounce' | 'animate-sticker-wiggle' | 'animate-sticker-pulse';
  symbol: string;
}

export const STICKER_PACK: StickerDefinition[] = [
  { id: 'wave', label: 'Hey!', bg: '#197278', accent: '#edddd4', animation: 'animate-sticker-wiggle', symbol: '👋' },
  { id: 'party', label: 'Party!', bg: '#c44536', accent: '#fcb5ac', animation: 'animate-sticker-bounce', symbol: '🎉' },
  { id: 'heart', label: 'Love', bg: '#772e25', accent: '#fcb5ac', animation: 'animate-sticker-pulse', symbol: '❤️' },
  { id: 'laugh', label: 'Haha', bg: '#283d3b', accent: '#edddd4', animation: 'animate-sticker-wiggle', symbol: '😂' },
  { id: 'thumbsup', label: 'Nice!', bg: '#197278', accent: '#fcb5ac', animation: 'animate-sticker-bounce', symbol: '👍' },
  { id: 'fire', label: 'Lit!', bg: '#c44536', accent: '#edddd4', animation: 'animate-sticker-pulse', symbol: '🔥' },
  { id: 'coffee', label: 'Chai?', bg: '#772e25', accent: '#edddd4', animation: 'animate-sticker-wiggle', symbol: '☕' },
  { id: 'rocket', label: 'Go!', bg: '#3d5b59', accent: '#fcb5ac', animation: 'animate-sticker-bounce', symbol: '🚀' },
  { id: 'cool', label: 'Cool', bg: '#283d3b', accent: '#fcb5ac', animation: 'animate-sticker-pulse', symbol: '😎' },
  { id: 'clap', label: 'GG!', bg: '#197278', accent: '#edddd4', animation: 'animate-sticker-wiggle', symbol: '👏' },
];

export function StickerBadge({
  stickerId,
  size = 'lg',
}: {
  stickerId: string | null | undefined;
  size?: 'sm' | 'lg';
}) {
  const sticker = STICKER_PACK.find((s) => s.id === stickerId) ?? STICKER_PACK[0];
  const dim = size === 'sm' ? 'w-14 h-14' : 'w-24 h-24';
  const emojiSize = size === 'sm' ? 'text-2xl' : 'text-4xl';
  const labelSize = size === 'sm' ? 'text-[9px]' : 'text-[11px]';

  return (
    <div
      className={`${dim} rounded-2xl flex flex-col items-center justify-center shadow-md select-none border border-white/15 relative overflow-hidden`}
      style={{
        background: `linear-gradient(135deg, ${sticker.bg}, #283d3b)`,
      }}
    >
      <span
        className="absolute -top-3 -right-3 w-10 h-10 rounded-full opacity-25"
        style={{ backgroundColor: sticker.accent }}
      />
      <span className={`${emojiSize} ${sticker.animation} leading-none`} role="img" aria-label={sticker.label}>
        {sticker.symbol}
      </span>
      <span
        className={`${labelSize} font-bold tracking-wide mt-1 uppercase`}
        style={{ color: sticker.accent }}
      >
        {sticker.label}
      </span>
    </div>
  );
}

