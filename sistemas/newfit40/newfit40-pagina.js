/* Integracao da nova navegacao 3D do Sistema New Fit40 na pagina Interago (/sistemas/newfit40).
   Mantem o scroll cue do banner .pdtHero, faz lazy-load do 3D ao aproximar da viewport,
   conecta os 6 paineis HTML estaticos e legendas ao evento newfit40:progress e sincroniza com Lenis/ScrollTrigger. */

const query = new URLSearchParams(window.location.search);
const isStaticQuery = query.get('motion') === 'static';
const initialStep = query.get('passo');

function initHeroScrollCue() {
  const wrap = document.getElementById('nf40ScrollCue');
  const canvas = document.getElementById('nf40ScrollCueWave');
  const hero = document.querySelector('#newfit40Sistema .pdtHero');
  if (!wrap || !canvas || !hero) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const CFG = {
    speed: 85,
    damping: 0.8,
    spread: 0.12,
    flickMin: 2.6,
    flickMax: 5,
    flickShort: 0.22,
    flickLong: 0.42,
    intervalMin: 1.5,
    intervalMax: 2.8,
    humps: 0.35,
    lineWidth: 1.2,
    alpha: 0.9,
    trimDistance: 140,
    fadeAt: 1,
    backAt: 8,
    hoverStrength: 0.3,
    hoverMax: 5,
    hoverReach: 40,
    hoverWidth: 14,
    hoverSpring: 220,
    hoverDamping: 8,
  };

  const randRange = (min, max) => min + Math.random() * (max - min);
  let cssW = 0;
  let cssH = 0;
  let dpr = 1;
  const offsets = new Float32Array(52);
  const history = new Float32Array(960);
  let histWrite = 0;
  let flickTime = 0;
  let nextFlickAt = 0.6;
  let flick = { start: -1, length: 0.3, size: 0, hump: false };
  const reveal = { low: 0, high: 1 };
  let hidden = false;
  const hover = { y: 0, offset: 0, velocity: 0, target: 0 };
  let lastPointerX = null;
  let lastTs = performance.now();
  let needsDraw = true;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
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
    if (flick.hump) return flick.size * envelope * envelope;
    return flick.size * Math.sin(2 * Math.PI * e) * envelope;
  }

  function historyAt(age) {
    const t = Math.min(histWrite - 1, histWrite - 1 - 240 * age);
    if (t < 0 || t < histWrite - 960 + 1) return 0;
    const i = Math.floor(t);
    const a = history[i % 960];
    const b = history[(i + 1) % 960];
    return a + (b - a) * (t - i);
  }

  function rebuildOffsets() {
    const step = cssH / 51;
    for (let i = 0; i < 52; i++) {
      const age = ((51 - i) * step) / CFG.speed;
      const spread = CFG.spread * age;
      let sample;
      if (spread > 1e-4) {
        sample =
          (historyAt(age - spread) +
            2 * historyAt(age - spread / 2) +
            2 * historyAt(age) +
            2 * historyAt(age + spread / 2) +
            historyAt(age + spread)) /
          8;
      } else {
        sample = historyAt(age);
      }
      offsets[i] = sample * Math.exp(-CFG.damping * age);
      if (hover.offset !== 0) {
        const dy = i * step - hover.y;
        const tip = Math.min(1, (51 - i) / 8);
        offsets[i] +=
          hover.offset *
          Math.exp(-(dy * dy) / (2 * CFG.hoverWidth * CFG.hoverWidth)) *
          tip;
      }
    }
  }

  function onPointerMove(ev) {
    const prevX = lastPointerX;
    lastPointerX = ev.clientX;
    if (ev.pointerType !== 'mouse' || prevX === null || hidden || isReduced()) return;
    const rect = canvas.getBoundingClientRect();
    const dist = Math.abs(ev.clientX - (rect.left + rect.width / 2));
    if (dist > CFG.hoverReach || ev.clientY < rect.top - 8 || ev.clientY > rect.bottom) return;
    const strength = 1 - dist / CFG.hoverReach;
    hover.y = ev.clientY - rect.top;
    hover.target = Math.max(
      -CFG.hoverMax,
      Math.min(CFG.hoverMax, hover.target + (ev.clientX - prevX) * CFG.hoverStrength * strength)
    );
  }

  function stepHover(dt) {
    let remain = Math.min(dt, 0.05);
    while (remain > 1e-6) {
      const slice = Math.min(0.004166666666666667, remain);
      hover.target *= Math.exp(-slice / 0.08);
      hover.velocity +=
        (CFG.hoverSpring * (hover.target - hover.offset) - CFG.hoverDamping * hover.velocity) *
        slice;
      hover.offset += hover.velocity * slice;
      remain -= slice;
    }
    if (
      Math.abs(hover.offset) < 0.005 &&
      Math.abs(hover.velocity) < 0.05 &&
      Math.abs(hover.target) < 0.005
    ) {
      hover.offset = 0;
      hover.velocity = 0;
      hover.target = 0;
    }
  }

  function stepWave(dt) {
    let remain = Math.min(dt, 0.05);
    while (remain > 1e-6) {
      const slice = Math.min(0.004166666666666667, remain);
      flickTime += slice;
      if (flickTime >= nextFlickAt) {
        flick = {
          start: flickTime,
          length: randRange(CFG.flickShort, CFG.flickLong),
          size: randRange(CFG.flickMin, CFG.flickMax) * (Math.random() < 0.5 ? -1 : 1),
          hump: Math.random() < CFG.humps,
        };
        nextFlickAt = flickTime + flick.length + randRange(CFG.intervalMin, CFG.intervalMax);
      }
      history[histWrite % 960] = flickSample();
      histWrite += 1;
      remain -= slice;
    }
    rebuildOffsets();
  }

  function draw() {
    const mid = cssW / 2;
    const step = cssH / 51;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    const top = cssH * (1 - reveal.high);
    const bottom = cssH * (1 - reveal.low);
    if (bottom - top < 0.25) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, top, cssW, bottom - top);
    ctx.clip();
    ctx.globalAlpha = CFG.alpha;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = CFG.lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(mid + offsets[0], 0);
    for (let i = 1; i < 51; i++) {
      const cx = mid + (offsets[i] + offsets[i + 1]) / 2;
      const cy = (i + 0.5) * step;
      ctx.quadraticCurveTo(mid + offsets[i], i * step, cx, cy);
    }
    ctx.lineTo(mid + offsets[51], cssH);
    ctx.stroke();
    ctx.restore();
  }

  function updateVisibility() {
    const heroRect = hero.getBoundingClientRect();
    const scrolled = Math.max(0, -heroRect.top);
    if (hidden) {
      if (scrolled <= CFG.backAt) {
        hidden = false;
        reveal.high = 1;
        wrap.classList.add('is-visible');
        wrap.classList.remove('is-fading');
      }
      return;
    }
    reveal.low = Math.min(1, Math.max(0, scrolled / CFG.trimDistance));
    if (reveal.low >= Math.min(CFG.fadeAt, 0.999)) {
      hidden = true;
      wrap.classList.add('is-fading');
      wrap.classList.remove('is-visible');
    } else {
      wrap.classList.add('is-visible');
      wrap.classList.remove('is-fading');
    }
  }

  function tick(now) {
    requestAnimationFrame(tick);
    if (document.hidden) return;
    const dt = (now - lastTs) / 1000;
    lastTs = now;
    updateVisibility();
    if (hidden || reveal.high - reveal.low <= 0.001) {
      if (needsDraw) {
        draw();
        needsDraw = false;
      }
      return;
    }
    needsDraw = true;
    if (canvas.clientWidth !== cssW || canvas.clientHeight !== cssH) resizeCanvas();
    if (!isReduced()) {
      stepHover(dt);
      stepWave(dt);
    } else {
      offsets.fill(0);
    }
    draw();
  }

  resizeCanvas();
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('resize', resizeCanvas);
  wrap.classList.add('is-visible');
  requestAnimationFrame(tick);
}

