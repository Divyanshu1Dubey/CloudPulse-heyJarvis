/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        lightPrimary: '#F4F7FE',
        brandLinear: '#868CFF',
        aws: {
          orange: '#FF9900',
          ink: '#252F3E',
        },
        brand: {
          50: '#E9E3FF',
          100: '#C0B8FE',
          200: '#A195FD',
          300: '#8171FC',
          400: '#7551FF',
          500: '#422AFB',
          600: '#3311DB',
          700: '#2111A5',
          800: '#190793',
          900: '#11047A',
        },
        navy: {
          50: '#D0DCFB',
          100: '#AAC0FE',
          200: '#A3B9F8',
          300: '#728FEA',
          400: '#3652BA',
          500: '#1B3BBB',
          600: '#24388A',
          700: '#1B254B',
          800: '#111C44',
          900: '#0B1437',
        },
      },
      fontFamily: {
        sans: ['DM Sans', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
        poppins: ['Poppins', 'DM Sans', 'ui-sans-serif', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        horizon: '14px 17px 40px 4px rgba(112, 144, 176, 0.08)',
        'horizon-sm': '0px 10px 25px -5px rgba(112, 144, 176, 0.12)',
      },
      borderRadius: {
        horizon: '20px',
      },
    },
  },
  plugins: [],
};
