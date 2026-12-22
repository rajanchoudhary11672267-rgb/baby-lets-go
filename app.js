"use strict";

/* =========================================
   BABY LETS GO - MAIN APP
========================================= */

const STORAGE = {
  expenses: "babyLetsGoExpenses",
  workouts: "babyLetsGoWorkouts",
  study: "babyLetsGoStudySessions",
  time: "babyLetsGoTimeEntries",
  habits: "babyLetsGoHabits",
  habitChecks: "babyLetsGoHabitChecks",
  weightLogs: "babyLetsGoWeightLogs"
};

/* =========================================
   COMMON FUNCTIONS
========================================= */

function todayString() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function currentMonth() {
  return todayString().slice(0, 7);
}

function money(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(Number(value) || 0);
}

function hours(minutes) {
  return `${Number(((Number(minutes) || 0) / 60).toFixed(2))} hrs`;
}

function makeId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[ch]);
}

function loadData(key, fallback = []) {
  const raw = localStorage.getItem(key);
  if (raw === null) return fallback;

  try {
    const value = JSON.parse(raw);

    if (
      key === STORAGE.habitChecks
        ? value && typeof value === "object" && !Array.isArray(value)
        : Array.isArray(value)
    ) {
      return value;
    }

    localStorage.setItem(`${key}.recovery.${Date.now()}`, raw);
    console.error(`Invalid data format for ${key}. A recovery copy was attempted.`);
    return fallback;
  } catch (error) {
    try {
      localStorage.setItem(`${key}.recovery.${Date.now()}`, raw);
    } catch (_) {}

    console.error(`Could not read ${key}.`, error);
    return fallback;
  }
}

function saveData(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    queueCloudSync(key, value);
    return true;
  } catch (error) {
    console.error(`Could not save ${key}:`, error);
    alert("Could not save your data. Export a backup and check browser storage space.");
    return false;
  }
}

function setDefaultDates() {
  ["expenseDate", "gymDate", "weightDate", "studyDate", "timeDate"].forEach(id => {
    const element = document.getElementById(id);
    if (element && !element.value) element.value = todayString();
  });
}

function sum(items, field) {
  return items.reduce(
    (total, item) => total + (Number(item[field]) || 0),
    0
  );
}

function removeById(collection, key, id, render) {
  const index = collection.findIndex(
    item => String(item.id) === String(id)
  );

  if (index === -1) return;

  const removed = collection.splice(index, 1)[0];

  if (!saveData(key, collection)) {
    collection.splice(index, 0, removed);
    return;
  }

  render();
  refreshDashboard();
}

/* =========================================
   LOAD DATA
========================================= */

let expenses = loadData(STORAGE.expenses);
let workouts = loadData(STORAGE.workouts);
let studySessions = loadData(STORAGE.study);
let timeEntries = loadData(STORAGE.time);
let habits = loadData(STORAGE.habits);
let habitChecks = loadData(STORAGE.habitChecks, {});
let weightLogs = loadData(STORAGE.weightLogs);

/* =========================================
   NAVIGATION
========================================= */

const navLinks = document.querySelectorAll(".nav-link");
const pages = document.querySelectorAll(".page");
const pageTitle = document.getElementById("pageTitle");
const sidebar = document.getElementById("sidebar");
const overlay = document.getElementById("overlay");

function closeSidebar() {
  sidebar?.classList.remove("open");
  overlay?.classList.remove("show");
}

function showPage(pageName) {
  const target = document.getElementById(pageName);
  if (!target) return;

  pages.forEach(page => {
    page.classList.toggle("active-page", page === target);
  });

  navLinks.forEach(link => {
    link.classList.toggle("active", link.dataset.page === pageName);
  });

  const active = [...navLinks].find(
    link => link.dataset.page === pageName
  );

  if (pageTitle) {
    pageTitle.textContent = active
      ? active.textContent.trim()
      : "Dashboard";
  }

  history.replaceState(null, "", `#${pageName}`);
  closeSidebar();
}

navLinks.forEach(link => {
  link.addEventListener("click", event => {
    event.preventDefault();
    showPage(link.dataset.page);
  });
});

document.querySelectorAll("[data-page-link]").forEach(link => {
  link.addEventListener("click", event => {
    event.preventDefault();
    showPage(link.dataset.pageLink);
  });
});

document.getElementById("menuToggle")?.addEventListener("click", () => {
  sidebar?.classList.add("open");
  overlay?.classList.add("show");
});

overlay?.addEventListener("click", closeSidebar);

const initialPage = location.hash.slice(1);

showPage(
  document.getElementById(initialPage)
    ? initialPage
    : "dashboard"
);

/* =========================================
   EXPENSE TRACKER
========================================= */

const expenseForm = document.getElementById("expenseForm");

expenseForm.addEventListener("submit", event => {
  event.preventDefault();

  const amount = Number(
    document.getElementById("expenseAmount").value
  );

  if (!Number.isFinite(amount) || amount <= 0) {
    alert("Enter a valid amount.");
    return;
  }

  const item = {
    id: makeId(),
    amount,
    category: document.getElementById("expenseCategory").value,
    description: document.getElementById("expenseDescription").value.trim(),
    date: document.getElementById("expenseDate").value
  };

  expenses.push(item);

  if (!saveData(STORAGE.expenses, expenses)) {
    expenses.pop();
    return;
  }

  expenseForm.reset();
  setDefaultDates();
  renderExpenses();
  refreshDashboard();
});

