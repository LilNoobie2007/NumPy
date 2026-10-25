import { useState } from "react";
import Header from "../../components/Header";
import StatCard from "../../components/StatCard";
import StepChart from "../../components/StepChart";
import CaloriesChart from "../../components/CaloriesChart";
import WorkoutHistory from "../../components/WorkoutHistory";
import HeartRateZones from "../../components/HeartRateZones";
import WeeklyProgressChart from "../../components/WeeklyProgress";
import ActivityRings from "../../components/ActivityRings";
import { useAuth } from "../../app/providers/AuthProvider";

type StepView = "weekly" | "hourly";
type ProgressMetric = "steps" | "calories" | "workouts" | "activeMinutes";

// Baseline zero-state until we connect Supabase
const todaySummary = {
  steps: 0,
  stepGoal: 10000,
  calories: 0,
  calorieGoal: 2500,
  activeMinutes: 0,
  activeMinuteGoal: 90,
  distance: 0,
  heartRate: 0,
  workoutsThisWeek: 0
};

export default function Dashboard() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("overview");
  const [stepView, setStepView] = useState<StepView>("weekly");
  const [progressMetric, setProgressMetric] = useState<ProgressMetric>("steps");

  const stepsProgress = Math.round((todaySummary.steps / todaySummary.stepGoal) * 100);
  const calProgress = Math.round((todaySummary.calories / todaySummary.calorieGoal) * 100);
  const activeProgress = Math.round((todaySummary.activeMinutes / todaySummary.activeMinuteGoal) * 100);

  return (
    <div className="min-h-screen bg-slate-50 font-sans">
      <Header activeTab={activeTab} onTabChange={setActiveTab} />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">

        {/* ── OVERVIEW TAB ── */}
        {activeTab === "overview" && (
          <>
            {/* Hero banner */}
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-violet-600 via-purple-600 to-indigo-700 p-6 text-white shadow-lg shadow-violet-200">
              <div className="absolute inset-0 opacity-10">
                <div className="absolute top-0 right-0 w-64 h-64 bg-white rounded-full -translate-y-1/2 translate-x-1/3" />
                <div className="absolute bottom-0 left-0 w-48 h-48 bg-white rounded-full translate-y-1/2 -translate-x-1/4" />
              </div>
              <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-violet-200 text-sm font-medium">
                    {new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
                  </p>
                  <h1 className="text-3xl font-bold mt-1">Good morning, {user?.user_metadata?.first_name || 'Kevin'}! 👋</h1>
                  <p className="text-violet-200 mt-1.5 text-sm max-w-md">
                    You're <span className="text-white font-bold">{stepsProgress}%</span> toward your step goal today.{" "}
                    {stepsProgress >= 80 ? "You're crushing it! Keep going 🚀" : "Let's get moving! 💪"}
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-4 sm:gap-6">
                  {[
                    { label: "Steps", value: todaySummary.steps.toLocaleString(), icon: "👟" },
                    { label: "Calories", value: `${todaySummary.calories}`, icon: "🔥" },
                    { label: "Distance", value: `${todaySummary.distance} km`, icon: "📍" },
                  ].map((stat) => (
                    <div key={stat.label} className="text-center bg-white/10 rounded-xl px-3 py-2.5 backdrop-blur-sm">
                      <p className="text-xl">{stat.icon}</p>
                      <p className="text-lg font-bold leading-none mt-1">{stat.value}</p>
                      <p className="text-violet-200 text-xs mt-0.5">{stat.label}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Stat cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                title="Daily Steps"
                value={todaySummary.steps.toLocaleString()}
                subtitle={`Goal: ${todaySummary.stepGoal.toLocaleString()}`}
                icon={<span className="text-xl">👟</span>}
                color="#7c3aed"
                bgColor="#ede9fe"
                progress={stepsProgress}
                progressColor="#7c3aed"
                trend={{ value: "0%", positive: true }}
              />
              <StatCard
                title="Calories Burned"
                value={`${todaySummary.calories} kcal`}
                subtitle={`Goal: ${todaySummary.calorieGoal} kcal`}
                icon={<span className="text-xl">🔥</span>}
                color="#fb923c"
                bgColor="#ffedd5"
                progress={calProgress}
                progressColor="#fb923c"
                trend={{ value: "0%", positive: true }}
              />
              <StatCard
                title="Active Minutes"
                value={`${todaySummary.activeMinutes} min`}
                subtitle={`Goal: ${todaySummary.activeMinuteGoal} min`}
                icon={<span className="text-xl">⏱️</span>}
                color="#22c55e"
                bgColor="#dcfce7"
                progress={activeProgress}
                progressColor="#22c55e"
                trend={{ value: "0%", positive: true }}
              />
              <StatCard
                title="Heart Rate"
                value={`${todaySummary.heartRate} bpm`}
                subtitle="Resting · Healthy"
                icon={<span className="text-xl">❤️</span>}
                color="#ef4444"
                bgColor="#fee2e2"
                trend={{ value: "0%", positive: false }}
              />
            </div>

            {/* Charts row */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <StepChart view={stepView} onViewChange={setStepView} />
              <ActivityRings />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <CaloriesChart />
              <HeartRateZones />
            </div>
          </>
        )}

        {/* ── ACTIVITY TAB ── */}
        {activeTab === "activity" && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                title="Daily Steps"
                value={todaySummary.steps.toLocaleString()}
                subtitle={`Goal: ${todaySummary.stepGoal.toLocaleString()}`}
                icon={<span className="text-xl">👟</span>}
                color="#7c3aed"
                bgColor="#ede9fe"
                progress={stepsProgress}
                progressColor="#7c3aed"
              />
              <StatCard
                title="Distance"
                value={`${todaySummary.distance} km`}
                subtitle="Today's total"
                icon={<span className="text-xl">📍</span>}
                color="#3b82f6"
                bgColor="#eff6ff"
              />
              <StatCard
                title="Active Minutes"
                value={`${todaySummary.activeMinutes} min`}
                subtitle={`Goal: ${todaySummary.activeMinuteGoal} min`}
                icon={<span className="text-xl">⏱️</span>}
                color="#22c55e"
                bgColor="#dcfce7"
                progress={activeProgress}
                progressColor="#22c55e"
              />
              <StatCard
                title="Workouts"
                value={`${todaySummary.workoutsThisWeek}`}
                subtitle="This week"
                icon={<span className="text-xl">🏋️</span>}
                color="#f97316"
                bgColor="#fff7ed"
              />
            </div>
            <StepChart view={stepView} onViewChange={setStepView} />
            <CaloriesChart />
            <ActivityRings />
          </div>
        )}

        {/* ── WORKOUTS TAB ── */}
        {activeTab === "workouts" && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                title="Total Workouts"
                value="0"
                subtitle="This month"
                icon={<span className="text-xl">🏋️</span>}
                color="#7c3aed"
                bgColor="#ede9fe"
                trend={{ value: "0%", positive: true }}
              />
              <StatCard
                title="Avg Duration"
                value="0 min"
                subtitle="Per session"
                icon={<span className="text-xl">⏱️</span>}
                color="#3b82f6"
                bgColor="#eff6ff"
              />
              <StatCard
                title="Total Calories"
                value="0"
                subtitle="Burned in workouts"
                icon={<span className="text-xl">🔥</span>}
                color="#fb923c"
                bgColor="#ffedd5"
                trend={{ value: "0%", positive: true }}
              />
              <StatCard
                title="Total Distance"
                value="0 km"
                subtitle="Running, Cycling, Swimming"
                icon={<span className="text-xl">📍</span>}
                color="#22c55e"
                bgColor="#dcfce7"
              />
            </div>
            <WorkoutHistory />
          </div>
        )}

        {/* ── HEART RATE TAB ── */}
        {activeTab === "heart" && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                title="Resting HR"
                value="0 bpm"
                subtitle="Healthy range"
                icon={<span className="text-xl">❤️</span>}
                color="#ef4444"
                bgColor="#fee2e2"
                trend={{ value: "0 bpm", positive: false }}
              />
              <StatCard
                title="Avg Workout HR"
                value="0 bpm"
                subtitle="Zone 3–4 range"
                icon={<span className="text-xl">💓</span>}
                color="#f97316"
                bgColor="#fff7ed"
              />
              <StatCard
                title="Max HR Today"
                value="0 bpm"
                subtitle="Peak performance"
                icon={<span className="text-xl">🚨</span>}
                color="#dc2626"
                bgColor="#fef2f2"
              />
              <StatCard
                title="HRV Score"
                value="0 ms"
                subtitle="Good recovery"
                icon={<span className="text-xl">📊</span>}
                color="#8b5cf6"
                bgColor="#ede9fe"
                trend={{ value: "0%", positive: true }}
              />
            </div>
            <HeartRateZones />
          </div>
        )}

        {/* ── PROGRESS TAB ── */}
        {activeTab === "progress" && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                title="Weekly Steps"
                value="0"
                subtitle="Best week ever!"
                icon={<span className="text-xl">👟</span>}
                color="#7c3aed"
                bgColor="#ede9fe"
                trend={{ value: "0%", positive: true }}
              />
              <StatCard
                title="Weekly Calories"
                value="0"
                subtitle="Active + Resting"
                icon={<span className="text-xl">🔥</span>}
                color="#fb923c"
                bgColor="#ffedd5"
                trend={{ value: "0%", positive: true }}
              />
              <StatCard
                title="Weekly Workouts"
                value="0 sessions"
                subtitle="Most this month!"
                icon={<span className="text-xl">🏋️</span>}
                color="#22c55e"
                bgColor="#dcfce7"
                trend={{ value: "0%", positive: true }}
              />
              <StatCard
                title="Active Minutes"
                value="0 min"
                subtitle="WHO recommends 150+"
                icon={<span className="text-xl">⏱️</span>}
                color="#3b82f6"
                bgColor="#eff6ff"
                trend={{ value: "0%", positive: true }}
              />
            </div>
            <WeeklyProgressChart metric={progressMetric} onMetricChange={setProgressMetric} />
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <StepChart view="weekly" onViewChange={() => {}} />
              <CaloriesChart />
            </div>
          </div>
        )}

      </main>

      {/* Footer */}
      <footer className="mt-8 pb-6 text-center text-xs text-slate-400">
        <p>NumPy · Powered by your dedication 💪</p>
      </footer>
    </div>
  );
}