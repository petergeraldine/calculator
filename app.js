const IDLE_LIMIT = 15 * 60 * 1000; // 15 minutes
const CHECK_INTERVAL = 10 * 1000; // Check every 10s while app is open
const LAST_ACTIVE_KEY = "lastAC";
const READY_SEED_KEY = "readySeed";

function getTodayForcedResult() {
  const today = new Date();
  const dd = String(today.getDate()).padStart(2, "0");
  const mm = String(today.getMonth() + 1).padStart(2, "0");
  const yy = String(today.getFullYear()).slice(-2);

  const raw = dd + mm + yy;
  return raw.replace(/^0/, "");
}

function getRandomFourDigit() {
  return Math.floor(1000 + Math.random() * 9000).toString();
}

let display = "0";
let expression = "";
let justEvaluated = false;
let dateUsed = false;
let trickReady = false;
let wasHidden = false;

const displayEl = document.getElementById("displayText");
const historyEl = document.getElementById("historyText");
const historyWrapperEl = document.getElementById("historyWrapper");

function render() {
  displayEl.textContent = display;
  historyEl.textContent = expression;
  requestAnimationFrame(() => {
    historyWrapperEl.scrollLeft = historyWrapperEl.scrollWidth;
  });
}

function getLastActive() {
  try {
    return localStorage.getItem(LAST_ACTIVE_KEY);
  } catch {
    return null;
  }
}

function markActivity() {
  try {
    localStorage.setItem(LAST_ACTIVE_KEY, Date.now().toString());
  } catch {
    // Ignore storage errors during performance
  }
}

function saveReadySeed(seed) {
  try {
    if (seed) {
      localStorage.setItem(READY_SEED_KEY, seed);
    } else {
      localStorage.removeItem(READY_SEED_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function getSavedReadySeed() {
  try {
    return localStorage.getItem(READY_SEED_KEY);
  } catch {
    return null;
  }
}

function armReadyDisplay(updateTimestamp = true, reuseSeed = false) {
  dateUsed = false;
  trickReady = true;
  expression = "";
  justEvaluated = false;

  const seed = (reuseSeed && getSavedReadySeed()) || getRandomFourDigit();
  saveReadySeed(seed);
  display = seed;

  if (updateTimestamp) {
    markActivity();
  }
  render();
}

function checkIdleWhileOpen() {
  if (document.visibilityState !== "visible") return;

  const last = getLastActive();
  if (!last) {
    markActivity();
    return;
  }

  const diff = Date.now() - parseInt(last, 10);
  if (diff >= IDLE_LIMIT && !trickReady) {
    armReadyDisplay(false, false);
  }
}

function handleAppLaunchOrResume(isResumingFromBackground = false) {
  const last = getLastActive();

  if (!last) {
    armReadyDisplay(true, false);
    return;
  }

  const diff = Date.now() - parseInt(last, 10);

  if (diff >= IDLE_LIMIT) {
    // Ready after 15+ mins closed; keep timestamp untouched until user interacts
    armReadyDisplay(false, false);
  } else if (isResumingFromBackground && dateUsed) {
    armReadyDisplay(false, false);
  } else if (!isResumingFromBackground && getSavedReadySeed() && !dateUsed) {
    // If a 4-digit ready seed was already armed and app was reopened quickly, keep showing it
    trickReady = true;
    expression = "";
    justEvaluated = false;
    display = getSavedReadySeed();
    render();
  }
}

function handleNumber(num) {
  markActivity();

  if (justEvaluated || trickReady) {
    expression = "";
    display = String(num);
    justEvaluated = false;
    trickReady = false;
    saveReadySeed(null);
    render();
    return;
  }

  display = display === "0" ? String(num) : display + String(num);
  render();
}

function handleDecimal() {
  markActivity();

  if (justEvaluated || trickReady) {
    expression = "";
    display = "0.";
    justEvaluated = false;
    trickReady = false;
    saveReadySeed(null);
    render();
    return;
  }

  if (!display.includes(".")) {
    display += ".";
    render();
  }
}

function handleDelete() {
  markActivity();
  trickReady = false;
  saveReadySeed(null);

  if (justEvaluated) return;

  display = display.length > 1 ? display.slice(0, -1) : "0";
  render();
}

function handleOperator(op) {
  markActivity();
  trickReady = false;
  saveReadySeed(null);

  if (justEvaluated) {
    expression = `${display} ${op}`;
    display = "0";
    justEvaluated = false;
    render();
    return;
  }

  expression = `${expression} ${display} ${op}`.trim();
  display = "0";
  render();
}

function handleClear() {
  markActivity();
  trickReady = false;
  saveReadySeed(null);

  display = "0";
  expression = "";
  justEvaluated = false;
  render();
}

function handlePercent() {
  markActivity();
  trickReady = false;
  saveReadySeed(null);

  const val = parseFloat(display);
  if (!Number.isNaN(val)) {
    display = String(val / 100);
    render();
  }
}

function evaluateMath(exp) {
  const jsExp = exp
    .replace(/−/g, "-")
    .replace(/×/g, "*")
    .replace(/÷/g, "/");

  try {
    // eslint-disable-next-line no-new-func
    const res = Function(`"use strict"; return (${jsExp});`)();
    return Number.isFinite(res) ? String(res) : "Error";
  } catch {
    return "Error";
  }
}

function calculate() {
  markActivity();

  if (justEvaluated) {
    return;
  }

  const fullExp = `${expression} ${display}`.trim();
  const hasOperator = /[+\-−×÷]/.test(fullExp);
  if (!hasOperator) {
    return;
  }

  const tokens = fullExp.split(/\s+/);
  const numbers = tokens.filter((t) => !["+", "-", "−", "×", "÷"].includes(t));
  const numberCount = numbers.length;

  let result;

  if (!dateUsed && numberCount >= 5) {
    dateUsed = true;
    trickReady = false;
    saveReadySeed(null);
    result = getTodayForcedResult();
  } else {
    result = evaluateMath(fullExp);
  }

  expression = fullExp;
  display = result;
  justEvaluated = true;
  render();
}

document.querySelectorAll("[data-number]").forEach((btn) => {
  btn.addEventListener("click", () => handleNumber(btn.dataset.number));
});

document.querySelectorAll("[data-operator]").forEach((btn) => {
  btn.addEventListener("click", () => handleOperator(btn.dataset.operator));
});

document.querySelectorAll("[data-action]").forEach((btn) => {
  btn.addEventListener("click", () => {
    switch (btn.dataset.action) {
      case "decimal":
        handleDecimal();
        break;
      case "delete":
        handleDelete();
        break;
      case "clear":
        handleClear();
        break;
      case "percent":
        handlePercent();
        break;
      case "equals":
        calculate();
        break;
      default:
        break;
    }
  });
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    wasHidden = true;
  } else if (document.visibilityState === "visible" && wasHidden) {
    wasHidden = false;
    handleAppLaunchOrResume(true);
  }
});

setInterval(checkIdleWhileOpen, CHECK_INTERVAL);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      // Ignore registration failures in unsupported contexts
    });
  });
}

handleAppLaunchOrResume(false);
render();