function renderExpenses() {
  const today = todayString();
  const month = currentMonth();

  const todayAmount = expenses
    .filter(x => x.date === today)
    .reduce((total, x) => total + Number(x.amount || 0), 0);

  const monthAmount = expenses
    .filter(x => String(x.date).startsWith(month))
    .reduce((total, x) => total + Number(x.amount || 0), 0);

  document.getElementById("todayTotal").textContent = money(todayAmount);
  document.getElementById("monthTotal").textContent = money(monthAmount);

  const list = document.getElementById("expenseList");
  list.innerHTML = "";

  if (!expenses.length) {
    list.innerHTML = '<p class="empty-message">No expenses added yet.</p>';
    return;
  }

  [...expenses]
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .forEach(item => {
      const row = document.createElement("div");
      row.className = "record-item";

      row.innerHTML = `
        <div class="record-main">
          <strong>${escapeHTML(item.description || "Expense")}</strong>
          <span>${escapeHTML(item.category)} · ${escapeHTML(item.date)}</span>
        </div>
        <div class="record-actions">
          <strong class="accent">${money(item.amount)}</strong>
          <button class="delete-btn" data-delete-expense="${escapeHTML(item.id)}">
            Delete
          </button>
        </div>
      `;

      list.appendChild(row);
    });

  list.querySelectorAll("[data-delete-expense]").forEach(button => {
    button.addEventListener("click", () => {
      if (!confirm("Delete this expense?")) return;

      removeById(
        expenses,
        STORAGE.expenses,
        button.dataset.deleteExpense,
        renderExpenses
      );
    });
  });
}

/* =========================================
   GYM TRACKER
========================================= */

const exerciseOptions = {
  Chest: [
    "Bench Press",
    "Incline Bench Press",
    "Dumbbell Press",
    "Incline Dumbbell Press",
    "Cable Fly",
    "Pec Deck Fly",
    "Push-ups"
  ],
  Back: [
    "Lat Pulldown",
    "Pull-ups",
    "Seated Cable Row",
    "Bent Over Row",
    "One Arm Dumbbell Row",
    "Deadlift"
  ],
  Shoulders: [
    "Shoulder Press",
    "Dumbbell Shoulder Press",
    "Lateral Raises",
    "Front Raises",
    "Rear Delt Fly",
    "Face Pulls"
  ],
  Arms: [
    "Barbell Bicep Curl",
    "Dumbbell Curl",
    "Hammer Curl",
    "Preacher Curl",
    "Tricep Pushdown",
    "Skull Crushers",
    "Overhead Tricep Extension"
  ],
  Legs: [
    "Barbell Squat",
    "Leg Press",
    "Leg Extension",
    "Leg Curl",
    "Romanian Deadlift",
    "Walking Lunges",
    "Calf Raises"
  ],
  Abs: [
    "Crunches",
    "Leg Raises",
    "Plank",
    "Cable Crunches"
  ],
  "Full Body": [
    "Burpees",
    "Thrusters",
    "Kettlebell Swings"
  ],
  Cardio: [
    "Treadmill",
    "Cycling",
    "Skipping",
    "Stair Climber",
    "Rowing Machine"
  ]
};

const gymMuscle = document.getElementById("gymMuscle");
const gymExercise = document.getElementById("gymExercise");

gymMuscle.addEventListener("change", () => {
  const options = exerciseOptions[gymMuscle.value] || [];

  gymExercise.innerHTML =
    '<option value="">Select exercise</option>' +
    options.map(name =>
      `<option value="${escapeHTML(name)}">${escapeHTML(name)}</option>`
    ).join("");
});

document.getElementById("gymForm").addEventListener("submit", event => {
  event.preventDefault();

  const item = {
    id: makeId(),
    date: document.getElementById("gymDate").value,
    muscle: gymMuscle.value,
    exercise: gymExercise.value,
    sets: Number(document.getElementById("gymSets").value),
    reps: Number(document.getElementById("gymReps").value),
    weight: Number(document.getElementById("gymWeight").value)
  };

  if (!item.exercise || !item.muscle) {
    alert("Select a muscle group and exercise.");
    return;
  }

  workouts.push(item);

  if (!saveData(STORAGE.workouts, workouts)) {
    workouts.pop();
    return;
  }

  event.target.reset();
  setDefaultDates();

  gymExercise.innerHTML =
    '<option value="">Select muscle group first</option>';

  renderWorkouts();
  refreshDashboard();
});

function renderWorkouts() {
  const list = document.getElementById("gymList");
  list.innerHTML = "";

  if (!workouts.length) {
    list.innerHTML = '<p class="empty-message">No workouts logged yet.</p>';
    return;
  }

  [...workouts]
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .forEach(item => {
      const row = document.createElement("div");
      row.className = "record-item";

      row.innerHTML = `
        <div class="record-main">
          <strong>${escapeHTML(item.exercise)}</strong>
          <span>${escapeHTML(item.date)} · ${escapeHTML(item.muscle)}</span>
          <span>
            ${escapeHTML(item.sets)} sets ×
            ${escapeHTML(item.reps)} reps ·
            ${escapeHTML(item.weight)} kg
          </span>
        </div>
        <button class="delete-btn">Delete</button>
      `;

      row.querySelector("button").addEventListener("click", () => {
        if (!confirm("Delete this workout?")) return;

        removeById(
          workouts,
          STORAGE.workouts,
          item.id,
          renderWorkouts
        );
      });

      list.appendChild(row);
    });
}
/* =========================================
   BODY WEIGHT TRACKER
========================================= */

const weightForm = document.getElementById("weightForm");

if (weightForm) {
  weightForm.addEventListener("submit", event => {
    event.preventDefault();

    const date = document.getElementById("weightDate").value;
    const weightKg = Number(document.getElementById("bodyWeight").value);
    const targetInput = document.getElementById("targetBodyWeight").value;
    const previousTarget = [...weightLogs]
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
      .find(item => Number(item.targetWeight) > 0)?.targetWeight;
    const targetWeight = targetInput === ""
      ? (previousTarget ? Number(previousTarget) : null)
      : Number(targetInput);

    if (!date || !Number.isFinite(weightKg) || weightKg < 20 || weightKg > 500) {
      alert("Enter a valid body weight between 20 and 500 kg.");
      return;
    }
    if (targetInput !== "" && (!Number.isFinite(targetWeight) || targetWeight < 20 || targetWeight > 500)) {
      alert("Enter a valid target weight between 20 and 500 kg.");
      return;
    }

    const existingIndex = weightLogs.findIndex(item => item.date === date);
    const entry = { id: existingIndex >= 0 ? weightLogs[existingIndex].id : makeId(), date, weightKg, targetWeight };
    const previousEntry = existingIndex >= 0 ? weightLogs[existingIndex] : null;

    if (existingIndex >= 0) weightLogs[existingIndex] = entry;
    else weightLogs.push(entry);

    if (!saveData(STORAGE.weightLogs, weightLogs)) {
      if (existingIndex >= 0) weightLogs[existingIndex] = previousEntry;
      else weightLogs.pop();
      return;
    }

    weightForm.reset();
    setDefaultDates();
    renderWeightTracker();
  });
}

