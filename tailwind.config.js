/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // Colours that change with the theme are CSS variables (see src/index.css); the rest are fixed.
      colors: {
        chalk: { DEFAULT: 'rgb(var(--chalk) / <alpha-value>)', deep: 'rgb(var(--chalk-deep) / <alpha-value>)' },
        surface: 'rgb(var(--surface) / <alpha-value>)',
        night: 'rgb(var(--night) / <alpha-value>)',
        ink: {
          DEFAULT: 'rgb(var(--ink) / <alpha-value>)',
          soft: 'rgb(var(--ink-soft) / <alpha-value>)',
          mute: 'rgb(var(--ink-mute) / <alpha-value>)',
        },
        heart: {
          DEFAULT: '#F2385A',
          deep: '#D6204A',
          dark: 'rgb(var(--heart-dark) / <alpha-value>)',
          soft: 'rgb(var(--heart-soft) / <alpha-value>)',
        },
        sea: '#1FA2C9',
        marigold: '#F5A524',
        violet: '#7B5CE6',
      },
      fontFamily: {
        display: ['"Bricolage Grotesque Variable"', 'system-ui', 'sans-serif'],
        sans: ['"Plus Jakarta Sans Variable"', 'system-ui', 'sans-serif'],
      },
      borderRadius: { blob: '2rem 2rem 2rem 0.75rem' },
    },
  },
  plugins: [],
}
