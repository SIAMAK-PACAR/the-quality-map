import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    container: { center: true, padding: { DEFAULT: "1.25rem", md: "2rem" }, screens: { "2xl": "1320px" } },
    extend: {
      colors: {
        ink: { DEFAULT: "#0E1A2B", 2: "#1F2D42", soft: "#44516A", muted: "#5F6878" },
        paper: { DEFAULT: "#F7F5F0", 2: "#EFECE4" },
        surface: "#FFFFFF",
        line: { DEFAULT: "#E2DED3", strong: "#CBC6B8" },
        accent: { DEFAULT: "#A4552C", hover: "#8C4622", soft: "#F4E6DC" },
        tier: {
          elite: "#8A6A12",
          "elite-soft": "#F4ECD2",
          premium: "#0B6E4F",
          "premium-soft": "#DCF0E7",
          approved: "#1E4FB8",
          "approved-soft": "#E1E9FA",
          neutral: "#4A5568",
          "neutral-soft": "#E7EAEF",
          none: "#666B74",
          "none-soft": "#EEEEEC",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        serif: ["var(--font-serif)", "ui-serif", "Georgia", "serif"],
      },
      borderRadius: { lg: "12px", md: "8px", sm: "6px" },
      boxShadow: {
        card: "0 1px 0 rgba(14,26,43,0.04), 0 1px 3px rgba(14,26,43,0.06)",
        float: "0 8px 30px rgba(14,26,43,0.12)",
      },
      transitionTimingFunction: {
        out: "cubic-bezier(0.23, 1, 0.32, 1)",
        "in-out": "cubic-bezier(0.77, 0, 0.175, 1)",
        drawer: "cubic-bezier(0.32, 0.72, 0, 1)",
      },
      keyframes: {
        "fade-up": { from: { opacity: "0", transform: "translateY(6px)" }, to: { opacity: "1", transform: "none" } },
        shimmer: { "0%": { opacity: "0.55" }, "50%": { opacity: "1" }, "100%": { opacity: "0.55" } },
      },
      animation: {
        "fade-up": "fade-up 280ms cubic-bezier(0.23, 1, 0.32, 1) both",
        shimmer: "shimmer 1.6s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
