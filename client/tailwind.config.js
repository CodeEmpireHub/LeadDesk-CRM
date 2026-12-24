/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: 'rgb(var(--ld-ink) / <alpha-value>)',
        muted: 'rgb(var(--ld-muted) / <alpha-value>)',
        primary: { DEFAULT: '#2563EB', hover: '#1D4ED8' },
        sidebar: 'rgb(var(--ld-sidebar) / <alpha-value>)',
        appbg: 'rgb(var(--ld-bg) / <alpha-value>)',
        surface: 'rgb(var(--ld-surface) / <alpha-value>)',
        line: 'rgb(var(--ld-line) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-system', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      borderRadius: {
        card: '12px',
      },
    },
  },
  plugins: [],
};
