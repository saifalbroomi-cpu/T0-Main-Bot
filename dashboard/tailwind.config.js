/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        discord: {
          primary: '#5865F2',
          dark: '#23272A',
          darker: '#2C2F33',
          darkest: '#1E2124',
          light: '#99AAB5',
          green: '#57F287',
          red: '#ED4245',
          yellow: '#FEE75C',
        },
      },
    },
  },
  plugins: [],
};