function getHeaderClearance() {
  const header = document.getElementById('siteHeader');
  if (header) {
    const h = header.getBoundingClientRect().height;
    if (h > 0 && h < 200) return h;
  }
  const cssVal = parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue('--headerHScrolled')
  );
  return Number.isFinite(cssVal) && cssVal > 0 ? cssVal : 0;
}

let lenisRefreshBound = false;

function syncExternalScrollers(jumpY) {
  if (window.ScrollTrigger && typeof window.ScrollTrigger.addEventListener === 'function' && !lenisRefreshBound) {
    lenisRefreshBound = true;
    window.ScrollTrigger.addEventListener('refresh', () => {
      if (window.lenis && typeof window.lenis.resize === 'function') window.lenis.resize();
    });
  }
  if (window.ScrollTrigger) {
    if (typeof window.ScrollTrigger.sort === 'function') window.ScrollTrigger.sort();
    if (typeof jumpY !== 'number' && typeof window.ScrollTrigger.refresh === 'function') {
      window.ScrollTrigger.refresh();
    }
  }
  if (window.lenis) {
    if (typeof window.lenis.resize === 'function') window.lenis.resize();
    if (typeof jumpY === 'number' && typeof window.lenis.scrollTo === 'function') {
      window.lenis.scrollTo(jumpY, { immediate: true, force: true });
    }
  }
  if (typeof jumpY === 'number' && window.ScrollTrigger && typeof window.ScrollTrigger.update === 'function') {
    window.ScrollTrigger.update();
  }
}

