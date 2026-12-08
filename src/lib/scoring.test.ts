afterEach(() => vi.unstubAllEnvs());

async function scoringOn(value: string) {
  vi.stubEnv("VITE_SCORING", value);
  vi.resetModules();
  return (await import("./scoring")).SCORING_ON;
}

describe("SCORING_ON", () => {
  it("is on only when VITE_SCORING is on, so a build with nothing set ships without leagues", async () => {
    expect(await scoringOn("on")).toBe(true);
    expect(await scoringOn("")).toBe(false);
    expect(await scoringOn("off")).toBe(false);
  });
});
