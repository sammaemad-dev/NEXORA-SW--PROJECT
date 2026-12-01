/** @type {import('tailwindcss').Config} */
// "navy" is kept as the token name used all over the pages, but it now holds the deep-green brand scale
// of the new design. Changing these values re-colours the whole app.
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        navy: { 50: '#eef8f4', 100: '#d5ede4', 200: '#abd9c9', 300: '#7bc0aa', 400: '#45a088', 500: '#238469', 600: '#176a55', 700: '#115545', 800: '#0d4439', 900: '#0a352d', 950: '#06231d' },
        teal: { 50: '#e8f8f2', 100: '#c8efe2', 200: '#92dfc6', 300: '#58c9a8', 400: '#2bb08c', 500: '#14966f', 600: '#0f7a5a', 700: '#0e6149', 800: '#0e4d3b', 900: '#0d3f32' },
      },
      fontFamily: { sans: ['Inter', 'Segoe UI', 'Tahoma', 'Arial', 'sans-serif'] },
      boxShadow: {
        card: '0 1px 2px rgba(10,53,45,.04), 0 8px 24px rgba(10,53,45,.06)',
        pop: '0 12px 32px rgba(10,53,45,.14)',
      },
      backgroundImage: {
        'side': 'linear-gradient(180deg,#0b3b31 0%,#08291f 100%)',
        'brand': 'linear-gradient(135deg,#0f6b55 0%,#0a4a3b 100%)',
      },
    },
  },
  plugins: [],
};