function createContentController(section) {
  const stage = section.querySelector('[data-newfit40-stage]');
  const title = section.querySelector('.nf40-title');
  const cue = section.querySelector('.nf40-cue');
  const closing = section.querySelector('[data-nf40-closing]');
  const labels = [...section.querySelectorAll('[data-nf40-part-names]')];
  const labelPanels = new Set(labels.map(({ dataset }) => dataset.nf40PartNames));
  const panels = new Map(
    [...section.querySelectorAll('[data-nf40-spec]')].map((panel) => [
      panel.dataset.nf40Spec,
      {
        panel,
        viewport: panel.querySelector('[data-nf40-spec-window]'),
        content: panel.querySelector('[data-nf40-spec-content]'),
      },
    ])
  );

  const isVertical = () =>
    getComputedStyle(stage).getPropertyValue('--nf40-vertical').trim() === '1';

  function getDetailLayout(id) {
    const entry = panels.get(id);
    if (!entry) return { x: 0.035, width: 0.53, overflow: 0 };
    const { panel, viewport } = entry;
    const box = stage.getBoundingClientRect();
    const panelBox = panel.getBoundingClientRect();
    const overflow = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
    if (isVertical()) {
      const hasLabels = labelPanels.has(id);
      const headerFraction = box.height > 0 ? getHeaderClearance() / box.height : 0;
      const topY = Math.max(0.055, Math.min(0.14, headerFraction + 0.015));
      const tableTop = (panelBox.top - box.top) / Math.max(box.height, 1);
      return {
        x: 0.045,
        width: 0.91,
        y: topY,
        height: Math.max(0.24, tableTop - topY - (hasLabels ? 0.095 : 0.045)),
        overflow,
      };
    }
    return {
      x: 0.035,
      width: Math.max(0.25, (panelBox.left - box.left) / Math.max(box.width, 1) - 0.077),
      overflow,
    };
  }

  function getClosingLayout() {
    const box = stage.getBoundingClientRect();
    const closingBox = closing.getBoundingClientRect();
    if (isVertical()) {
      const headerFraction = box.height > 0 ? getHeaderClearance() / box.height : 0;
      const topY = Math.max(0.065, Math.min(0.14, headerFraction + 0.015));
      return {
        x: 0.045,
        width: 0.91,
        y: topY,
        height: Math.max(0.24, (closingBox.top - box.top) / Math.max(box.height, 1) - topY - 0.035),
      };
    }
    const left = closingBox.left - box.left;
    return { x: 0.042, width: Math.max(0.32, left / Math.max(box.width, 1) - 0.09) };
  }

  function update({ detail }) {
    if (title) {
      title.style.opacity = detail.title.toFixed(3);
      title.style.transform =
        detail.mode === 'static' ? '' : `translateY(${((1 - detail.title) * 10).toFixed(2)}px)`;
    }
    if (cue) {
      const cueOpacity = Math.max(0, 1 - detail.introProgress / 0.36);
      cue.style.opacity = cueOpacity.toFixed(3);
    }

    const phase = detail.detail;
    const ctaReady = phase.ctaOpacity > 0.85;
    if (closing) {
      closing.style.opacity = phase.ctaOpacity.toFixed(3);
      closing.style.visibility = phase.ctaOpacity > 0.003 ? 'visible' : 'hidden';
      closing.setAttribute('aria-hidden', String(!ctaReady));
      closing.inert = !ctaReady;
    }

    for (const names of labels) {
      const id = names.dataset.nf40PartNames;
      const anchors = detail.sceneLabels?.panel === id ? detail.sceneLabels.anchors : null;
      const opacity = anchors ? phase[id] * phase.panelOpacity : 0;
      names.style.opacity = opacity.toFixed(3);
      names.style.visibility = opacity > 0.003 ? 'visible' : 'hidden';
      names.setAttribute('aria-hidden', String(opacity <= 0.003));
      anchors?.forEach(({ x, y }, index) => {
        const child = names.children[index];
        if (!child) return;
        child.style.setProperty('--nf40-label-x', `${(x * 100).toFixed(2)}%`);
        child.style.top = `${(y * 100).toFixed(2)}%`;
      });
    }

    for (const [id, { panel, viewport }] of panels) {
      const opacity = id === phase.panel ? phase.panelOpacity : 0;
      panel.style.opacity = opacity.toFixed(3);
      panel.style.visibility = opacity > 0.003 ? 'visible' : 'hidden';
      panel.style.pointerEvents = opacity > 0.5 ? 'auto' : 'none';
      panel.setAttribute('aria-hidden', String(opacity <= 0.003));
      if (id === phase.panel && Math.abs(viewport.scrollTop - phase.tableOffset) > 0.5) {
        viewport.scrollTop = phase.tableOffset;
      }
    }
  }

  section.addEventListener('newfit40:progress', update);
  const detailElements = [...panels.values()].flatMap(({ viewport, content }) => [viewport, content]);
  return {
    getDetailLayout,
    getClosingLayout,
    detailElements: [...detailElements, closing],
    dispose: () => section.removeEventListener('newfit40:progress', update),
  };
}

