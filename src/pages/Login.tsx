import { useCallback, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { createUserWithEmailAndPassword, GoogleAuthProvider, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup } from "firebase/auth";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { auth } from "@/lib/firebase";
import { Track } from "@/components/Track";
import { useRise } from "@/lib/motion";
import { SCORING_ON } from "@/lib/scoring";
import { cn } from "@/lib/utils";

const ERRORS: Record<string, string> = {
  "auth/invalid-credential": "That email and password don't match. Check both and try again.",
  "auth/wrong-password": "That email and password don't match. Check both and try again.",
  "auth/user-not-found": "There's no account with that email. Create one instead?",
  "auth/email-already-in-use": "There's already an account with that email. Sign in instead.",
  "auth/invalid-email": "That email address doesn't look right.",
  "auth/weak-password": "Use at least 6 characters for your password.",
  "auth/password-does-not-meet-requirements": "That password is too weak. Try a longer one with capitals, numbers and symbols.",
  "auth/missing-password": "Enter your password.",
  "auth/too-many-requests": "Too many attempts. Wait a few minutes, then try again.",
  "auth/network-request-failed": "Can't reach the server. Check your connection.",
  "auth/popup-blocked": "Allow pop-ups for this site, then try again.",
  "auth/account-exists-with-different-credential": "That email already signs in another way. Use your password.",
};

function friendly(err: unknown) {
  const code = (err as { code?: string })?.code ?? "";
  return ERRORS[code] ?? "Something went wrong. Try again.";
}

export default function Login() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/";
  const root = useRef<HTMLDivElement>(null);
  const clockEl = useRef<HTMLSpanElement>(null);
  useRise(root);

  // The demo runner covers one 20-minute lap every 8 seconds; mirror that on the clock.
  const onFrame = useCallback((v: number) => {
    if (!clockEl.current) return;
    const secs = Math.floor((v % 1) * 1200);
    clockEl.current.textContent = `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
  }, []);

  const signup = mode === "signup";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      if (signup) await createUserWithEmailAndPassword(auth, email.trim(), password);
      else await signInWithEmailAndPassword(auth, email.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(friendly(err));
    } finally {
      setLoading(false);
    }
  }

  async function google() {
    setError(null);
    setNotice(null);
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
      navigate(from, { replace: true });
    } catch (err) {
      const code = (err as { code?: string })?.code;
      // Closing the window, or tapping twice, is not an error worth showing.
      if (code !== "auth/popup-closed-by-user" && code !== "auth/cancelled-popup-request") setError(friendly(err));
    }
  }

  async function reset() {
    setError(null);
    setNotice(null);
    if (!email.trim()) return setError("Enter your email above, then tap Forgot password again.");
    // The same words either way, so a reset never says who has an account.
    const sent = `If ${email.trim()} has an account, a reset link is on its way.`;
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setNotice(sent);
    } catch (err) {
      if ((err as { code?: string })?.code === "auth/user-not-found") setNotice(sent);
      else setError(friendly(err));
    }
  }

  const switchMode = (m: "signin" | "signup") => {
    setMode(m);
    setError(null);
    setNotice(null);
  };

  const field = "h-[52px] w-full rounded-[14px] border-[1.5px] border-input bg-card px-3.5 text-base outline-none placeholder:text-[#7A8197] focus:border-primary";

  return (
    <div ref={root} className="flex min-h-screen flex-col lg:flex-row">
      <section className="night flex flex-col justify-center gap-6 bg-background px-6 pb-10 pt-[calc(40px+env(safe-area-inset-top))] text-foreground lg:flex-1 lg:px-16">
        <div data-rise className="mx-auto flex w-full max-w-md flex-col gap-6">
          <p className="font-num text-2xl tracking-wide text-primary">TASKAL</p>
          <Track orientation="horizontal" autoplay={8} onFrame={onFrame} className="aspect-[448/268] w-full max-w-[400px] self-center">
            <span className="text-xs text-muted-foreground">Lap in progress</span>
            <span ref={clockEl} className="font-num text-5xl leading-none">00:00</span>
          </Track>
          <div className="flex flex-col gap-2">
            <h1 className="font-num text-[44px] leading-[0.95] sm:text-[56px]">Every focused minute counts.</h1>
            <p className="max-w-[36ch] text-[15px] text-muted-foreground">
              {SCORING_ON
                ? "Run laps of focus, score points for real work, and climb a weekly league from Bronze to Diamond."
                : "Plan your day, run laps of focus against the clock, and keep your streak going."}
            </p>
          </div>
        </div>
      </section>

      <section className="flex flex-col justify-center px-6 py-10 lg:flex-1 lg:px-16">
        <form data-rise onSubmit={submit} noValidate className="mx-auto flex w-full max-w-md flex-col gap-[18px]">
          <div role="tablist" aria-label="Account" className="grid grid-cols-2 rounded-2xl bg-muted p-1">
            {(["signin", "signup"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                onClick={() => switchMode(m)}
                className={cn(
                  "h-11 rounded-xl text-[15px] font-bold transition-colors",
                  mode === m ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {m === "signin" ? "Sign in" : "Create account"}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="email" className="text-sm font-semibold">Email</label>
            <input
              id="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className={field}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between">
              <label htmlFor="password" className="text-sm font-semibold">Password</label>
              {!signup && (
                <button type="button" onClick={reset} className="text-sm font-semibold text-secondary-foreground hover:underline">
                  Forgot password?
                </button>
              )}
            </div>
            <div className="relative">
              <input
                id="password"
                type={show ? "text" : "password"}
                autoComplete={signup ? "new-password" : "current-password"}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-describedby={signup ? "pw-hint" : undefined}
                className={cn(field, "pr-12")}
              />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                aria-label={show ? "Hide password" : "Show password"}
                className="absolute right-1 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-xl text-muted-foreground hover:text-foreground"
              >
                {show ? <EyeOff className="h-5 w-5" aria-hidden /> : <Eye className="h-5 w-5" aria-hidden />}
              </button>
            </div>
            {signup && <span id="pw-hint" className="text-[13px] text-muted-foreground">At least 6 characters.</span>}
          </div>

          {error && (
            <p role="alert" className="rounded-[14px] bg-streak-soft px-3.5 py-3 text-sm font-semibold text-streak-ink">
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className="rounded-[14px] bg-success-soft px-3.5 py-3 text-sm font-semibold text-success">
              {notice}
            </p>
          )}

          <button
            type="submit"
            disabled={loading || !email || !password}
            className="shadow-cta flex h-[60px] items-center justify-center gap-2 rounded-[18px] bg-primary text-[17px] font-bold text-primary-foreground disabled:opacity-45"
          >
            {loading && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
            {loading ? (signup ? "Creating account" : "Signing in") : signup ? "Create account" : "Sign in"}
          </button>

          <button
            type="button"
            onClick={google}
            disabled={loading}
            className="flex h-[52px] items-center justify-center rounded-[18px] border-[1.5px] border-input bg-card text-[15px] font-bold disabled:opacity-45"
          >
            Continue with Google
          </button>

          <p className="text-center text-[13px] text-muted-foreground">
            {signup
              ? SCORING_ON ? "You'll get a public league name. Your email stays private." : "Your email is only used for signing in and password resets."
              : SCORING_ON ? "Your plan stays on this device. Scores live on the server." : "Your plan and stats stay on this device."}
          </p>
          <Link to="/privacy" className="-mt-2 self-center px-2 py-2 text-[13px] font-semibold text-secondary-foreground hover:underline">
            Privacy
          </Link>
        </form>
      </section>
    </div>
  );
}
