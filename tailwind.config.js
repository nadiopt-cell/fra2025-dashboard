/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--c-bg)',
        card: 'var(--c-card)',
        line: 'var(--c-line)',
        ink: 'var(--c-ink)',
        muted: 'var(--c-muted)',
        forest: 'var(--c-forest)',
        sage: 'var(--c-sage)',
        terra: 'var(--c-terra)',
        blue: 'var(--c-blue)',
        sand: 'var(--c-sand)',
        soft: 'var(--c-soft)',
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Arial', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(31,41,36,0.04), 0 8px 24px -18px rgba(31,41,36,0.25)',
      },
      borderRadius: { xl2: '1.25rem' },
    },
  },
  plugins: [],
};
