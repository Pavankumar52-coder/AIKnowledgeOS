/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          dark: "#0b0f19",
          card: "#131b2e",
          border: "#1e293b",
          primary: "#10b981", // Emerald accent
          secondary: "#6366f1", // Indigo accent
        }
      }
    },
  },
  plugins: [],
}
