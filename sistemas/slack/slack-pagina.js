/* Integracao Slack na pagina Interago (/sistemas/slack). */
import { nomesDosPontos, tabelas } from "./slack-conteudo.js";
import { capitulos } from "./slack-enquadramentos.js";
import { percursoSlack } from "./slack-percurso.js";

function ensureStylesheets() {
  const files = ["./slack-cena.css", "./slack-previa.css"];
  for (const file of files) {
    const href = new URL(file, import.meta.url).href;
    if (document.querySelector('link[data-slack-style="' + file + '"]')) continue;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.setAttribute("data-slack-style", file);
    document.head.appendChild(link);
  }
}
ensureStylesheets();

const query = new URLSearchParams(window.location.search);
const isStaticQuery = query.get("motion") === "static";
const initialStep = query.get("passo");

function initHeroScrollCue() {
  const wrap = document.getElementById("slackScrollCue");
  const canvas = document.getElementById("slackScrollCueWave");
  const hero = document.querySelector("#slackSistema .pdtHero");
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
    const heroBottom = hero.getBoundingClientRect().bottom;
    wrap.style.opacity = heroBottom < 80 ? "0" : "1";
    requestAnimationFrame(tick);
  }
  resizeCanvas();
  draw();
  requestAnimationFrame(tick);
}

function createContentController(section) {
  const stage = section.querySelector("[data-slack-stage]");
  const panelsHost = section.querySelector("[data-slack-panels]");
  const dialog = section.querySelector("[data-slack-dialog]");
  const dialogBody = section.querySelector("[data-slack-dialog-body]");
  const status = section.querySelector("[data-slack-status]");
  const closing = section.querySelector("[data-slack-closing]");
  const specPanels = new Map();
  for (const el of section.querySelectorAll("[data-slack-spec]")) {
    specPanels.set(el.getAttribute("data-slack-spec"), el);
  }
  const markers = new Map();
  let activePanel;

  function codeStem(code) {
    return String(code || "").replace(/(PT|BR|TE)$/i, "");
  }

  function findFichaRow(code) {
    if (code === "cintas-48v") {
      return section.querySelector('[data-slack-spec="cintas"] .fichaTec__row');
    }
    const rows = Array.from(section.querySelectorAll("[data-slack-spec] .fichaTec__row"));
    const exact = rows.find((row) => Array.from(row.querySelectorAll("td")).some((td) => td.textContent.trim() === code));
    if (exact) return exact;
    const stem = codeStem(code);
    return rows.find((row) => Array.from(row.querySelectorAll("td")).some((td) => codeStem(td.textContent.trim()) === stem)) || null;
  }

  function resolveFichaNode(code) {
    const slot = document.createElement("div");
    slot.dataset.slackTable = code;
    const row = findFichaRow(code);
    if (row) {
      slot.className = "slack-table-ficha";
      slot.append(row.cloneNode(true));
      return slot;
    }
    const label = nomesDosPontos[code] || code;
    slot.className = "slack-table-placeholder";
    slot.setAttribute("role", "group");
    slot.setAttribute("aria-label", "Ficha tecnica indisponivel para " + label);
    slot.textContent = "Ficha tecnica oficial ainda nao disponivel para " + label + ".";
    return slot;
  }

  function createMarker(target, code, isPower) {
    const labelText = nomesDosPontos[code] || code;
    const name = labelText + " · " + code;
    const button = document.createElement("button");
    const label = document.createElement("span");
    button.type = "button";
    button.className = "slack-point";
    button.dataset.slackPoint = code;
    button.setAttribute("aria-label", name);
    button.setAttribute("aria-haspopup", "dialog");
    button.hidden = true;
    label.setAttribute("aria-hidden", "true");
    label.textContent = isPower ? code : "+";
    button.append(label);
    button.addEventListener("click", () => {
      dialog.setAttribute("aria-label", name);
      dialogBody.replaceChildren(resolveFichaNode(code));
      dialog.showModal();
    });
    markers.set(code, button);
    target.append(button);
  }

  for (const chapter of capitulos.slice(1)) {
    const panel = document.createElement("div");
    panel.dataset.slackPanel = chapter;
    panel.inert = true;
    const codes = tabelas[chapter];
    if (codes) {
      const area = document.createElement("div");
      area.className = chapter === "cintas" ? "slack-side" : "slack-deck";
      area.style.setProperty("--columns", codes.length);
      area.append(...codes.map(resolveFichaNode));
      panel.append(area);
    } else {
      for (const code of Object.keys(percursoSlack[chapter] || {})) createMarker(panel, code, chapter === "fontes");
    }
    panelsHost.append(panel);
  }

  const panelsByChapter = new Map(Array.from(panelsHost.querySelectorAll("[data-slack-panel]"), (panel) => [panel.dataset.slackPanel, panel]));
  const fittingOffsets = {
    AC1962PT: [-20, -8], AC1969PT: [17, -5], AC1964PT: [16, -14],
    AC1965PT: [18, 0], AC1966PT: [22, 0], AC1968PT: [-13, 19],
    AC1971PT: [14, 6], AC1970PT: [-19, -8], AC1963PT: [-24, -9],
  };
  const touchOffsets = {
    AC1962PT: [-12, -14], AC1969PT: [0, -18], AC1964PT: [15, -12],
    AC1965PT: [15, 0], AC1966PT: [14, 0], AC1968PT: [-13, 16],
    AC1971PT: [14, 9], AC1970PT: [20, -4], AC1963PT: [-18, 12],
  };

  function setSpec(chapter, opacity) {
    /* Fit pattern: Abertura + Encerramento never show ficha (no translucent ghost). */
    const allow = chapter && chapter !== "inicio" && chapter !== "encerramento";
    for (const [id, el] of specPanels) {
      const on = allow && id === chapter;
      const op = on ? opacity : 0;
      el.style.opacity = op.toFixed(3);
      el.style.visibility = op > 0.003 ? "visible" : "hidden";
      el.style.pointerEvents = op > 0.5 ? "auto" : "none";
      el.setAttribute("aria-hidden", String(op <= 0.003));
    }
  }

  function update({ detail }) {
    const { chapter, step, opacity, points, layout, progress } = detail;
    const panel = panelsByChapter.get(chapter);
    if (panel && activePanel !== panel) {
      if (dialog && dialog.open) dialog.close();
      if (activePanel) {
        activePanel.inert = true;
        activePanel.style.removeProperty("--panel-opacity");
      }
      activePanel = panel;
      panel.inert = false;
      stage.dataset.slackStep = step;
    }
    if (panel) panel.style.setProperty("--panel-opacity", opacity);
    setSpec(chapter, opacity);

    if (closing) {
      /* Fit Encerramento: dedicated final step, not an overlay on Fontes. */
      const onClosing = chapter === "encerramento";
      closing.style.opacity = onClosing ? "1" : "0";
      closing.style.visibility = onClosing ? "visible" : "hidden";
      closing.setAttribute("aria-hidden", String(!onClosing));
      closing.inert = !onClosing;
      if (onClosing) {
        for (const el of specPanels.values()) {
          el.style.opacity = "0";
          el.style.visibility = "hidden";
          el.style.pointerEvents = "none";
          el.setAttribute("aria-hidden", "true");
        }
      }
    }

    if (!points || points.length === 0) return;
    const portrait = layout === "portrait";
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    for (const [code, x, y] of points) {
      const button = markers.get(code);
      if (!button) continue;
      const [dx, dy] = portrait ? touchOffsets[code] || [0, 0] : fittingOffsets[code] || [0, 18];
      const inset = portrait ? 23 : 29;
      const left = Math.max(inset, Math.min(width - inset, x + dx));
      const top = Math.max(inset, Math.min(height - inset, y + dy));
      button.style.left = left.toFixed(1) + "px";
      button.style.top = top.toFixed(1) + "px";
      button.hidden = false;
    }
  }

  section.addEventListener("slack:progress", update);
  if (status) status.hidden = true;
  return {
    dispose: () => section.removeEventListener("slack:progress", update),
  };
}

