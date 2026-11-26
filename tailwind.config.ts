import type { Config } from "tailwindcss";

/*
 * Identidade Grupo Silva: fundo preto, cards grafite, verde-limão de destaque, texto branco.
 * As escalas "slate" e "white" foram remapeadas para o tema escuro: as telas usam
 * bg-white (card), bg-slate-100 (fundo), text-slate-900 (texto) e herdam a identidade daqui.
 */
export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        white: "#151515", // superfície dos cards e campos
        slate: {
          50: "#1c1c1c",
          100: "#0b0b0b",
          200: "#2a2a2a",
          300: "#3a3a3a",
          400: "#6f6f6f",
          500: "#a3a3a3",
          600: "#bdbdbd",
          700: "#d4d4d4",
          800: "#e8e8e8",
          900: "#fafafa",
        },
        marca: {
          50: "#1d210c",
          100: "#2a3011",
          200: "#d9e26a",
          500: "#c8d43a",
          600: "#c8d43a", // verde-limão Grupo Silva
          700: "#d8e25a",
          800: "#e3eb83",
          900: "#000000",
        },
        emerald: { 50: "#0f2418", 100: "#14321f", 200: "#1d4a2d", 700: "#4ade80", 800: "#86efac" },
        amber: { 50: "#2a1f08", 100: "#3a2a0a", 200: "#5a4210", 300: "#7a5a14", 700: "#fbbf24", 800: "#fcd34d", 900: "#fde68a" },
        red: { 50: "#2a0f0f", 100: "#3a1414", 200: "#5a1c1c", 300: "#7a2626", 700: "#f87171", 800: "#fca5a5" },
        tinta: "#000000", // texto sobre o verde-limão
      },
      fontFamily: {
        sans: ["var(--font-sans)", "Segoe UI", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "Impact", "Arial Narrow", "sans-serif"],
      },
    },
  },
  plugins: [],
} satisfies Config;
