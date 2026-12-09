/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        cc: {
          // Core Palette
          darkGreen: '#263f3d',
          teal: '#197278',
          cream: '#a7b5b3',
          coral: '#c44536',
          darkBrown: '#712d24',
          salmon: '#fcb5ac',
          tealGreen: '#394947',
          // Semantic Aliases
          green: '#197278',
          greenBright: '#268d88',
          greenDark: '#197278',
          darkBg: '#050707',
          darkPanel: '#151c1b',
          darkElevated: '#263f3d',
          darkBorder: '#394947',
          lightBg: '#edddd4',
          lightPanel: '#ffffff',
          lightElevated: '#f6ede8',
          lightBubbleOut: '#197278',
        },
      },
      animation: {
        'fade-in': 'fadeIn 0.2s ease-out',
        'slide-up': 'slideUp 0.22s ease-out',
        'sticker-bounce': 'stickerBounce 1.8s ease-in-out infinite',
        'sticker-wiggle': 'stickerWiggle 1.6s ease-in-out infinite',
        'sticker-pulse': 'stickerPulse 1.7s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        stickerBounce: {
          '0%, 100%': { transform: 'translateY(0) scale(1)' },
          '50%': { transform: 'translateY(-6px) scale(1.06)' },
        },
        stickerWiggle: {
          '0%, 100%': { transform: 'rotate(-5deg) scale(1)' },
          '50%': { transform: 'rotate(5deg) scale(1.07)' },
        },
        stickerPulse: {
          '0%, 100%': { transform: 'scale(1)' },
          '50%': { transform: 'scale(1.1)' },
        },
      },
    },
  },
  plugins: [],
};
