export function mostrarConteudoDeReferencia(section) {
  const stage = section.querySelector('[data-fit15-stage]');
  const title = section.querySelector('.fit15-title');
  const cue = section.querySelector('.fit15-cue');
  const closing = section.querySelector('[data-fit15-closing]');
  const labels = [...section.querySelectorAll('[data-fit15-part-names]')];
  const labelPanels = new Set(labels.map(({ dataset }) => dataset.fit15PartNames));
  const panels = new Map([...section.querySelectorAll('[data-fit15-spec]')].map((panel) => [
    panel.dataset.fit15Spec,
    { panel, viewport: panel.querySelector('[data-fit15-spec-window]'),
      content: panel.querySelector('[data-fit15-spec-content]') },
  ]));

  const isVertical = () => getComputedStyle(stage).getPropertyValue('--fit15-vertical').trim() === '1';

  function getDetailLayout(id) {
    const { panel, viewport } = panels.get(id);
    const box = stage.getBoundingClientRect();
    const panelBox = panel.getBoundingClientRect();
    const overflow = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
    if (isVertical()) {
      const hasLabels = labelPanels.has(id);
      const tableTop = (panelBox.top - box.top) / Math.max(box.height, 1);
      return { x: .045, width: .91, y: .055,
        height: tableTop - .055 - (hasLabels ? .095 : .045), overflow };
    }
    return {
      x: .035,
      width: Math.max(.25, (panelBox.left - box.left) / Math.max(box.width, 1) - .077),
      overflow,
    };
  }

  function getClosingLayout() {
    const box = stage.getBoundingClientRect();
    const closingBox = closing.getBoundingClientRect();
    if (isVertical()) {
      return { x: .045, width: .91, y: .065,
        height: (closingBox.top - box.top) / Math.max(box.height, 1) - .10 };
    }
    const left = closingBox.left - box.left;
    return { x: .042, width: Math.max(.32, left / Math.max(box.width, 1) - .09) };
  }

  function update({ detail }) {
    title.style.opacity = detail.title.toFixed(3);
    title.style.transform = detail.mode === 'static' ? '' : `translateY(${(1 - detail.title) * 10}px)`;
    const cueOpacity = Math.max(0, 1 - detail.introProgress / .36);
    cue.style.opacity = cueOpacity.toFixed(3);
    const phase = detail.detail;
    const ctaReady = phase.ctaOpacity > .85;
    closing.style.opacity = phase.ctaOpacity.toFixed(3);
    closing.style.visibility = phase.ctaOpacity > .003 ? 'visible' : 'hidden';
    closing.setAttribute('aria-hidden', String(!ctaReady));
    closing.inert = !ctaReady;
    for (const names of labels) {
      const id = names.dataset.fit15PartNames;
      const anchors = detail.sceneLabels?.panel === id ? detail.sceneLabels.anchors : null;
      const opacity = anchors ? phase[id] * phase.panelOpacity : 0;
      names.style.opacity = opacity.toFixed(3);
      names.style.visibility = opacity > .003 ? 'visible' : 'hidden';
      names.setAttribute('aria-hidden', String(opacity <= .003));
      anchors?.forEach(({ x, y }, index) => {
        names.children[index].style.setProperty('--fit15-label-x', `${(x * 100).toFixed(2)}%`);
        names.children[index].style.top = `${(y * 100).toFixed(2)}%`;
      });
    }
    for (const [id, { panel, viewport }] of panels) {
      const opacity = id === phase.panel ? phase.panelOpacity : 0;
      panel.style.opacity = opacity.toFixed(3);
      panel.style.visibility = opacity > .003 ? 'visible' : 'hidden';
      panel.setAttribute('aria-hidden', String(opacity <= .003));
      if (id === phase.panel && Math.abs(viewport.scrollTop - phase.tableOffset) > .5) {
        viewport.scrollTop = phase.tableOffset;
      }
    }
  }

  section.addEventListener('fit15:progress', update);
  const detailElements = [...panels.values()].flatMap(({ viewport, content }) => [viewport, content]);
  return { getDetailLayout, getClosingLayout, detailElements: [...detailElements, closing],
    dispose: () => section.removeEventListener('fit15:progress', update) };
}
