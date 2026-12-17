import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { signOut } from "firebase/auth";
import { Camera, Check, ChevronRight, Info, LogOut, Pencil, Settings as SettingsIcon, Share2 } from "lucide-react";
import { toast } from "sonner";
import { useTaskStore } from "@/hooks/useTaskStore";
import { AvatarConfig, AVATAR_EMOJIS, AVATAR_GRADIENTS, fileToAvatarDataUrl, loadAvatar, saveAvatar } from "@/lib/avatar";
import { AvatarBadge } from "@/components/AvatarBadge";
import { localDateStr } from "@/components/DatePickerStrip";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { auth } from "@/lib/firebase";
import { formatHM, useServerUser } from "@/lib/league";
import { SCORING_ON } from "@/lib/scoring";
import { ownedKey } from "@/lib/storage";
import { gsap, useGSAP, EASE, MOTION_OK, useRise } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { runMinutes, type Task } from "@/types/task";

const PROFILE_KEY = "focusplanner_profile";
const LEVEL_STEP = 100;

function loadProfile(): { displayName: string } {
  try {
    const raw = localStorage.getItem(ownedKey(PROFILE_KEY));
    const name = raw ? JSON.parse(raw)?.displayName : null;
    return { displayName: typeof name === "string" && name ? name : "FocusUser" };
  } catch {
    return { displayName: "FocusUser" };
  }
}

function maskEmail(email: string | null | undefined) {
  if (!email) return "";
  const [local, domain] = email.split("@");
  return local && domain ? `${local.slice(0, 3)}***@${domain}` : email;
}

/** Focused minutes per local day, Monday to Sunday of this week. */
function thisWeek(tasks: Task[]) {
  const now = new Date();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7), 12);
  return ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((label, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const ds = localDateStr(d);
    const minutes = tasks
      .filter((t) => t.date === ds && t.status === "done")
      .reduce((n, t) => n + runMinutes(t.elapsedSeconds), 0);
    return { label, minutes, today: ds === localDateStr(now) };
  });
}

function hourDone(t: Task) {
  return new Date(t.updatedAt ?? t.createdAt).getHours();
}

