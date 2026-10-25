// src/data/fitnessData.ts

export const weeklySteps = [
  { name: "Mon", steps: 0 },
  { name: "Tue", steps: 0 },
  { name: "Wed", steps: 0 },
  { name: "Thu", steps: 0 },
  { name: "Fri", steps: 0 },
  { name: "Sat", steps: 0 },
  { name: "Sun", steps: 0 },
];

export const hourlySteps = [
  { time: "6am", steps: 0 },
  { time: "12pm", steps: 0 },
  { time: "6pm", steps: 0 },
];

export const caloriesData = [
  { name: "Mon", active: 0, resting: 0 },
  { name: "Tue", active: 0, resting: 0 },
  { name: "Wed", active: 0, resting: 0 },
  { name: "Thu", active: 0, resting: 0 },
  { name: "Fri", active: 0, resting: 0 },
  { name: "Sat", active: 0, resting: 0 },
  { name: "Sun", active: 0, resting: 0 },
];

export const heartRateZones = [
  { zone: "Z1", name: "Rest", range: "50-99 bpm", time: 0, color: "#94a3b8" },
  { zone: "Z2", name: "Fat Burn", range: "100-129 bpm", time: 0, color: "#22c55e" },
  { zone: "Z3", name: "Aerobic", range: "130-149 bpm", time: 0, color: "#3b82f6" },
  { zone: "Z4", name: "Threshold", range: "150-169 bpm", time: 0, color: "#f97316" },
  { zone: "Z5", name: "Peak", range: "170-195 bpm", time: 0, color: "#ef4444" }
];

export const weeklyProgressData = [
  { name: "Mon", value: 0 },
  { name: "Tue", value: 0 },
  { name: "Wed", value: 0 },
  { name: "Thu", value: 0 },
  { name: "Fri", value: 0 },
  { name: "Sat", value: 0 },
  { name: "Sun", value: 0 },
];

export const weeklyProgress = weeklyProgressData; // Catch-all alias

export const activityRingsData = [
  { name: "Steps", value: 0, color: "#8b5cf6" },
  { name: "Calories", value: 0, color: "#f97316" },
  { name: "Active", value: 0, color: "#22c55e" },
];

export const activityRings = activityRingsData; // Catch-all alias

export const heartRateData = [
  { time: "12am", bpm: 0 },
];

export const workoutHistory: any[] = [];

// Fallback summary 
export const todaySummary = {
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