import { describe, expect, it } from "vitest";
import { escaparLike } from "./query";

describe("escaparLike", () => {
  it("escapa % _ y \\ con barra invertida, el escape por defecto de LIKE en MySQL", () => {
    expect(escaparLike("100%")).toBe("100\\%");
    expect(escaparLike("a_b")).toBe("a\\_b");
    expect(escaparLike("c:\\tmp")).toBe("c:\\\\tmp");
    expect(escaparLike("%_\\")).toBe("\\%\\_\\\\");
  });

  it("deja intacto el texto sin comodines", () => {
    expect(escaparLike("juan.perez@correo.cl")).toBe("juan.perez@correo.cl");
    expect(escaparLike("")).toBe("");
  });
});
