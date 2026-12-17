import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { signOut } from "firebase/auth";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { auth } from "@/lib/firebase";
import { deleteAccountV2, deleteSignIn, usesGoogleOnly } from "@/api/account";
import { SCORING_ON } from "@/lib/scoring";
import { clearOwnData } from "@/lib/storage";
import { SETTINGS_KEY, type AppSettings, loadSettings } from "@/lib/settings";
import { applyTheme } from "@/lib/theme";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { pill } from "@/components/TaskForm";
import { useRise } from "@/lib/motion";
import { cn } from "@/lib/utils";

function clearAllLocal() {
  clearOwnData();
  localStorage.removeItem("taskal_onboarding_seen");
  localStorage.removeItem(SETTINGS_KEY);
}

const THEMES: { value: AppSettings["theme"]; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];
const BLOCKS = [20, 25, 30, 45, 60];
/** Keep a stored value that isn't one of the presets selectable. */
const withValue = (opts: number[], v: number) => (opts.includes(v) ? opts : [...opts, v].sort((a, b) => a - b));

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section data-rise className="flex flex-col gap-2">
      <h2 className="px-1 text-sm font-bold text-muted-foreground">{title}</h2>
      <div className="flex flex-col divide-y divide-border overflow-hidden rounded-[20px] border border-border bg-card">{children}</div>
    </section>
  );
}

