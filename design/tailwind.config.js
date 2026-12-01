/**
 * Semantic Tailwind mapping for teams that later adopt Tailwind CSS.
 * The live prototype uses the matching CSS custom properties in src/styles.css.
 */
export default {
  theme: {
    extend: {
      colors: {
        canvas: "var(--color-bg)",
        surface: "var(--color-bg-raised)",
        panel: "var(--color-panel)",
        "panel-soft": "var(--color-panel-soft)",
        line: "var(--color-border)",
        ink: "var(--color-text)",
        muted: "var(--color-text-muted)",
        accent: "var(--color-accent)",
        "accent-soft": "var(--color-accent-soft)",
      },
      borderRadius: {
        card: "var(--radius-card)",
        control: "var(--radius-control)",
      },
      maxWidth: {
        content: "var(--content-width)",
      },
    },
  },
};