function AvatarEditor({ avatar, onChange }: { avatar: AvatarConfig; onChange: (a: AvatarConfig) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const upload = async (file: File | undefined) => {
    if (!file) return;
    try {
      onChange({ ...avatar, image: await fileToAvatarDataUrl(file) });
      toast.success("Photo updated.");
    } catch {
      toast.error("Couldn't use that image", { description: "Pick a JPG or PNG under 8 MB." });
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-4">
        <AvatarBadge config={avatar} className="h-20 w-20" emojiClassName="text-4xl" />
        <div className="flex flex-col items-start gap-1">
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
          <button
            onClick={() => fileRef.current?.click()}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-secondary px-3.5 text-sm font-bold text-secondary-foreground"
          >
            <Camera className="h-4 w-4" aria-hidden /> Upload photo
          </button>
          {avatar.image && (
            <button onClick={() => onChange({ ...avatar, image: null })} className="h-9 px-1 text-sm text-muted-foreground underline-offset-2 hover:underline">
              Remove photo
            </button>
          )}
        </div>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Emoji</legend>
        <div className="grid grid-cols-8 gap-1.5">
          {AVATAR_EMOJIS.map((e) => (
            <button
              key={e}
              aria-pressed={avatar.emoji === e && !avatar.image}
              onClick={() => onChange({ ...avatar, emoji: e, image: null })}
              className={cn("h-10 rounded-lg text-lg hover:bg-muted", avatar.emoji === e && !avatar.image && "bg-secondary ring-[1.5px] ring-primary")}
            >
              {e}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Background</legend>
        <div className="flex flex-wrap gap-2">
          {AVATAR_GRADIENTS.map((g, i) => (
            <button
              key={g}
              aria-label={`Background ${i + 1}`}
              aria-pressed={avatar.gradient === i && !avatar.image}
              onClick={() => onChange({ ...avatar, gradient: i, image: null })}
              className={cn("h-10 w-10 rounded-full", avatar.gradient === i && !avatar.image && "ring-2 ring-foreground ring-offset-2 ring-offset-card")}
              style={{ background: g }}
            />
          ))}
        </div>
      </fieldset>
    </div>
  );
}

const Profile = () => {
  const { stats, tasks } = useTaskStore();
  const server = useServerUser();
  const navigate = useNavigate();
  const [profile, setProfile] = useState(loadProfile);
  const [avatar, setAvatar] = useState<AvatarConfig>(loadAvatar);
  const [editingName, setEditingName] = useState(false);
  const [draft, setDraft] = useState(profile.displayName);
  const root = useRef<HTMLDivElement>(null);
  useRise(root);

  const level = Math.floor(stats.points / LEVEL_STEP) + 1;
  const xp = stats.points % LEVEL_STEP;
  const user = auth.currentUser;
  const memberSince = user?.metadata?.creationTime
    ? new Date(user.metadata.creationTime).toLocaleDateString("en-US", { month: "long", year: "numeric" })
    : null;
  const streak = server?.streakDays ?? stats.currentStreak;
  const week = thisWeek(tasks);
  const weekTotal = week.reduce((n, d) => n + d.minutes, 0);
  const peak = Math.max(60, ...week.map((d) => d.minutes));
  const done = tasks.filter((t) => t.status === "done");
  const longestRun = Math.max(0, ...done.map((t) => runMinutes(t.elapsedSeconds)));

  const achievements = [
    { label: "First lap", desc: "Finish a 20-minute run", have: Math.min(longestRun, 20), need: 20 },
    { label: "On a roll", desc: "3-day streak", have: Math.min(stats.longestStreak, 3), need: 3 },
    { label: "Full week", desc: "7-day streak", have: Math.min(stats.longestStreak, 7), need: 7 },
    { label: "Ten runs", desc: "Complete 10 runs", have: Math.min(stats.totalTasksCompleted, 10), need: 10 },
    { label: "Ten hours", desc: "600 minutes focused", have: Math.min(stats.totalFocusMinutes, 600), need: 600 },
    { label: "Early start", desc: "Finish a run before 9:00", have: done.some((t) => hourDone(t) < 9) ? 1 : 0, need: 1 },
    { label: "Late shift", desc: "Finish a run after 22:00", have: done.some((t) => hourDone(t) >= 22) ? 1 : 0, need: 1 },
  ];

  useGSAP(
    () => {
      gsap.matchMedia().add(MOTION_OK, () => {
        gsap.from("[data-bar]", { scaleY: 0, transformOrigin: "bottom", duration: 0.6, ease: EASE, stagger: 0.05, delay: 0.2, clearProps: "transform" });
        gsap.from("[data-xp]", { scaleX: 0, transformOrigin: "left", duration: 0.8, ease: EASE, delay: 0.2, clearProps: "transform" });
      });
    },
    { scope: root },
  );

  const saveName = () => {
    const updated = { ...profile, displayName: draft.trim().slice(0, 40) || "FocusUser" };
    setProfile(updated);
    localStorage.setItem(ownedKey(PROFILE_KEY), JSON.stringify(updated));
    setEditingName(false);
  };

  const changeAvatar = (a: AvatarConfig) => {
    setAvatar(a);
    saveAvatar(a);
  };

  const share = () => {
    const text = [
      "My Taskal stats",
      server ? `${server.weeklyScore.toLocaleString()} points this week in ${server.leagueTier}` : null,
      `${streak}-day streak`,
      `${stats.totalTasksCompleted} runs done`,
      `${formatHM(stats.totalFocusMinutes)} focused`,
    ].filter(Boolean).join("\n");
    navigator.clipboard.writeText(text).then(
      () => toast.success("Stats copied."),
      () => toast.error("Couldn't copy to the clipboard."),
    );
  };

  const doSignOut = async () => {
    await signOut(auth);
    navigate("/login", { replace: true });
  };

  const tiles = [
    SCORING_ON
      ? { k: "This week", v: server ? server.weeklyScore.toLocaleString() : "–", unit: "pts" }
      : { k: "Best streak", v: String(stats.longestStreak), unit: stats.longestStreak === 1 ? "day" : "days" },
    { k: "Streak", v: String(streak), unit: streak === 1 ? "day" : "days" },
    { k: "Runs done", v: String(stats.totalTasksCompleted), unit: "" },
    { k: "Focused", v: formatHM(stats.totalFocusMinutes), unit: "" },
  ];

  const rowCls = "flex h-14 w-full items-center gap-3 px-4 text-left text-[15px] font-semibold hover:bg-muted/60";

  return (
    <div ref={root} className="min-h-screen pb-28">
      <main className="mx-auto flex max-w-xl flex-col gap-5 px-5 pb-8 pt-6">
        <header data-rise className="flex items-center justify-between">
          <h1 className="font-num text-[44px] leading-none">Profile</h1>
          <button
            onClick={share}
            aria-label="Copy your stats"
            className="grid h-11 w-11 place-items-center rounded-xl border border-border bg-card text-muted-foreground hover:text-foreground"
          >
            <Share2 className="h-[18px] w-[18px]" aria-hidden />
          </button>
        </header>

        <section data-rise className="flex flex-col gap-4 rounded-[28px] border border-border bg-card p-5">
          <div className="flex items-center gap-4">
            <Dialog>
              <DialogTrigger asChild>
                <button aria-label="Change your avatar" className="group relative shrink-0 rounded-full">
                  <AvatarBadge config={avatar} className="h-[72px] w-[72px]" emojiClassName="text-3xl" />
                  <span className="absolute -bottom-0.5 -right-0.5 grid h-7 w-7 place-items-center rounded-full border-2 border-card bg-foreground text-background">
                    <Pencil className="h-3.5 w-3.5" aria-hidden />
                  </span>
                </button>
              </DialogTrigger>
              <DialogContent className="max-w-sm rounded-[24px]">
                <DialogHeader>
                  <DialogTitle>Your avatar</DialogTitle>
                  <DialogDescription>Shown on your profile. Stored on this device.</DialogDescription>
                </DialogHeader>
                <AvatarEditor avatar={avatar} onChange={changeAvatar} />
              </DialogContent>
            </Dialog>

            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              {editingName ? (
                <form onSubmit={(e) => { e.preventDefault(); saveName(); }} className="flex items-center gap-2">
                  <label htmlFor="display-name" className="sr-only">Display name</label>
                  <input
                    id="display-name"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => e.key === "Escape" && setEditingName(false)}
                    maxLength={40}
                    autoFocus
                    className="h-11 min-w-0 flex-1 rounded-xl border-[1.5px] border-input bg-card px-3 text-base font-bold outline-none focus:border-primary"
                  />
                  <button type="submit" aria-label="Save name" className="grid h-11 w-11 place-items-center rounded-xl bg-primary text-primary-foreground">
                    <Check className="h-4 w-4" aria-hidden />
                  </button>
                </form>
              ) : (
                <button
                  onClick={() => { setDraft(profile.displayName); setEditingName(true); }}
                  className="flex max-w-full items-center gap-1.5 self-start text-xl font-bold"
                >
                  <span className="truncate">{profile.displayName}</span>
                  <Pencil className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label="Edit name" />
                </button>
              )}
              {server?.username && <p className="text-sm text-muted-foreground">@{server.username} on the board</p>}
              <p className="text-[13px] text-muted-foreground">
                {maskEmail(user?.email)}
                {memberSince && `, since ${memberSince}`}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between text-sm">
              <span className="font-bold">Level {level}</span>
              <span className="tabular-nums text-muted-foreground">{xp} of {LEVEL_STEP} XP</span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-muted">
              <div data-xp className="h-full rounded-full bg-accent" style={{ width: `${(xp / LEVEL_STEP) * 100}%` }} />
            </div>
          </div>
        </section>

        <section data-rise aria-label="Your stats" className="grid grid-cols-2 gap-2.5">
          {tiles.map((t) => (
            <div key={t.k} className="flex flex-col gap-1 rounded-[20px] border border-border bg-card p-4">
              <span className="text-[13px] text-muted-foreground">{t.k}</span>
              <span className="font-num text-[32px] leading-none">
                {t.v}
                {t.unit && <span className="text-sm font-bold text-muted-foreground"> {t.unit}</span>}
              </span>
            </div>
          ))}
        </section>

        <section data-rise aria-labelledby="week-h" className="flex flex-col gap-3 rounded-[24px] border border-border bg-card p-5">
          <div className="flex items-baseline justify-between">
            <h2 id="week-h" className="text-lg font-bold">This week</h2>
            <span className="text-sm text-muted-foreground">{formatHM(weekTotal)} focused</span>
          </div>
          <div className="grid h-[132px] grid-cols-7 items-end gap-2" role="list">
            {week.map((d) => (
              <div key={d.label} role="listitem" aria-label={`${d.label}: ${d.minutes} minutes`} className="flex h-full flex-col items-center justify-end gap-1.5">
                <div className="flex w-full flex-1 items-end">
                  <div
                    data-bar
                    className={cn("w-full rounded-t-lg", d.today ? "bg-primary" : d.minutes ? "bg-primary/35" : "bg-muted")}
                    style={{ height: `${Math.max(4, (d.minutes / peak) * 100)}%` }}
                  />
                </div>
                <span className={cn("text-xs", d.today ? "font-bold text-foreground" : "text-muted-foreground")}>{d.label}</span>
              </div>
            ))}
          </div>
          <p className="text-[13px] text-muted-foreground">Runs finished on this device.</p>
        </section>

        <section data-rise aria-labelledby="ach-h" className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between">
            <h2 id="ach-h" className="text-lg font-bold">Achievements</h2>
            <span className="text-sm text-muted-foreground">
              {achievements.filter((a) => a.have >= a.need).length} of {achievements.length}
            </span>
          </div>
          <ul className="flex flex-col gap-2">
            {achievements.map((a) => {
              const got = a.have >= a.need;
              return (
                <li key={a.label} className="flex items-center gap-3 rounded-[18px] border border-border bg-card px-4 py-3">
                  <span
                    aria-hidden
                    className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-full", got ? "bg-success-soft text-success" : "bg-muted text-muted-foreground")}
                  >
                    {got ? <Check className="h-[18px] w-[18px]" strokeWidth={2.4} /> : <span className="text-xs font-bold tabular-nums">{Math.round((a.have / a.need) * 100)}%</span>}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-[15px] font-semibold">{a.label}</span>
                    <span className="text-[13px] text-muted-foreground">
                      {a.desc}
                      {!got && a.need > 1 && `, ${a.have} of ${a.need}`}
                    </span>
                  </span>
                  <span className="sr-only">{got ? "Unlocked" : "Locked"}</span>
                </li>
              );
            })}
          </ul>
        </section>

        <nav data-rise aria-label="Account" className="flex flex-col divide-y divide-border overflow-hidden rounded-[20px] border border-border bg-card">
          <button onClick={() => navigate("/settings")} className={rowCls}>
            <SettingsIcon className="h-5 w-5 text-muted-foreground" aria-hidden />
            <span className="flex-1">Settings</span>
            <ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden />
          </button>
          <button onClick={() => navigate("/license")} className={rowCls}>
            <Info className="h-5 w-5 text-muted-foreground" aria-hidden />
            <span className="flex-1">About and license</span>
            <ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden />
          </button>
          <button onClick={doSignOut} className={cn(rowCls, "text-destructive")}>
            <LogOut className="h-5 w-5" aria-hidden />
            <span className="flex-1">Sign out</span>
          </button>
        </nav>
      </main>
    </div>
  );
};

export default Profile;