function Toggle({ id, label, desc, checked, onChange }: { id: string; label: string; desc?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex min-h-[60px] items-center justify-between gap-4 px-4 py-3">
      <div className="flex flex-col gap-0.5">
        <label htmlFor={id} className="text-[15px] font-semibold">{label}</label>
        {desc && <span className="text-[13px] text-muted-foreground">{desc}</span>}
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

function Choice<T extends string | number>({ label, desc, options, value, onChange, fmt }: {
  label: string; desc?: string; options: readonly T[]; value: T; onChange: (v: T) => void; fmt: (v: T) => string;
}) {
  return (
    <fieldset className="flex flex-col gap-2.5 px-4 py-3.5">
      <legend className="sr-only">{label}</legend>
      <div aria-hidden className="flex flex-col gap-0.5">
        <span className="text-[15px] font-semibold">{label}</span>
        {desc && <span className="text-[13px] text-muted-foreground">{desc}</span>}
      </div>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={String(o)}
            type="button"
            aria-pressed={value === o}
            onClick={() => onChange(o)}
            className={cn("h-11 min-w-[56px] rounded-xl border-[1.5px] px-3.5 text-sm font-bold tabular-nums transition-colors", pill(value === o))}
          >
            {fmt(o)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

const Settings = () => {
  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const [deleting, setDeleting] = useState(false);
  const [password, setPassword] = useState("");
  const navigate = useNavigate();
  const root = useRef<HTMLDivElement>(null);
  useRise(root);

  useEffect(() => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }, [settings]);

  const update = <K extends keyof AppSettings>(key: K, val: AppSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: val }));
    if (key === "theme") applyTheme(val as AppSettings["theme"]);
  };

  const resetAll = () => {
    clearAllLocal();
    window.location.reload();
  };

  const handleSignOut = async () => {
    await signOut(auth).catch(() => {});
    navigate("/login", { replace: true });
  };

  const needsPassword = !SCORING_ON && !usesGoogleOnly();

  const deleteAccount = async () => {
    if (deleting || (needsPassword && !password)) return;
    setDeleting(true);
    try {
      if (SCORING_ON) await deleteAccountV2();
      else await deleteSignIn(password);
      clearAllLocal();
      await signOut(auth).catch(() => {});
      toast.success("Account deleted.");
      navigate("/login", { replace: true });
    } catch (err) {
      const code = (err as { code?: string })?.code;
      toast.error("Couldn't delete your account", {
        description:
          code === "auth/invalid-credential" || code === "auth/wrong-password"
            ? "That password isn't right."
            : code === "auth/too-many-requests"
              ? "Too many attempts. Wait a few minutes, then try again."
              : code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request"
                ? "The Google window closed before you confirmed."
                : code === "auth/popup-blocked"
                  ? "Allow pop-ups for this site, then try again."
                  : code === "auth/user-mismatch"
                    ? "Choose the Google account you're signed in with."
                    : "Check your connection and try again.",
      });
      setDeleting(false);
    }
  };

  const rowBtn = "flex h-14 w-full items-center justify-between px-4 text-left text-[15px] font-semibold hover:bg-muted/60";

  return (
    <div ref={root} className="min-h-screen pb-28">
      <main className="mx-auto flex max-w-xl flex-col gap-6 px-5 pb-8 pt-6">
        <header data-rise className="flex items-center gap-2">
          <button
            onClick={() => navigate("/profile")}
            aria-label="Back to profile"
            className="-ml-2 grid h-11 w-11 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </button>
          <h1 className="font-num text-[44px] leading-none">Settings</h1>
        </header>

        <Group title="Appearance">
          <Choice label="Theme" options={THEMES.map((t) => t.value)} value={settings.theme} onChange={(v) => update("theme", v)} fmt={(v) => THEMES.find((t) => t.value === v)!.label} />
        </Group>

        <Group title="Focus">
          <Toggle
            id="s-pomo"
            label="Run in blocks"
            desc={`Focus in ${settings.defaultDuration}-minute blocks with 5-minute breaks.${SCORING_ON ? " Each block is scored on its own." : ""}`}
            checked={settings.pomodoroEnabled}
            onChange={(v) => update("pomodoroEnabled", v)}
          />
          {settings.pomodoroEnabled && (
            <>
              <Choice label="Block length" desc={SCORING_ON ? "Blocks under 20 minutes aren't scored." : undefined} options={withValue(BLOCKS, settings.defaultDuration)} value={settings.defaultDuration} onChange={(v) => update("defaultDuration", v)} fmt={(v) => `${v} min`} />
              <Toggle id="s-auto" label="Start breaks automatically" desc="Breaks and the next block start on their own." checked={settings.pomodoroAutoBreak} onChange={(v) => update("pomodoroAutoBreak", v)} />
            </>
          )}
        </Group>

        <Group title="Sound">
          <Toggle id="s-sound" label="Sounds" desc="A chime when a run or block ends." checked={settings.sounds} onChange={(v) => update("sounds", v)} />
          {settings.sounds && (
            <div className="flex flex-col gap-3 px-4 py-3.5">
              <div className="flex justify-between">
                <span id="s-vol" className="text-[15px] font-semibold">Volume</span>
                <span className="text-sm tabular-nums text-muted-foreground">{settings.soundVolume}%</span>
              </div>
              <Slider aria-labelledby="s-vol" min={0} max={100} step={5} value={[settings.soundVolume]} onValueChange={([v]) => update("soundVolume", v)} />
            </div>
          )}
        </Group>

        <Group title="Display">
          <Toggle id="s-streak" label="Show streak" desc="The streak chip on Today." checked={settings.showStreaks} onChange={(v) => update("showStreaks", v)} />
          <Toggle id="s-conf" label="Confetti" desc={SCORING_ON ? "Celebrate scored runs." : "Celebrate finished runs."} checked={settings.showConfetti} onChange={(v) => update("showConfetti", v)} />
        </Group>

        <Group title="Account">
          <button onClick={() => navigate("/license")} className={rowBtn}>
            About Taskal
            <ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden />
          </button>
          <button onClick={() => navigate("/privacy")} className={rowBtn}>
            Privacy
            <ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden />
          </button>
          <button onClick={handleSignOut} className={rowBtn}>
            Sign out
            <ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden />
          </button>
        </Group>

        <section data-rise className="flex flex-col gap-2">
          <h2 className="px-1 text-sm font-bold text-destructive">Data</h2>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <button className="h-14 rounded-2xl border border-border bg-card text-[15px] font-bold">Reset this device</button>
            </AlertDialogTrigger>
            <AlertDialogContent className="rounded-[24px]">
              <AlertDialogHeader>
                <AlertDialogTitle>Reset data on this device?</AlertDialogTitle>
                <AlertDialogDescription>
                  Clears your plan, stats, profile, avatar and settings in this browser. Your account {SCORING_ON ? "and league standing stay" : "stays"}. This can't be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep my data</AlertDialogCancel>
                <AlertDialogAction onClick={resetAll}>Reset this device</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <AlertDialog onOpenChange={() => setPassword("")}>
            <AlertDialogTrigger asChild>
              <button
                disabled={deleting}
                className="flex h-14 items-center justify-center gap-2 rounded-2xl border-[1.5px] border-destructive text-[15px] font-bold text-destructive disabled:opacity-45"
              >
                {deleting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                Delete account
              </button>
            </AlertDialogTrigger>
            <AlertDialogContent className="rounded-[24px]">
              <AlertDialogHeader>
                <AlertDialogTitle>Delete your account?</AlertDialogTitle>
                <AlertDialogDescription>
                  {SCORING_ON
                    ? "Permanently erases your account and everything on the server: profile, runs, sessions and every league entry. Then signs you out. This can't be undone."
                    : `Permanently deletes your sign-in account, and your plan, stats and profile in this browser. This can't be undone.${needsPassword ? "" : " Google will ask you to confirm."}`}
                </AlertDialogDescription>
              </AlertDialogHeader>
              {needsPassword && (
                <form onSubmit={(e) => { e.preventDefault(); deleteAccount(); }} className="flex flex-col gap-1.5">
                  <label htmlFor="delete-password" className="text-sm font-semibold">Your password</label>
                  <input
                    id="delete-password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-[52px] w-full rounded-[14px] border-[1.5px] border-input bg-card px-3.5 text-base outline-none focus:border-primary"
                  />
                </form>
              )}
              <AlertDialogFooter>
                <AlertDialogCancel disabled={deleting}>Keep my account</AlertDialogCancel>
                <AlertDialogAction
                  onClick={(e) => { e.preventDefault(); deleteAccount(); }}
                  disabled={deleting || (needsPassword && !password)}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  {deleting ? "Deleting" : "Delete account"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </section>
      </main>
    </div>
  );
};

export default Settings;
