import "@testing-library/jest-dom";

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});

// jsdom does not implement scrolling.
window.scrollTo = () => {};

// jsdom has no SVG geometry; Track measures its path to place the runner.
Object.assign(SVGElement.prototype, {
  getTotalLength: () => 1114,
  getPointAtLength: () => ({ x: 0, y: 0 }),
});
