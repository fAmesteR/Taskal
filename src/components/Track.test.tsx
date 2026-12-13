import { render } from "@testing-library/react";
import { Track } from "./Track";

// One .track-halo circle is drawn per runner.
const runners = (el: HTMLElement) => el.querySelectorAll(".track-halo").length;

describe("Track", () => {
  it("draws exactly one runner with default props", () => {
    expect(runners(render(<Track />).container)).toBe(1);
  });

  it("draws no runner when runner is false", () => {
    expect(runners(render(<Track runner={false} />).container)).toBe(0);
  });
});
