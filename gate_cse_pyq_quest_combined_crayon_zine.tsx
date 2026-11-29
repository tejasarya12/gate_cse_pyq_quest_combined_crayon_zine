import React, { useState, useEffect, useMemo, useRef } from "react";

/* ============================================================================
   CONFIGURATION & CONSTANTS
   ============================================================================ */
const STORAGE_KEY = "gate_cse_pyq_quest_2026";
const YEARS = Array.from({ length: 21 }, (_, idx) => 2006 + idx); // 2006–2026 (21 years)
const DEFAULT_QUESTIONS = 65;
const XP_PER_QUESTION = 10;

const ERAS = [
  { id: "all", label: "ALL (2006–26)" },
  { id: "recent", label: "RECENT (2020–26)" },
  { id: "mid", label: "MID (2013–19)" },
  { id: "classic", label: "CLASSIC (2006–12)" },
];

const MISSION_DEFS = [
  {
    id: "first",
    glyph: "✦",
    title: "First Checkpoint",
    description: "Complete your first PYQ.",
    reward: 50,
    check: (ctx) => ctx.allCompleted >= 1,
  },
  {
    id: "25",
    glyph: "◈",
    title: "25 Questions Cleared",
    description: "Complete 25 questions.",
    reward: 100,
    check: (ctx) => ctx.allCompleted >= 25,
  },
  {
    id: "100",
    glyph: "▣",
    title: "Century Milestone",
    description: "Complete 100 questions.",
    reward: 200,
    check: (ctx) => ctx.allCompleted >= 100,
  },
  {
    id: "fiveyears",
    glyph: "⌁",
    title: "Time Traveller",
    description: "Complete questions from 5 different years.",
    reward: 150,
    check: (ctx) => ctx.yearsExplored >= 5,
  },
  {
    id: "500",
    glyph: "⬡",
    title: "Half-Thousand Club",
    description: "Complete 500 questions.",
    reward: 350,
    check: (ctx) => ctx.allCompleted >= 500,
  },
  {
    id: "paper",
    glyph: "★",
    title: "Paper Finisher",
    description: "Complete every question in one paper.",
    reward: 250,
    check: (ctx) => ctx.hasFullPaper,
  },
];

/* ============================================================================
   HELPER FUNCTIONS
   ============================================================================ */
function createDefaultData() {
  const papers = {};
  YEARS.forEach((year) => {
    papers[`${year}|Set 1`] = DEFAULT_QUESTIONS;
  });
  return {
    completed: {},
    papers,
    activity: [],
    claimedMissions: [],
  };
}

function normalizeImportedPayload(parsed) {
  const defaults = createDefaultData();
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Invalid backup JSON structure.");
  }

  const hasValidField =
    "completed" in parsed ||
    "papers" in parsed ||
    "activity" in parsed ||
    "claimedMissions" in parsed;

  if (!hasValidField) {
    throw new Error("Backup JSON is missing PYQ Quest fields.");
  }

  const sanitizedCompleted = {};
  if (parsed.completed && typeof parsed.completed === "object" && !Array.isArray(parsed.completed)) {
    Object.entries(parsed.completed).forEach(([k, v]) => {
      if (typeof k === "string" && Boolean(v)) {
        sanitizedCompleted[k] = true;
      }
    });
  }

  const sanitizedPapers = { ...defaults.papers };
  if (parsed.papers && typeof parsed.papers === "object" && !Array.isArray(parsed.papers)) {
    Object.entries(parsed.papers).forEach(([k, v]) => {
      const num = Number(v);
      if (typeof k === "string" && Number.isFinite(num) && num > 0 && num <= 200) {
        sanitizedPapers[k] = Math.floor(num);
      }
    });
  }

  const sanitizedActivity = Array.isArray(parsed.activity)
    ? Array.from(new Set(parsed.activity.filter((item) => typeof item === "string" && item.trim().length > 0)))
    : [];

  const validMissionIds = new Set(MISSION_DEFS.map((m) => m.id));
  const sanitizedMissions = Array.isArray(parsed.claimedMissions)
    ? Array.from(new Set(parsed.claimedMissions.filter((id) => validMissionIds.has(id))))
    : [];

  return {
    completed: sanitizedCompleted,
    papers: sanitizedPapers,
    activity: sanitizedActivity,
    claimedMissions: sanitizedMissions,
  };
}

function loadPersistedData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultData();
    const parsed = JSON.parse(raw);
    return normalizeImportedPayload(parsed);
  } catch (err) {
    console.error("Failed to load GATE PYQ data from localStorage:", err);
    return createDefaultData();
  }
}

function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function matchesEra(year, era) {
  if (era === "recent") return year >= 2020 && year <= 2026;
  if (era === "mid") return year >= 2013 && year <= 2019;
  if (era === "classic") return year >= 2006 && year <= 2012;
  return true;
}

