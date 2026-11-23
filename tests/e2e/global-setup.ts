import { prepararBaseE2E } from "./prepare-db";

export default async function globalSetup() {
  await prepararBaseE2E();
}
