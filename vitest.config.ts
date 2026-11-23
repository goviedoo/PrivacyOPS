import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    // Base separada de desarrollo (`rat`): los tests de integración la truncan.
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "mysql://rat:rat@127.0.0.1:3306/rat_test",
      SESSION_SECRET: "test-only-session-secret-at-least-32-chars",
    },
    globalSetup: ["./tests/global-setup.ts"],
    // Los specs de Playwright (tests/e2e) se ejecutan con `playwright test`, no con vitest.
    exclude: [...configDefaults.exclude, "tests/e2e/**"],
    // Tests de integración comparten tablas (el de servicio borra RAT): en serie.
    fileParallelism: false,
  },
});
