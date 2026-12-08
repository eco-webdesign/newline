import { mountSlack } from "./slack-cena.js";
import { capitulos } from "./slack-enquadramentos.js";
import { percursoSlack } from "./slack-percurso.js";
import { nomesDosPontos, tabelas } from "./slack-conteudo.js";

const root = document.querySelector("[data-slack]");
const stage = root.querySelector("[data-slack-stage]");
const panels = root.querySelector("[data-slack-panels]");
const dialog = root.querySelector("[data-slack-dialog]");
const dialogBody = root.querySelector("[data-slack-dialog-body]");
const status = root.querySelector("[data-slack-status]");
const markers = new Map();
let activePanel;

function tablePlaceholder(code) {
  const slot = document.createElement("div");
  slot.className = "slack-table-placeholder";
  slot.dataset.slackTable = code;
  slot.setAttribute("role", "group");
  slot.setAttribute("aria-label", "Espaço para a tabela de " + (nomesDosPontos[code] || code));
  return slot;
}

function createMarker(target, code, isPower) {
  const name = nomesDosPontos[code] + " · " + code;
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
    dialog.setAttribute("aria-label", "Espaço para a tabela de " + name);
    dialogBody.replaceChildren(tablePlaceholder(code));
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
    area.append(...codes.map(tablePlaceholder));
    panel.append(area);
  } else {
    for (const code of Object.keys(percursoSlack[chapter])) createMarker(panel, code, chapter === "fontes");
  }
  panels.append(panel);
}

const panelsByChapter = new Map(Array.from(panels.children, (panel) => [panel.dataset.slackPanel, panel]));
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

root.addEventListener("slack:progress", ({ detail }) => {
  const { chapter, step, opacity, points, layout } = detail;
  const panel = panelsByChapter.get(chapter);
  if (activePanel !== panel) {
    if (dialog.open) dialog.close();
    if (activePanel) {
      activePanel.inert = true;
      activePanel.style.removeProperty("--panel-opacity");
    }
    activePanel = panel;
    panel.inert = false;
    stage.dataset.slackStep = step;
  }
  panel.style.setProperty("--panel-opacity", opacity);

  if (points.length === 0) return;
  const portrait = layout === "portrait";
  const width = stage.clientWidth;
  const height = stage.clientHeight;
  for (const [code, x, y] of points) {
    const button = markers.get(code);
    const [dx, dy] = portrait ? touchOffsets[code] || [0, 0] : fittingOffsets[code] || [0, 18];
    const inset = portrait ? 23 : 29;
    const left = Math.max(inset, Math.min(width - inset, x + dx));
    const top = Math.max(inset, Math.min(height - inset, y + dy));
    button.style.left = left.toFixed(1) + "px";
    button.style.top = top.toFixed(1) + "px";
    button.hidden = opacity < .57;
  }
});

dialog.addEventListener("click", (event) => {
  if (event.target !== dialog) return;
  const { left, top, right, bottom } = dialog.getBoundingClientRect();
  if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
});

try {
  const modelURL = root.dataset.slackModel || new URL("./modelos/slack.glb", import.meta.url);
  const mobileModelURL = root.dataset.slackModelMobile
    || (!root.dataset.slackModel && new URL("./modelos/slack-mobile.glb", import.meta.url));
  const gallery = await mountSlack(root, { modelURL, mobileModelURL });
  status.hidden = true;
  const initial = new URLSearchParams(location.search).get("passo");
  if (initial && /^[1-7]$/.test(initial)) gallery.goToStep(Number(initial), { animated: false });
  root.dataset.slackReady = "";
} catch (error) {
  status.textContent = "A galeria 3D não carregou.";
  console.error(error);
}
