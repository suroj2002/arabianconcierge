import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './lib/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        // Luxury theme colors
        gold: {
          50: '#fdf8f0',
          100: '#faf1e0',
          200: '#f5e0b8',
          300: '#efcc8a',
          400: '#e5b85c',
          500: '#d8a945', // Primary gold
          600: '#c49536',
          700: '#a0762c',
          800: '#825e28',
          900: '#6a4d23',
        },
        carbon: {
          50: '#f4f4f5',
          100: '#e4e4e7',
          200: '#d4d4d8',
          300: '#a1a1aa',
          400: '#71717a',
          500: '#52525b',
          600: '#3f3f46',
          700: '#27272a',
          800: '#18181b',
          900: '#0f0f10', // Primary carbon
          950: '#070709',
        },
        ocean: {
          50: '#f0fdfa',
          100: '#ccfbf1',
          200: '#99f6e4',
          300: '#5eead4',
          400: '#2dd4bf',
          500: '#14b8a6',
          600: '#0d9488',
          700: '#0f766e',
          800: '#115e59',
          900: '#134e4a',
          950: '#042f2e',
        },
        bronze: {
          50: '#fdf8f3',
          100: '#faebe0',
          200: '#f5d4b8',
          300: '#ecb482',
          400: '#e0904d',
          500: '#d4782e', // Primary bronze
          600: '#c05e1f',
          700: '#9a471b',
          800: '#7c3b1c',
          900: '#65331c',
        },
        // Semantic colors
        background: 'var(--background)',
        foreground: 'var(--foreground)',
        card: 'var(--card)',
        'card-foreground': 'var(--card-foreground)',
        muted: 'var(--muted)',
        'muted-foreground': 'var(--muted-foreground)',
        accent: 'var(--accent)',
        'accent-foreground': 'var(--accent-foreground)',
        border: 'var(--border)',
        input: 'var(--input)',
        ring: 'var(--ring)',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        serif: ['Cormorant Garamond', 'Georgia', 'serif'],
        arabic: ['Tajawal', 'Cairo', 'system-ui', 'sans-serif'],
      },
      animation: {
        'fade-in': 'fadeIn 0.3s ease-out',
        'slide-up': 'slideUp 0.4s ease-out',
        'slide-down': 'slideDown 0.3s ease-out',
        'scale-in': 'scaleIn 0.2s ease-out',
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'spin-slow': 'spin 3s linear infinite',
        'shimmer': 'shimmer 2s linear infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        slideDown: {
          '0%': { opacity: '0', transform: 'translateY(-10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        scaleIn: {
          '0%': { opacity: '0', transform: 'scale(0.95)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
      backgroundImage: {
        'gradient-gold': 'linear-gradient(135deg, #f5e0b8 0%, #d8a945 50%, #c49536 100%)',
        'gradient-carbon': 'linear-gradient(135deg, #3f3f46 0%, #18181b 50%, #0f0f10 100%)',
        'gradient-ocean': 'linear-gradient(135deg, #5eead4 0%, #14b8a6 50%, #0d9488 100%)',
        'gradient-bronze': 'linear-gradient(135deg, #f5d4b8 0%, #d4782e 50%, #c05e1f 100%)',
        'shimmer': 'linear-gradient(90deg, transparent, rgba(255,255,255,0.1), transparent)',
      },
      boxShadow: {
        'luxury': '0 20px 50px -10px rgba(0, 0, 0, 0.3), 0 0 0 1px rgba(255, 255, 255, 0.05)',
        'luxury-gold': '0 20px 50px -10px rgba(216, 169, 69, 0.3), 0 0 0 1px rgba(216, 169, 69, 0.1)',
        'inner-glow': 'inset 0 0 30px rgba(216, 169, 69, 0.1)',
      },
    },
  },
  plugins: [],
}

export default config