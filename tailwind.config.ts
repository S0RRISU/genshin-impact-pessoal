import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--nx-font-body)', 'var(--font-inter)', 'system-ui', 'sans-serif'],
        display: ['var(--nx-font-display)', 'var(--font-cinzel)', 'serif'],
        mono: ['var(--font-mono)', 'monospace']
      }
    }
  },
  plugins: []
};

export default config;
