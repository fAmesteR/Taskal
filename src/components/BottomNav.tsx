import { useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { CalendarDays, Trophy, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { gsap, useGSAP, EASE, reducedMotion } from "@/lib/motion";
import { SCORING_ON } from "@/lib/scoring";

const ALL_TABS = [
  { path: "/", icon: CalendarDays, label: "Today" },
  { path: "/leaderboard", icon: Trophy, label: "League" },
  { path: "/profile", icon: UserRound, label: "Profile" },
];

export function BottomNav() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const tabs = ALL_TABS.filter((t) => SCORING_ON || t.path !== "/leaderboard");
  const match = tabs.findIndex((t) => (t.path === "/" ? pathname === "/" : pathname.startsWith(t.path)));
  const active = match === -1 ? tabs.length - 1 : match; // settings and about sit under Profile
  const three = tabs.length === 3;
  const pill = useRef<HTMLSpanElement>(null);

  // The highlight slides between tabs; each tab is exactly one column wide.
  useGSAP(
    () => {
      gsap.to(pill.current, { xPercent: active * 100, duration: reducedMotion() ? 0 : 0.35, ease: EASE });
    },
    { dependencies: [active] },
  );

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-card pb-[env(safe-area-inset-bottom)]"
    >
      <div className={cn("relative mx-auto grid h-[76px] max-w-xl px-4 pt-2", three ? "grid-cols-3" : "grid-cols-2")}>
        <span aria-hidden className={cn("pointer-events-none absolute left-4 top-2 h-14", three ? "w-[calc((100%-2rem)/3)]" : "w-[calc((100%-2rem)/2)]")}>
          <span ref={pill} className="block h-full w-full">
            <span className="mx-auto block h-full max-w-[112px] rounded-2xl bg-secondary" />
          </span>
        </span>
        {tabs.map(({ path, icon: Icon, label }, i) => {
          const on = i === active;
          return (
            <button
              key={path}
              onClick={() => navigate(path)}
              aria-current={on ? "page" : undefined}
              className={cn(
                "relative mx-auto flex h-14 w-full max-w-[112px] flex-col items-center justify-center gap-[3px] rounded-2xl text-[13px] font-bold transition-colors",
                on ? "text-secondary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="h-[22px] w-[22px]" strokeWidth={2} aria-hidden />
              {label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
