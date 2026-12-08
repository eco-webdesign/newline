import { mountClick } from "./click-cena.js";
import { roteiroClick, tamanhosMolduras } from "./click-roteiro.js";

const root = document.querySelector("[data-click]");
const stage = root.querySelector("[data-click-stage]");
const intro = root.querySelector("[data-click-intro]");
const panel = root.querySelector("[data-click-panel]");
const family = root.querySelector("[data-click-family]");
const heading = root.querySelector("[data-click-heading]");
const copy = root.querySelector("[data-click-copy]");
const list = root.querySelector("[data-click-list]");
const table = root.querySelector("[data-click-table]");
const status = root.querySelector("[data-click-status]");
let currentStep;

function renderStep(step) {
  const { title, category, text, specs, kind } = roteiroClick[step - 1];
  intro.hidden = kind !== "installed";
  panel.hidden = kind === "installed" || kind === "mosaic";
  family.hidden = !category;
  family.textContent = category ?? "";
  heading.textContent = title;
  copy.hidden = !text;
  copy.textContent = text ?? "";
  list.hidden = kind !== "frames";
  panel.classList.toggle("click-spec-card", Boolean(specs));
  table.hidden = !specs;
  table.tBodies[0].replaceChildren(...Object.entries(specs ?? {}).map(([label, value]) => {
    const row = document.createElement("tr");
    const term = document.createElement("th");
    const data = document.createElement("td");
    term.scope = "row";
    term.textContent = label;
    data.textContent = value;
    row.append(term, data);
    return row;
  }));
  root.dataset.clickStep = step;
}

for (const [index, size] of tamanhosMolduras.entries()) {
  const li = document.createElement("li");
  const positions = document.createElement("span");
  positions.textContent = String(index + 1).padStart(2, "0");
  li.append(positions, size);
  list.append(li);
}

root.addEventListener("click:progress", ({ detail }) => {
  stage.style.setProperty("--click-text-opacity", detail.opacity);
  if (detail.step !== currentStep) {
    currentStep = detail.step;
    renderStep(detail.step);
  }
});

try {
  const click = await mountClick(root);
  status.hidden = true;
  window.clickScene = click;
} catch (error) {
  console.error(error);
  status.textContent = "A apresentação 3D não pôde ser carregada.";
}
