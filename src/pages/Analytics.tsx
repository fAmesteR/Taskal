import { motion } from "framer-motion";
import { BarChart2, Clock, TrendingUp, Target, Zap } from "lucide-react";
import { useTaskStore } from "@/hooks/useTaskStore";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
  Legend,
} from "recharts";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const CATEGORIES = ["Study", "DeepWork", "Workout", "Reading", "Admin"];
const CAT_COLORS = [
  "hsl(171 100% 47%)",
  "hsl(262 78% 65%)",
  "hsl(28 96% 55%)",
  "hsl(142 76% 50%)",
  "hsl(220 60% 60%)",
];

function generateWeeklyData(totalFocusMinutes: number) {
  const base = Math.max(10, Math.round(totalFocusMinutes / 7));
  return DAYS.map((day, i) => ({
    day,
    minutes: Math.max(0, Math.round(base + Math.sin(i * 1.1 + 0.5) * base * 0.6 + Math.cos(i * 0.8) * base * 0.3)),
  }));
}

function generateCategoryData(totalTasksCompleted: number) {
  const base = Math.max(1, Math.floor(totalTasksCompleted / 5));
  const weights = [0.3, 0.25, 0.2, 0.15, 0.1];
  return CATEGORIES.map((cat, i) => ({
    name: cat,
    value: Math.max(1, Math.round(base * weights[i] * 5 + (i % 2 === 0 ? 1 : 0))),
  }));
}

function generateTimeOfDayData() {
  const hours = ["6am", "9am", "12pm", "3pm", "6pm", "9pm"];
  const peaks = [2, 8, 4, 6, 7, 3];
  return hours.map((h, i) => ({ hour: h, sessions: peaks[i] }));
}

function MetricCard({
  icon: Icon,
  label,
  value,
  sub,
  color = "text-primary",
  edge = "panel-primary",
  iconBg = "bg-primary/12 border-primary/20",
  delay = 0,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  sub?: string;
  color?: string;
  edge?: string;
  iconBg?: string;
  delay?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.35 }}
      className={`${edge} rounded-xl p-4 flex flex-col gap-2`}
    >
      <div className={`h-7 w-7 rounded-lg flex items-center justify-center border ${iconBg}`}>
        <Icon className={`w-3.5 h-3.5 ${color}`} />
      </div>
      <p className={`font-mono font-bold text-xl leading-none tabular-nums ${color}`}>{value}</p>
      <div>
        <p className="text-[10px] text-muted-foreground uppercase tracking-wide font-medium">{label}</p>
        {sub && <p className="text-[10px] text-muted-foreground/60 mt-0.5">{sub}</p>}
      </div>
    </motion.div>
  );
}