function renderWeightTracker() {
  const currentEl = document.getElementById("currentBodyWeight");
  const startEl = document.getElementById("startingBodyWeight");
  const changeEl = document.getElementById("bodyWeightChange");
  const targetEl = document.getElementById("bodyWeightTargetSummary");
  const historyEl = document.getElementById("weightHistory");
  const chartEl = document.getElementById("weightChart");
  if (!currentEl || !historyEl || !chartEl) return;

  const sorted = [...weightLogs].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  if (!sorted.length) {
    currentEl.textContent = "-- kg";
    startEl.textContent = "-- kg";
    changeEl.textContent = "Add your first entry";
    targetEl.textContent = "Not set";
    historyEl.innerHTML = '<p class="empty-message">No weight entries yet. Add your first measurement above.</p>';
    chartEl.innerHTML = '<div class="weight-chart-empty">Your weight trend will appear here after your first two entries.</div>';
    return;
  }

  const first = sorted[0];
  const latest = sorted[sorted.length - 1];
  const difference = Number((Number(latest.weightKg) - Number(first.weightKg)).toFixed(1));
  const target = [...sorted].reverse().find(item => Number(item.targetWeight) > 0)?.targetWeight;
  currentEl.textContent = `${Number(latest.weightKg).toFixed(1)} kg`;
  startEl.textContent = `${Number(first.weightKg).toFixed(1)} kg`;
  changeEl.textContent = difference === 0 ? "No change yet" : `${Math.abs(difference).toFixed(1)} kg ${difference < 0 ? "lost" : "gained"}`;
  changeEl.className = difference < 0 ? "weight-positive" : difference > 0 ? "weight-negative" : "";
  targetEl.textContent = target ? `${Number(target).toFixed(1)} kg` : "Not set";

  const values = sorted.slice(-12);
  if (values.length < 2) {
    chartEl.innerHTML = '<div class="weight-chart-empty">Add another dated entry to see your weight trend.</div>';
  } else {
    const nums = values.map(item => Number(item.weightKg));
    const min = Math.min(...nums) - 1;
    const max = Math.max(...nums) + 1;
    const span = Math.max(max - min, 1);
    const points = nums.map((value, index) => {
      const x = 12 + (index * 276 / (nums.length - 1));
      const y = 92 - ((value - min) / span) * 76;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(" ");
    chartEl.innerHTML = `<svg viewBox="0 0 300 110" role="img" aria-label="Body weight trend chart"><defs><linearGradient id="weightFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#2dd4bf" stop-opacity=".30"/><stop offset="100%" stop-color="#2dd4bf" stop-opacity="0"/></linearGradient></defs><polygon points="${points} 288,104 12,104" fill="url(#weightFill)"/><polyline points="${points}" fill="none" stroke="#2dd4bf" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${nums.map((value,index)=>{const x=12+(index*276/(nums.length-1));const y=92-((value-min)/span)*76;return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5" fill="#0b141c" stroke="#5eead4" stroke-width="2"/>`;}).join("")}</svg><div class="weight-chart-labels"><span>${escapeHTML(values[0].date)}</span><span>${escapeHTML(values[values.length-1].date)}</span></div>`;
  }

  historyEl.innerHTML = [...sorted].reverse().map(item => `
    <div class="record-item weight-record">
      <div class="record-main"><strong>${Number(item.weightKg).toFixed(1)} kg</strong><span>${escapeHTML(item.date)}${item.targetWeight ? ` · Target ${Number(item.targetWeight).toFixed(1)} kg` : ""}</span></div>
      <button class="delete-btn" data-weight-id="${escapeHTML(item.id)}" type="button">Delete</button>
    </div>
  `).join("");

  historyEl.querySelectorAll("[data-weight-id]").forEach(button => {
    button.addEventListener("click", () => {
      if (!confirm("Delete this weight entry?")) return;
      const index = weightLogs.findIndex(item => String(item.id) === button.dataset.weightId);
      if (index < 0) return;
      const removed = weightLogs.splice(index, 1)[0];
      if (!saveData(STORAGE.weightLogs, weightLogs)) {
        weightLogs.splice(index, 0, removed);
        return;
      }
      renderWeightTracker();
    });
  });
}

/* =========================================
   STUDY TRACKER
========================================= */

document.getElementById("studyForm").addEventListener("submit", event => {
  event.preventDefault();

  const item = {
    id: makeId(),
    subject: document.getElementById("studySubject").value.trim(),
    date: document.getElementById("studyDate").value,
    minutes: Number(document.getElementById("studyMinutes").value),
    note: document.getElementById("studyNote").value.trim()
  };

  if (!item.subject || item.minutes <= 0) return;

  studySessions.push(item);

  if (!saveData(STORAGE.study, studySessions)) {
    studySessions.pop();
    return;
  }

  event.target.reset();
  setDefaultDates();
  renderStudy();
  refreshDashboard();
});

function renderStudy() {
  const today = todayString();

  document.getElementById("studyTodayTotal").textContent =
    hours(sum(studySessions.filter(x => x.date === today), "minutes"));

  document.getElementById("studyAllTotal").textContent =
    hours(sum(studySessions, "minutes"));

  const list = document.getElementById("studyList");
  list.innerHTML = "";

  if (!studySessions.length) {
    list.innerHTML = '<p class="empty-message">No study sessions recorded yet.</p>';
    return;
  }

  [...studySessions]
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .forEach(item => {
      const row = document.createElement("div");
      row.className = "record-item";

      row.innerHTML = `
        <div class="record-main">
          <strong>${escapeHTML(item.subject)}</strong>
          <span>${escapeHTML(item.date)} · ${escapeHTML(item.minutes)} minutes</span>
          ${item.note ? `<span>${escapeHTML(item.note)}</span>` : ""}
        </div>
        <button class="delete-btn">Delete</button>
      `;

      row.querySelector("button").addEventListener("click", () => {
        if (!confirm("Delete this study session?")) return;

        removeById(
          studySessions,
          STORAGE.study,
          item.id,
          renderStudy
        );
      });

      list.appendChild(row);
    });
}

/* =========================================
   TIME TRACKER
========================================= */

document.getElementById("timeForm").addEventListener("submit", event => {
  event.preventDefault();

  const item = {
    id: makeId(),
    activity: document.getElementById("timeActivity").value.trim(),
    date: document.getElementById("timeDate").value,
    minutes: Number(document.getElementById("timeMinutes").value)
  };

  if (!item.activity || item.minutes <= 0) return;

  timeEntries.push(item);

  if (!saveData(STORAGE.time, timeEntries)) {
    timeEntries.pop();
    return;
  }

  event.target.reset();
  setDefaultDates();
  renderTime();
  refreshDashboard();
});

function renderTime() {
  const today = todayString();

  document.getElementById("timeTodayTotal").textContent =
    hours(sum(timeEntries.filter(x => x.date === today), "minutes"));

  document.getElementById("timeAllTotal").textContent =
    hours(sum(timeEntries, "minutes"));

  const list = document.getElementById("timeList");
  list.innerHTML = "";

  if (!timeEntries.length) {
    list.innerHTML = '<p class="empty-message">No activities recorded yet.</p>';
    return;
  }

  [...timeEntries]
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .forEach(item => {
      const row = document.createElement("div");
      row.className = "record-item";

      row.innerHTML = `
        <div class="record-main">
          <strong>${escapeHTML(item.activity)}</strong>
          <span>${escapeHTML(item.date)} · ${escapeHTML(item.minutes)} minutes</span>
        </div>
        <button class="delete-btn">Delete</button>
      `;

      row.querySelector("button").addEventListener("click", () => {
        if (!confirm("Delete this time entry?")) return;

        removeById(
          timeEntries,
          STORAGE.time,
          item.id,
          renderTime
        );
      });

      list.appendChild(row);
    });
}

/* =========================================
   HABIT TRACKER
========================================= */

if (!habits.length) {
  habits = [
    "Study",
    "Workout",
    "Read",
    "Drink enough water"
  ].map(name => ({
    id: makeId(),
    name
  }));

  saveData(STORAGE.habits, habits);
}

function renderHabits() {
  const key = todayString();
  const checks = habitChecks[key] || {};
  const list = document.getElementById("habitList");

  list.innerHTML = "";

  habits.forEach(habit => {
    const label = document.createElement("label");
    label.className = "habit-row";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = Boolean(checks[habit.id]);

    checkbox.addEventListener("change", () => {
      habitChecks[key] = habitChecks[key] || {};
      habitChecks[key][habit.id] = checkbox.checked;

      if (!saveData(STORAGE.habitChecks, habitChecks)) {
        checkbox.checked = !checkbox.checked;
        habitChecks[key][habit.id] = checkbox.checked;
        return;
      }

      renderHabits();
      refreshDashboard();
    });

    const text = document.createElement("span");
    text.textContent = habit.name;

    if (checkbox.checked) text.classList.add("done");

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "delete-btn";
    remove.textContent = "Remove";

    remove.addEventListener("click", () => {
      if (!confirm(`Remove habit "${habit.name}"?`)) return;

      const previous = habits;
      habits = habits.filter(x => x.id !== habit.id);

      if (!saveData(STORAGE.habits, habits)) {
        habits = previous;
        return;
      }

      renderHabits();
      refreshDashboard();
    });

    label.append(checkbox, text, remove);
    list.appendChild(label);
  });

  const completed = habits.filter(h => checks[h.id]).length;

  document.getElementById("habitProgress").textContent =
    `${completed} of ${habits.length} completed`;
}

document.getElementById("habitForm").addEventListener("submit", event => {
  event.preventDefault();

  const name = document.getElementById("habitName").value.trim();
  if (!name) return;

  const habit = {
    id: makeId(),
    name
  };

  habits.push(habit);

  if (!saveData(STORAGE.habits, habits)) {
    habits.pop();
    return;
  }

  event.target.reset();
  renderHabits();
  refreshDashboard();
});

/* =========================================
   DASHBOARD AND ANALYTICS
========================================= */

function refreshDashboard() {
  const today = todayString();
  const month = currentMonth();

  const dailyExpenses = expenses
    .filter(x => x.date === today)
    .reduce((total, x) => total + Number(x.amount || 0), 0);

  const studyToday = sum(
    studySessions.filter(x => x.date === today),
    "minutes"
  );

  const timeToday = sum(
    timeEntries.filter(x => x.date === today),
    "minutes"
  );

  document.getElementById("dashExpenses").textContent =
    money(dailyExpenses);

  document.getElementById("dashStudy").textContent =
    hours(studyToday);

  document.getElementById("dashboardGymStatus").textContent =
    workouts.some(x => x.date === today) ? "Completed" : "Pending";

  document.getElementById("dashTime").textContent =
    hours(timeToday);

  // Dashboard habits

  const checks = habitChecks[today] || {};
  const dashboardHabits = document.getElementById("dashboardHabits");

  dashboardHabits.innerHTML = "";

  habits.forEach(habit => {
    const line = document.createElement("div");
    line.className = "dashboard-habit";
    line.textContent = `${checks[habit.id] ? "✓" : "○"} ${habit.name}`;
    dashboardHabits.appendChild(line);
  });

  if (!habits.length) {
    dashboardHabits.innerHTML =
      '<p class="empty-message">Add habits to start tracking.</p>';
  }

  // Recent activity

  const activity = document.getElementById("dashboardActivity");

  const recent = [
    ...expenses.map(x => ({
      date: x.date,
      text: `Expense: ${x.description || x.category}`
    })),
    ...workouts.map(x => ({
      date: x.date,
      text: `Workout: ${x.exercise}`
    })),
    ...studySessions.map(x => ({
      date: x.date,
      text: `Study: ${x.subject}`
    })),
    ...timeEntries.map(x => ({
      date: x.date,
      text: `Time: ${x.activity}`
    }))
  ]
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .slice(0, 5);

  activity.innerHTML = recent.length
    ? recent.map(x => `
        <div class="activity-row">
          <span>${escapeHTML(x.text)}</span>
          <small>${escapeHTML(x.date)}</small>
        </div>
      `).join("")
    : '<p class="empty-message">Your activity will appear here.</p>';

  // Analytics

  const monthExpenses = expenses.filter(
    x => String(x.date).startsWith(month)
  );

  document.getElementById("analyticsExpenses").textContent =
    money(sum(monthExpenses, "amount"));

  document.getElementById("analyticsWorkouts").textContent =
    String(workouts.length);

  document.getElementById("analyticsStudy").textContent =
    hours(sum(studySessions, "minutes"));

  document.getElementById("analyticsTime").textContent =
    hours(sum(timeEntries, "minutes"));

  // Spending by category

  const totals = {};

  monthExpenses.forEach(x => {
    const category = x.category || "Other";
    totals[category] =
      (totals[category] || 0) + Number(x.amount || 0);
  });

  const categoryBox = document.getElementById("categoryAnalytics");

  const entries = Object.entries(totals)
    .sort((a, b) => b[1] - a[1]);

  if (!entries.length) {
    categoryBox.innerHTML =
      '<p class="empty-message">No spending recorded this month.</p>';
  } else {
    const max = Math.max(...entries.map(x => x[1]), 1);

    categoryBox.innerHTML = entries.map(([category, total]) => `
      <div class="category-row">
        <div>
          <span>${escapeHTML(category)}</span>
          <strong>${money(total)}</strong>
        </div>
        <div class="bar-track">
          <div class="bar-fill" style="width:${(total / max) * 100}%"></div>
        </div>
      </div>
    `).join("");
  }
}

/* =========================================
   BACKUP AND RESTORE
========================================= */

const backupKeys = Object.values(STORAGE);
const backupStatus = document.getElementById("backupStatus");
const backupFile = document.getElementById("backupFile");

function getBackupData() {
  const data = {};

  backupKeys.forEach(key => {
    const raw = localStorage.getItem(key);

    if (raw === null) {
      data[key] = key === STORAGE.habitChecks ? {} : [];
    } else {
      // Do not create a backup from unreadable data.
      data[key] = JSON.parse(raw);
    }
  });

  return data;
}

document.getElementById("exportBackup")?.addEventListener("click", () => {
  try {
    const backup = {
      app: "Baby lets Go",
      version: 1,
      exportedAt: new Date().toISOString(),
      data: getBackupData()
    };

    const blob = new Blob(
      [JSON.stringify(backup, null, 2)],
      { type: "application/json" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `baby-lets-go-backup-${todayString()}.json`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);

    if (backupStatus) {
      backupStatus.textContent =
        "Backup downloaded. Keep this file somewhere safe.";
    }
  } catch (error) {
    console.error("Backup export failed:", error);

    if (backupStatus) {
      backupStatus.textContent =
        "Could not create backup. Check the browser console.";
    }
  }
});

document.getElementById("importBackup")?.addEventListener("click", async () => {
  const file = backupFile?.files?.[0];

  if (!file) {
    if (backupStatus) {
      backupStatus.textContent = "Choose a backup JSON file first.";
    }
    return;
  }

  try {
    const backup = JSON.parse(await file.text());

    if (
      !backup ||
      backup.app !== "Baby lets Go" ||
      !backup.data ||
      typeof backup.data !== "object"
    ) {
      throw new Error("This is not a valid Baby lets Go backup.");
    }

    // Validate every data category before changing anything.
    for (const key of backupKeys) {
      const value = backup.data[key];

      const valid = key === STORAGE.habitChecks
        ? value && typeof value === "object" && !Array.isArray(value)
        : Array.isArray(value);

      if (!valid) {
        throw new Error(`Backup has invalid or missing data for ${key}.`);
      }
    }

    if (!confirm(
      "Restore this backup? It will replace the records currently stored in this browser."
    )) return;

    // Save current data as a safety copy first.
    const beforeRestore = {
      app: "Baby lets Go",
      version: 1,
      exportedAt: new Date().toISOString(),
      data: getBackupData()
    };

    localStorage.setItem(
      "babyLetsGoPreRestoreBackup",
      JSON.stringify(beforeRestore)
    );

    // Save imported data.
    backupKeys.forEach(key => {
      localStorage.setItem(key, JSON.stringify(backup.data[key]));
    });

    alert("Backup restored successfully. The app will reload.");
    location.reload();

  } catch (error) {
    console.error("Backup restore failed:", error);

    if (backupStatus) {
      backupStatus.textContent = `Restore failed: ${error.message}`;
    } else {
      alert(`Restore failed: ${error.message}`);
    }
  }
});

/* =========================================
   INITIALIZE APP
========================================= */

setDefaultDates();

renderExpenses();
renderWorkouts();
renderWeightTracker();
renderStudy();
renderTime();
renderHabits();

refreshDashboard();

console.log("Baby lets Go is ready!");

/* =========================================
   PWA SERVICE WORKER REGISTRATION
========================================= */
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js")
      .then(registration => console.log("PWA service worker registered:", registration.scope))
      .catch(error => console.error("PWA service worker registration failed:", error));
  });
}

/* =========================================
   SUPABASE ACCOUNT AUTHENTICATION
   This section handles login only.
   It does not change or sync local records.
========================================= */

(function initializeAccountAuthentication() {
  const accountState = document.getElementById("accountState");
  const accountMessage = document.getElementById("accountMessage");
  const authForms = document.getElementById("authForms");
  const signedInArea = document.getElementById("signedInArea");
  const signedInEmail = document.getElementById("signedInEmail");
  const signInForm = document.getElementById("signInForm");
  const signUpForm = document.getElementById("signUpForm");
  const signOutButton = document.getElementById("signOutButton");

  function showMessage(message) {
    if (accountMessage) accountMessage.textContent = message;
  }

  function showSignedOut(message) {
    if (accountState) accountState.textContent = "Not logged in";
    if (authForms) authForms.hidden = false;
    if (signedInArea) signedInArea.hidden = true;
    if (signedInEmail) signedInEmail.textContent = "";
    if (message) showMessage(message);
  }

  function showSignedIn(user) {
    if (accountState) accountState.textContent = "Connected";
    if (authForms) authForms.hidden = true;
    if (signedInArea) signedInArea.hidden = false;
    if (signedInEmail) {
      signedInEmail.textContent = user.email || "Signed-in user";
    }

    showMessage(
      "Your account is connected. Your existing records are still stored locally on this device."
    );
  }

  if (
    !window.supabase ||
    typeof supabaseClient === "undefined" ||
    !supabaseClient?.auth
  ) {
    showSignedOut(
      "Supabase could not be loaded. Check your internet connection and supabase-config.js."
    );

    if (accountState) {
      accountState.textContent = "Connection unavailable";
    }

    console.error("Supabase client is unavailable.");
    return;
  }

  async function updateAuthUI() {
    try {
      const { data, error } = await supabaseClient.auth.getSession();

      if (error) throw error;

      if (data.session?.user) {
        showSignedIn(data.session.user);
      } else {
        showSignedOut("Sign in or create an account to enable cloud sync.");
      }
    } catch (error) {
      console.error("Could not check login status:", error);
      showSignedOut("Could not check account status. Please refresh.");
    }
  }

  signUpForm?.addEventListener("submit", async event => {
    event.preventDefault();

    const email = document.getElementById("signUpEmail").value.trim();
    const password = document.getElementById("signUpPassword").value;

    if (password.length < 6) {
      showMessage("Password must contain at least 6 characters.");
      return;
    }

    showMessage("Creating account...");

    try {
      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password
      });

      if (error) throw error;

      if (data.session?.user) {
        showSignedIn(data.session.user);
        showMessage("Account created and signed in.");
      } else {
        showMessage("Account created. Check your email to confirm your account, then sign in.");
      }
    } catch (error) {
      console.error("Sign up failed:", error);
      showMessage(error.message || "Could not create account.");
    }
  });

  signInForm?.addEventListener("submit", async event => {
    event.preventDefault();

    const email = document.getElementById("signInEmail").value.trim();
    const password = document.getElementById("signInPassword").value;

    showMessage("Signing in...");

    try {
      const { data, error } = await supabaseClient.auth.signInWithPassword({
        email,
        password
      });

      if (error) throw error;

      showSignedIn(data.user);
      showMessage("Signed in successfully.");
    } catch (error) {
      console.error("Sign in failed:", error);
      showMessage(error.message || "Could not sign in.");
    }
  });

  signOutButton?.addEventListener("click", async () => {
    showMessage("Signing out...");

    try {
      const { error } = await supabaseClient.auth.signOut();
      if (error) throw error;

      showSignedOut("You have signed out. Your local data remains on this device.");
    } catch (error) {
      console.error("Sign out failed:", error);
      showMessage(error.message || "Could not sign out.");
    }
  });

  supabaseClient.auth.onAuthStateChange((_event, session) => {
    if (session?.user) showSignedIn(session.user);
    else showSignedOut("You are signed out.");
  });

  updateAuthUI();
})();

/* =========================================
   SUPABASE ACCOUNT AUTHENTICATION
   This section handles login only.
   It does not change or sync local records.
========================================= */

(function initializeAccountAuthentication() {
  const accountState = document.getElementById("accountState");
  const accountMessage = document.getElementById("accountMessage");
  const authForms = document.getElementById("authForms");
  const signedInArea = document.getElementById("signedInArea");
  const signedInEmail = document.getElementById("signedInEmail");
  const signInForm = document.getElementById("signInForm");
  const signUpForm = document.getElementById("signUpForm");
  const signOutButton = document.getElementById("signOutButton");

  function showMessage(message) {
    if (accountMessage) accountMessage.textContent = message;
  }

  function showSignedOut(message) {
    if (accountState) accountState.textContent = "Not logged in";
    if (authForms) authForms.hidden = false;
    if (signedInArea) signedInArea.hidden = true;
    if (signedInEmail) signedInEmail.textContent = "";
    if (message) showMessage(message);
  }

  function showSignedIn(user) {
    if (accountState) accountState.textContent = "Connected";
    if (authForms) authForms.hidden = true;
    if (signedInArea) signedInArea.hidden = false;
    if (signedInEmail) {
      signedInEmail.textContent = user.email || "Signed-in user";
    }

    showMessage(
      "Your account is connected. Your existing records are still stored locally on this device."
    );
  }

  if (
    !window.supabase ||
    typeof supabaseClient === "undefined" ||
    !supabaseClient?.auth
  ) {
    showSignedOut(
      "Supabase could not be loaded. Check your internet connection and supabase-config.js."
    );

    if (accountState) {
      accountState.textContent = "Connection unavailable";
    }

    console.error("Supabase client is unavailable.");
    return;
  }

  // LOGIN
  signInForm?.addEventListener("submit", async event => {
    event.preventDefault();

    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;

    const submitButton = signInForm.querySelector('button[type="submit"]');

    submitButton.disabled = true;
    submitButton.textContent = "Logging in...";
    showMessage("Signing in...");

    try {
      const { data, error } =
        await supabaseClient.auth.signInWithPassword({
          email,
          password
        });

      if (error) throw error;

      showSignedIn(data.user);
      signInForm.reset();

    } catch (error) {
      console.error("Login failed:", error);
      showMessage(
        error.message || "Login failed. Check your email and password."
      );

    } finally {
      submitButton.disabled = false;
      submitButton.textContent = "Log In";
    }
  });

  // CREATE ACCOUNT
  signUpForm?.addEventListener("submit", async event => {
    event.preventDefault();

    const email = document.getElementById("signupEmail").value.trim();
    const password = document.getElementById("signupPassword").value;

    const submitButton = signUpForm.querySelector('button[type="submit"]');

    submitButton.disabled = true;
    submitButton.textContent = "Creating account...";
    showMessage("Creating your account...");

    try {
      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${location.origin}${location.pathname}`
        }
      });

      if (error) throw error;

      signUpForm.reset();

      if (data.session && data.user) {
        showSignedIn(data.user);
      } else {
        showMessage(
          "Account created. Check your email and click the confirmation link, then return to this app and log in."
        );
      }

    } catch (error) {
      console.error("Account creation failed:", error);
      showMessage(
        error.message || "Could not create account. Please try again."
      );

    } finally {
      submitButton.disabled = false;
      submitButton.textContent = "Create Account";
    }
  });

  // LOG OUT
  signOutButton?.addEventListener("click", async () => {
    signOutButton.disabled = true;
    showMessage("Logging out...");

    try {
      const { error } = await supabaseClient.auth.signOut();

      if (error) throw error;

      showSignedOut(
        "You are logged out. Your local records have not been changed."
      );

    } catch (error) {
      console.error("Logout failed:", error);
      showMessage(error.message || "Could not log out.");

    } finally {
      signOutButton.disabled = false;
    }
  });

  // CHECK LOGIN STATUS
  supabaseClient.auth.onAuthStateChange((_event, session) => {
    if (session?.user) {
      showSignedIn(session.user);
    } else {
      showSignedOut(
        "Sign in or create an account to prepare cloud sync."
      );
    }
  });

  // CHECK EXISTING SESSION
  supabaseClient.auth.getSession()
    .then(({ data, error }) => {
      if (error) throw error;

      if (data.session?.user) {
        showSignedIn(data.session.user);
      } else {
        showSignedOut(
          "Sign in or create an account to prepare cloud sync."
        );
      }
    })
    .catch(error => {
      console.error("Could not check Supabase session:", error);

      showSignedOut(
        "Could not check your account session. Refresh the page and try again."
      );
    });

})();

