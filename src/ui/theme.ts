/**
 * Unified "Minimalist Archive UI" Design System Tokens
 * Inspired by docs/references/ref_era_menu.jpg — warm cream, hairline sand borders,
 * antique brass/gold accents, and deep espresso ink across every screen and overlay.
 */
export const THEME = {
  // Phaser numeric hex colors
  bgCard: 0xfaf6ee,
  bgSecondary: 0xeae2d3,
  border: 0xd4c7b4,
  accentGold: 0xc89b4b,
  accentGoldDark: 0xa67c33,
  dangerCrimson: 0xb8463a,
  inkPrimary: 0x2d241e,
  inkMuted: 0x6e5f4e,
  shadow: 0x1b1510,
  white: 0xffffff,

  // CSS string colors for Phaser Text objects
  css: {
    bgCard: '#FAF6EE',
    bgSecondary: '#EAE2D3',
    border: '#D4C7B4',
    accentGold: '#C89B4B',
    dangerCrimson: '#B8463A',
    inkPrimary: '#2D241E',
    inkMuted: '#6E5F4E',
    white: '#FFFFFF',
  },

  // Geometry tokens
  radius: {
    card: 16,
    pill: 14,
    full: 28,
    sm: 10,
  },
  borderWidth: 1.5,
} as const;
