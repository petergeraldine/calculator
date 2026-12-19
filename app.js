const IDLE_LIMIT = 15 * 60 * 1000; // 15 minutes
const CHECK_INTERVAL = 10 * 1000; // Check every 10s while app is open
const LAST_ACTIVE_KEY = "lastAC";
const READY_SEED_KEY = "armedSeed";
const DATE_USED_KEY = "dateUsed";
const REOPEN_ARM_KEY = "reopenArm";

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

function clearReadySeed() {
  trickReady = false;
  setArmedSeed(null);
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
  const last = getLastActive();

  if (!last) {
    armReadyDisplay(true, false);
    return;
  }

  const diff = Date.now() - parseInt(last, 10);
  const shouldReopenArm = getReopenArm();

  if (diff >= IDLE_LIMIT || shouldReopenArm) {
    armReadyDisplay(false, false);
  } else if (isResumingFromBackground && dateUsed) {
    armReadyDisplay(false, false);
  } else if (getArmedSeed() && !dateUsed) {
    trickReady = true;
    expression = "";
    justEvaluated = false;
    display = getArmedSeed();
    render();
  } else {
    render();
  }
}

function handleNumber(num) {
  markActivity();

  if (justEvaluated || trickReady) {
    clearReadySeed();
    expression = "";
    display = String(num);
    justEvaluated = false;
    render();
    return;
  }

  display = display === "0" ? String(num) : display + String(num);
  render();
}

function handleDecimal() {
  markActivity();

  if (justEvaluated || trickReady) {
    clearReadySeed();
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
  clearReadySeed();

  if (justEvaluated) return;

  display = display.length > 1 ? display.slice(0, -1) : "0";
  render();
}

function handleOperator(op) {
  markActivity();
  clearReadySeed();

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
  clearReadySeed();

  display = "0";
  expression = "";
  justEvaluated = false;
  render();
}

function handlePercent() {
  markActivity();
  clearReadySeed();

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
    clearReadySeed();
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

setInterval(checkIdleWhileOpen, CHECK_INTERVAL);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      // Ignore registration failures in unsupported contexts
    });
  });
}

handleAppLaunchOrResume(false);
