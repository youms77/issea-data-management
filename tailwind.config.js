/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        // UI + corps : Geist si présent, sinon Inter (repli officiel).
        sans: ['"Geist"', '"Inter"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        // Chiffres, stats, noms de variables.
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
        // "display" ne pointe PLUS vers un serif : on reste en sans (compat pages).
        display: ['"Geist"', '"Inter"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },

      // Couleurs sémantiques branchées sur les variables CSS (index.css).
      // On peut donc écrire bg-surface, text-fg, border-default, bg-accent…
      colors: {
        canvas: 'var(--bg)',
        surface: 'var(--surface)',
        'surface-2': 'var(--surface-2)',
        border: 'var(--border)',
        'border-strong': 'var(--border-strong)',
        fg: 'var(--fg)',
        muted: 'var(--fg-muted)',
        subtle: 'var(--fg-subtle)',
        accent: {
          DEFAULT: 'var(--accent)',
          hover: 'var(--accent-hover)',
          fg: 'var(--accent-fg)',
          weak: 'var(--accent-weak)',
        },
        success: 'var(--success)',
        warning: 'var(--warning)',
        danger: 'var(--danger)',
        info: 'var(--info)',
      },

      // Rayons : 8 (contrôles) / 12 (cartes) / 16 (modales).
      borderRadius: {
        token: 'var(--radius-sm)',
        'token-md': 'var(--radius-md)',
        'token-lg': 'var(--radius-lg)',
      },

      // Ombres douces, intensité moyenne.
      boxShadow: {
        'token-sm': 'var(--shadow-sm)',
        'token-md': 'var(--shadow-md)',
        'token-lg': 'var(--shadow-lg)',
      },

      // Durées de référence (mouvements sobres 120–200 ms).
      transitionDuration: {
        token: '160ms',
      },

      // Anneau de focus = accent.
      ringColor: {
        accent: 'var(--accent)',
      },

      // Apparition douce réutilisable (sobre).
      keyframes: {
        fadeUp: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-up': 'fadeUp 160ms ease-out forwards',
      },
    },
  },
  plugins: [],
}
