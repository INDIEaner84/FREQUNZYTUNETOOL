import { defineConfig } from "vitest/config";

// Bewusst ohne Vite-Plugins: Die DSP-/Analyse-Tests laufen in reinem Node
// und benötigen weder Tailwind noch React-Transformation.
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/__tests__/**/*.test.ts"],
    testTimeout: 60000,
  },
});