function initSlackSection(section) {
  let mountPromise = null;
  let api = null;

  function ensureMounted() {
    if (mountPromise) return mountPromise;
    section.dataset.slackState = "loading";
    mountPromise = import("./slack-cena.js")
      .then(async ({ mountSlack }) => {
        createContentController(section);
        api = await mountSlack(section);
        section.dataset.slackState = "ready";
        return api;
      })
      .catch((error) => {
        console.error("Erro ao montar o Sistema Slack 3D:", error);
        section.dataset.slackState = "fallback";
        const fallback = section.querySelector("[data-slack-fallback]");
        if (fallback) fallback.textContent = "A apresentacao 3D nao pode ser carregada.";
        throw error;
      });
    return mountPromise;
  }

  async function jumpToStep(step, opts) {
    try {
      const instance = await ensureMounted();
      if (instance && typeof instance.goToStep === "function") {
        return instance.goToStep(Number(step), opts);
      }
      return false;
    } catch (_err) {
      section.scrollIntoView({ behavior: isStaticQuery ? "auto" : "smooth" });
      return false;
    }
  }

  for (const link of document.querySelectorAll(".pdtHero__nav a[data-slack-goto]")) {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const step = link.getAttribute("data-slack-goto");
      if (step) jumpToStep(step);
    });
  }

  window.SlackNav = { goToStep: jumpToStep, ensureMounted };

  if (initialStep) {
    ensureMounted();
  } else {
    let triggered = false;
    let observer = null;
    const triggerLazy = () => {
      if (triggered) return;
      triggered = true;
      window.removeEventListener("scroll", onFirstScroll);
      if (observer) observer.disconnect();
      ensureMounted();
    };
    const onFirstScroll = () => {
      if (window.scrollY > 40) triggerLazy();
    };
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
  for (const section of document.querySelectorAll("[data-slack]")) initSlackSection(section);
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
else boot();
