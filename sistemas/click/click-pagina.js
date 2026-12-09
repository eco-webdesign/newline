/* Integracao Click na pagina Interago (/sistemas/click). */
import { roteiroClick, tamanhosMolduras } from "./click-roteiro.js";

function ensureStylesheets() {
  const files = ["./click-cena.css", "./click-previa.css"];
  for (const file of files) {
    const href = new URL(file, import.meta.url).href;
    if (document.querySelector('link[data-click-style="' + file + '"]')) continue;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.setAttribute("data-click-style", file);
    document.head.appendChild(link);
  }
}
ensureStylesheets();

const query = new URLSearchParams(window.location.search);
const isStaticQuery = query.get("motion") === "static";
const initialStep = query.get("passo");

function initHeroScrollCue() {
  const wrap = document.getElementById("clickScrollCue");
  const canvas = document.getElementById("clickScrollCueWave");
  const hero = document.querySelector("#clickSistema .pdtHero");
  if (!wrap || !canvas || !hero) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const CFG = { speed: 85, damping: 0.8, spread: 0.12, flickMin: 2.6, flickMax: 5, flickShort: 0.22, flickLong: 0.42, intervalMin: 1.5, intervalMax: 2.8, humps: 0.35, lineWidth: 1.2, alpha: 0.9 };
  const randRange = (min, max) => min + Math.random() * (max - min);
  let cssW = 0, cssH = 0, dpr = 1;
  const offsets = new Float32Array(52);
  const history = new Float32Array(960);
  let histWrite = 0, flickTime = 0, nextFlickAt = 0.6;
  let flick = { start: -1, length: 0.3, size: 0, hump: false };
  let lastTs = performance.now();
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const isReduced = () => reduced.matches || isStaticQuery;
  function resizeCanvas() {
    cssW = canvas.clientWidth || 32;
    cssH = canvas.clientHeight || 45;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(cssW * dpr));
    canvas.height = Math.max(1, Math.round(cssH * dpr));
  }
  function flickSample() {
    const e = (flickTime - flick.start) / flick.length;
    if (flick.start < 0 || e >= 1 || e < 0) return 0;
    const envelope = Math.sin(Math.PI * e);
    return flick.hump ? flick.size * envelope * envelope : flick.size * Math.sin(2 * Math.PI * e) * envelope;
  }
  function historyAt(age) {
    const t = Math.min(histWrite - 1, histWrite - 1 - 240 * age);
    if (t < 0 || t < histWrite - 960 + 1) return 0;
    const i = Math.floor(t);
    return history[i % 960] + (history[(i + 1) % 960] - history[i % 960]) * (t - i);
  }
  function rebuildOffsets() {
    const step = cssH / 51;
    for (let i = 0; i < 52; i++) {
      const age = ((51 - i) * step) / CFG.speed;
      const spread = CFG.spread * age;
      let sample = spread > 1e-4
        ? (historyAt(age - spread) + 2 * historyAt(age - spread / 2) + 2 * historyAt(age) + 2 * historyAt(age + spread / 2) + historyAt(age + spread)) / 8
        : historyAt(age);
      offsets[i] = sample * Math.exp(-CFG.damping * age);
    }
  }
  function draw() {
    resizeCanvas();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    ctx.beginPath();
    for (let i = 0; i < 52; i++) {
      const y = (i / 51) * cssH;
      const x = cssW * 0.5 + offsets[i];
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = "rgba(255,255,255," + CFG.alpha + ")";
    ctx.lineWidth = CFG.lineWidth;
    ctx.stroke();
  }
  function tick(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    flickTime += dt;
    if (!isReduced()) {
      if (flickTime >= nextFlickAt) {
        flick = { start: flickTime, length: randRange(CFG.flickShort, CFG.flickLong), size: randRange(CFG.flickMin, CFG.flickMax) * (Math.random() < 0.5 ? -1 : 1), hump: Math.random() < CFG.humps };
        nextFlickAt = flickTime + randRange(CFG.intervalMin, CFG.intervalMax);
      }
      history[histWrite % 960] = flickSample();
      histWrite += 1;
      rebuildOffsets();
      draw();
    }
    wrap.style.opacity = hero.getBoundingClientRect().bottom < 80 ? "0" : "1";
    requestAnimationFrame(tick);
  }
  resizeCanvas();
  draw();
  requestAnimationFrame(tick);
}

