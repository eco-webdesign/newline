/* Integracao da nova navegacao 3D do Sistema Fit10 na pagina Interago (pageId 10918).
   Mantem o scroll cue do banner .pdtHero, faz lazy-load do 3D ao aproximar da viewport,
   conecta os 14 paineis HTML estaticos ao evento fit10:progress e sincroniza com Lenis/ScrollTrigger. */

const query = new URLSearchParams(window.location.search);
const isStaticQuery = query.get('motion') === 'static';
const initialStep = query.get('passo');

function initHeroScrollCue() {
  const wrap = document.getElementById('fit10ScrollCue');
  const canvas = document.getElementById('fit10ScrollCueWave');
  const hero = document.querySelector('#fit10Sistema .pdtHero');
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
  let rafId = 0;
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
    rafId = requestAnimationFrame(tick);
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
  rafId = requestAnimationFrame(tick);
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

function createContentController(section, chapters, pieces) {
  const stage = section.querySelector('[data-fit10-stage]');
  const tablesHost = section.querySelector('[data-fit10-tables]');
  const title = section.querySelector('#fit10-title');
  const cue = section.querySelector('.fit10-cue');
  const cta = section.querySelector('[data-fit10-closing]');
  const names = section.querySelector('[data-fit10-part-names]');

  const existing = Array.from(tablesHost.querySelectorAll('[data-fit10-spec]')).sort(
    (a, b) => Number(a.dataset.fit10Spec) - Number(b.dataset.fit10Spec)
  );

  const panels = chapters.map(({ title: chapterTitle }, index) => {
    let node = existing[index];
    if (!node) {
      node = document.createElement('aside');
      node.className = 'fit10-spec';
      node.dataset.fit10Spec = String(index + 1);
      node.classList.toggle('fit10-spec--modules', index === chapters.length - 1);
      node.setAttribute('aria-hidden', 'true');
      node.setAttribute('aria-labelledby', `fit10-step-${index + 1}`);
      const heading = document.createElement('h3');
      heading.id = `fit10-step-${index + 1}`;
      heading.textContent = chapterTitle;
      const win = document.createElement('div');
      win.className = 'fit10-spec-window';
      win.dataset.fit10SpecWindow = '';
      const content = document.createElement('div');
      content.className = 'fit10-table';
      content.classList.toggle('fit10-table--modules', index === chapters.length - 1);
      content.dataset.fit10SpecContent = '';
      content.textContent = 'INSERIR TABELA AQUI';
      win.append(content);
      node.append(heading, win);
      tablesHost.append(node);
    }
    const win = node.querySelector('[data-fit10-spec-window]');
    const content = node.querySelector('[data-fit10-spec-content]');
    return { node, window: win, content };
  });

  names.replaceChildren();
  const labels = new Map(
    Object.entries(pieces).map(([key, { name }]) => {
      const tag = document.createElement('span');
      tag.hidden = true;
      tag.textContent = name;
      names.append(tag);
      return [key, tag];
    })
  );

  function layout(element, withLabels) {
    const frame = stage.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    const vertical = getComputedStyle(stage).getPropertyValue('--fit10-vertical').trim() === '1';
    const headerFraction = frame.height > 0 ? getHeaderClearance() / frame.height : 0;

    if (vertical) {
      const topY = Math.max(0.045, Math.min(0.14, headerFraction + 0.015));
      const available = (box.top - frame.top) / frame.height - topY - (withLabels ? 0.12 : 0.055);
      return {
        x: 0.035,
        width: 0.93,
        y: topY,
        height: Math.max(0.24, available),
      };
    }

    const topY = Math.max(0.085, Math.min(0.16, headerFraction + 0.02));
    return {
      x: 0.035,
      width: Math.max(0.25, (box.left - frame.left) / frame.width - 0.076),
      y: topY,
      height: Math.min(0.81, 0.92 - topY),
    };
  }

  return {
    getDetailLayout(index) {
      const { node, window: win } = panels[index];
      const withLabels = chapters[index].keys.length > 1 && index !== chapters.length - 1;
      return {
        ...layout(node, withLabels),
        overflow: Math.max(0, win.scrollHeight - win.clientHeight),
      };
    },
    getClosingLayout: () => layout(cta, false),
    layoutElements: [cta, ...panels.flatMap(({ window: win, content }) => [win, content])],
    update(state) {
      if (title) title.style.opacity = (state.title ?? 0).toFixed(3);
      if (cue) cue.style.opacity = (state.cue ?? 0).toFixed(3);

      for (const [index, { node, window: win }] of panels.entries()) {
        const active = index === state.chapter && state.opacity > 0.003;
        node.style.opacity = (active ? state.opacity : 0).toFixed(3);
        node.style.visibility = active ? 'visible' : 'hidden';
        node.style.pointerEvents = active && state.opacity > 0.5 ? 'auto' : 'none';
        node.setAttribute('aria-hidden', String(!active));
        if (active && Math.abs(win.scrollTop - state.offset) > 0.5) {
          win.scrollTop = state.offset;
        }
      }

      const closing = state.closing ?? 0;
      if (cta) {
        cta.style.opacity = closing.toFixed(3);
        cta.style.visibility = closing > 0.003 ? 'visible' : 'hidden';
        cta.inert = closing < 0.85;
        cta.setAttribute('aria-hidden', String(cta.inert));
      }

      const visible = state.opacity > 0.01 && state.labels.length > 0;
      names.style.opacity = (visible ? state.opacity : 0).toFixed(3);
      names.style.visibility = visible ? 'visible' : 'hidden';
      names.setAttribute('aria-hidden', String(!visible));
      for (const label of labels.values()) label.hidden = true;
      for (const { key, x, y } of state.labels) {
        const label = labels.get(key);
        if (!label) continue;
        label.hidden = !visible;
        label.style.setProperty('--fit10-label-x', `${(x * 100).toFixed(2)}%`);
        label.style.top = `${(y * 100).toFixed(2)}%`;
      }
    },
  };
}

function initFit10Section(section) {
  let mountPromise = null;
  let api = null;

  function ensureMounted() {
    if (mountPromise) return mountPromise;
    section.dataset.fit10State = 'loading';
    mountPromise = Promise.all([
      import('./fit10-cena.js'),
      import('./fit10-roteiro.js'),
    ])
      .then(async ([{ mountFit10 }, { chapters, pieces }]) => {
        const controller = createContentController(section, chapters, pieces);
        section.addEventListener('fit10:progress', ({ detail }) => controller.update(detail));
        api = await mountFit10(section, controller);
        syncExternalScrollers(initialStep ? window.scrollY : undefined);
        return api;
      })
      .catch((error) => {
        console.error('Erro ao montar o Sistema Fit10 3D:', error);
        section.dataset.fit10State = 'fallback';
        throw error;
      });
    return mountPromise;
  }

  async function jumpToStep(step) {
    try {
      const instance = await ensureMounted();
      const ok = instance.goToStep(step);
      if (ok) {
        syncExternalScrollers(window.scrollY);
      }
      return ok;
    } catch {
      section.scrollIntoView({ behavior: isStaticQuery ? 'auto' : 'smooth' });
      return false;
    }
  }

  /* Navegacao do banner .pdtHero ligada ao goToStep da cena 3D. */
  const heroNavLinks = document.querySelectorAll('.pdtHero__nav a[data-fit10-goto]');
  for (const link of heroNavLinks) {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const step = link.getAttribute('data-fit10-goto');
      if (step) jumpToStep(step);
    });
  }

  window.Fit10Nav = {
    goToStep: jumpToStep,
    ensureMounted,
  };

  /* Se houver ?passo= na URL, monta imediatamente para saltar ao destino.
     Caso contrario, adia o download do 3D ate o primeiro scroll (> 40px) ou
     entrada de #fit10 na viewport (mantem LCP inicial leve no PageSpeed). */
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
  for (const section of document.querySelectorAll('[data-fit10]')) {
    initFit10Section(section);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
