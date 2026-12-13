import type { BoardPayload } from "@/lib/api";

export type MockPreset = Omit<BoardPayload, "prompt" | "viewId" | "url"> & {
  prompt: string;
};

export const trackingPreset: MockPreset = {
  prompt: "Daily goals",
  ui: {
    root: "root",
    elements: {
      root: {
        type: "Stack",
        props: { direction: "col", gap: "lg" },
        children: ["metrics", "calendar", "goals"],
      },
      metrics: {
        type: "Grid",
        props: { cols: 2 },
        children: ["streak", "completion"],
      },
      streak: {
        type: "MetricCard",
        props: { label: "Current Streak", value: "12 days", delta: "+3" },
      },
      completion: {
        type: "MetricCard",
        props: { label: "Weekly Completion", value: "86%", delta: "+8%" },
      },
      calendar: {
        type: "HabitCalendar",
        props: { title: "May habits", dataKey: "habits" },
      },
      goals: {
        type: "Stack",
        props: { direction: "col", gap: "sm" },
        children: ["water", "steps", "reading"],
      },
      water: {
        type: "ProgressBar",
        props: { label: "Water", value: 6, max: 8 },
      },
      steps: {
        type: "ProgressBar",
        props: { label: "Steps", value: 7200, max: 10000 },
      },
      reading: {
        type: "ProgressBar",
        props: { label: "Reading", value: 35, max: 45 },
      },
    },
  },
  state: {
    habits: [
      { date: "2026-05-01", completed: true, count: 2 },
      { date: "2026-05-02", completed: true, count: 3 },
      { date: "2026-05-03", completed: false, count: 0 },
      { date: "2026-05-04", completed: true, count: 4 },
      { date: "2026-05-05", completed: true, count: 2 },
      { date: "2026-05-06", completed: true, count: 3 },
      { date: "2026-05-07", completed: true, count: 1 },
      { date: "2026-05-08", completed: false, count: 0 },
      { date: "2026-05-09", completed: true, count: 3 },
      { date: "2026-05-10", completed: true, count: 4 },
      { date: "2026-05-11", completed: true, count: 2 },
      { date: "2026-05-12", completed: false, count: 0 },
      { date: "2026-05-13", completed: true, count: 3 },
      { date: "2026-05-14", completed: true, count: 4 },
      { date: "2026-05-15", completed: true, count: 1 },
      { date: "2026-05-16", completed: true, count: 2 },
      { date: "2026-05-17", completed: false, count: 0 },
      { date: "2026-05-18", completed: true, count: 3 },
      { date: "2026-05-19", completed: true, count: 4 },
      { date: "2026-05-20", completed: true, count: 2 },
      { date: "2026-05-21", completed: true, count: 3 },
    ],
  },
};

export const inspirationPreset: MockPreset = {
  prompt: "Meal prep inspiration",
  ui: {
    root: "root",
    elements: {
      root: {
        type: "Stack",
        props: { direction: "col", gap: "lg" },
        children: ["filters", "pins"],
      },
      filters: {
        type: "FilterTabs",
        props: {
          options: ["All", "Breakfast", "Lunch", "Dinner"],
          bindPath: "filter",
        },
      },
      pins: {
        type: "PinBoard",
        props: { dataKey: "pins" },
      },
    },
  },
  state: {
    filter: "All",
    pins: [
      {
        id: "meal-1",
        title: "Sheet-Pan Lemon Chicken",
        url: "https://www.example.com/recipes/lemon-chicken",
        snippet:
          "A simple roasted chicken and vegetables recipe for a colorful week of lunches.",
        image:
          "https://images.unsplash.com/photo-1533777857889-4be7c70b33f7?auto=format&fit=crop&w=640&q=80",
      },
      {
        id: "meal-2",
        title: "Overnight Oats Four Ways",
        url: "https://www.example.com/recipes/overnight-oats",
        snippet:
          "Prep a batch of berry, cacao, peanut butter, or tropical oat jars overnight.",
        image:
          "https://images.unsplash.com/photo-1517673132405-a56a5d1bd8e2?auto=format&fit=crop&w=640&q=80",
      },
      {
        id: "project-1",
        title: "Tiny Desk Plant Shelf",
        url: "https://www.example.com/projects/plant-shelf",
        snippet:
          "Build a compact floating shelf for herbs, succulents, and everyday desk supplies.",
        image:
          "https://images.unsplash.com/photo-1485955900006-10f4d324d411?auto=format&fit=crop&w=640&q=80",
      },
      {
        id: "project-2",
        title: "Sunday Batch-Cooking Checklist",
        url: "https://www.example.com/projects/batch-cooking",
        snippet:
          "A practical project plan for grains, proteins, sauces, and chopped produce.",
        image:
          "https://images.unsplash.com/photo-1556911220-bff31c812dba?auto=format&fit=crop&w=640&q=80",
      },
    ],
  },
};