function createContentController(section) {
  const stage = section.querySelector("[data-click-stage]");
  const intro = section.querySelector("[data-click-intro]");
  const panel = section.querySelector("[data-click-panel]");
  const family = section.querySelector("[data-click-family]");
  const heading = section.querySelector("[data-click-heading]");
  const copy = section.querySelector("[data-click-copy]");
  const list = section.querySelector("[data-click-list]");
  const table = section.querySelector("[data-click-table]");
  const status = section.querySelector("[data-click-status]");
  const closing = section.querySelector("[data-click-closing]");
  const specPanels = new Map();
  for (const el of section.querySelectorAll("[data-click-spec]")) {
    specPanels.set(el.getAttribute("data-click-spec"), el);
  }
  let currentStep;

  if (list && !list.children.length) {
    for (const [index, size] of tamanhosMolduras.entries()) {
      const li = document.createElement("li");
      const positions = document.createElement("span");
      positions.textContent = String(index + 1).padStart(2, "0");
      li.append(positions, document.createTextNode(size));
      list.append(li);
    }
  }

  function setSpecs(step, opacity) {
    let target = null;
    if (step === 2) target = "microborda";
    else if (step === 3) target = "noframe";
    else if (step >= 9 && step <= 16) target = "modulos";
    for (const [id, el] of specPanels) {
      const on = id === target;
      const op = on ? opacity : 0;
      el.style.opacity = op.toFixed(3);
      el.style.visibility = op > 0.003 ? "visible" : "hidden";
      el.style.pointerEvents = op > 0.5 ? "auto" : "none";
      el.setAttribute("aria-hidden", String(op <= 0.003));
    }
    /* Fit parity: host fichaTec panels replace the CDN simple white card */
    if (panel) {
      const useHostFicha = Boolean(target);
      if (useHostFicha) {
        panel.hidden = true;
        panel.classList.remove("click-spec-card");
      }
    }
  }

  function renderStep(step) {
    const entry = roteiroClick[step - 1];
    if (!entry) return;
    const { title, category, text, specs, kind } = entry;
    if (intro) intro.hidden = kind !== "installed";
    if (panel) panel.hidden = kind === "installed" || kind === "mosaic";
    if (family) {
      family.hidden = !category;
      family.textContent = category || "";
    }
    if (heading) heading.textContent = title || "";
    if (copy) {
      copy.hidden = !text;
      copy.textContent = text || "";
    }
    if (list) list.hidden = kind !== "frames";
    /* Module steps 9-16 and moldura steps 2-3 use host fichaTec; skip simple card */
    const hostFichaStep = step === 2 || step === 3 || (step >= 9 && step <= 16);
    if (panel) {
      panel.classList.toggle("click-spec-card", Boolean(specs) && !hostFichaStep);
      if (hostFichaStep) panel.hidden = true;
    }
    if (table) {
      table.hidden = !specs || hostFichaStep;
      if (specs && !hostFichaStep) {
        table.tBodies[0].replaceChildren(...Object.entries(specs).map(([label, value]) => {
          const row = document.createElement("tr");
          const term = document.createElement("th");
          const data = document.createElement("td");
          term.scope = "row";
          term.textContent = label;
          data.textContent = value;
          row.append(term, data);
          return row;
        }));
      }
    }
    section.dataset.clickStep = step;
  }

  function update({ detail }) {
    if (stage) stage.style.setProperty("--click-text-opacity", detail.opacity);
    if (detail.step !== currentStep) {
      currentStep = detail.step;
      renderStep(detail.step);
    }
    setSpecs(detail.step, detail.opacity);
    if (closing) {
      const nearEnd = detail.progress > 0.94 || detail.step >= 17;
      closing.style.opacity = nearEnd ? "1" : "0";
      closing.style.visibility = nearEnd ? "visible" : "hidden";
      closing.setAttribute("aria-hidden", String(!nearEnd));
      closing.inert = !nearEnd;
      if (nearEnd) {
        if (panel) panel.hidden = true;
        for (const el of specPanels.values()) {
          el.style.opacity = "0";
          el.style.visibility = "hidden";
          el.style.pointerEvents = "none";
          el.setAttribute("aria-hidden", "true");
        }
      }
    }
  }

  section.addEventListener("click:progress", update);
  if (status) status.hidden = true;
  return { dispose: () => section.removeEventListener("click:progress", update) };
}

function initClickSection(section) {
  let mountPromise = null;
  function ensureMounted() {
    if (mountPromise) return mountPromise;
    section.dataset.clickState = "loading";
    mountPromise = import("./click-cena.js")
      .then(async ({ mountClick }) => {
        createContentController(section);
        const api = await mountClick(section);
        section.dataset.clickState = "ready";
        return api;
      })
      .catch((error) => {
        console.error("Erro ao montar o Sistema Click 3D:", error);
        section.dataset.clickState = "fallback";
        const status = section.querySelector("[data-click-status]");
        if (status) {
          status.hidden = false;
          status.textContent = "A apresentacao 3D nao pode ser carregada.";
        }
        throw error;
      });
    return mountPromise;
  }

  async function jumpToStep(step, opts) {
    try {
      const instance = await ensureMounted();
      if (instance && typeof instance.goToStep === "function") {
        return instance.goToStep(Number(step), opts || { animated: true });
      }
      return false;
    } catch (_err) {
      section.scrollIntoView({ behavior: isStaticQuery ? "auto" : "smooth" });
      return false;
    }
  }

  for (const link of document.querySelectorAll(".pdtHero__nav a[data-click-goto]")) {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const step = link.getAttribute("data-click-goto");
      if (step) jumpToStep(step);
    });
  }

  window.ClickNav = { goToStep: jumpToStep, ensureMounted };

  if (initialStep) ensureMounted();
  else {
    let triggered = false;
    let observer = null;
    const triggerLazy = () => {
      if (triggered) return;
      triggered = true;
      window.removeEventListener("scroll", onFirstScroll);
      if (observer) observer.disconnect();
      ensureMounted();
    };
    const onFirstScroll = () => { if (window.scrollY > 40) triggerLazy(); };
    if (window.scrollY > 40) triggerLazy();
    else {
      window.addEventListener("scroll", onFirstScroll, { passive: true });
      if ("IntersectionObserver" in window) {
        observer = new IntersectionObserver((entries) => {
          if (entries.some((entry) => entry.isIntersecting)) triggerLazy();
        }, { rootMargin: "0px", threshold: 0.01 });
        observer.observe(section);
      }
    }
  }
}

function boot() {
  initHeroScrollCue();
  for (const section of document.querySelectorAll("[data-click]")) initClickSection(section);
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
else boot();
