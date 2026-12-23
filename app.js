const IDLE_LIMIT = 15 * 60 * 1000; // 15 minutes
const CHECK_INTERVAL = 10 * 1000; // Check every 10s while app is open
const LAST_ACTIVE_KEY = "lastAC";
const READY_SEED_KEY = "armedSeed";
const DATE_USED_KEY = "dateUsed";
const REOPEN_ARM_KEY = "reopenArm";
const SEED_DISMISSED_KEY = "seedDismissed";

function getTodayForcedResult() {
  const active =
    typeof window !== "undefined" && typeof window.getCalculatorDate === "function"
      ? window.getCalculatorDate()
      : null;

  let dd;
  let mm;
  let yy;

  if (active && active.isoDate && /^\d{4}-\d{2}-\d{2}$/.test(active.isoDate)) {
    const [yyyy, month, day] = active.isoDate.split("-");
    dd = day;
    mm = month;
    yy = yyyy.slice(-2);
  } else {
    const today = new Date();
    dd = String(today.getDate()).padStart(2, "0");
    mm = String(today.getMonth() + 1).padStart(2, "0");
    yy = String(today.getFullYear()).slice(-2);
  }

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
let seedDismissed = false;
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

function readStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    if (value === null || value === undefined) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, String(value));
    }
  } catch {
    // Ignore storage errors during performance
  }
}

function getLastActive() {
  return readStorage(LAST_ACTIVE_KEY);
}

function markActivity() {
  writeStorage(LAST_ACTIVE_KEY, Date.now().toString());
}

function setDateUsed(used) {
  dateUsed = Boolean(used);
  writeStorage(DATE_USED_KEY, dateUsed ? "1" : "0");
}

function setSeedDismissed(dismissed) {
  seedDismissed = Boolean(dismissed);
  writeStorage(SEED_DISMISSED_KEY, seedDismissed ? "1" : "0");
}

function getSeedDismissed() {
  return readStorage(SEED_DISMISSED_KEY) === "1";
}

function getArmedSeed() {
  return readStorage(READY_SEED_KEY);
}

function setArmedSeed(seed) {
  writeStorage(READY_SEED_KEY, seed || null);
}

function setReopenArm(enabled) {
  writeStorage(REOPEN_ARM_KEY, enabled ? "1" : "0");
}

function getReopenArm() {
  return readStorage(REOPEN_ARM_KEY) === "1";
}

function armReadyDisplay(updateTimestamp = false, reuseSeed = false) {
  setDateUsed(false);
  setSeedDismissed(false);
  setReopenArm(false);
  trickReady = true;
  expression = "";
  justEvaluated = false;

  const seed = (reuseSeed && getArmedSeed()) || getRandomFourDigit();
  setArmedSeed(seed);
  display = seed;

  if (updateTimestamp) {
    markActivity();
  }
  render();
}

function clearReadySeed(dismiss = false) {
  trickReady = false;
  setArmedSeed(null);
  if (dismiss) {
    setSeedDismissed(true);
  }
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
  dateUsed = readStorage(DATE_USED_KEY) === "1";
  seedDismissed = getSeedDismissed();
  const last = getLastActive();

  if (!last) {
    armReadyDisplay(true, false);
    return;
  }

  const diff = Date.now() - parseInt(last, 10);
  const shouldReopenArm = getReopenArm();

  if (diff >= IDLE_LIMIT) {
    armReadyDisplay(false, false);
  } else if (dateUsed && (shouldReopenArm || isResumingFromBackground)) {
    armReadyDisplay(false, false);
  } else if (!dateUsed) {
    // Trick is still ready to perform: show a 4-digit indicator on launch/reopen
    armReadyDisplay(false, true);
  } else {
    render();
  }
}

function handleNumber(num) {
  markActivity();

  if (justEvaluated) {
    expression = "";
    display = String(num);
    justEvaluated = false;
    render();
    return;
  }

  // Keep any armed 4-digit seed on screen so digits append like a normal calculator
  display = display === "0" ? String(num) : display + String(num);
  render();
}

function handleDecimal() {
  markActivity();

  if (justEvaluated) {
    expression = "";
    display = "0.";
    justEvaluated = false;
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

  if (justEvaluated) return;

  display = display.length > 1 ? display.slice(0, -1) : "0";
  if (display === "0") {
    setArmedSeed(null);
    trickReady = false;
  }
  render();
}

function handleOperator(op) {
  markActivity();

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
  clearReadySeed(true);

  display = "0";
  expression = "";
  justEvaluated = false;
  render();
}

function handlePercent() {
  markActivity();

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
    setDateUsed(true);
    setSeedDismissed(false);
    clearReadySeed(false);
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
    if (dateUsed) {
      setReopenArm(true);
    }
  } else if (document.visibilityState === "visible" && wasHidden) {
    wasHidden = false;
    handleAppLaunchOrResume(true);
  }
});

window.addEventListener("pagehide", () => {
  if (dateUsed) {
    setReopenArm(true);
  }
});

window.addEventListener("calculator:datechange", () => {
  if (!justEvaluated && expression === "") {
    armReadyDisplay(false, true);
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