/* =========================================
   BABY LETS GO - CLOUD DATA SYNC
   Local storage remains the offline-first copy.
========================================= */

(function initializeCloudDataSync() {
  const syncStatus = document.getElementById("cloudSyncStatus");
  const syncButton = document.getElementById("cloudSyncButton");

  const state = window.__babyLetsGoCloudSync = {
    user: null,
    ready: false,
    busy: false,
    timer: null,
    pending: new Set(),
    startPromise: null,
    activeUserId: null
  };

  const pendingStorageKey = userId => `babyLetsGoPendingSync:${userId}`;
  const initializedStorageKey = userId => `babyLetsGoCloudInitialized:${userId}`;

  function setStatus(message) {
    if (syncStatus) syncStatus.textContent = message;
  }

  function readPending(userId) {
    try {
      const value = JSON.parse(localStorage.getItem(pendingStorageKey(userId)) || "[]");
      return Array.isArray(value) ? value.filter(key => backupKeys.includes(key)) : [];
    } catch (_) {
      return [];
    }
  }

  function writePending(userId, keys) {
    localStorage.setItem(pendingStorageKey(userId), JSON.stringify([...new Set(keys)]));
  }

  function markPending(userId, key) {
    const keys = new Set(readPending(userId));
    keys.add(key);
    writePending(userId, [...keys]);
  }

  function clearPending(userId, keys) {
    const remaining = readPending(userId).filter(key => !keys.includes(key));
    writePending(userId, remaining);
  }

  function getCurrentLocalValue(key) {
    const fallback = key === STORAGE.habitChecks ? {} : [];
    return loadData(key, fallback);
  }

  function mergeArrayData(cloudValue, localValue) {
    const combined = new Map();

    for (const item of [
      ...(Array.isArray(cloudValue) ? cloudValue : []),
      ...(Array.isArray(localValue) ? localValue : [])
    ]) {
      if (item && item.id !== undefined && item.id !== null) {
        combined.set(String(item.id), item);
      }
    }

    return [...combined.values()];
  }

  function mergeHabitChecks(cloudValue, localValue) {
    const result = {};

    const sources = [cloudValue, localValue];

    for (const source of sources) {
      if (!source || typeof source !== "object" || Array.isArray(source)) continue;

      for (const [date, checks] of Object.entries(source)) {
        if (!checks || typeof checks !== "object" || Array.isArray(checks)) continue;
        result[date] = { ...(result[date] || {}), ...checks };
      }
    }

    return result;
  }

  function mergeValues(key, cloudValue, localValue) {
    return key === STORAGE.habitChecks
      ? mergeHabitChecks(cloudValue, localValue)
      : mergeArrayData(cloudValue, localValue);
  }

  function setInMemoryValue(key, value) {
    if (key === STORAGE.expenses) expenses = value;
    else if (key === STORAGE.workouts) workouts = value;
    else if (key === STORAGE.study) studySessions = value;
    else if (key === STORAGE.time) timeEntries = value;
    else if (key === STORAGE.habits) habits = value;
    else if (key === STORAGE.habitChecks) habitChecks = value;
    else if (key === STORAGE.weightLogs) weightLogs = value;
  }

  function writeLocalValue(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
    setInMemoryValue(key, value);
  }

  async function fetchCloudRows(userId) {
    const { data, error } = await supabaseClient
      .from("user_app_data")
      .select("data_key, data")
      .eq("user_id", userId);

    if (error) throw error;

    return new Map((data || []).map(row => [row.data_key, row.data]));
  }

  async function uploadKeys(userId, keys) {
    if (!keys.length) return;

    const rows = keys.map(key => ({
      user_id: userId,
      data_key: key,
      data: getCurrentLocalValue(key),
      updated_at: new Date().toISOString()
    }));

    const { error } = await supabaseClient
      .from("user_app_data")
      .upsert(rows, { onConflict: "user_id,data_key" });

    if (error) throw error;
  }

  async function synchronizeAccount(user) {
    if (!user?.id) return;

    if (state.busy) {
      setStatus("A sync is already running. Please wait...");
      return;
    }

    state.busy = true;
    state.user = user;
    setStatus("Checking cloud records...");

    try {
      const cloudRows = await fetchCloudRows(user.id);

      const isFirstSyncOnThisDevice =
        localStorage.getItem(initializedStorageKey(user.id)) !== "yes";

      const pendingKeys = new Set(readPending(user.id));
      const keysToUpload = [];

      for (const key of backupKeys) {
        const localValue = getCurrentLocalValue(key);
        const cloudExists = cloudRows.has(key);
        const cloudValue = cloudRows.get(key);

        const shouldMerge = isFirstSyncOnThisDevice || pendingKeys.has(key);

        let nextValue;

        if (shouldMerge && cloudExists) {
          nextValue = mergeValues(key, cloudValue, localValue);
          keysToUpload.push(key);
        } else if (shouldMerge && !cloudExists) {
          nextValue = localValue;
          keysToUpload.push(key);
        } else if (cloudExists) {
          nextValue = cloudValue;
        } else {
          nextValue = localValue;
          keysToUpload.push(key);
        }

        writeLocalValue(key, nextValue);
      }

      if (keysToUpload.length) {
        await uploadKeys(user.id, [...new Set(keysToUpload)]);
      }

      localStorage.setItem(initializedStorageKey(user.id), "yes");

      clearPending(user.id, backupKeys);
      state.pending.clear();
      state.ready = true;

      renderExpenses();
      renderWorkouts();
      renderStudy();
      renderTime();
      renderHabits();
      refreshDashboard();

      const now = new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit"
      });

      setStatus(`Cloud sync complete · Last synced ${now}`);

    } catch (error) {
      console.error("Cloud sync failed:", error);
      state.ready = false;

      setStatus(`Sync failed: ${error.message || "Please try again."}`);

    } finally {
      state.busy = false;
    }
  }

  async function pushPendingChanges() {
    const user = state.user;

    if (!user || !navigator.onLine || state.busy) return;

    const keys = readPending(user.id);

    if (!keys.length) return;

    state.busy = true;
    setStatus("Uploading your latest changes...");

    try {
      await uploadKeys(user.id, keys);

      clearPending(user.id, keys);
      state.pending.clear();

      const now = new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit"
      });

      setStatus(`All changes synced · ${now}`);

    } catch (error) {
      console.error("Cloud upload failed:", error);

      setStatus(`Upload failed: ${error.message || "Please try again."}`);

    } finally {
      state.busy = false;
    }
  }

  function queueSync(key) {
    if (!state.user || !backupKeys.includes(key)) return;

    markPending(state.user.id, key);
    state.pending.add(key);

    if (!state.ready || !navigator.onLine) {
      setStatus(
        navigator.onLine
          ? "Saved on this device. Cloud sync will start when setup finishes."
          : "Saved offline. Waiting for an internet connection to sync."
      );

      return;
    }

    clearTimeout(state.timer);

    setStatus("Changes saved locally. Syncing...");

    state.timer = setTimeout(pushPendingChanges, 800);
  }

  window.__babyLetsGoQueueCloudSync = queueSync;

  async function activateUser(user) {
    if (!user?.id) return;

    if (state.activeUserId === user.id && (state.ready || state.startPromise)) {
      state.user = user;
      return state.startPromise;
    }

    state.user = user;
    state.activeUserId = user.id;
    state.ready = false;

    state.startPromise = synchronizeAccount(user);

    try {
      await state.startPromise;
    } finally {
      state.startPromise = null;
    }
  }

  syncButton?.addEventListener("click", async () => {
    if (!state.user) {
      setStatus("Log in before syncing.");
      return;
    }

    syncButton.disabled = true;

    try {
      await synchronizeAccount(state.user);
    } finally {
      syncButton.disabled = false;
    }
  });

  window.addEventListener("online", () => {
    if (state.user) {
      if (!state.ready) {
        activateUser(state.user);
      } else {
        pushPendingChanges();
      }
    }
  });

  supabaseClient.auth.onAuthStateChange((event, session) => {
    if (session?.user) {
      if (
        event === "SIGNED_IN" ||
        event === "INITIAL_SESSION" ||
        !state.activeUserId
      ) {
        activateUser(session.user);
      } else {
        state.user = session.user;
      }

    } else if (event === "SIGNED_OUT") {
      state.user = null;
      state.activeUserId = null;
      state.ready = false;

      setStatus("Logged out. Your records remain saved on this device.");
    }
  });

  supabaseClient.auth.getSession()
    .then(({ data, error }) => {
      if (error) throw error;

      if (data.session?.user) {
        activateUser(data.session.user);
      } else {
        setStatus("Log in to sync records between your devices.");
      }
    })
    .catch(error => {
      console.error("Could not start cloud sync:", error);

      setStatus(
        `Could not start cloud sync: ${error.message || "Try refreshing."}`
      );
    });

})();

function queueCloudSync(key, value) {
  if (typeof window.__babyLetsGoQueueCloudSync === "function") {
    window.__babyLetsGoQueueCloudSync(key, value);
  }
}