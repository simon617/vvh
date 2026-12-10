import packageJson from "../../package.json";
import { describe, expect, it } from "vitest";

describe("runtime dependencies", () => {
  it("includes tsx for the container entrypoint scripts", () => {
    expect(packageJson.dependencies).toHaveProperty("tsx");
  });
});
