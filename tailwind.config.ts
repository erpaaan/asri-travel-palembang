import type { Config } from 'tailwindcss';

export default {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        asri: '#D32F2F',
      },
    },
  },
  plugins: [],
} satisfies Config;
