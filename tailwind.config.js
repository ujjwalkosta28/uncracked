/** @type {import('tailwindcss').Config} */
export default {
  content: ["./src/sidepanel/**/*.{html,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        lc: {
          bg: "#1a1a1a",
          card: "#262626",
          elevated: "#303030",
          border: "#383838",
          amber: "#ffa116",
          green: "#2cbb5d",
          yellow: "#ffc01e",
          red: "#ef4743",
          muted: "#9ca3af",
        },
      },
    },
  },
  plugins: [],
};