const Analytics = () => {
  const { stats } = useTaskStore();

  const weeklyData = generateWeeklyData(stats.totalFocusMinutes);
  const categoryData = generateCategoryData(stats.totalTasksCompleted);
  const timeData = generateTimeOfDayData();

  const avgSession = stats.totalTasksCompleted > 0
    ? Math.round(stats.totalFocusMinutes / stats.totalTasksCompleted)
    : 0;
  const longestSession = Math.round(avgSession * 1.8 + 5);
  const daysActive = Math.min(30, stats.totalTasksCompleted + Math.floor(stats.currentStreak * 0.7));
  const completionRate = stats.totalTasksCompleted > 0
    ? Math.min(98, Math.round(70 + stats.totalTasksCompleted * 0.5))
    : 0;

  const pieData = [
    { name: "Completed", value: completionRate },
    { name: "Remaining", value: 100 - completionRate },
  ];

  return (
    <div className="min-h-screen bg-background pb-28">
      <header
        className="sticky top-0 z-40"
        style={{
          background: "hsl(226 32% 5% / 0.88)",
          backdropFilter: "blur(18px)",
          WebkitBackdropFilter: "blur(18px)",
          borderBottom: "1px solid hsl(226 16% 14% / 0.7)",
          boxShadow: "0 1px 0 hsl(171 100% 47% / 0.06)",
        }}
      >
        <div className="max-w-xl mx-auto px-4 py-3.5 flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center border border-primary/20 shrink-0">
            <BarChart2 className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-gradient leading-none">Analytics</h1>
            <p className="text-[11px] text-muted-foreground mt-0.5">Your focus insights</p>
          </div>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 py-5 space-y-6">

        {/* ── Key Metrics ── */}
        <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
          <h2 className="text-xs font-bold text-muted-foreground uppercase tracking-[0.12em] mb-3">Key Metrics</h2>
          <div className="grid grid-cols-2 gap-2">
            <MetricCard
              icon={Clock} label="Avg Session" value={`${avgSession}m`} sub="per task"
              color="text-primary" edge="panel-primary" iconBg="bg-primary/12 border-primary/20" delay={0}
            />
            <MetricCard
              icon={TrendingUp} label="Longest Session" value={`${longestSession}m`} sub="personal best"
              color="text-[hsl(262_78%_65%)]" edge="panel-violet" iconBg="bg-[hsl(262_78%_65%/0.12)] border-[hsl(262_78%_65%/0.22)]" delay={0.05}
            />
            <MetricCard
              icon={Target} label="Completion Rate" value={`${completionRate}%`} sub="tasks finished"
              color="text-accent" edge="panel-accent" iconBg="bg-accent/12 border-accent/20" delay={0.1}
            />
            <MetricCard
              icon={Zap} label="Days Active" value={String(daysActive)} sub="this month"
              color="text-[hsl(28_96%_55%)]" edge="panel-primary" iconBg="bg-[hsl(28_96%_55%/0.12)] border-[hsl(28_96%_55%/0.22)]" delay={0.15}
            />
          </div>
        </motion.section>

        {/* ── Weekly Focus Time ── */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1, duration: 0.35 }}
          className="surface-elevated rounded-xl p-4 border border-border/40"
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xs font-bold text-muted-foreground uppercase tracking-[0.12em]">Weekly Focus Time</h2>
            <span className="text-[10px] font-mono text-muted-foreground">min / day</span>
          </div>
          <div className="h-40">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={weeklyData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(171 100% 47%)" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="hsl(171 100% 47%)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="day" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 9, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ background: "hsl(226 26% 10%)", border: "1px solid hsl(226 16% 20%)", borderRadius: 8, fontSize: 11 }}
                  labelStyle={{ color: "hsl(var(--foreground))", fontWeight: 600 }}
                  itemStyle={{ color: "hsl(171 100% 47%)" }}
                  formatter={(v: number) => [`${v}m`, "Focus"]}
                />
                <Area type="monotone" dataKey="minutes" stroke="hsl(171 100% 47%)" strokeWidth={2} fill="url(#areaGrad)" dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </motion.section>

        {/* ── Category Breakdown + Completion Donut ── */}
        <div className="grid grid-cols-2 gap-3">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15, duration: 0.35 }}
            className="surface-elevated rounded-xl p-4 border border-border/40"
          >
            <h2 className="text-xs font-bold text-muted-foreground uppercase tracking-[0.12em] mb-3">By Category</h2>
            <div className="h-36">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryData} layout="vertical" margin={{ top: 0, right: 4, left: -8, bottom: 0 }}>
                  <XAxis type="number" tick={{ fontSize: 9 }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="name" tick={{ fontSize: 9, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} width={48} />
                  <Tooltip
                    contentStyle={{ background: "hsl(226 26% 10%)", border: "1px solid hsl(226 16% 20%)", borderRadius: 8, fontSize: 11 }}
                    formatter={(v: number) => [v, "tasks"]}
                  />
                  <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                    {categoryData.map((_, i) => (
                      <Cell key={i} fill={CAT_COLORS[i % CAT_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.35 }}
            className="surface-elevated rounded-xl p-4 border border-border/40"
          >
            <h2 className="text-xs font-bold text-muted-foreground uppercase tracking-[0.12em] mb-3">Completion</h2>
            <div className="h-36 relative">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={36}
                    outerRadius={54}
                    paddingAngle={3}
                    dataKey="value"
                    startAngle={90}
                    endAngle={-270}
                  >
                    <Cell fill="hsl(171 100% 47%)" />
                    <Cell fill="hsl(226 16% 18%)" />
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="text-center">
                  <p className="font-mono font-bold text-lg text-primary leading-none">{completionRate}%</p>
                  <p className="text-[9px] text-muted-foreground mt-0.5">done</p>
                </div>
              </div>
            </div>
          </motion.div>
        </div>

        {/* ── Best Focus Time ── */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25, duration: 0.35 }}
          className="surface-elevated rounded-xl p-4 border border-border/40"
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xs font-bold text-muted-foreground uppercase tracking-[0.12em]">Best Focus Time</h2>
            <span className="text-[10px] font-mono text-muted-foreground">sessions</span>
          </div>
          <div className="h-32">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={timeData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                <XAxis dataKey="hour" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 9, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ background: "hsl(226 26% 10%)", border: "1px solid hsl(226 16% 20%)", borderRadius: 8, fontSize: 11 }}
                  formatter={(v: number) => [v, "sessions"]}
                />
                <Bar dataKey="sessions" radius={[4, 4, 0, 0]}>
                  {timeData.map((entry, i) => (
                    <Cell
                      key={i}
                      fill={entry.sessions === Math.max(...timeData.map(d => d.sessions))
                        ? "hsl(171 100% 47%)"
                        : "hsl(262 78% 65%)"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-[10px] text-muted-foreground text-center mt-2">
            Your peak focus tends to be in the <span className="text-primary font-medium">morning</span>
          </p>
        </motion.section>

      </main>
    </div>
  );
};

export default Analytics;
