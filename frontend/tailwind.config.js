/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        cyber: {
          bg: "#030712",
          card: "#0b1220",
          cyan: "#22d3ee",
          blue: "#38bdf8",
          neon: "#00f0ff",
          indigo: "#818cf8",
        },
      },
    },
  },
  plugins: [],
}
