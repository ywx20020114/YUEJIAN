import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#FFF1F2",
          100: "#FFE4E6",
          500: "#FF2442", // 小红书标志性活力红，克制用于主交互点缀
          600: "#E11D48",
          700: "#BE123C",
        },
        surface: {
          canvas: "#F6F7F9",
          card: "#FFFFFF",
          subtle: "#F1F3F6",
        },
      },
      boxShadow: {
        card: "0 2px 10px rgba(15, 23, 42, 0.04)",
        "card-hover": "0 8px 24px rgba(15, 23, 42, 0.08)",
        nav: "0 -2px 16px rgba(15, 23, 42, 0.05)",
      },
      fontFamily: {
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          "PingFang SC",
          "Hiragino Sans GB",
          "Microsoft YaHei",
          "Inter",
          "system-ui",
          "sans-serif",
        ],
      },
    },
  },
  plugins: [],
};

export default config;
