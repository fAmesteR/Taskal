import { useRef } from "react";
import { cn } from "@/lib/utils";
import { gsap, useGSAP, MOTION_OK, reducedMotion } from "@/lib/motion";

// Stadium-shaped track, start line at the top centre, runner moves clockwise.
// Path length is the same in both orientations (2 × 180 straight + 2π × 120 ≈ 1114).
const PATHS = {
  vertical: {
    box: "0 0 268 448",
    outer: "M134 14 A120 120 0 0 1 254 134 L254 314 A120 120 0 0 1 14 314 L14 134 A120 120 0 0 1 134 14",
    inner: "M134 30 A104 104 0 0 1 238 134 L238 314 A104 104 0 0 1 30 314 L30 134 A104 104 0 0 1 134 30",
    start: { x: 134, y1: 2, y2: 26 },
  },
  horizontal: {
    box: "0 0 448 268",
    outer: "M224 14 L314 14 A120 120 0 0 1 314 254 L134 254 A120 120 0 0 1 134 14 Z",
    inner: "M224 30 L314 30 A104 104 0 0 1 314 238 L134 238 A104 104 0 0 1 134 30 Z",
    start: { x: 224, y1: 0, y2: 28 },
  },
};

const THEMES = {
  night: { lane: "#1B2347", inner: "#232C55", fill: "none", progress: "#5B74FF", start: "#F3F5FF", ring: "#0B1026" },
  day: { lane: "#E3E7EF", inner: "#D7DBE3", fill: "#FFFFFF", progress: "#2D4BFF", start: "#0E1430", ring: "#FFFFFF" },
};

interface TrackProps {
  /** Progress in laps. With `loop`, the fraction is shown and whole laps wrap. */
  value?: number;
  loop?: boolean;
  orientation?: keyof typeof PATHS;
  theme?: keyof typeof THEMES;
  lane?: number;
  runner?: boolean;
  runnerColor?: string;
  /** Seconds per lap: animate on its own (decorative tracks, e.g. sign-in). */
  autoplay?: number;
  /** Called on every rendered frame with the current progress, for imperative text updates. */
  onFrame?: (value: number) => void;
  className?: string;
  children?: React.ReactNode;
}

export function Track({
  value = 0,
  loop = false,
  orientation = "vertical",
  theme = "night",
  lane = 12,
  runner = true,
  runnerColor = "#FF6A2B",
  autoplay,
  onFrame,
  className,
  children,
}: TrackProps) {
  const root = useRef<HTMLDivElement>(null);
  const path = useRef<SVGPathElement>(null);
  const arc = useRef<SVGPathElement>(null);
  const dot = useRef<SVGGElement>(null);
  const state = useRef({ v: value });
  const p = PATHS[orientation];
  const t = THEMES[theme];

  const render = (v: number) => {
    const el = path.current;
    if (!el) return;
    const len = el.getTotalLength();
    const frac = loop ? v - Math.floor(v) : Math.min(1, Math.max(0, v));
    arc.current?.setAttribute("stroke-dasharray", `${frac * len} ${len}`);
    const pt = el.getPointAtLength(frac >= 1 ? 0 : frac * len);
    dot.current?.setAttribute("transform", `translate(${pt.x} ${pt.y})`);
    onFrame?.(v);
  };

  // Runner halo pulse + optional self-running lap.
  useGSAP(
    () => {
      render(state.current.v);
      gsap.matchMedia().add(MOTION_OK, () => {
        gsap.fromTo(
          ".track-halo",
          { scale: 0.7, opacity: 0.6 },
          { scale: 2.3, opacity: 0, duration: 1.6, ease: "power1.out", repeat: -1, transformOrigin: "50% 50%" },
        );
        if (autoplay) {
          gsap.to(state.current, {
            v: "+=1",
            duration: autoplay,
            ease: "none",
            repeat: -1,
            onUpdate: () => render(state.current.v),
          });
        }
      });
    },
    { scope: root },
  );

  // Glide between the timer's ticks instead of jumping.
  useGSAP(
    () => {
      if (autoplay) return;
      gsap.to(state.current, {
        v: value,
        duration: reducedMotion() ? 0 : 0.6,
        ease: "none",
        overwrite: true,
        onUpdate: () => render(state.current.v),
      });
    },
    { dependencies: [value, loop], scope: root },
  );

  return (
    <div ref={root} className={cn("relative", className)}>
      <svg viewBox={p.box} aria-hidden="true" className="absolute inset-0 h-full w-full overflow-visible">
        <path ref={path} d={p.outer} fill={t.fill} stroke={t.lane} strokeWidth={lane} />
        <path d={p.inner} fill="none" stroke={t.inner} strokeWidth="1.5" strokeDasharray="4 7" />
        <path
          ref={arc}
          d={p.outer}
          fill="none"
          stroke={t.progress}
          strokeWidth={lane}
          strokeLinecap="round"
          strokeDasharray="0 1114"
          style={theme === "night" ? { filter: "drop-shadow(0 0 6px rgba(91, 116, 255, .7))" } : undefined}
        />
        <line x1={p.start.x} y1={p.start.y1} x2={p.start.x} y2={p.start.y2} stroke={t.start} strokeWidth="2.5" />
        {runner && (
          <g ref={dot}>
            <circle className="track-halo" r={lane * 0.85} fill={runnerColor} />
            <circle r={lane * 0.7} fill={runnerColor} stroke={t.ring} strokeWidth="3" />
          </g>
        )}
      </svg>
      {children && <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>}
    </div>
  );
}
