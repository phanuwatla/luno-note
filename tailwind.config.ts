import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";
import tailwindcssAnimate from "tailwindcss-animate";

const containerQueriesPlugin = plugin(
  function ({ addUtilities, matchVariant, theme }) {
    addUtilities({
      ".\\@container": {
        "container-type": "inline-size",
      },
      ".\\@container-normal": {
        "container-type": "normal",
      },
    });

    matchVariant(
      "@",
      (value = "", { modifier }) => {
        const parsed = parseFloat(value);
        if (Number.isNaN(parsed)) return [];
        return `@container ${modifier ? `${modifier} ` : ""}(min-width: ${value})`;
      },
      {
        values: theme("containers"),
        sort(aVariant, zVariant) {
          const a = parseFloat(aVariant.value);
          const z = parseFloat(zVariant.value);
          if (Number.isNaN(a) || Number.isNaN(z)) return 0;
          if (a - z !== 0) return a - z;
          const aLabel = aVariant.modifier ? 1 : 0;
          const zLabel = zVariant.modifier ? 1 : 0;
          return aLabel - zLabel;
        },
      }
    );
  },
  {
    theme: {
      containers: {
        xs: "380px",
        sm: "640px",
        md: "768px",
        lg: "1024px",
        xl: "1280px",
        "2xl": "1536px",
      },
    },
  }
);

export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      fontFamily: {
        sans: ['"Twemoji Country Flags"', "var(--app-font-family)", "Inter", "system-ui", '"Apple Color Emoji"', '"Noto Color Emoji"', '"Segoe UI Emoji"', "sans-serif"],
        mono: ['"Twemoji Country Flags"', "JetBrains Mono", '"Apple Color Emoji"', '"Noto Color Emoji"', '"Segoe UI Emoji"', "monospace"],
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        "editor-foreground": "hsl(var(--editor-foreground, var(--foreground)) / <alpha-value>)",
        "editor-muted-foreground": "hsl(var(--editor-muted-foreground, var(--muted-foreground)) / <alpha-value>)",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "max(2px, calc(var(--radius) - 2px))",
        sm: "max(2px, calc(var(--radius) - 4px))",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
      },
    },
  },
  plugins: [tailwindcssAnimate, containerQueriesPlugin],
} satisfies Config;
