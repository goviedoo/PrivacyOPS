import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    // Base separada de desarrollo (`rat`): los tests de integración la truncan.
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "mysql://rat:rat@127.0.0.1:3306/rat_test",
      SESSION_SECRET: "test-only-session-secret-at-least-32-chars",
    },
    globalSetup: ["./tests/global-setup.ts"],
    // Tests de integración comparten tablas (el de servicio borra RAT): en serie.
    fileParallelism: false,
  },
});
