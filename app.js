const IDLE_LIMIT = 15 * 60 * 1000; // 15 minutes
const CHECK_INTERVAL = 10 * 1000; // Check every 10s while app is open
const LAST_ACTIVE_KEY = "lastAC";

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

function armReadyDisplay(updateTimestamp = true) {
  dateUsed = false;
  expression = "";
  display = getRandomFourDigit();
  justEvaluated = false;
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
  if (diff >= IDLE_LIMIT) {
    armReadyDisplay(true);
  }
}

function handleAppLaunchOrResume(isResumingFromBackground = false) {
  const last = getLastActive();

  if (!last) {
    armReadyDisplay(true);
    return;
  }

  const diff = Date.now() - parseInt(last, 10);

  if (diff >= IDLE_LIMIT) {
    armReadyDisplay(true);
  } else if (isResumingFromBackground && dateUsed) {
    armReadyDisplay(false);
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
    dateUsed = true;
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
