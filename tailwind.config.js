/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["assets/**", "entrypoints/**", "pages/**", "components/**"],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "PingFang SC",
          "Microsoft YaHei UI",
          "Noto Sans SC",
          "sans-serif",
        ],
        mono: [
          "SF Mono",
          "Cascadia Code",
          "Roboto Mono",
          "ui-monospace",
          "monospace",
        ],
      },
    },
  },
  plugins: [],
};