function computeStreak(activityList) {
  const activeSet = new Set(activityList || []);
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);

  if (!activeSet.has(todayKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!activeSet.has(todayKey(cursor))) {
      return 0;
    }
  }

  let streak = 0;
  while (activeSet.has(todayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function getRankTitle(level) {
  if (level >= 20) return "GATE GRANDMASTER";
  if (level >= 10) return "GATE SPECIALIST";
  if (level >= 5) return "PYQ VETERAN";
  return "ROOKIE ANALYST";
}

function useAnimatedValue(targetValue, duration = 420) {
  const [displayValue, setDisplayValue] = useState(targetValue);
  const fromRef = useRef(targetValue);

  useEffect(() => {
    const from = fromRef.current;
    const to = targetValue;
    if (from === to) return;

    let rafId = null;
    const startTime = performance.now();

    const tick = (now) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      // Smooth cubic ease-out with gentle settle
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(from + (to - from) * eased);
      setDisplayValue(next);

      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        fromRef.current = to;
        setDisplayValue(to);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      fromRef.current = displayValue;
    };
  }, [targetValue, duration]);

  return displayValue;
}

/* ============================================================================
   MAIN APPLICATION COMPONENT
   ============================================================================ */
export default function App() {
  const [data, setData] = useState(() => loadPersistedData());
  const [saveLabel, setSaveLabel] = useState("● SAVED LOCALLY");
  const [selectedYear, setSelectedYear] = useState(2026);
  const [selectedPaper, setSelectedPaper] = useState("Set 1");
  const [selectedEra, setSelectedEra] = useState("all");
  const [toast, setToast] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);
  const [pulseKey, setPulseKey] = useState({ xp: 0, paper: 0, streak: 0 });
  const [mountedBars, setMountedBars] = useState(false);

  const toastTimerRef = useRef(null);
  const checklistSectionRef = useRef(null);
  const fileInputRef = useRef(null);
  const prevPulseMetricsRef = useRef(null);

  const showToast = (msg) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 2500);
  };

  useEffect(() => {
    const timer = requestAnimationFrame(() => setMountedBars(true));
    return () => cancelAnimationFrame(timer);
  }, []);

  // Persist changes to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      setSaveLabel("● SAVED LOCALLY");
    } catch (err) {
      console.error("Failed to save GATE PYQ data:", err);
      setSaveLabel("● SAVE FAILED");
    }
  }, [data]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Derived paper lists & counts
  const papersForYear = useMemo(() => {
    const prefix = `${selectedYear}|`;
    return Object.keys(data.papers)
      .filter((k) => k.startsWith(prefix))
      .map((k) => k.slice(prefix.length))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [data.papers, selectedYear]);

  useEffect(() => {
    if (papersForYear.length > 0 && !papersForYear.includes(selectedPaper)) {
      setSelectedPaper(papersForYear[0]);
    }
  }, [papersForYear, selectedPaper]);

  // Filtered years based on era pill
  const filteredYearsDesc = useMemo(() => {
    const list = YEARS.slice()
      .reverse()
      .filter((y) => matchesEra(y, selectedEra));
    return list.length > 0 ? list : YEARS.slice().reverse();
  }, [selectedEra]);

  useEffect(() => {
    if (!filteredYearsDesc.includes(selectedYear)) {
      setSelectedYear(filteredYearsDesc[0]);
    }
  }, [filteredYearsDesc, selectedYear]);

  // Aggregate metrics
  const metrics = useMemo(() => {
    const allCompleted = Object.values(data.completed).filter(Boolean).length;
    const totalQuestions = Object.values(data.papers).reduce(
      (sum, n) => sum + (Number(n) || DEFAULT_QUESTIONS),
      0
    );

    const perYearCompleted = {};
    const perYearTotal = {};
    YEARS.forEach((y) => {
      perYearCompleted[y] = 0;
      const yPapers = Object.keys(data.papers).filter((k) => k.startsWith(`${y}|`));
      perYearTotal[y] = yPapers.reduce(
        (acc, key) => acc + (Number(data.papers[key]) || DEFAULT_QUESTIONS),
        0
      );
    });

    Object.entries(data.completed).forEach(([qKey, isDone]) => {
      if (!isDone) return;
      const [yStr] = qKey.split("|");
      const yNum = Number(yStr);
      if (perYearCompleted[yNum] !== undefined) {
        perYearCompleted[yNum] += 1;
      }
    });

    const yearsExplored = YEARS.filter((y) => perYearCompleted[y] > 0).length;

    const hasFullPaper = Object.entries(data.papers).some(([pKey, qCount]) => {
      const totalInPaper = Number(qCount) || DEFAULT_QUESTIONS;
      const prefix = `${pKey}|`;
      let doneInPaper = 0;
      for (let q = 1; q <= totalInPaper; q++) {
        if (data.completed[`${prefix}${q}`]) doneInPaper += 1;
      }
      return totalInPaper > 0 && doneInPaper >= totalInPaper;
    });

    const ctx = { allCompleted, yearsExplored, hasFullPaper };
    const newlyClaimed = [];
    MISSION_DEFS.forEach((m) => {
      if (m.check(ctx) && !data.claimedMissions.includes(m.id)) {
        newlyClaimed.push(m);
      }
    });

    const effectiveClaimedIds =
      newlyClaimed.length > 0
        ? [...data.claimedMissions, ...newlyClaimed.map((m) => m.id)]
        : data.claimedMissions;

    const missionXP = effectiveClaimedIds.reduce((sum, id) => {
      const found = MISSION_DEFS.find((m) => m.id === id);
      return sum + (found ? found.reward : 0);
    }, 0);

    const totalXP = allCompleted * XP_PER_QUESTION + missionXP;
    const level = Math.floor(totalXP / 100) + 1;
    const currentLevelXP = totalXP % 100;
    const percentage = totalQuestions > 0 ? Math.round((allCompleted / totalQuestions) * 100) : 0;
    const streak = computeStreak(data.activity);

    const currentPaperKey = `${selectedYear}|${selectedPaper}`;
    const currentPaperTotal = Number(data.papers[currentPaperKey]) || DEFAULT_QUESTIONS;
    let currentPaperCompleted = 0;
    for (let q = 1; q <= currentPaperTotal; q++) {
      if (data.completed[`${currentPaperKey}|${q}`]) currentPaperCompleted += 1;
    }

    // 7-day activity window
    const activitySet = new Set(data.activity || []);
    const weeklyDays = [];
    let recentActiveDays = 0;
    for (let offset = 6; offset >= 0; offset -= 1) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - offset);
      const key = todayKey(d);
      const active = activitySet.has(key);
      if (active) recentActiveDays += 1;
      weeklyDays.push({
        key,
        label: d.toLocaleDateString(undefined, { weekday: "short" }).slice(0, 3).toUpperCase(),
        active,
        isToday: offset === 0,
      });
    }

    return {
      allCompleted,
      totalQuestions,
      perYearCompleted,
      perYearTotal,
      yearsExplored,
      hasFullPaper,
      newlyClaimed,
      effectiveClaimedIds,
      totalXP,
      level,
      currentLevelXP,
      percentage,
      streak,
      currentPaperTotal,
      currentPaperCompleted,
      weeklyDays,
      recentActiveDays,
    };
  }, [data, selectedYear, selectedPaper]);

  // Smooth animated numbers
  const animCompleted = useAnimatedValue(metrics.allCompleted, 420);
  const animXP = useAnimatedValue(metrics.totalXP, 480);
  const animPercentage = useAnimatedValue(metrics.percentage, 420);
  const animPaperCompleted = useAnimatedValue(metrics.currentPaperCompleted, 340);

  // Trigger pulse/glow feedback when XP, paper completion, or streak increases
  useEffect(() => {
    const prev = prevPulseMetricsRef.current;
    prevPulseMetricsRef.current = {
      xp: metrics.totalXP,
      paper: metrics.currentPaperCompleted,
      streak: metrics.streak,
    };
    if (!prev) return;

    setPulseKey((p) => ({
      xp: metrics.totalXP > prev.xp ? p.xp + 1 : p.xp,
      paper: metrics.currentPaperCompleted > prev.paper ? p.paper + 1 : p.paper,
      streak: metrics.streak > prev.streak ? p.streak + 1 : p.streak,
    }));
  }, [metrics.totalXP, metrics.currentPaperCompleted, metrics.streak]);

  // Automatically persist newly unlocked missions & notify user
  useEffect(() => {
    if (metrics.newlyClaimed.length > 0) {
      const addedIds = metrics.newlyClaimed.map((m) => m.id);
      const titles = metrics.newlyClaimed.map((m) => m.title).join(", ");
      setData((prev) => {
        const merged = Array.from(new Set([...prev.claimedMissions, ...addedIds]));
        return { ...prev, claimedMissions: merged };
      });
      showToast(`MISSION UNLOCKED: ${titles}`);
    }
  }, [metrics.newlyClaimed]);

  /* ==========================================================================
     INTERACTIVE HANDLERS
     ========================================================================== */
  const handleToggleQuestion = (qNum, checked) => {
    const qKey = `${selectedYear}|${selectedPaper}|${qNum}`;
    setData((prev) => {
      const nextCompleted = { ...prev.completed };
      let nextActivity = prev.activity;

      if (checked) {
        if (!nextCompleted[qKey]) {
          nextCompleted[qKey] = true;
          const today = todayKey();
          if (!nextActivity.includes(today)) {
            nextActivity = [...nextActivity, today];
          }
          showToast(`${selectedYear} ${selectedPaper} Q${qNum} · +10 XP`);
        }
      } else {
        delete nextCompleted[qKey];
        showToast(`Q${qNum} UNMARKED · 10 XP REMOVED`);
      }

      return {
        ...prev,
        completed: nextCompleted,
        activity: nextActivity,
      };
    });
  };

  const handleAddSet2 = () => {
    const key = `${selectedYear}|Set 2`;
    if (data.papers[key]) return;
    setData((prev) => ({
      ...prev,
      papers: {
        ...prev.papers,
        [key]: DEFAULT_QUESTIONS,
      },
    }));
    setSelectedPaper("Set 2");
    showToast(`${selectedYear} SET 2 ADDED`);
  };

  const handleConfirmedAction = () => {
    if (!confirmAction) return;
    if (confirmAction.type === "clear") {
      const prefix = `${selectedYear}|${selectedPaper}|`;
      setData((prev) => {
        const filteredCompleted = {};
        Object.entries(prev.completed).forEach(([k, v]) => {
          if (!k.startsWith(prefix)) filteredCompleted[k] = v;
        });
        return { ...prev, completed: filteredCompleted };
      });
      showToast(`CLEARED ${selectedYear} ${selectedPaper} TICKS`);
    } else if (confirmAction.type === "reset") {
      const fresh = createDefaultData();
      setData(fresh);
      setSelectedYear(2026);
      setSelectedPaper("Set 1");
      setSelectedEra("all");
      showToast("QUEST RESET TO 2006–2026 DEFAULT");
    }
    setConfirmAction(null);
  };

  const handleExportBackup = () => {
    try {
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "gate-cse-pyq-backup.json";
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
      showToast("BACKUP EXPORTED (JSON)");
    } catch (err) {
      console.error("Export failed:", err);
      showToast("EXPORT FAILED");
    }
  };

  const handleImportFileChange = (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ""));
        const restored = normalizeImportedPayload(parsed);
        setData(restored);
        setSelectedYear(2026);
        setSelectedPaper("Set 1");
        setSelectedEra("all");
        const solvedCount = Object.values(restored.completed).filter(Boolean).length;
        showToast(`BACKUP IMPORTED · ${solvedCount} SOLVED PYQS RESTORED`);
      } catch (err) {
        console.error("Import backup failed:", err);
        showToast("INVALID JSON BACKUP FILE");
      }
    };
    reader.onerror = () => {
      showToast("ERROR READING BACKUP FILE");
    };
    reader.readAsText(file);
  };

  const handleSelectYearTile = (yr) => {
    setSelectedYear(yr);
    const prefix = `${yr}|`;
    const yrPapers = Object.keys(data.papers)
      .filter((k) => k.startsWith(prefix))
      .map((k) => k.slice(prefix.length))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    if (yrPapers.length > 0) {
      setSelectedPaper(yrPapers[0]);
    }
    if (checklistSectionRef.current) {
      checklistSectionRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  const achievementsList = [
    { label: "First Tick", badge: "✦", unlocked: metrics.allCompleted >= 1 },
    { label: "25 PYQs", badge: "◈", unlocked: metrics.allCompleted >= 25 },
    { label: "100 PYQs", badge: "▣", unlocked: metrics.allCompleted >= 100 },
    { label: "5 Years Explored", badge: "⌁", unlocked: metrics.yearsExplored >= 5 },
    { label: "500 PYQs", badge: "⬡", unlocked: metrics.allCompleted >= 500 },
    { label: "Full Paper", badge: "★", unlocked: metrics.hasFullPaper },
  ];

  const hasSet2 = papersForYear.includes("Set 2");
  const remainingCount = Math.max(0, metrics.totalQuestions - metrics.allCompleted);
  const yearStr = String(selectedYear);
  const yearTop2 = yearStr.slice(0, 2);
  const yearBot2 = yearStr.slice(2, 4);
  const paperPct = metrics.currentPaperTotal > 0
    ? Math.min(100, (metrics.currentPaperCompleted / metrics.currentPaperTotal) * 100)
    : 0;

  return (
    <div className="crayon-zine-root">
      {/* SVG Wax-Crayon & Grainy Risograph Displacement / Turbulence Filter */}
      <svg className="crayon-svg-defs" aria-hidden="true">
        <defs>
          <filter id="wax-crayon-grain" x="-8%" y="-8%" width="116%" height="116%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.045 0.085"
              numOctaves="4"
              seed="17"
              result="noise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale="3.2"
              xChannelSelector="R"
              yChannelSelector="G"
              result="displaced"
            />
            <feTurbulence
              type="turbulence"
              baseFrequency="0.65"
              numOctaves="2"
              seed="9"
              result="chalkGrain"
            />
            <feColorMatrix
              type="matrix"
              values="0 0 0 0 0.08
                      0 0 0 0 0.07
                      0 0 0 0 0.06
                      0 0 0 0.14 0"
              in="chalkGrain"
              result="scuffTint"
            />
            <feComposite in="scuffTint" in2="displaced" operator="over" />
          </filter>

          <filter id="smudge-stroke-heavy" x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.06 0.12"
              numOctaves="3"
              seed="31"
              result="smudgeNoise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="smudgeNoise"
              scale="4.5"
              xChannelSelector="R"
              yChannelSelector="B"
            />
          </filter>
        </defs>
      </svg>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Anton&family=Permanent+Marker&family=Silkscreen:wght@400;700&family=Space+Grotesk:wght@500;700&family=Syne:wght@700;800&display=swap');

        :root {
          --crayon-charcoal: radial-gradient(circle at 22% 18%, rgba(44, 41, 38, 0.96), transparent 58%),
                             radial-gradient(circle at 82% 76%, rgba(16, 15, 14, 0.98), transparent 62%),
                             repeating-linear-gradient(12deg, rgba(255,255,255,0.035) 0px, rgba(255,255,255,0.035) 2px, transparent 2px, transparent 6px),
                             linear-gradient(155deg, #1b1918 0%, #121110 52%, #1e1c1a 100%);

          --crayon-paper: radial-gradient(circle at 15% 20%, rgba(255, 250, 232, 0.88), transparent 55%),
                          radial-gradient(circle at 85% 80%, rgba(224, 214, 194, 0.82), transparent 60%),
                          repeating-linear-gradient(-7deg, rgba(140, 125, 102, 0.06) 0px, rgba(140, 125, 102, 0.06) 2px, transparent 2px, transparent 5px),
                          linear-gradient(160deg, #f8f3e6 0%, #efe7d4 55%, #e7dcc5 100%);

          --crayon-lime: radial-gradient(circle at 25% 25%, rgba(235, 255, 110, 0.9), transparent 58%),
                         radial-gradient(circle at 78% 72%, rgba(125, 196, 26, 0.88), transparent 60%),
                         repeating-linear-gradient(8deg, rgba(255,255,255,0.12) 0px, rgba(255,255,255,0.12) 2px, rgba(55,95,8,0.08) 2px, rgba(55,95,8,0.08) 6px),
                         linear-gradient(145deg, #c7f229 0%, #9ad624 55%, #b5e827 100%);

          --crayon-yellow: radial-gradient(circle at 20% 20%, rgba(255, 248, 130, 0.92), transparent 55%),
                           radial-gradient(circle at 80% 85%, rgba(225, 178, 12, 0.85), transparent 60%),
                           repeating-linear-gradient(-9deg, rgba(255,255,255,0.14) 0px, rgba(255,255,255,0.14) 2px, rgba(140,95,0,0.08) 2px, rgba(140,95,0,0.08) 5px),
                           linear-gradient(150deg, #ffe926 0%, #f5c700 58%, #ffd814 100%);

          --crayon-red: radial-gradient(circle at 24% 22%, rgba(255, 125, 135, 0.85), transparent 55%),
                        radial-gradient(circle at 82% 78%, rgba(185, 16, 28, 0.92), transparent 62%),
                        repeating-linear-gradient(11deg, rgba(255,220,220,0.11) 0px, rgba(255,220,220,0.11) 2px, rgba(95,6,12,0.14) 2px, rgba(95,6,12,0.14) 6px),
                        linear-gradient(148deg, #ff3b47 0%, #e01e2b 55%, #f52c39 100%);

          --crayon-orange: radial-gradient(circle at 20% 25%, rgba(255, 165, 95, 0.88), transparent 56%),
                           radial-gradient(circle at 85% 75%, rgba(204, 62, 12, 0.9), transparent 62%),
                           repeating-linear-gradient(-11deg, rgba(255,235,200,0.12) 0px, rgba(255,235,200,0.12) 2px, rgba(110,30,4,0.12) 2px, rgba(110,30,4,0.12) 6px),
                           linear-gradient(145deg, #ff6c2b 0%, #e84814 55%, #ff581e 100%);

          --crayon-blue: radial-gradient(circle at 25% 20%, rgba(105, 145, 255, 0.85), transparent 56%),
                         radial-gradient(circle at 80% 80%, rgba(18, 42, 196, 0.94), transparent 62%),
                         repeating-linear-gradient(9deg, rgba(210,225,255,0.12) 0px, rgba(210,225,255,0.12) 2px, rgba(10,22,120,0.16) 2px, rgba(10,22,120,0.16) 6px),
                         linear-gradient(150deg, #355cff 0%, #1d3ee0 58%, #294cf2 100%);

          --crayon-violet: radial-gradient(circle at 22% 20%, rgba(208, 178, 255, 0.88), transparent 56%),
                           radial-gradient(circle at 82% 80%, rgba(116, 72, 209, 0.9), transparent 62%),
                           repeating-linear-gradient(-8deg, rgba(255,255,255,0.12) 0px, rgba(255,255,255,0.12) 2px, rgba(75,40,145,0.12) 2px, rgba(75,40,145,0.12) 6px),
                           linear-gradient(148deg, #a87ef8 0%, #8658e0 56%, #9b6ef3 100%);

          --crayon-lavender: radial-gradient(circle at 25% 22%, rgba(242, 228, 255, 0.92), transparent 56%),
                             radial-gradient(circle at 78% 78%, rgba(184, 152, 238, 0.86), transparent 62%),
                             repeating-linear-gradient(7deg, rgba(255,255,255,0.14) 0px, rgba(255,255,255,0.14) 2px, rgba(115,85,175,0.09) 2px, rgba(115,85,175,0.09) 6px),
                             linear-gradient(150deg, #e2ceff 0%, #c6a8f5 58%, #d5b8ff 100%);

          --crayon-plum: radial-gradient(circle at 25% 20%, rgba(132, 52, 96, 0.88), transparent 58%),
                         radial-gradient(circle at 80% 80%, rgba(58, 18, 40, 0.95), transparent 62%),
                         repeating-linear-gradient(-10deg, rgba(255,180,210,0.09) 0px, rgba(255,180,210,0.09) 2px, rgba(35,8,22,0.18) 2px, rgba(35,8,22,0.18) 6px),
                         linear-gradient(148deg, #6b2b4e 0%, #491933 58%, #5a2342 100%);

          --crayon-teal: radial-gradient(circle at 22% 22%, rgba(135, 250, 212, 0.9), transparent 56%),
                         radial-gradient(circle at 82% 78%, rgba(22, 176, 130, 0.9), transparent 62%),
                         repeating-linear-gradient(10deg, rgba(255,255,255,0.13) 0px, rgba(255,255,255,0.13) 2px, rgba(12,110,80,0.12) 2px, rgba(12,110,80,0.12) 6px),
                         linear-gradient(148deg, #42e8b3 0%, #1ec490 56%, #29d9a4 100%);

          --crayon-emerald: radial-gradient(circle at 24% 20%, rgba(118, 224, 156, 0.88), transparent 56%),
                            radial-gradient(circle at 80% 82%, rgba(24, 128, 66, 0.92), transparent 62%),
                            repeating-linear-gradient(-9deg, rgba(220,255,232,0.12) 0px, rgba(220,255,232,0.12) 2px, rgba(14,82,42,0.14) 2px, rgba(14,82,42,0.14) 6px),
                            linear-gradient(148deg, #38bd6d 0%, #1e8f4b 58%, #28a75b 100%);

          --crayon-neon-green: radial-gradient(circle at 25% 20%, rgba(145, 255, 165, 0.92), transparent 56%),
                               radial-gradient(circle at 80% 80%, rgba(24, 175, 55, 0.9), transparent 62%),
                               repeating-linear-gradient(8deg, rgba(255,255,255,0.14) 0px, rgba(255,255,255,0.14) 2px, rgba(12,105,30,0.14) 2px, rgba(12,105,30,0.14) 6px),
                               linear-gradient(148deg, #45eb64 0%, #1fc43e 58%, #28d64b 100%);

          --crayon-ice-blue: radial-gradient(circle at 22% 20%, rgba(214, 236, 252, 0.92), transparent 56%),
                             radial-gradient(circle at 82% 80%, rgba(125, 168, 202, 0.88), transparent 62%),
                             repeating-linear-gradient(-7deg, rgba(255,255,255,0.15) 0px, rgba(255,255,255,0.15) 2px, rgba(68,108,142,0.1) 2px, rgba(68,108,142,0.1) 6px),
                             linear-gradient(150deg, #b5d8f0 0%, #86b4d6 58%, #9bc4e2 100%);

          --crayon-pink: radial-gradient(circle at 24% 20%, rgba(255, 168, 210, 0.9), transparent 56%),
                         radial-gradient(circle at 80% 82%, rgba(202, 72, 138, 0.9), transparent 62%),
                         repeating-linear-gradient(9deg, rgba(255,235,245,0.13) 0px, rgba(255,235,245,0.13) 2px, rgba(125,35,82,0.12) 2px, rgba(125,35,82,0.12) 6px),
                         linear-gradient(148deg, #f782bc 0%, #d65394 58%, #e868a8 100%);

          --crayon-white-chalk: radial-gradient(circle at 20% 18%, rgba(255, 255, 255, 0.96), transparent 55%),
                                radial-gradient(circle at 82% 82%, rgba(232, 226, 214, 0.88), transparent 60%),
                                repeating-linear-gradient(6deg, rgba(120,112,98,0.06) 0px, rgba(120,112,98,0.06) 2px, transparent 2px, transparent 5px),
                                linear-gradient(155deg, #fffdf9 0%, #f4efe4 58%, #ebe4d5 100%);
        }

        .crayon-svg-defs {
          position: fixed;
          width: 0;
          height: 0;
          pointer-events: none;
          overflow: hidden;
        }

        * {
          box-sizing: border-box;
        }

        body {
          margin: 0;
          background: var(--crayon-charcoal);
          color: #141211;
          font-family: 'Space Grotesk', -apple-system, BlinkMacSystemFont, sans-serif;
          overflow-x: hidden;
        }

        .crayon-zine-root {
          width: 100%;
          min-height: 100vh;
          background: var(--crayon-charcoal);
          display: flex;
          flex-direction: column;
          position: relative;
        }

        /* Fine paper tooth & smudged wax grain overlay across the whole screen */
        .crayon-zine-root::before {
          content: "";
          position: fixed;
          inset: 0;
          pointer-events: none;
          z-index: 80;
          opacity: 0.24;
          background-image:
            radial-gradient(rgba(255, 255, 255, 0.22) 1px, transparent 0),
            radial-gradient(rgba(15, 14, 13, 0.28) 1px, transparent 0),
            repeating-linear-gradient(14deg, rgba(255, 245, 215, 0.05) 0px, rgba(255, 245, 215, 0.05) 3px, transparent 3px, transparent 9px);
          background-size: 11px 11px, 17px 17px, 100% 100%;
          background-position: 0 0, 5px 7px, 0 0;
          mix-blend-mode: overlay;
        }

        .font-anton {
          font-family: 'Anton', Impact, sans-serif;
          letter-spacing: 0.4px;
          text-transform: uppercase;
        }

        .font-syne {
          font-family: 'Syne', sans-serif;
          font-weight: 800;
        }

        .font-marker {
          font-family: 'Permanent Marker', cursive;
        }

        .font-pixel {
          font-family: 'Silkscreen', monospace;
        }

        /* Smooth progress fill & pulse feedback animations */
        @keyframes crayonPulseGlow {
          0% {
            transform: scale(1);
            box-shadow: 0 0 0 0 rgba(216, 255, 42, 0.75);
          }
          50% {
            transform: scale(1.02);
            box-shadow: 0 0 16px 3px rgba(216, 255, 42, 0.55);
          }
          100% {
            transform: scale(1);
            box-shadow: 0 0 0 0 rgba(216, 255, 42, 0);
          }
        }

        @keyframes achievementPop {
          0% { transform: scale(0.92) rotate(-1deg); }
          60% { transform: scale(1.06) rotate(1.2deg); }
          100% { transform: scale(1) rotate(0deg); }
        }

        .pulse-glow {
          animation: crayonPulseGlow 0.55s cubic-bezier(0.22, 1, 0.36, 1);
        }

        .ach-pop {
          animation: achievementPop 0.42s cubic-bezier(0.22, 1, 0.36, 1);
        }

        .smooth-progress-fill {
          height: 100%;
          transition: width 0.55s cubic-bezier(0.22, 1, 0.36, 1);
          will-change: width;
        }

        /* Crayon-scuffed text helpers */
        .crayon-ink-text {
          background: linear-gradient(135deg, #1b1816 0%, #2d2824 48%, #12100f 100%);
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          filter: url(#wax-crayon-grain);
        }

        .crayon-chalk-white {
          background: linear-gradient(145deg, #ffffff 0%, #efe9d8 52%, #ffffff 100%);
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          filter: url(#wax-crayon-grain);
        }

        .crayon-cobalt-text {
          background: linear-gradient(140deg, #3c64ff 0%, #1938d4 52%, #476eff 100%);
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          text-shadow: 2px 2px 0 rgba(17, 17, 17, 0.28);
          filter: url(#wax-crayon-grain);
        }

        .crayon-crimson-text {
          background: linear-gradient(140deg, #ff4d58 0%, #cf1724 55%, #ff3643 100%);
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          filter: url(#wax-crayon-grain);
        }

        .crayon-sun-text {
          background: linear-gradient(140deg, #fff159 0%, #eab600 55%, #ffe029 100%);
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          filter: url(#wax-crayon-grain);
        }

        .crayon-emerald-text {
          background: linear-gradient(140deg, #49d980 0%, #188a46 58%, #34c46b 100%);
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          filter: url(#wax-crayon-grain);
        }

        .crayon-neon-text {
          background: linear-gradient(140deg, #69ff82 0%, #19ba38 55%, #3be858 100%);
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          filter: url(#wax-crayon-grain);
        }

        /* TOP UTILITY BAR */
        .util-bar {
          background: var(--crayon-charcoal);
          color: #f7f2e7;
          border-bottom: 3px solid #111111;
          padding: 10px 18px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 10px;
          z-index: 30;
          position: relative;
        }

        .util-btn {
          border: 2.5px solid #141211;
          border-radius: 8px 12px 9px 11px / 11px 8px 12px 9px;
          background: var(--crayon-white-chalk);
          color: #141211;
          font-family: 'Space Grotesk', sans-serif;
          font-weight: 700;
          font-size: 11px;
          text-transform: uppercase;
          padding: 6px 12px;
          cursor: pointer;
          box-shadow: 2.5px 2.5px 0 rgba(0, 0, 0, 0.75);
          filter: url(#wax-crayon-grain);
          transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), filter 0.14s ease;
        }

        .util-btn:hover:not(:disabled) {
          background: var(--crayon-lime);
          transform: translate(-1px, -1px) rotate(-0.5deg);
        }

        .util-btn.import-btn {
          background: var(--crayon-teal);
          color: #111614;
        }

        .util-btn.import-btn:hover:not(:disabled) {
          background: var(--crayon-yellow);
        }

        .util-btn.danger {
          background: var(--crayon-red);
          color: #fff8f2;
        }

        .util-btn.danger:hover:not(:disabled) {
          background: var(--crayon-yellow);
          color: #141211;
        }

        .util-btn:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }

        /* FLUSH 3-COLUMN POSTER COLLAGE GRID */
        .collage-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 0;
          width: 100%;
          border-top: 3px solid #111111;
          border-left: 3px solid #111111;
        }

        .poster-panel {
          border-right: 3px solid #111111;
          border-bottom: 3px solid #111111;
          position: relative;
          overflow: hidden;
          display: flex;
          flex-direction: column;
        }

        .poster-span-2 {
          grid-column: span 2;
        }

        .crayon-dots {
          background-image:
            radial-gradient(rgba(17, 17, 17, 0.45) 1.4px, transparent 1.4px),
            radial-gradient(rgba(255, 255, 255, 0.25) 1px, transparent 1px);
          background-size: 8px 8px, 13px 13px;
          background-position: 0 0, 4px 6px;
        }

        .starburst-12 {
          clip-path: polygon(
            50% 0%, 61% 14%, 78% 4%, 81% 21%, 98% 21%, 90% 37%,
            100% 52%, 87% 63%, 95% 80%, 78% 82%, 75% 99%, 59% 89%,
            46% 100%, 36% 86%, 19% 93%, 18% 76%, 1% 72%, 11% 56%,
            0% 41%, 15% 32%, 10% 15%, 27% 17%, 34% 2%
          );
        }

        /* 7-Day Smudged Crayon Multi-Band Activity Columns */
        .weekly-crayon-cols {
          display: grid;
          grid-template-columns: repeat(7, 1fr);
          gap: 6px;
          align-items: end;
          height: 82px;
          padding-top: 4px;
        }

        .weekly-col-wrap {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: flex-end;
          height: 100%;
          gap: 4px;
        }

        .weekly-stack-bar {
          width: 100%;
          max-width: 28px;
          border: 2px solid #141211;
          border-radius: 6px 8px 5px 7px;
          overflow: hidden;
          display: flex;
          flex-direction: column;
          background: var(--crayon-white-chalk);
          filter: url(#wax-crayon-grain);
          transition: height 0.55s cubic-bezier(0.22, 1, 0.36, 1);
        }

        .weekly-band-1 { flex: 1; background: var(--crayon-red); }
        .weekly-band-2 { flex: 1; background: var(--crayon-lavender); }
        .weekly-band-3 { flex: 1; background: var(--crayon-orange); }
        .weekly-band-4 { flex: 1; background: var(--crayon-lime); }

        /* Question Checklist Grid inside Poster 5+6 */
        .bombay-q-grid {
          display: grid;
          grid-template-columns: repeat(10, minmax(0, 1fr));
          gap: 6px;
          position: relative;
          z-index: 3;
        }

        .bombay-q-cell input {
          position: absolute;
          opacity: 0;
          pointer-events: none;
        }

        .bombay-q-cell label {
          display: flex;
          align-items: center;
          justify-content: center;
          height: 38px;
          background: var(--crayon-white-chalk);
          border: 2.5px solid #141211;
          border-radius: 7px 11px 8px 10px / 10px 7px 11px 8px;
          font-size: 11.5px;
          font-weight: 700;
          color: #141211;
          cursor: pointer;
          box-shadow: 2px 2px 0 rgba(17, 17, 17, 0.72);
          filter: url(#wax-crayon-grain);
          transition: transform 0.12s cubic-bezier(0.22, 1, 0.36, 1), background 0.12s ease;
        }

        .bombay-q-cell label:hover {
          background: var(--crayon-yellow);
          transform: translate(-1px, -1px) rotate(-0.8deg);
          box-shadow: 3px 3px 0 rgba(17, 17, 17, 0.85);
        }

        .bombay-q-cell input:checked + label {
          background: var(--crayon-emerald);
          color: #ffffff;
          font-weight: 800;
          transform: scale(0.98);
        }

        .bombay-q-cell input:checked + label::after {
          content: "✓";
          margin-left: 3px;
          font-size: 11px;
        }

        .bombay-q-cell input:focus-visible + label {
          outline: 3px solid #2447f5;
          outline-offset: 2px;
        }

        /* 21-Year Archive Grid inside Poster 8 */
        .loker-year-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 7px;
          position: relative;
          z-index: 3;
        }

        .loker-year-btn {
          text-align: left;
          padding: 7px 9px;
          background: var(--crayon-white-chalk);
          border: 2.5px solid #141211;
          border-radius: 8px 12px 9px 11px / 11px 8px 12px 9px;
          box-shadow: 2px 2px 0 rgba(17, 17, 17, 0.75);
          filter: url(#wax-crayon-grain);
          cursor: pointer;
          transition: transform 0.12s cubic-bezier(0.22, 1, 0.36, 1), background 0.12s ease;
        }

        .loker-year-btn:hover {
          background: var(--crayon-yellow);
          transform: translate(-1px, -1px);
        }

        .loker-year-btn.active-yr {
          background: var(--crayon-blue);
          color: #ffffff;
        }

        /* Custom Modal & Toast */
        .modal-overlay {
          position: fixed;
          inset: 0;
          background: rgba(14, 13, 12, 0.82);
          display: grid;
          place-items: center;
          padding: 16px;
          z-index: 100;
        }

        .toast-pill {
          position: fixed;
          bottom: 20px;
          right: 20px;
          background: var(--crayon-charcoal);
          color: #d8ff2a;
          border: 3px solid #d8ff2a;
          border-radius: 10px 14px 11px 13px / 13px 10px 14px 11px;
          padding: 10px 16px;
          font-weight: 700;
          font-size: 12px;
          text-transform: uppercase;
          box-shadow: 5px 5px 0 rgba(255, 46, 59, 0.85);
          filter: url(#wax-crayon-grain);
          z-index: 95;
        }

        @media (max-width: 1120px) {
          .collage-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .poster-span-2 {
            grid-column: span 2;
          }
        }

        @media (max-width: 740px) {
          .collage-grid {
            grid-template-columns: 1fr;
          }
          .poster-span-2 {
            grid-column: span 1;
          }
          .bombay-q-grid {
            grid-template-columns: repeat(5, minmax(0, 1fr));
          }
        }
      `}</style>

      {/* Hidden File Input for JSON Backup Import */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        onChange={handleImportFileChange}
        style={{ display: "none" }}
        aria-label="Import JSON backup file"
      />

      {/* ====================================================================
          TOP COMPACT WAX-CRAYON UTILITY STRIP
         ==================================================================== */}
      <header className="util-bar">
        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
          <span
            className="font-anton"
            style={{
              background: "var(--crayon-lime)",
              color: "#141211",
              padding: "3px 11px",
              fontSize: "17px",
              letterSpacing: "0.8px",
              border: "2px solid #141211",
              borderRadius: "6px 10px 7px 9px",
              filter: "url(#wax-crayon-grain)",
            }}
          >
            GATE CSE — PYQ QUEST
          </span>
          <span
            style={{
              background: "var(--crayon-yellow)",
              color: "#141211",
              padding: "3px 9px",
              fontSize: "11px",
              fontWeight: 700,
              border: "2px solid #141211",
              borderRadius: "8px 6px 9px 7px",
              filter: "url(#wax-crayon-grain)",
            }}
          >
            2006 — 2026 · 21 YEARS
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <span
            style={{
              background: "var(--crayon-violet)",
              color: "#ffffff",
              border: "2px solid #141211",
              borderRadius: "8px 10px 8px 10px",
              padding: "4px 10px",
              fontSize: "10.5px",
              fontWeight: 700,
              filter: "url(#wax-crayon-grain)",
            }}
          >
            {saveLabel}
          </span>
          <button
            type="button"
            className="util-btn import-btn"
            onClick={() => fileInputRef.current && fileInputRef.current.click()}
          >
            Import Backup
          </button>
          <button type="button" className="util-btn" onClick={handleExportBackup}>
            Export Backup
          </button>
          <button
            type="button"
            className="util-btn danger"
            onClick={() =>
              setConfirmAction({
                type: "reset",
                title: "RESET ENTIRE QUEST?",
                message: "This clears all ticked PYQs, earned XP, missions, and streak history.",
              })
            }
          >
            Reset
          </button>
        </div>
      </header>

      {/* ====================================================================
          FLUSH 3-COLUMN SMUDGED CRAYON POSTER COLLAGE
         ==================================================================== */}
      <main className="collage-grid">
        {/* ==================================================================
            POSTER 1 (Top-Left): TORN-PAPER RIPPED CRAYON COLLAGE
           ================================================================== */}
        <section
          className="poster-panel"
          aria-label="Poster 1: GATE CSE Quest Overview"
          style={{ background: "var(--crayon-charcoal)", justifyContent: "space-between" }}
        >
          {/* Band 1: Smudged Lime + Cobalt Crayon with Grain Dots */}
          <div
            style={{
              background: "var(--crayon-lime)",
              padding: "18px 18px 22px",
              position: "relative",
              borderBottom: "2px solid rgba(17,17,17,0.35)",
            }}
          >
            <div
              className="crayon-dots"
              style={{ position: "absolute", top: 0, right: 0, width: "95px", height: "68px", opacity: 0.55 }}
            />
            <div
              className="font-anton crayon-cobalt-text"
              style={{
                fontSize: "clamp(42px, 4.4vw, 58px)",
                lineHeight: 0.88,
                position: "relative",
                zIndex: 2,
              }}
            >
              GATE CSE
            </div>
            <svg
              viewBox="0 0 400 22"
              preserveAspectRatio="none"
              filter="url(#smudge-stroke-heavy)"
              style={{ position: "absolute", bottom: -1, left: 0, width: "100%", height: "17px", display: "block" }}
            >
              <polygon
                fill="#191716"
                points="0,22 0,8 22,14 45,4 72,15 104,6 135,16 168,5 198,14 234,3 268,15 302,6 336,15 370,4 400,12 400,22"
              />
              <polygon
                fill="#9b6ef3"
                points="0,22 0,13 26,18 52,9 82,19 114,11 146,20 176,10 212,18 244,8 278,19 314,11 348,19 378,9 400,16 400,22"
              />
            </svg>
          </div>

          {/* Band 2: Smudged Violet Crayon Ripped Layer */}
          <div style={{ background: "var(--crayon-violet)", padding: "16px 18px 22px", position: "relative" }}>
            <span
              className="font-marker crayon-crimson-text"
              style={{
                position: "absolute",
                top: "8px",
                right: "14px",
                fontSize: "18px",
                transform: "rotate(-10deg)",
              }}
            >
              ⚡ +10 XP!
            </span>
            <div
              className="font-anton crayon-chalk-white"
              style={{
                fontSize: "clamp(40px, 4.2vw, 54px)",
                lineHeight: 0.9,
              }}
            >
              PYQ QUEST
            </div>
            <svg
              viewBox="0 0 400 22"
              preserveAspectRatio="none"
              filter="url(#smudge-stroke-heavy)"
              style={{ position: "absolute", bottom: -1, left: 0, width: "100%", height: "17px", display: "block" }}
            >
              <polygon
                fill="#f8f3e6"
                points="0,22 0,7 30,15 62,4 95,16 130,6 164,15 196,4 230,15 266,5 298,16 334,6 368,14 400,5 400,22"
              />
              <polygon
                fill="#e62432"
                points="0,22 0,12 34,19 68,9 102,20 138,11 170,19 204,9 238,19 274,10 308,20 342,11 374,18 400,11 400,22"
              />
            </svg>
          </div>

          {/* Band 3: Smudged Crimson Crayon + Era Filters + Animated XP Bar */}
          <div
            style={{
              background: "var(--crayon-red)",
              padding: "16px 18px 18px",
              flex: 1,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              gap: "12px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
              <div
                className="font-anton crayon-sun-text"
                style={{
                  fontSize: "clamp(36px, 3.8vw, 48px)",
                  lineHeight: 0.92,
                }}
              >
                EVERY TICK?
              </div>
              <span
                className="crayon-ink-text"
                style={{
                  background: "var(--crayon-teal)",
                  border: "2.5px solid #141211",
                  borderRadius: "8px 11px 7px 10px",
                  padding: "4px 9px",
                  fontWeight: 800,
                  fontSize: "11px",
                  boxShadow: "3px 3px 0 rgba(17,17,17,0.75)",
                  filter: "url(#wax-crayon-grain)",
                }}
              >
                21 YRS
              </span>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }} role="tablist" aria-label="Era filter">
              {ERAS.map((era) => {
                const active = selectedEra === era.id;
                return (
                  <button
                    key={era.id}
                    type="button"
                    onClick={() => setSelectedEra(era.id)}
                    style={{
                      border: "2px solid #141211",
                      borderRadius: "7px 10px 8px 9px",
                      background: active ? "var(--crayon-charcoal)" : "var(--crayon-white-chalk)",
                      color: active ? "#d8ff2a" : "#141211",
                      padding: "4px 9px",
                      fontSize: "10.5px",
                      fontWeight: 700,
                      cursor: "pointer",
                      boxShadow: "2px 2px 0 rgba(17,17,17,0.75)",
                      filter: "url(#wax-crayon-grain)",
                    }}
                  >
                    {era.label}
                  </button>
                );
              })}
            </div>

            <div
              key={`xp-pulse-${pulseKey.xp}`}
              className={pulseKey.xp > 0 ? "pulse-glow" : ""}
              style={{
                background: "var(--crayon-white-chalk)",
                border: "2.5px solid #141211",
                borderRadius: "9px 12px 8px 11px",
                padding: "7px 10px",
                boxShadow: "3px 3px 0 rgba(17,17,17,0.75)",
                filter: "url(#wax-crayon-grain)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", fontWeight: 700, marginBottom: "4px" }}>
                <span className="crayon-ink-text">LVL {metrics.level} PROGRESS</span>
                <span className="crayon-ink-text">{metrics.currentLevelXP} / 100 XP</span>
              </div>
              <div
                style={{
                  height: "11px",
                  background: "var(--crayon-charcoal)",
                  padding: "1px",
                  borderRadius: "5px",
                  overflow: "hidden",
                }}
              >
                <div
                  className="smooth-progress-fill"
                  style={{
                    width: mountedBars ? `${metrics.currentLevelXP}%` : "0%",
                    background: "var(--crayon-lime)",
                  }}
                />
              </div>
            </div>
          </div>
        </section>

        {/* ==================================================================
            POSTER 2 (Top-Center): SMUDGED CHARCOAL & CRAYON SHARD TELEMETRY
           ================================================================== */}
        <section
          className="poster-panel"
          aria-label="Poster 2: Geometric Explosion Telemetry"
          style={{ background: "var(--crayon-charcoal)", color: "#f8f3e6", padding: "18px", justifyContent: "space-between" }}
        >
          <svg
            viewBox="0 0 360 360"
            preserveAspectRatio="none"
            filter="url(#wax-crayon-grain)"
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0.82, pointerEvents: "none" }}
          >
            <path
              d="M35,28 C95,12 115,68 85,105 C62,135 128,158 158,125 C185,95 225,135 195,185 L220,260 L140,220 Z"
              fill="#efe4cf"
            />
            <polygon points="220,275 160,115 205,105" fill="#ff5a26" />
            <polygon points="220,275 215,85 255,95" fill="#ffe600" />
            <polygon points="220,275 265,115 298,145" fill="#e868a8" />
            <polygon points="220,275 110,185 135,145" fill="#2447f5" />
            <polygon points="220,275 295,185 320,225" fill="#29d9a4" />
            <circle cx="235" cy="272" r="14" fill="#ffe600" stroke="#111" strokeWidth="2" />
            <circle cx="70" cy="175" r="10" fill="#ff5a26" />
            <path d="M40,295 Q95,245 155,295 T275,295 L360,360 L0,360 Z" fill="#efe4cf" />
          </svg>

          <div style={{ position: "relative", zIndex: 2, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span
              style={{
                background: "var(--crayon-charcoal)",
                color: "#d8ff2a",
                border: "2px solid #d8ff2a",
                borderRadius: "7px 10px 8px 9px",
                padding: "3px 9px",
                fontSize: "10.5px",
                fontWeight: 700,
                filter: "url(#wax-crayon-grain)",
              }}
            >
              ✦ LIVE PYQ TELEMETRY
            </span>
            <span className="crayon-sun-text" style={{ fontSize: "11px", fontWeight: 800 }}>
              {metrics.streak}D STREAK
            </span>
          </div>

          <div
            style={{
              position: "relative",
              zIndex: 2,
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "10px",
              margin: "12px 0",
            }}
          >
            <div
              style={{
                background: "var(--crayon-charcoal)",
                border: "2.5px solid #c7f229",
                borderRadius: "8px 12px 9px 11px",
                padding: "10px",
                boxShadow: "3px 3px 0 rgba(199, 242, 41, 0.75)",
                filter: "url(#wax-crayon-grain)",
              }}
            >
              <div style={{ fontSize: "10px", fontWeight: 700, color: "#c7f229" }}>COMPLETED PYQS</div>
              <div className="font-anton crayon-chalk-white" style={{ fontSize: "34px", lineHeight: 1.05 }}>
                {animCompleted.toLocaleString()}
              </div>
              <div style={{ fontSize: "10.5px", color: "#dcd5c5" }}>
                Of {metrics.totalQuestions.toLocaleString()} total
              </div>
            </div>

            <div
              style={{
                background: "var(--crayon-blue)",
                border: "2.5px solid #f8f3e6",
                borderRadius: "11px 8px 12px 9px",
                padding: "10px",
                boxShadow: "3px 3px 0 rgba(248, 243, 230, 0.75)",
                filter: "url(#wax-crayon-grain)",
              }}
            >
              <div style={{ fontSize: "10px", fontWeight: 700, color: "#ffe926" }}>OVERALL %</div>
              <div className="font-anton crayon-chalk-white" style={{ fontSize: "34px", lineHeight: 1.05 }}>
                {animPercentage}%
              </div>
              <div style={{ fontSize: "10.5px", color: "#e6eeff" }}>All active slots</div>
            </div>

            <div
              style={{
                background: "var(--crayon-orange)",
                border: "2.5px solid #141211",
                borderRadius: "9px 11px 8px 12px",
                padding: "10px",
                boxShadow: "3px 3px 0 rgba(17,17,17,0.78)",
                filter: "url(#wax-crayon-grain)",
              }}
            >
              <div className="crayon-ink-text" style={{ fontSize: "10px", fontWeight: 800 }}>TOTAL XP</div>
              <div className="font-anton crayon-ink-text" style={{ fontSize: "34px", lineHeight: 1.05 }}>
                {animXP.toLocaleString()}
              </div>
              <div className="crayon-ink-text" style={{ fontSize: "10.5px", fontWeight: 700 }}>+10 XP / solved</div>
            </div>

            <div
              style={{
                background: "var(--crayon-teal)",
                border: "2.5px solid #141211",
                borderRadius: "12px 9px 11px 8px",
                padding: "10px",
                boxShadow: "3px 3px 0 rgba(17,17,17,0.78)",
                filter: "url(#wax-crayon-grain)",
              }}
            >
              <div className="crayon-ink-text" style={{ fontSize: "10px", fontWeight: 800 }}>YEARS &amp; STREAK</div>
              <div className="font-anton crayon-ink-text" style={{ fontSize: "34px", lineHeight: 1.05 }}>
                {metrics.yearsExplored}/21
              </div>
              <div className="crayon-ink-text" style={{ fontSize: "10.5px", fontWeight: 700 }}>{metrics.streak} days active</div>
            </div>
          </div>

          {/* 7-Day Smudged Crayon Stacked Activity Strip */}
          <div
            style={{
              position: "relative",
              zIndex: 2,
              background: "var(--crayon-paper)",
              color: "#141211",
              border: "2px solid #141211",
              borderRadius: "8px 11px 7px 10px",
              padding: "7px 10px",
              filter: "url(#wax-crayon-grain)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "10px", fontWeight: 800, marginBottom: "3px" }}>
              <span className="crayon-ink-text">7-DAY ACTIVITY</span>
              <span className="crayon-crimson-text">{metrics.recentActiveDays}/7 ACTIVE</span>
            </div>
            <div className="weekly-crayon-cols">
              {metrics.weeklyDays.map((day) => (
                <div key={day.key} className="weekly-col-wrap">
                  <div
                    className="weekly-stack-bar"
                    style={{
                      height: mountedBars ? (day.active ? "54px" : "18px") : "6px",
                    }}
                  >
                    <div className="weekly-band-1" />
                    <div className="weekly-band-2" />
                    <div className="weekly-band-3" />
                    <div className="weekly-band-4" />
                  </div>
                  <span
                    style={{
                      fontSize: "8.5px",
                      fontWeight: 800,
                      background: day.isToday ? "#141211" : "transparent",
                      color: day.isToday ? "#d8ff2a" : "#141211",
                      padding: day.isToday ? "1px 4px" : "0",
                      borderRadius: "4px",
                    }}
                  >
                    {day.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ==================================================================
            POSTER 3 (Top-Right): SMUDGED BAUHAUS CRAYON RANK & LEVEL POSTER
           ================================================================== */}
        <section
          className="poster-panel"
          aria-label="Poster 3: Swiss Bauhaus Rank & Level Poster"
          style={{ background: "var(--crayon-white-chalk)" }}
        >
          <div style={{ display: "grid", gridTemplateColumns: "0.9fr 1.4fr 0.45fr", borderBottom: "3px solid #141211" }}>
            <div
              style={{
                background: "var(--crayon-yellow)",
                borderRight: "3px solid #141211",
                position: "relative",
                minHeight: "125px",
              }}
            >
              <svg
                viewBox="0 0 100 120"
                preserveAspectRatio="none"
                filter="url(#wax-crayon-grain)"
                style={{ width: "100%", height: "100%", display: "block" }}
              >
                <polygon points="0,60 100,0 100,15" fill="#e83820" />
                <polygon points="0,60 100,28 100,44" fill="#e83820" />
                <polygon points="0,60 100,56 100,72" fill="#e83820" />
                <polygon points="0,60 100,84 100,100" fill="#e83820" />
                <polygon points="0,60 100,110 100,120" fill="#e83820" />
              </svg>
            </div>

            <div
              style={{
                background: "var(--crayon-plum)",
                padding: "12px",
                borderRight: "3px solid #141211",
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
              }}
            >
              <div className="font-anton crayon-sun-text" style={{ fontSize: "24px", lineHeight: 0.95 }}>
                21° EDITION
                <br />
                GATE CSE
                <br />
                RANKING
              </div>
            </div>

            <div
              style={{
                background: "var(--crayon-charcoal)",
                color: "#f8f3e6",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                writingMode: "vertical-rl",
                transform: "rotate(180deg)",
                fontSize: "10px",
                fontWeight: 700,
                letterSpacing: "1px",
                padding: "6px 2px",
              }}
            >
              LEVEL &amp; XP SYSTEM
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "0.9fr 1.4fr 0.45fr", borderBottom: "3px solid #141211" }}>
            <div
              style={{
                background: "var(--crayon-blue)",
                borderRight: "3px solid #141211",
                display: "grid",
                placeItems: "center",
                padding: "10px",
              }}
            >
              <svg viewBox="0 0 60 60" width="44" height="44" filter="url(#wax-crayon-grain)">
                <g stroke="#ffe926" strokeWidth="9" strokeLinecap="butt">
                  <line x1="30" y1="4" x2="30" y2="56" />
                  <line x1="4" y1="30" x2="56" y2="30" />
                  <line x1="11" y1="11" x2="49" y2="49" />
                  <line x1="49" y1="11" x2="11" y2="49" />
                </g>
              </svg>
            </div>

            <div
              style={{
                background: "var(--crayon-teal)",
                borderRight: "3px solid #141211",
                position: "relative",
                overflow: "hidden",
                padding: "10px",
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
              }}
            >
              <svg
                viewBox="0 0 160 80"
                filter="url(#wax-crayon-grain)"
                style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0.55 }}
              >
                <circle cx="80" cy="0" r="24" fill="none" stroke="#8658e0" strokeWidth="5" />
                <circle cx="80" cy="0" r="40" fill="none" stroke="#8658e0" strokeWidth="5" />
                <circle cx="80" cy="0" r="56" fill="none" stroke="#8658e0" strokeWidth="5" />
                <circle cx="80" cy="0" r="72" fill="none" stroke="#8658e0" strokeWidth="5" />
              </svg>
              <div className="crayon-ink-text" style={{ position: "relative", zIndex: 2, fontWeight: 800, fontSize: "11px", textTransform: "uppercase" }}>
                {getRankTitle(metrics.level)}
              </div>
              <div className="font-anton crayon-ink-text" style={{ position: "relative", zIndex: 2, fontSize: "26px", lineHeight: 1 }}>
                LVL {String(metrics.level).padStart(2, "0")}
              </div>
            </div>

            <div className="crayon-ink-text" style={{ background: "var(--crayon-white-chalk)", display: "grid", placeItems: "center", fontSize: "28px", fontWeight: 900 }}>
              ↘
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "0.9fr 1fr 0.85fr", flex: 1 }}>
            <div style={{ background: "var(--crayon-white-chalk)", borderRight: "3px solid #141211", padding: "10px", display: "flex", flexDirection: "column", justifyContent: "center" }}>
              <div className="font-anton crayon-ink-text" style={{ fontSize: "22px", lineHeight: 0.95 }}>
                2006
                <br />
                TO 26
              </div>
              <div className="crayon-ink-text" style={{ fontSize: "9.5px", fontWeight: 700, marginTop: "4px" }}>ACTIVE SYLLABUS</div>
            </div>

            <div style={{ background: "var(--crayon-red)", borderRight: "3px solid #141211", padding: "10px", display: "flex", flexDirection: "column", justifyContent: "center" }}>
              <div className="crayon-chalk-white" style={{ fontSize: "9.5px", fontWeight: 700 }}>NEXT LEVEL</div>
              <div className="font-anton crayon-chalk-white" style={{ fontSize: "22px", lineHeight: 1.05 }}>
                {100 - metrics.currentLevelXP} XP
              </div>
              <div className="crayon-chalk-white" style={{ fontSize: "9.5px", fontWeight: 700 }}>TO LVL {metrics.level + 1}</div>
            </div>

            <div style={{ background: "var(--crayon-lavender)", padding: "10px", display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", textAlign: "center" }}>
              <div className="crayon-ink-text" style={{ fontSize: "9.5px", fontWeight: 800 }}>CLAIMED</div>
              <div className="font-anton crayon-cobalt-text" style={{ fontSize: "22px", lineHeight: 1.05 }}>
                {metrics.effectiveClaimedIds.length}/{MISSION_DEFS.length}
              </div>
              <div className="crayon-ink-text" style={{ fontSize: "9.5px", fontWeight: 700 }}>MISSIONS</div>
            </div>
          </div>
        </section>

        {/* ==================================================================
            POSTER 4 (Middle-Left): SMUDGED VERMILION & PINK CRAYON SELECTOR
           ================================================================== */}
        <section
          className="poster-panel"
          aria-label="Poster 4: Year and Paper Selector"
          style={{
            background: "linear-gradient(90deg, #e84814 0%, #ff5e24 64%, #e868a8 64%, #f782bc 100%)",
            padding: "20px",
            justifyContent: "space-between",
            gap: "16px",
          }}
        >
          <div
            className="crayon-dots"
            style={{ position: "absolute", inset: 0, opacity: 0.14, pointerEvents: "none" }}
          />

          <div style={{ position: "relative", zIndex: 2 }}>
            <div
              className="font-syne crayon-ink-text"
              style={{
                fontSize: "clamp(46px, 5vw, 66px)",
                lineHeight: 0.88,
                letterSpacing: "-2.5px",
              }}
            >
              pyq
              <br />
              quest
            </div>
          </div>

          <div style={{ position: "relative", zIndex: 2, padding: "16px 14px" }}>
            <svg
              viewBox="0 0 300 210"
              preserveAspectRatio="none"
              filter="url(#wax-crayon-grain)"
              style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
            >
              <path
                d="M35,25 C85,-5 165,10 235,22 C285,30 305,85 280,135 C255,185 185,205 110,195 C45,185 -10,145 10,85 C20,55 15,38 35,25 Z"
                fill="#5f701d"
              />
            </svg>

            <div style={{ position: "relative", zIndex: 2, display: "flex", flexDirection: "column", gap: "10px" }}>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <select
                  aria-label="Select GATE year"
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  style={{
                    flex: 1,
                    minWidth: "100px",
                    background: "var(--crayon-yellow)",
                    color: "#141211",
                    border: "2.5px solid #141211",
                    borderRadius: "8px 11px 7px 10px",
                    padding: "8px 12px",
                    fontWeight: 800,
                    fontSize: "14px",
                    boxShadow: "3px 3px 0 rgba(17,17,17,0.78)",
                    filter: "url(#wax-crayon-grain)",
                    cursor: "pointer",
                  }}
                >
                  {filteredYearsDesc.map((yr) => (
                    <option key={yr} value={yr}>
                      YEAR {yr}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Select paper set"
                  value={selectedPaper}
                  onChange={(e) => setSelectedPaper(e.target.value)}
                  style={{
                    flex: 1,
                    minWidth: "100px",
                    background: "var(--crayon-white-chalk)",
                    color: "#141211",
                    border: "2.5px solid #141211",
                    borderRadius: "10px 7px 11px 8px",
                    padding: "8px 12px",
                    fontWeight: 800,
                    fontSize: "14px",
                    boxShadow: "3px 3px 0 rgba(17,17,17,0.78)",
                    filter: "url(#wax-crayon-grain)",
                    cursor: "pointer",
                  }}
                >
                  {papersForYear.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="util-btn"
                  disabled={hasSet2}
                  onClick={handleAddSet2}
                  style={{
                    flex: 1,
                    background: hasSet2 ? "var(--crayon-paper)" : "var(--crayon-lime)",
                    padding: "8px 10px",
                    fontSize: "11.5px",
                  }}
                >
                  {hasSet2 ? "✓ Set 2 Added" : "+ Add Set 2"}
                </button>
                <button
                  type="button"
                  className="util-btn"
                  onClick={() =>
                    setConfirmAction({
                      type: "clear",
                      title: `CLEAR ${selectedYear} ${selectedPaper}?`,
                      message: "All ticked questions in this paper will be reset to pending.",
                    })
                  }
                  style={{ flex: 1, padding: "8px 10px", fontSize: "11.5px" }}
                >
                  Clear Ticks
                </button>
              </div>
            </div>
          </div>

          <div style={{ position: "relative", zIndex: 2 }}>
            <div
              className="font-syne crayon-sun-text"
              style={{
                fontSize: "clamp(28px, 3.2vw, 38px)",
                lineHeight: 0.94,
                letterSpacing: "-1.5px",
              }}
            >
              active paper
              <br />
              {animPaperCompleted}/{metrics.currentPaperTotal} solved
            </div>
            <div
              className="crayon-ink-text"
              style={{
                marginTop: "6px",
                fontSize: "10px",
                fontWeight: 800,
                letterSpacing: "3px",
                textTransform: "uppercase",
              }}
            >
              {selectedYear} · {selectedPaper}
            </div>
          </div>
        </section>

        {/* ==================================================================
            POSTER 5 & 6 (Middle-Center + Middle-Right spanning 2 cols):
            SMUDGED CRAYON QUESTION CHECKLIST
           ================================================================== */}
        <section
          ref={checklistSectionRef}
          className="poster-panel poster-span-2"
          aria-label="Poster 5 and 6: Question Checklist"
          style={{ background: "var(--crayon-paper)", padding: "22px 24px", justifyContent: "space-between" }}
        >
          <svg
            viewBox="0 0 400 400"
            filter="url(#wax-crayon-grain)"
            style={{
              position: "absolute",
              top: "50%",
              left: "52%",
              transform: "translate(-50%, -50%)",
              width: "min(440px, 85%)",
              height: "min(440px, 85%)",
              opacity: 0.25,
              pointerEvents: "none",
              zIndex: 1,
            }}
          >
            <path
              d="M200,25 C225,25 222,95 248,108 C275,120 335,70 352,92 C370,115 305,165 312,195 C318,225 388,242 380,270 C372,298 302,272 280,295 C258,318 288,382 260,390 C232,398 212,330 182,330 C152,330 125,395 98,382 C72,370 112,308 92,285 C72,262 12,285 6,256 C0,228 68,215 75,185 C82,155 22,108 42,85 C62,62 118,118 145,105 C172,92 175,25 200,25 Z"
              fill="#28a75b"
            />
          </svg>

          <div
            style={{
              position: "relative",
              zIndex: 3,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              flexWrap: "wrap",
              gap: "12px",
              marginBottom: "14px",
            }}
          >
            <div>
              <h2
                className="crayon-ink-text"
                style={{
                  margin: 0,
                  fontFamily: "'Space Grotesk', sans-serif",
                  fontWeight: 700,
                  fontSize: "clamp(24px, 3vw, 34px)",
                  lineHeight: 0.96,
                  letterSpacing: "-1px",
                  textTransform: "uppercase",
                }}
              >
                THE GATE CSE
                <br />
                ARCHIVE OF <span className="crayon-emerald-text">*</span>
                <br />
                {metrics.currentPaperTotal} QUESTIONS
              </h2>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "14px", flexWrap: "wrap" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
                <span
                  className="crayon-ink-text"
                  style={{
                    background: "var(--crayon-emerald)",
                    border: "2.5px solid #141211",
                    borderRadius: "999px",
                    padding: "4px 12px",
                    fontSize: "11px",
                    fontWeight: 800,
                    transform: "rotate(-3deg)",
                    filter: "url(#wax-crayon-grain)",
                  }}
                >
                  +10 XP / TICK →
                </span>
                <span
                  className="crayon-chalk-white"
                  style={{
                    background: "var(--crayon-emerald)",
                    border: "2.5px solid #141211",
                    borderRadius: "999px",
                    padding: "3px 12px",
                    fontSize: "10.5px",
                    fontWeight: 800,
                    transform: "rotate(2deg)",
                    textAlign: "center",
                    filter: "url(#wax-crayon-grain)",
                  }}
                >
                  {selectedPaper.toUpperCase()}
                </span>
              </div>

              <div
                className="font-pixel crayon-ink-text"
                style={{
                  fontSize: "26px",
                  lineHeight: 0.95,
                  fontWeight: 700,
                  borderLeft: "3px solid #141211",
                  paddingLeft: "10px",
                }}
              >
                {yearTop2}—
                <br />
                {yearBot2}
              </div>
            </div>
          </div>

          {/* Animated Paper Progress Bar */}
          <div
            key={`paper-pulse-${pulseKey.paper}`}
            className={pulseKey.paper > 0 ? "pulse-glow" : ""}
            style={{ position: "relative", zIndex: 3, marginBottom: "10px" }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11.5px", fontWeight: 700, marginBottom: "4px" }}>
              <span className="crayon-ink-text">
                01 / QUESTION CHECKLIST ({selectedYear} · {selectedPaper})
              </span>
              <span className="crayon-ink-text">
                {metrics.currentPaperCompleted} / {metrics.currentPaperTotal} COMPLETED ({Math.round(paperPct)}%)
              </span>
            </div>
            <div
              style={{
                height: "11px",
                background: "var(--crayon-white-chalk)",
                border: "2px solid #141211",
                borderRadius: "6px",
                overflow: "hidden",
                filter: "url(#wax-crayon-grain)",
              }}
            >
              <div
                className="smooth-progress-fill"
                style={{
                  width: mountedBars ? `${paperPct}%` : "0%",
                  background: "var(--crayon-emerald)",
                }}
              />
            </div>
          </div>

          <div className="bombay-q-grid">
            {Array.from({ length: metrics.currentPaperTotal }, (_, i) => i + 1).map((qNum) => {
              const inputId = `bombay-q-${selectedYear}-${selectedPaper}-${qNum}`;
              const checked = Boolean(data.completed[`${selectedYear}|${selectedPaper}|${qNum}`]);
              return (
                <div className="bombay-q-cell" key={qNum}>
                  <input
                    id={inputId}
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => handleToggleQuestion(qNum, e.target.checked)}
                  />
                  <label htmlFor={inputId} title={`${selectedYear} ${selectedPaper} Q${qNum}`}>
                    Q{qNum}
                  </label>
                </div>
              );
            })}
          </div>

          <div
            className="crayon-ink-text"
            style={{
              position: "relative",
              zIndex: 3,
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              gap: "12px",
              marginTop: "12px",
              paddingTop: "8px",
              borderTop: "2px dashed #141211",
              fontSize: "11px",
              fontWeight: 700,
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
              <i
                style={{
                  width: "11px",
                  height: "11px",
                  background: "var(--crayon-emerald)",
                  border: "2px solid #141211",
                  display: "inline-block",
                }}
              />
              COMPLETED &amp; ANALYSED
            </span>
            <span>EMPTY = PENDING · CLICK AGAIN TO UNDO</span>
          </div>
        </section>

        {/* ==================================================================
            POSTER 7 (Bottom-Left): SMUDGED ICE-BLUE & NEON-GREEN MISSIONS
           ================================================================== */}
        <section
          className="poster-panel"
          aria-label="Poster 7: Quest Missions and Achievements"
          style={{ background: "var(--crayon-charcoal)" }}
        >
          <div
            style={{
              background: "var(--crayon-ice-blue)",
              padding: "18px",
              position: "relative",
              borderBottom: "3px solid #141211",
              overflow: "hidden",
            }}
          >
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              filter="url(#wax-crayon-grain)"
              style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
            >
              <polygon points="0,0 24,50 0,100" fill="#e83820" />
              <polygon points="100,0 76,50 100,100" fill="#e83820" />
            </svg>

            <div style={{ position: "relative", zIndex: 2 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                <span
                  className="crayon-chalk-white"
                  style={{
                    background: "var(--crayon-orange)",
                    border: "2px solid #141211",
                    borderRadius: "7px 10px 8px 9px",
                    padding: "2px 9px",
                    fontSize: "10.5px",
                    fontWeight: 800,
                    filter: "url(#wax-crayon-grain)",
                  }}
                >
                  QUEST MISSIONS
                </span>
                <span
                  className="crayon-sun-text"
                  style={{
                    background: "var(--crayon-charcoal)",
                    borderRadius: "7px 9px 7px 9px",
                    padding: "2px 9px",
                    fontSize: "10.5px",
                    fontWeight: 700,
                    filter: "url(#wax-crayon-grain)",
                  }}
                >
                  {metrics.effectiveClaimedIds.length} / {MISSION_DEFS.length} DONE
                </span>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                {MISSION_DEFS.map((m) => {
                  const done = metrics.effectiveClaimedIds.includes(m.id);
                  return (
                    <div
                      key={m.id}
                      className={done ? "ach-pop" : ""}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        background: done ? "var(--crayon-lime)" : "var(--crayon-white-chalk)",
                        border: "2px solid #141211",
                        borderRadius: "8px 11px 8px 10px",
                        padding: "6px 9px",
                        boxShadow: "2px 2px 0 rgba(17,17,17,0.75)",
                        filter: "url(#wax-crayon-grain)",
                      }}
                    >
                      <span
                        className="crayon-sun-text"
                        style={{
                          width: "24px",
                          height: "24px",
                          background: "var(--crayon-charcoal)",
                          borderRadius: "6px",
                          display: "grid",
                          placeItems: "center",
                          fontSize: "12px",
                          flexShrink: 0,
                        }}
                      >
                        {m.glyph}
                      </span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="crayon-ink-text" style={{ fontSize: "11px", fontWeight: 800, textTransform: "uppercase" }}>
                          {m.title}
                        </div>
                        <div style={{ fontSize: "10px", color: "#38332f" }}>{m.description}</div>
                      </div>
                      <span
                        style={{
                          background: done ? "var(--crayon-charcoal)" : "var(--crayon-yellow)",
                          color: done ? "#d8ff2a" : "#141211",
                          border: "1.5px solid #141211",
                          borderRadius: "6px",
                          padding: "2px 6px",
                          fontSize: "10px",
                          fontWeight: 800,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {done ? "✓" : `+${m.reward}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div
            style={{
              background: "var(--crayon-charcoal)",
              padding: "18px",
              flex: 1,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              gap: "12px",
            }}
          >
            <div
              className="font-anton crayon-neon-text"
              style={{
                fontSize: "clamp(32px, 3.4vw, 42px)",
                lineHeight: 0.9,
                letterSpacing: "1px",
              }}
            >
              SOLVE
              <br />
              WITHOUT
              <br />
              LIMITS.
            </div>

            <div>
              <div className="crayon-chalk-white" style={{ fontSize: "10.5px", fontWeight: 700, marginBottom: "7px", letterSpacing: "0.8px" }}>
                ★ UNLOCKED ACHIEVEMENTS ({achievementsList.filter((a) => a.unlocked).length}/{achievementsList.length})
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {achievementsList.map((ach) => (
                  <span
                    key={ach.label}
                    className={ach.unlocked ? "ach-pop" : ""}
                    style={{
                      border: `2px solid ${ach.unlocked ? "#45eb64" : "#555"}`,
                      borderRadius: "7px 10px 8px 9px",
                      background: ach.unlocked ? "var(--crayon-neon-green)" : "var(--crayon-charcoal)",
                      color: ach.unlocked ? "#111612" : "#9c9588",
                      padding: "4px 8px",
                      fontSize: "10.5px",
                      fontWeight: 800,
                      textTransform: "uppercase",
                      filter: "url(#wax-crayon-grain)",
                    }}
                  >
                    {ach.unlocked ? `✓ ${ach.badge} ` : `◇ ${ach.badge} `}
                    {ach.label}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ==================================================================
            POSTER 8 (Bottom-Center): SMUDGED ACID-LIME STARBURST 21-YR ARCHIVE
           ================================================================== */}
        <section
          className="poster-panel"
          aria-label="Poster 8: 21-Year Archive Starburst"
          style={{ background: "var(--crayon-paper)", padding: "18px", justifyContent: "space-between" }}
        >
          <div
            className="starburst-12"
            style={{
              position: "absolute",
              inset: "12px",
              background: "var(--crayon-lime)",
              filter: "url(#wax-crayon-grain)",
              pointerEvents: "none",
              zIndex: 1,
            }}
          />

          <div style={{ position: "relative", zIndex: 3, display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px" }}>
            <div>
              <div
                className="font-anton crayon-chalk-white"
                style={{
                  display: "inline-block",
                  background: "var(--crayon-pink)",
                  border: "2.5px solid #141211",
                  borderRadius: "8px 12px 9px 11px",
                  padding: "3px 10px",
                  fontSize: "20px",
                  transform: "rotate(-2deg)",
                  boxShadow: "3px 3px 0 rgba(17,17,17,0.78)",
                  filter: "url(#wax-crayon-grain)",
                }}
              >
                02 / 21-YEAR
              </div>
              <br />
              <div
                className="font-anton crayon-chalk-white"
                style={{
                  display: "inline-block",
                  background: "var(--crayon-blue)",
                  border: "2.5px solid #141211",
                  borderRadius: "10px 8px 11px 7px",
                  padding: "3px 10px",
                  fontSize: "20px",
                  marginTop: "4px",
                  transform: "rotate(1.5deg)",
                  boxShadow: "3px 3px 0 rgba(17,17,17,0.78)",
                  filter: "url(#wax-crayon-grain)",
                }}
              >
                PYQ ARCHIVE
              </div>
            </div>

            <div
              style={{
                width: "64px",
                height: "64px",
                borderRadius: "50%",
                background: "var(--crayon-blue)",
                color: "#fff",
                border: "2.5px solid #141211",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: "'Anton', sans-serif",
                fontSize: "12px",
                lineHeight: 1.05,
                transform: "rotate(10deg)",
                boxShadow: "3px 3px 0 rgba(17,17,17,0.78)",
                filter: "url(#wax-crayon-grain)",
                flexShrink: 0,
              }}
            >
              <span>ACTIVE</span>
              <span className="crayon-sun-text" style={{ fontSize: "15px" }}>
                {metrics.yearsExplored}/21
              </span>
            </div>
          </div>

          <div className="loker-year-grid" style={{ margin: "12px 0" }}>
            {filteredYearsDesc.map((yr) => {
              const done = metrics.perYearCompleted[yr] || 0;
              const tot = metrics.perYearTotal[yr] || DEFAULT_QUESTIONS;
              const pct = tot > 0 ? Math.min(100, (done / tot) * 100) : 0;
              const isSel = yr === selectedYear;
              const paperCount = Object.keys(data.papers).filter((k) => k.startsWith(`${yr}|`)).length;

              return (
                <button
                  key={yr}
                  type="button"
                  onClick={() => handleSelectYearTile(yr)}
                  className={`loker-year-btn ${isSel ? "active-yr" : ""}`}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                    <span className="font-anton" style={{ fontSize: "16px", lineHeight: 1 }}>
                      {yr}
                    </span>
                    <span style={{ fontSize: "9.5px", fontWeight: 800 }}>
                      {done}/{tot}
                    </span>
                  </div>
                  <div
                    style={{
                      height: "5px",
                      background: isSel ? "#141211" : "#dfd7c6",
                      border: "1px solid #141211",
                      marginTop: "5px",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      className="smooth-progress-fill"
                      style={{
                        width: mountedBars ? `${pct}%` : "0%",
                        background: isSel ? "#ffe926" : "#e868a8",
                      }}
                    />
                  </div>
                  <div style={{ fontSize: "8.5px", fontWeight: 700, marginTop: "3px", opacity: 0.9 }}>
                    {paperCount} PAPER{paperCount > 1 ? "S" : ""}
                  </div>
                </button>
              );
            })}
          </div>

          <div
            style={{
              position: "relative",
              zIndex: 3,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              fontSize: "10.5px",
              fontWeight: 800,
              background: "var(--crayon-white-chalk)",
              border: "2px solid #141211",
              borderRadius: "8px 11px 7px 10px",
              padding: "5px 9px",
              filter: "url(#wax-crayon-grain)",
            }}
          >
            <span className="crayon-ink-text">CLICK ANY YEAR TO OPEN PAPER</span>
            <span className="crayon-crimson-text">2006–2026</span>
          </div>
        </section>

        {/* ==================================================================
            POSTER 9 (Bottom-Right): SMUDGED CRAYON ANALYTICS & SUMMARY
           ================================================================== */}
        <section
          className="poster-panel"
          aria-label="Poster 9: Year-wise Progress and Performance Summary"
          style={{ background: "var(--crayon-charcoal)" }}
        >
          <div style={{ background: "var(--crayon-paper)", padding: "16px 18px", borderBottom: "3px solid #141211" }}>
            <div style={{ textAlign: "center", marginBottom: "8px" }}>
              <span className="font-marker crayon-ink-text" style={{ fontSize: "16px" }}>
                Keep Your Streak
              </span>
              <div
                className="font-anton"
                style={{
                  display: "flex",
                  justifyContent: "center",
                  flexWrap: "wrap",
                  gap: "4px",
                  fontSize: "21px",
                  lineHeight: 1,
                  marginTop: "5px",
                }}
              >
                <span style={{ background: "var(--crayon-yellow)", border: "1.5px solid #141211", borderRadius: "5px 8px 6px 7px", padding: "2px 6px", filter: "url(#wax-crayon-grain)" }}>
                  03
                </span>
                <span className="crayon-chalk-white" style={{ background: "var(--crayon-blue)", border: "1.5px solid #141211", borderRadius: "7px 5px 8px 6px", padding: "2px 6px", filter: "url(#wax-crayon-grain)" }}>
                  YEAR
                </span>
                <span className="crayon-chalk-white" style={{ background: "var(--crayon-red)", border: "1.5px solid #141211", borderRadius: "6px 8px 5px 7px", padding: "2px 6px", filter: "url(#wax-crayon-grain)" }}>
                  BY
                </span>
                <span style={{ background: "var(--crayon-lime)", border: "1.5px solid #141211", borderRadius: "8px 6px 7px 5px", padding: "2px 6px", filter: "url(#wax-crayon-grain)" }}>
                  YEAR
                </span>
                <span style={{ background: "var(--crayon-lavender)", border: "1.5px solid #141211", borderRadius: "6px 7px 8px 5px", padding: "2px 6px", filter: "url(#wax-crayon-grain)" }}>
                  STATS
                </span>
              </div>
            </div>

            <div style={{ maxHeight: "175px", overflowY: "auto", paddingRight: "4px" }}>
              {YEARS.slice()
                .reverse()
                .map((yr) => {
                  const done = metrics.perYearCompleted[yr] || 0;
                  const tot = metrics.perYearTotal[yr] || DEFAULT_QUESTIONS;
                  const pct = tot > 0 ? (done / tot) * 100 : 0;
                  return (
                    <div
                      key={yr}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "42px 1fr 30px",
                        alignItems: "center",
                        gap: "8px",
                        margin: "5px 0",
                        fontSize: "11px",
                        fontWeight: 700,
                      }}
                    >
                      <span className="crayon-ink-text">{yr}</span>
                      <div
                        style={{
                          height: "8px",
                          background: "var(--crayon-white-chalk)",
                          border: "1.5px solid #141211",
                          borderRadius: "4px",
                          overflow: "hidden",
                          filter: "url(#wax-crayon-grain)",
                        }}
                      >
                        <div
                          className="smooth-progress-fill"
                          style={{
                            width: mountedBars ? `${pct}%` : "0%",
                            background: "var(--crayon-blue)",
                          }}
                        />
                      </div>
                      <span className="crayon-ink-text" style={{ textAlign: "right" }}>{done}</span>
                    </div>
                  );
                })}
            </div>
          </div>

          <div
            style={{
              background: "var(--crayon-charcoal)",
              padding: "16px 18px",
              flex: 1,
              position: "relative",
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              gap: "10px",
            }}
          >
            <svg
              viewBox="0 0 100 100"
              filter="url(#wax-crayon-grain)"
              style={{ position: "absolute", top: -18, left: -18, width: "86px", height: "86px", pointerEvents: "none" }}
            >
              <polygon
                fill="#ff5a26"
                points="50,0 60,32 95,18 70,46 100,68 65,68 74,100 46,75 20,98 30,64 0,56 32,40 16,10 44,28"
              />
            </svg>

            <div style={{ position: "relative", zIndex: 2, paddingLeft: "36px" }}>
              <div className="font-anton crayon-chalk-white" style={{ fontSize: "23px", lineHeight: 0.96, letterSpacing: "0.5px" }}>
                PERFORMANCE
                <br />
                SUMMARY
              </div>
            </div>

            <div style={{ position: "relative", zIndex: 2, display: "flex", flexDirection: "column", gap: "8px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "78px 1fr 42px", alignItems: "center", gap: "8px", fontSize: "11px", fontWeight: 700 }}>
                <span className="crayon-sun-text">COMPLETED</span>
                <div style={{ height: "10px", background: "#262321", border: "1.5px solid #f8f3e6", borderRadius: "4px", overflow: "hidden" }}>
                  <div
                    className="smooth-progress-fill"
                    style={{
                      width: mountedBars ? `${metrics.percentage}%` : "0%",
                      background: "var(--crayon-lime)",
                    }}
                  />
                </div>
                <span className="crayon-chalk-white" style={{ textAlign: "right" }}>{metrics.allCompleted}</span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "78px 1fr 42px", alignItems: "center", gap: "8px", fontSize: "11px", fontWeight: 700 }}>
                <span className="crayon-chalk-white">REMAINING</span>
                <div style={{ height: "10px", background: "#262321", border: "1.5px solid #f8f3e6", borderRadius: "4px", overflow: "hidden" }}>
                  <div
                    className="smooth-progress-fill"
                    style={{
                      width: mountedBars ? `${100 - metrics.percentage}%` : "0%",
                      background: "var(--crayon-lavender)",
                    }}
                  />
                </div>
                <span className="crayon-chalk-white" style={{ textAlign: "right" }}>{remainingCount}</span>
              </div>

              <div
                key={`streak-pulse-${pulseKey.streak}`}
                className={pulseKey.streak > 0 ? "pulse-glow" : ""}
                style={{ display: "grid", gridTemplateColumns: "78px 1fr 42px", alignItems: "center", gap: "8px", fontSize: "11px", fontWeight: 700 }}
              >
                <span className="crayon-emerald-text">STREAK</span>
                <div style={{ height: "10px", background: "#262321", border: "1.5px solid #f8f3e6", borderRadius: "4px", overflow: "hidden" }}>
                  <div
                    className="smooth-progress-fill"
                    style={{
                      width: mountedBars ? `${Math.min(100, (metrics.streak / 7) * 100)}%` : "0%",
                      background: "var(--crayon-orange)",
                    }}
                  />
                </div>
                <span className="crayon-chalk-white" style={{ textAlign: "right" }}>{metrics.streak}d</span>
              </div>
            </div>

            <div
              className="crayon-chalk-white"
              style={{ position: "relative", zIndex: 2, fontSize: "10px", borderTop: "1px dashed #555", paddingTop: "6px" }}
            >
              Auto-saved locally in browser storage. Import or export JSON backup anytime.
            </div>
          </div>
        </section>
      </main>

      {/* ====================================================================
          CUSTOM CONFIRMATION MODAL
         ==================================================================== */}
      {confirmAction && (
        <div className="modal-overlay" role="dialog" aria-modal="true">
          <div
            style={{
              background: "var(--crayon-yellow)",
              border: "3px solid #141211",
              borderRadius: "12px 16px 11px 15px",
              boxShadow: "6px 6px 0 rgba(17,17,17,0.85)",
              filter: "url(#wax-crayon-grain)",
              padding: "20px",
              maxWidth: "390px",
              width: "100%",
            }}
          >
            <div className="font-anton crayon-ink-text" style={{ fontSize: "24px", marginBottom: "8px" }}>
              {confirmAction.title}
            </div>
            <p className="crayon-ink-text" style={{ fontSize: "13px", fontWeight: 700, marginBottom: "16px" }}>
              {confirmAction.message}
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
              <button type="button" className="util-btn" onClick={() => setConfirmAction(null)}>
                Cancel
              </button>
              <button type="button" className="util-btn danger" onClick={handleConfirmedAction}>
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          TOAST NOTIFICATION
         ==================================================================== */}
      {toast && (
        <div className="toast-pill" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}