function initNewFit40Section(section) {
  let mountPromise = null;
  let api = null;

  function ensureMounted() {
    if (mountPromise) return mountPromise;
    section.dataset.newfit40State = 'loading';
    mountPromise = import('./newfit40-cena.js')
      .then(async ({ mountNewFit40 }) => {
        const controller = createContentController(section);
        api = await mountNewFit40(section, controller);
        syncExternalScrollers(initialStep ? window.scrollY : undefined);
        return api;
      })
      .catch((error) => {
        console.error('Erro ao montar o Sistema New Fit40 3D:', error);
        section.dataset.newfit40State = 'fallback';
        throw error;
      });
    return mountPromise;
  }

  async function jumpToStep(step, opts) {
    try {
      const instance = await ensureMounted();
      const ok = instance.goToStep(step, opts);
      if (ok) {
        syncExternalScrollers(window.scrollY);
      }
      return ok;
    } catch {
      section.scrollIntoView({ behavior: isStaticQuery ? 'auto' : 'smooth' });
      return false;
    }
  }

  const heroNavLinks = document.querySelectorAll('.pdtHero__nav a[data-nf40-goto]');
  for (const link of heroNavLinks) {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const step = link.getAttribute('data-nf40-goto');
      const view = link.getAttribute('data-nf40-view') || undefined;
      if (step) jumpToStep(step, view ? { view } : undefined);
    });
  }

  window.NewFit40Nav = {
    goToStep: jumpToStep,
    ensureMounted,
  };

  if (initialStep) {
    ensureMounted();
  } else {
    let triggered = false;
    let observer = null;
    const triggerLazy = () => {
      if (triggered) return;
      triggered = true;
      window.removeEventListener('scroll', onFirstScroll);
      if (observer) observer.disconnect();
      ensureMounted();
    };
    const onFirstScroll = () => {
      if (window.scrollY > 40) triggerLazy();
    };
    if (window.scrollY > 40) {
      triggerLazy();
    } else {
      window.addEventListener('scroll', onFirstScroll, { passive: true });
      if ('IntersectionObserver' in window) {
        observer = new IntersectionObserver(
          (entries) => {
            if (entries.some((entry) => entry.isIntersecting)) triggerLazy();
          },
          { rootMargin: '0px', threshold: 0.01 }
        );
        observer.observe(section);
      }
    }
  }
}

function boot() {
  initHeroScrollCue();
  for (const section of document.querySelectorAll('[data-newfit40]')) {
    initNewFit40Section(section);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
