import * as THREE from 'three';
import { GLTFLoader } from '../vendor/three/GLTFLoader.js';
import { STOPS } from './journey-data.js';
import { toggleAudio, setAudioStop, ringKhatynBell } from './sound.js';

(function () {
  'use strict';

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.documentElement;
  const spaceEl = document.getElementById('space');
  const canvasHost = document.getElementById('canvasHost');
  const flightEl = document.getElementById('flight');
  const veilEl = document.getElementById('veil');
  const topbarEl = document.getElementById('topbar');
  const hintEl = document.getElementById('flyHint');
  const loaderEl = document.getElementById('flightLoader');
  const loaderBar = document.getElementById('loaderBar');

  // Элементы HUD
  const plateEl = document.getElementById('storyPlate');
  const plateKicker = document.getElementById('plateKicker');
  const plateTitle = document.getElementById('plateTitle');
  const plateLead = document.getElementById('plateLead');
  const plateStat = document.getElementById('plateStat');
  const plateDetailBtn = document.getElementById('plateDetailBtn');
  const plateGroundBtn = document.getElementById('plateGroundBtn');
  const coordsEl = document.getElementById('geoCoords');
  const altEl = document.getElementById('geoAlt');
  const bellHudEl = document.getElementById('bellHud');
  const bellHudCount = document.getElementById('bellHudCount');

  const horizonNav = document.getElementById('horizonNav');
  const horizonFill = document.getElementById('horizonFill');
  const horizonDots = Array.from(document.querySelectorAll('[data-stop]'));
  const autoPilotBtn = document.getElementById('autoPilotBtn');
  const audioBtn = document.getElementById('audioBtn');

  // Музейный ящик («Подробнее о месте») и лайтбокс
  const drawerEl = document.getElementById('detailDrawer');
  const drawerBackdrop = document.getElementById('drawerBackdrop');
  const drawerClose = document.getElementById('drawerClose');
  const drawerKicker = document.getElementById('drawerKicker');
  const drawerCoords = document.getElementById('drawerCoords');
  const drawerTitle = document.getElementById('drawerTitle');
  const drawerBody = document.getElementById('drawerBody');
  const drawerQuote = document.getElementById('drawerQuote');
  const drawerQuoteBy = document.getElementById('drawerQuoteBy');
  const drawerGallery = document.getElementById('drawerGallery');
  const drawerPrev = document.getElementById('drawerPrev');
  const drawerNext = document.getElementById('drawerNext');

  const lightboxEl = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightboxImg');
  const lightboxCap = document.getElementById('lightboxCap');
  const lightboxClose = document.getElementById('lightboxClose');

  // Lenis + GSAP
  const hasGsap = !!(window.gsap && window.ScrollTrigger);
  if (hasGsap) gsap.registerPlugin(ScrollTrigger);

  let lenis = null;
  if (!reduce && window.Lenis) {
    lenis = new Lenis({
      duration: 1.35,
      easing: (t) => 1 - Math.pow(1 - t, 3),
      smoothWheel: true,
      touchMultiplier: 1.35
    });
    if (hasGsap) {
      lenis.on('scroll', ScrollTrigger.update);
      gsap.ticker.add((time) => lenis.raf(time * 1000));
      gsap.ticker.lagSmoothing(0);
    } else {
      const lraf = (t) => { lenis.raf(t); requestAnimationFrame(lraf); };
      requestAnimationFrame(lraf);
    }
  }
  window.__lenis = lenis;

  // Меню мобильное
  const menuBtn = document.getElementById('menuBtn');
  const navEl = document.getElementById('nav');
  const closeMenu = () => {
    if (!navEl) return;
    navEl.classList.remove('is-open');
    if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
  };
  if (menuBtn && navEl) {
    menuBtn.addEventListener('click', () => {
      const open = !navEl.classList.contains('is-open');
      navEl.classList.toggle('is-open', open);
      menuBtn.setAttribute('aria-expanded', String(open));
    });
  }

  // Проверка WebGL и prefers-reduced-motion
  function checkWebGL() {
    try {
      const c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch (e) {
      return false;
    }
  }

  const use3D = !reduce && checkWebGL();
  if (!use3D) {
    root.classList.add('flat');
    if (loaderEl) loaderEl.style.display = 'none';
  }

  // =========================================================================
  // СТОП-АНКЕРЫ И НАВИГАЦИЯ (работает и в 3D, и в fallback)
  // =========================================================================
  const N_STOPS = STOPS.length; // 8 (0..7)
  let vh = window.innerHeight || 800;
  let vw = window.innerWidth || 1280;
  let SEG = vh * 1.15;

  function updateFlightHeight() {
    vh = window.innerHeight || 800;
    vw = window.innerWidth || 1280;
    SEG = vh * (vw < 760 ? 1.05 : 1.18);
    if (use3D && flightEl) {
      flightEl.style.height = Math.round(N_STOPS * SEG + vh * 0.5) + 'px';
    }
  }
  updateFlightHeight();

  function scrollToStop(idx, duration = 2.0) {
    const clamped = Math.max(0, Math.min(N_STOPS - 1, idx));
    if (!use3D) {
      const fallback = document.getElementById('flat-' + STOPS[clamped].id);
      if (fallback) fallback.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
      return;
    }
    const targetY = clamped * SEG + 2;
    if (lenis) lenis.scrollTo(targetY, { duration });
    else window.scrollTo({ top: targetY, behavior: 'smooth' });
  }

  let activeStop = -1;
  let drawerStop = 0;

  function renderPlate(idx) {
    if (idx === activeStop) return;
    activeStop = idx;
    const d = STOPS[idx];
    if (plateEl) {
      plateEl.classList.add('is-swapping');
      setTimeout(() => {
        if (plateKicker) plateKicker.textContent = d.kicker;
        if (plateTitle) plateTitle.textContent = d.title;
        if (plateLead) plateLead.textContent = d.lead;
        if (plateStat) plateStat.textContent = d.stat;
        if (plateGroundBtn) plateGroundBtn.hidden = idx !== N_STOPS - 1;
        plateEl.classList.remove('is-swapping');
      }, 150);
    }
    if (coordsEl) coordsEl.textContent = d.coords;
    if (altEl) altEl.textContent = d.altitude;
    if (bellHudEl) bellHudEl.classList.toggle('is-visible', idx === 4);
    setAudioStop(idx);
  }

  function openDrawer(idx) {
    drawerStop = Math.max(0, Math.min(N_STOPS - 1, idx));
    const d = STOPS[drawerStop];
    drawerKicker.textContent = d.kicker;
    drawerCoords.textContent = d.coords + ' · ' + d.altitude;
    drawerTitle.textContent = d.title;
    drawerBody.innerHTML = '';
    d.essay.forEach((pText) => {
      const p = document.createElement('p');
      p.textContent = pText;
      drawerBody.appendChild(p);
    });
    drawerQuote.textContent = d.quote;
    drawerQuoteBy.textContent = d.quoteBy;

    drawerGallery.innerHTML = '';
    d.photos.forEach((ph) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'drawer-photo';
      const frame = document.createElement('div');
      frame.className = 'drawer-photo-frame';
      const img = document.createElement('img');
      img.src = ph.src;
      img.alt = ph.caption;
      frame.appendChild(img);
      const cap = document.createElement('span');
      cap.textContent = ph.caption;
      btn.append(frame, cap);
      btn.addEventListener('click', () => openLightbox(ph.src, ph.caption));
      drawerGallery.appendChild(btn);
    });

    drawerPrev.disabled = drawerStop === 0;
    drawerNext.disabled = drawerStop === N_STOPS - 1;
    drawerEl.classList.add('is-open');
    drawerEl.setAttribute('aria-hidden', 'false');
    if (drawerBackdrop) drawerBackdrop.classList.add('is-open');
    if (lenis) lenis.stop();
  }

  function closeDrawer() {
    if (!drawerEl || !drawerEl.classList.contains('is-open')) return;
    drawerEl.classList.remove('is-open');
    drawerEl.setAttribute('aria-hidden', 'true');
    if (drawerBackdrop) drawerBackdrop.classList.remove('is-open');
    if (lenis) lenis.start();
  }

  function openLightbox(src, caption) {
    lightboxImg.src = src;
    lightboxImg.alt = caption;
    lightboxCap.textContent = caption;
    lightboxEl.classList.add('is-open');
    lightboxEl.setAttribute('aria-hidden', 'false');
  }
  function closeLightbox() {
    if (!lightboxEl) return;
    lightboxEl.classList.remove('is-open');
    lightboxEl.setAttribute('aria-hidden', 'true');
  }

  if (plateDetailBtn) plateDetailBtn.addEventListener('click', () => openDrawer(Math.max(0, activeStop)));
  if (drawerClose) drawerClose.addEventListener('click', closeDrawer);
  if (drawerBackdrop) drawerBackdrop.addEventListener('click', closeDrawer);
  if (drawerPrev) drawerPrev.addEventListener('click', () => { if (drawerStop > 0) { scrollToStop(drawerStop - 1, 1.4); openDrawer(drawerStop - 1); } });
  if (drawerNext) drawerNext.addEventListener('click', () => { if (drawerStop < N_STOPS - 1) { scrollToStop(drawerStop + 1, 1.4); openDrawer(drawerStop + 1); } });
  if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);
  if (lightboxEl) lightboxEl.addEventListener('click', (e) => { if (e.target === lightboxEl) closeLightbox(); });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (lightboxEl && lightboxEl.classList.contains('is-open')) closeLightbox();
      else closeDrawer();
      return;
    }
    if (drawerEl && drawerEl.classList.contains('is-open')) return;
    if (use3D && window.scrollY < (N_STOPS - 0.3) * SEG) {
      if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault();
        stopAutoPilot();
        scrollToStop(Math.min(N_STOPS - 1, Math.max(0, activeStop) + 1), 1.6);
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        stopAutoPilot();
        scrollToStop(Math.max(0, activeStop - 1), 1.6);
      }
    }
  });

  horizonDots.forEach((btn) => {
    btn.addEventListener('click', () => {
      stopAutoPilot();
      scrollToStop(parseInt(btn.dataset.stop, 10), 2.1);
    });
  });

  if (audioBtn) {
    audioBtn.addEventListener('click', () => {
      const on = toggleAudio();
      audioBtn.setAttribute('aria-pressed', String(on));
      audioBtn.classList.toggle('is-active', on);
      audioBtn.querySelector('.audio-label').textContent = on ? 'Звук вкл' : 'Звук';
      if (on) setAudioStop(Math.max(0, activeStop));
    });
  }

  // Якорные ссылки навигации
  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      closeMenu();
      stopAutoPilot();
      if (a.dataset.go !== undefined) {
        e.preventDefault();
        scrollToStop(parseInt(a.dataset.go, 10), 2.0);
        return;
      }
      const target = document.querySelector(a.getAttribute('href'));
      if (!target) return;
      e.preventDefault();
      if (lenis) lenis.scrollTo(target, { offset: -12, duration: 2.0 });
      else target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
    });
  });

  // Автополёт
  let autoPilot = false;
  let autoRaf = 0;
  function stopAutoPilot() {
    if (!autoPilot) return;
    autoPilot = false;
    if (autoRaf) cancelAnimationFrame(autoRaf);
    if (autoPilotBtn) {
      autoPilotBtn.setAttribute('aria-pressed', 'false');
      autoPilotBtn.classList.remove('is-playing');
      autoPilotBtn.querySelector('.ap-label').textContent = 'Автополёт';
    }
  }
  function startAutoPilot() {
    if (!use3D || autoPilot) return;
    autoPilot = true;
    if (autoPilotBtn) {
      autoPilotBtn.setAttribute('aria-pressed', 'true');
      autoPilotBtn.classList.add('is-playing');
      autoPilotBtn.querySelector('.ap-label').textContent = 'Пауза';
    }
    const maxFlightY = (N_STOPS - 1) * SEG + 2;
    let lastTs = performance.now();
    function step(now) {
      if (!autoPilot) return;
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const curY = window.scrollY;
      if (curY >= maxFlightY - 2) {
        stopAutoPilot();
        return;
      }
      // Медленнее у ключевых остановок, плавно быстрее в перелётах
      const s = curY / SEG;
      const distToStop = Math.abs(s - Math.round(s));
      const speedMult = 0.55 + Math.min(1, distToStop * 2.5) * 0.95;
      const nextY = Math.min(maxFlightY, curY + SEG * 0.14 * speedMult * dt);
      window.scrollTo(0, nextY);
      if (lenis) lenis.raf(now);
      autoRaf = requestAnimationFrame(step);
    }
    autoRaf = requestAnimationFrame(step);
  }
  if (autoPilotBtn) {
    autoPilotBtn.addEventListener('click', () => {
      if (autoPilot) stopAutoPilot();
      else {
        if (window.scrollY > (N_STOPS - 1) * SEG) window.scrollTo(0, 0);
        startAutoPilot();
      }
    });
  }
  ['wheel', 'touchstart'].forEach((ev) => window.addEventListener(ev, stopAutoPilot, { passive: true }));

  // Колокол Хатыни: живой отсчёт каждые 30 секунд
  let bellTimerSec = 30;
  let bellStrikeImpulse = 0;
  let bellRippleProgress = -1;
  setInterval(() => {
    bellTimerSec = bellTimerSec <= 1 ? 30 : bellTimerSec - 1;
    if (bellHudCount) bellHudCount.textContent = String(bellTimerSec);
    if (bellTimerSec === 30) {
      bellStrikeImpulse = 1.0;
      bellRippleProgress = 0.0;
      if (activeStop === 4) ringKhatynBell();
    }
  }, 1000);

  // Для тестовой доступности и превью
  renderPlate(0);

  if (!use3D) {
    return;
  }

  // =========================================================================
  // THREE.JS: СЦЕНА, СВЕТ, НЕБО, МОДЕЛИ И КРИВЫЕ ПОЛЁТА
  // =========================================================================
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(vw, vh);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  canvasHost.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x1b2723, 0.014);

  const camera = new THREE.PerspectiveCamera(48, vw / vh, 0.15, 420);

  // Освещение (плавно меняется по атмосфере каждой остановки)
  const hemiLight = new THREE.HemisphereLight(0xdce6f2, 0x2a241f, 0.95);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
  keyLight.position.set(16, 24, 18);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xd8515c, 0.85);
  rimLight.position.set(-18, 10, -24);
  scene.add(rimLight);

  const flameLight = new THREE.PointLight(0xff6b2b, 0.0, 26, 1.5);
  flameLight.position.set(1.2, -1.8, -66.2);
  scene.add(flameLight);

  const ruzhaLight = new THREE.PointLight(0xe03b4b, 2.5, 22, 1.4);
  ruzhaLight.position.set(1.5, 0.2, 2.0);
  scene.add(ruzhaLight);

  // Атмосферный купол неба (GLSL градиент)
  const ATMOSPHERES = [
    { top: '#14221e', hor: '#524b3d', bot: '#171f1a', fog: '#1e2723', fd: 0.017, key: '#ffd9a8', ki: 2.2, hemi: 0.98 }, // 0: Рассвет над пущей
    { top: '#161e2b', hor: '#664a35', bot: '#181615', fog: '#221f21', fd: 0.017, key: '#ffcf94', ki: 2.2, hemi: 0.96 }, // 1: Полоцк и Слово
    { top: '#0e131c', hor: '#3d201d', bot: '#100e11', fog: '#191418', fd: 0.018, key: '#ffbfa0', ki: 1.85, hemi: 0.85 }, // 2: Брест
    { top: '#091412', hor: '#1c3025', bot: '#0b120e', fog: '#101d17', fd: 0.022, key: '#c9e0d2', ki: 1.65, hemi: 0.88 }, // 3: Партизанский лес
    { top: '#121317', hor: '#2e2626', bot: '#131113', fog: '#1b191b', fd: 0.019, key: '#edd8c9', ki: 1.80, hemi: 0.88 }, // 4: Хатынь
    { top: '#1b2a3b', hor: '#7a5a41', bot: '#212820', fog: '#282d2f', fd: 0.016, key: '#ffe2ad', ki: 2.4, hemi: 1.08 }, // 5: Курган Славы
    { top: '#03060f', hor: '#0c1d3d', bot: '#02040a', fog: '#040814', fd: 0.002, key: '#ffffff', ki: 2.9, hemi: 0.72 }, // 6: Орбита
    { top: '#78aad6', hor: '#dfeaf3', bot: '#ece8de', fog: '#dce6ee', fd: 0.008, key: '#fff7e8', ki: 2.6, hemi: 1.42 }  // 7: Минск (светлый день)
  ];

  const skyGeo = new THREE.SphereGeometry(260, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(ATMOSPHERES[0].top) },
      uHor: { value: new THREE.Color(ATMOSPHERES[0].hor) },
      uBot: { value: new THREE.Color(ATMOSPHERES[0].bot) }
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uHor;
      uniform vec3 uBot;
      varying vec3 vDir;
      void main() {
        float h = vDir.y;
        vec3 col = mix(uHor, uTop, smoothstep(0.0, 0.55, max(0.0, h)));
        col = mix(col, uBot, smoothstep(0.0, 0.45, max(0.0, -h)));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyDome);

  // =========================================================================
  // КРИВАЯ ПОЛЁТА (кусочная Catmull-Rom по параметру s в [0 .. 7.7])
  // =========================================================================
  // Каждый узел: [s, camX, camY, camZ, lookX, lookY, lookZ]
  const KNOTS = [
    [0.00,  0.2,  0.2,   12.0,   1.4,  0.2,    0.0], // Stop 0: Вход перед воротами Ружи
    [0.45,  1.5,  0.2,   -2.5,   2.2,  0.6,  -22.0], // Пролёт СКВОЗЬ ворота Ружи
    [1.00, -3.2,  1.2,  -21.5,   2.4,  0.9,  -34.0], // Stop 1: Софийский собор в Полоцке
    [1.48,  6.2,  2.0,  -43.5,   2.5,  0.9,  -35.0], // Облет собора справа
    [2.00, -0.8, -0.2,  -55.5,   1.2,  0.1,  -70.0], // Stop 2: Перед Звездой Бреста и Вечным огнём
    [2.48,  1.2,  0.2,  -74.0,   0.4,  0.0,  -95.0], // Пролёт СКВОЗЬ Звезду Брестской крепости
    [3.00,  0.4, -0.3, -103.0,  -0.6,  0.5, -116.0], // Stop 3: Слалом в партизанском сосновом лесу
    [3.48, -1.2,  0.2, -118.5,   1.4,  0.6, -135.0], // Выход из леса
    [4.00, -4.4,  1.0, -131.5,   2.8,  1.1, -146.0], // Stop 4: Хатынь (обелиск, колокол, 149 огней)
    [4.50,  7.4,  2.2, -150.5,   3.4,  1.1, -146.5], // Тихий облёт Хатыни
    [5.00, -5.6,  0.6, -166.0,   2.3,  1.5, -182.0], // Stop 5: Курган Славы
    [5.52,  4.8,  6.4, -185.0,   2.2,  4.4, -184.0], // Спиральный взлёт вдоль 4 штыков в небо
    [6.00, -3.8, 12.6, -210.5,   2.4, 11.4, -224.0], // Stop 6: Орбита Земли, Союз МС-25
    [6.50,  4.2, 10.2, -234.0,   1.5,  6.2, -248.0], // Спуск с орбиты к Беларуси
    [7.00, -4.4,  2.2, -248.0,   2.1,  2.3, -262.0], // Stop 7: Минск, белый аист и Нац. библиотека
    [7.70, -0.6,  3.6, -267.5,   0.8,  3.8, -276.0]  // Финальное растворение в светлом дне
  ];

  function catmullVec(p0, p1, p2, p3, t, out) {
    const t2 = t * t, t3 = t2 * t;
    out.x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
    out.y = 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
    out.z = 0.5 * ((2 * p1.z) + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3);
    return out;
  }

  const camPts = KNOTS.map((k) => new THREE.Vector3(k[1], k[2], k[3]));
  const lookPts = KNOTS.map((k) => new THREE.Vector3(k[4], k[5], k[6]));

  function sampleFlight(sVal, outCam, outLook) {
    const sClamped = Math.max(0, Math.min(KNOTS[KNOTS.length - 1][0], sVal));
    let seg = 0;
    while (seg < KNOTS.length - 2 && sClamped > KNOTS[seg + 1][0]) seg++;
    const s0 = KNOTS[seg][0], s1 = KNOTS[seg + 1][0];
    const t = Math.max(0, Math.min(1, (sClamped - s0) / (s1 - s0)));
    const i0 = Math.max(0, seg - 1);
    const i1 = seg;
    const i2 = seg + 1;
    const i3 = Math.min(KNOTS.length - 1, seg + 2);
    catmullVec(camPts[i0], camPts[i1], camPts[i2], camPts[i3], t, outCam);
    catmullVec(lookPts[i0], lookPts[i1], lookPts[i2], lookPts[i3], t, outLook);
  }

  // Лёгкое «притяжение» (замедление) у каждой из 8 главных остановок
  function applyStopDwell(rawS) {
    if (rawS >= 7.0) return rawS;
    const i = Math.floor(rawS);
    const f = rawS - i;
    // Мягкая S-кривая: дольше любуемся памятником на целых значениях s
    const eased = f - 0.16 * Math.sin(f * Math.PI * 2) / (Math.PI * 2) * 2.2;
    return i + Math.max(0, Math.min(1, eased));
  }

  // =========================================================================
  // ЖИВАЯ КРАСНАЯ НИТЬ БЕЛАРУСИ (TubeGeometry + анимированный шейдер)
  // =========================================================================
  const threadControlPts = [
    new THREE.Vector3(1.1, -0.9, 10.5),
    new THREE.Vector3(1.5, -0.5, 0.0),    // Сквозь Ружу
    new THREE.Vector3(2.4, -0.7, -23.0),
    new THREE.Vector3(0.4, -1.2, -36.5),  // Вокруг Софии
    new THREE.Vector3(1.2, -1.4, -58.0),
    new THREE.Vector3(1.2, -0.6, -70.0),  // Сквозь Звезду Бреста над Вечным огнём
    new THREE.Vector3(0.3, -1.3, -96.0),
    new THREE.Vector3(0.8, -1.2, -108.0), // Между партизанских сосен
    new THREE.Vector3(-0.7, -1.1, -120.0),
    new THREE.Vector3(0.8, -1.5, -136.0),
    new THREE.Vector3(4.9, -1.3, -148.0), // Вокруг Хатыни
    new THREE.Vector3(0.6, -1.6, -170.0),
    new THREE.Vector3(4.2,  3.2, -183.5), // Вдоль штыков Кургана Славы
    new THREE.Vector3(0.2, 10.6, -214.0), // Подъём на орбиту
    new THREE.Vector3(3.2, 10.4, -225.0),
    new THREE.Vector3(0.0, -0.35, -252.5), // Возвращение в Минск (под кристаллом)
    new THREE.Vector3(3.1, -0.55, -265.0)
  ];
  const threadCurve = new THREE.CatmullRomCurve3(threadControlPts, false, 'centripetal', 0.4);
  const threadGeo = new THREE.TubeGeometry(threadCurve, 340, 0.068, 8, false);
  const threadMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uProg: { value: 0 }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uProg;
      varying vec2 vUv;
      void main() {
        float weave = 0.5 + 0.5 * sin(vUv.x * 520.0 + vUv.y * 12.0);
        float pulse = exp(-pow((vUv.x - uProg) * 14.0, 2.0));
        float wave = 0.5 + 0.5 * sin(vUv.x * 40.0 - uTime * 3.0);
        vec3 baseRed = vec3(0.46, 0.04, 0.08);
        vec3 brightRed = vec3(0.84, 0.11, 0.18);
        vec3 goldGlow = vec3(1.0, 0.76, 0.45);
        vec3 col = mix(baseRed, brightRed, weave * 0.65 + wave * 0.25);
        col = mix(col, goldGlow, pulse * 0.65);
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const threadMesh = new THREE.Mesh(threadGeo, threadMat);
  scene.add(threadMesh);

  // 8 светящихся узлов-крестиков вдоль нити
  const knotGeo = new THREE.OctahedronGeometry(0.24, 0);
  const knotMat = new THREE.MeshStandardMaterial({
    color: 0xc92a3f,
    emissive: 0xd9384a,
    emissiveIntensity: 1.4,
    roughness: 0.3
  });
  const threadKnots = [];
  for (let i = 0; i < 8; i++) {
    const t = 0.06 + (i / 7) * 0.88;
    const knot = new THREE.Mesh(knotGeo, knotMat);
    knot.position.copy(threadCurve.getPointAt(t));
    scene.add(knot);
    threadKnots.push(knot);
  }

  // =========================================================================
  // СПЕЦИАЛЬНЫЕ ЭФФЕКТЫ: ОГОНЬ БРЕСТА, ИСКРЫ И СТЕЛЫ ХАТЫНИ, ЗЕМЛЯ И ЧАСТИЦЫ
  // =========================================================================

  // 1. Живой GLSL Вечный огонь Брестской крепости
  const flameGeo = new THREE.ConeGeometry(0.46, 1.65, 20, 12, true);
  flameGeo.translate(0, 0.82, 0);
  const flameMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float h = uv.y;
        float sway = sin(uTime * 5.2 + h * 6.0) * 0.11 * h + cos(uTime * 8.1 + h * 9.0) * 0.05 * h;
        p.x += sway;
        p.z += cos(uTime * 4.5 + h * 5.0) * 0.08 * h;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float h = vUv.y;
        float flicker = 0.65 + 0.35 * sin(uTime * 11.0 + vUv.x * 18.0 - h * 14.0);
        float alpha = (1.0 - smoothstep(0.15, 1.0, h)) * smoothstep(0.0, 0.12, h) * flicker * 0.92;
        vec3 core = vec3(1.0, 0.92, 0.65);
        vec3 mid = vec3(1.0, 0.42, 0.12);
        vec3 tip = vec3(0.75, 0.10, 0.14);
        vec3 col = mix(core, mid, smoothstep(0.0, 0.48, h));
        col = mix(col, tip, smoothstep(0.48, 0.95, h));
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
  const flameMesh = new THREE.Mesh(flameGeo, flameMat);
  flameMesh.position.set(1.2, -2.76, -66.22);
  scene.add(flameMesh);

  // 2. Хатынь: 149 искр-крестиков (75 красных детей, 74 светлых взрослых)
  const crossShapeGeo = new THREE.OctahedronGeometry(0.11, 0);
  const crossMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const khatynSparks = new THREE.InstancedMesh(crossShapeGeo, crossMat, 149);
  const sparkData = [];
  const dummy = new THREE.Object3D();
  const cChild = new THREE.Color('#e03146');
  const cAdult = new THREE.Color('#ece8de');
  for (let i = 0; i < 149; i++) {
    const isChild = i < 75;
    const ang = (i / 149) * Math.PI * 16 + (i % 5) * 0.7;
    const rad = 2.1 + ((i * 37) % 100) / 100 * 5.8;
    const yBase = -2.4 + ((i * 53) % 100) / 100 * 7.8;
    sparkData.push({ ang, rad, yBase, speed: 0.08 + (i % 7) * 0.015, phase: i * 0.4 });
    khatynSparks.setColorAt(i, isChild ? cChild : cAdult);
  }
  khatynSparks.instanceColor.needsUpdate = true;
  scene.add(khatynSparks);

  // Волна звона колокола Хатыни
  const bellWaveGeo = new THREE.RingGeometry(0.55, 0.68, 48);
  const bellWaveMat = new THREE.MeshBasicMaterial({
    color: 0xe6be6a,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending
  });
  const bellWaveMesh = new THREE.Mesh(bellWaveGeo, bellWaveMat);
  bellWaveMesh.position.set(3.8, 4.75, -146.0);
  bellWaveMesh.rotation.x = Math.PI * 0.35;
  scene.add(bellWaveMesh);

  // 30 стел «Каждый третий» вокруг мемориала Хатыни
  const stelaGeo = new THREE.BoxGeometry(0.24, 2.1, 0.12);
  const stelaMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.05 });
  const stelaeMesh = new THREE.InstancedMesh(stelaGeo, stelaMat, 30);
  const stelaAlive = new THREE.Color('#dcd7cb');
  const stelaLost = new THREE.Color('#393c43');
  for (let i = 0; i < 30; i++) {
    const row = Math.floor(i / 10);
    const col = i % 10;
    const ang = -1.15 + (col / 9) * 2.3;
    const r = 8.2 + row * 2.6;
    dummy.position.set(3.8 + Math.sin(ang) * r, -2.55, -146.0 - Math.cos(ang) * r);
    dummy.rotation.set(0, -ang, 0);
    const lost = i % 3 === 2;
    dummy.scale.set(1, lost ? 0.65 : 1.0, 1);
    dummy.updateMatrix();
    stelaeMesh.setMatrixAt(i, dummy.matrix);
    stelaeMesh.setColorAt(i, lost ? stelaLost : stelaAlive);
  }
  stelaeMesh.instanceColor.needsUpdate = true;
  scene.add(stelaeMesh);

  // Земляные/туманные основания и мягкие световые ореолы у ключевых памятников
  function makeRadialTexture(innerHex, outerAlpha = 0) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const cx = c.getContext('2d');
    const g = cx.createRadialGradient(128, 128, 6, 128, 128, 128);
    g.addColorStop(0, innerHex);
    g.addColorStop(0.55, innerHex.replace(/[\d.]+\)$/, '0.35)'));
    g.addColorStop(1, `rgba(0,0,0,${outerAlpha})`);
    cx.fillStyle = g;
    cx.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  }
  const groundDiscTex = makeRadialTexture('rgba(34, 42, 36, 0.82)');
  const groundDiscGeo = new THREE.CircleGeometry(15, 36);
  groundDiscGeo.rotateX(-Math.PI / 2);
  const groundConfigs = [
    { pos: [3.1, -2.55, -34.0], col: 0x3b352e, s: 1.0 },
    { pos: [1.2, -3.25, -70.0], col: 0x262930, s: 1.15 },
    { pos: [0.0, -3.85, -108.0], col: 0x1b2b20, s: 1.4 },
    { pos: [3.8, -3.65, -146.0], col: 0x282627, s: 1.2 },
    { pos: [3.5, -4.45, -182.0], col: 0x2a3529, s: 1.25 },
    { pos: [3.3, -1.65, -262.0], col: 0xd9d4c7, s: 1.25 }
  ];
  const groundDiscs = groundConfigs.map((cfg, idx) => {
    const m = new THREE.Mesh(
      groundDiscGeo,
      new THREE.MeshBasicMaterial({ map: groundDiscTex, color: cfg.col, transparent: true, depthWrite: false })
    );
    m.position.set(...cfg.pos);
    m.scale.setScalar(cfg.s);
    scene.add(m);
    return { m, stop: idx === 0 ? 1 : idx + 1 };
  });

  const haloTex = makeRadialTexture('rgba(255, 210, 145, 0.42)');
  const haloConfigs = [
    { pos: [1.5, 0.2, -0.5], col: 0xc92a3f, scale: 11, stop: 0 },
    { pos: [3.1, 2.2, -34.0], col: 0xffc875, scale: 13, stop: 1 },
    { pos: [1.2, -1.4, -66.5], col: 0xff6b2b, scale: 8, stop: 2 },
    { pos: [3.8, 3.2, -146.0], col: 0xe6be6a, scale: 11, stop: 4 },
    { pos: [3.5, 2.6, -182.0], col: 0xffd28e, scale: 14, stop: 5 },
    { pos: [3.3, 2.4, -262.0], col: 0xaad8f5, scale: 14, stop: 7 }
  ];
  const haloSprites = haloConfigs.map((h) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: haloTex,
      color: h.col,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }));
    sp.position.set(...h.pos);
    sp.scale.setScalar(h.scale);
    scene.add(sp);
    return { sp, stop: h.stop };
  });

  // 3. Орбита: Земля + оптическая атмосфера с эффектом Френеля + звёздное поле
  const earthGroup = new THREE.Group();
  earthGroup.position.set(2.0, -33.5, -242.0);
  scene.add(earthGroup);

  const earthTexCanvas = document.createElement('canvas');
  earthTexCanvas.width = 512;
  earthTexCanvas.height = 256;
  const ectx = earthTexCanvas.getContext('2d');
  const gradE = ectx.createLinearGradient(0, 0, 0, 256);
  gradE.addColorStop(0, '#10284e');
  gradE.addColorStop(0.45, '#19457a');
  gradE.addColorStop(0.55, '#255c47');
  gradE.addColorStop(1, '#122c52');
  ectx.fillStyle = gradE;
  ectx.fillRect(0, 0, 512, 256);
  ectx.fillStyle = 'rgba(240, 246, 255, 0.28)';
  for (let i = 0; i < 70; i++) {
    ectx.beginPath();
    ectx.ellipse((i * 73) % 512, 40 + (i * 41) % 175, 22 + (i % 5) * 9, 5 + (i % 3) * 3, 0.2, 0, Math.PI * 2);
    ectx.fill();
  }
  const earthTex = new THREE.CanvasTexture(earthTexCanvas);
  const earthMesh = new THREE.Mesh(
    new THREE.SphereGeometry(42, 48, 32),
    new THREE.MeshStandardMaterial({ map: earthTex, roughness: 0.72, metalness: 0.08 })
  );
  earthGroup.add(earthMesh);

  const atmosMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        float rim = pow(clamp(1.0 + dot(vNormal, vView), 0.0, 1.0), 3.2);
        vec3 col = mix(vec3(0.24, 0.58, 0.96), vec3(1.0, 0.82, 0.52), rim * 0.35);
        gl_FragColor = vec4(col, rim * 0.95);
      }
    `
  });
  const atmosMesh = new THREE.Mesh(new THREE.SphereGeometry(44.2, 48, 32), atmosMat);
  earthGroup.add(atmosMesh);

  // Звёзды вокруг орбитального сектора
  const starCount = 750;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    starPos[i * 3] = (Math.sin(i * 12.9898) * 43758.5453 % 1) * 140 - 70;
    starPos[i * 3 + 1] = 8 + Math.abs((Math.sin(i * 78.233) * 19341.12 % 1)) * 65;
    starPos[i * 3 + 2] = -180 - Math.abs((Math.sin(i * 39.42) * 31415.9 % 1)) * 120;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xf6f3ea, size: 0.28, transparent: true, opacity: 0.0 });
  const starPoints = new THREE.Points(starGeo, starMat);
  scene.add(starPoints);

  // 4. Взвешенные частицы воздуха (пыльца, угли, светлячки, пепел, солнечный свет)
  const dustCount = 480;
  const dustPos = new Float32Array(dustCount * 3);
  const dustBase = [];
  for (let i = 0; i < dustCount; i++) {
    const x = ((i * 79) % 100 / 100 - 0.5) * 34;
    const y = ((i * 53) % 100 / 100 - 0.5) * 24;
    const z = -((i / dustCount) * 280) + 14;
    dustBase.push(x, y, z);
    dustPos[i * 3] = x; dustPos[i * 3 + 1] = y; dustPos[i * 3 + 2] = z;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xe8e0cf,
    size: 0.14,
    transparent: true,
    opacity: 0.6,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  scene.add(dustPoints);

  // =========================================================================
  // АРХИВНЫЕ ФОТОПЛАСТИНЫ ВДОЛЬ МАРШРУТА (музейное сопровождение 3D-скульптур)
  // =========================================================================
  const texLoader = new THREE.TextureLoader();
  const PLAQUES = [
    { src: 'img/rushniki.webp', pos: [5.4, 2.2, -5.5],    rotY: -0.42, w: 2.8, h: 1.9, stop: 0 },
    { src: 'img/brest1.jpg',    pos: [5.4, 1.8, -62.5],   rotY: -0.46, w: 2.8, h: 1.9, stop: 2 },
    { src: 'img/poster.jpg',    pos: [-4.1, 3.3, -106.0], rotY: 0.38,  w: 2.1, h: 2.6, stop: 3 },
    { src: 'img/partisanki.webp', pos: [4.8, 3.3, -112.0], rotY: -0.40, w: 2.8, h: 1.9, stop: 3 },
    { src: 'img/khatyn2.jpg',   pos: [7.4, 2.4, -143.5],  rotY: -0.45, w: 2.8, h: 1.9, stop: 4 },
    { src: 'img/parade.jpg',    pos: [7.6, 2.7, -176.5],  rotY: -0.48, w: 2.8, h: 1.9, stop: 5 },
    { src: 'img/soyuz.webp',    pos: [-3.4, 14.0, -219.5], rotY: 0.36, w: 2.8, h: 1.9, stop: 6 },
    { src: 'img/minsk.webp',    pos: [7.6, 3.3, -258.5],  rotY: -0.46, w: 2.9, h: 1.9, stop: 7 }
  ];
  const plaqueMeshes = [];
  PLAQUES.forEach((pl) => {
    const grp = new THREE.Group();
    grp.position.set(...pl.pos);
    grp.rotation.y = pl.rotY;

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(pl.w + 0.14, pl.h + 0.14, 0.06),
      new THREE.MeshStandardMaterial({ color: 0xe6e0d2, roughness: 0.72, metalness: 0.08 })
    );
    grp.add(frame);

    const imgMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    texLoader.load(pl.src, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.repeat.set(0.80, 0.80);
      tex.offset.set(0.10, 0.10);
      imgMat.map = tex;
      imgMat.needsUpdate = true;
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(pl.w, pl.h), imgMat);
    plane.position.z = 0.036;
    grp.add(plane);

    scene.add(grp);
    plaqueMeshes.push({ grp, baseY: pl.pos[1], stop: pl.stop });
  });

  // =========================================================================
  // ЗАГРУЗКА 8 МОДЕЛЕЙ BLENDER (.glb)
  // =========================================================================
  const MONUMENT_SPECS = [
    { file: 'models/01_ruzha_gate.glb',      pos: [1.5, 0.2, 0.0],     scale: 1.15, rotY: 0.0 },
    { file: 'models/02_sophia_polotsk.glb',  pos: [3.1, -2.5, -34.0],  scale: 1.05, rotY: -0.35 },
    { file: 'models/03_brest_star.glb',      pos: [1.2, -3.2, -70.0],  scale: 1.08, rotY: 0.0 },
    { file: 'models/04_partisan_forest.glb', pos: [0.0, -3.8, -108.0], scale: 1.14, rotY: 0.0 },
    { file: 'models/05_khatyn_bell.glb',     pos: [3.8, -3.6, -146.0], scale: 1.08, rotY: -0.22 },
    { file: 'models/06_kurgan_slavy.glb',    pos: [3.5, -4.4, -182.0], scale: 1.06, rotY: -0.2 },
    { file: 'models/07_orbital_soyuz.glb',   pos: [2.9, 12.2, -222.0], scale: 1.02, rot: [0.42, -0.62, 0.34] },
    { file: 'models/08_minsk_stork.glb',     pos: [3.3, -1.6, -262.0], scale: 1.06, rotY: -0.32 }
  ];

  const monumentRoots = new Array(MONUMENT_SPECS.length).fill(null);
  let khatynBellNode = null;
  let wingLeftNode = null;
  let wingRightNode = null;
  let storkNode = null;
  let soyuzNode = null;
  let openBookNode = null;

  const gltfLoader = new GLTFLoader();
  let loadedCount = 0;

  MONUMENT_SPECS.forEach((spec, idx) => {
    gltfLoader.load(
      spec.file,
      (gltf) => {
        const obj = gltf.scene;
        obj.position.set(...spec.pos);
        obj.scale.setScalar(spec.scale);
        if (spec.rotY) obj.rotation.y = spec.rotY;
        if (spec.rot) obj.rotation.set(...spec.rot);
        scene.add(obj);
        monumentRoots[idx] = obj;

        obj.traverse((child) => {
          if (child.name === 'KhatynBell') khatynBellNode = child;
          if (child.name === 'WingLeft') wingLeftNode = child;
          if (child.name === 'WingRight') wingRightNode = child;
          if (child.name === 'WhiteStork') storkNode = child;
          if (child.name === 'SkarynaOpenBook') openBookNode = child;
          if (child.isMesh && child.material && (
            child.name.includes('Crimson') ||
            child.name.includes('PartisanRibbon') ||
            child.name.includes('BookRibbon') ||
            child.name.includes('KhatynHearth') ||
            child.name.includes('KurganBeacon')
          )) {
            child.material.color.setHex(0x9e1022);
            if (child.material.emissive) {
              child.material.emissive.setHex(0x8a0c1b);
              child.material.emissiveIntensity = 0.36;
            }
            child.material.roughness = 0.42;
          }
        });
        if (idx === 6) soyuzNode = obj;

        loadedCount++;
        if (loaderBar) loaderBar.style.transform = `scaleX(${(loadedCount / MONUMENT_SPECS.length).toFixed(3)})`;
        if (loadedCount === MONUMENT_SPECS.length && loaderEl) {
          setTimeout(() => loaderEl.classList.add('is-done'), 250);
        }
      },
      undefined,
      (err) => {
        console.error('Ошибка загрузки модели', spec.file, err);
        loadedCount++;
        if (loadedCount === MONUMENT_SPECS.length && loaderEl) loaderEl.classList.add('is-done');
      }
    );
  });

  // =========================================================================
  // ИНТЕРАКТИВНЫЙ ОРБИТ-ДРАГ И ПАРАЛЛАКС
  // =========================================================================
  let dragging = false;
  let dragStartX = 0, dragStartY = 0;
  let orbitYaw = 0, orbitPitch = 0;
  let targetYaw = 0, targetPitch = 0;
  let ptrX = 0, ptrY = 0;

  renderer.domElement.addEventListener('pointerdown', (e) => {
    dragging = true;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    renderer.domElement.classList.add('is-dragging');
  });
  window.addEventListener('pointermove', (e) => {
    ptrX = e.clientX / vw - 0.5;
    ptrY = e.clientY / vh - 0.5;
    if (!dragging) return;
    const dx = (e.clientX - dragStartX) / vw;
    const dy = (e.clientY - dragStartY) / vh;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    targetYaw = Math.max(-0.55, Math.min(0.55, targetYaw - dx * 1.4));
    targetPitch = Math.max(-0.26, Math.min(0.26, targetPitch - dy * 0.9));
  }, { passive: true });
  ['pointerup', 'pointercancel'].forEach((ev) => {
    window.addEventListener(ev, () => {
      dragging = false;
      renderer.domElement.classList.remove('is-dragging');
    });
  });

  // =========================================================================
  // ГЛАВНЫЙ ЦИКЛ РЕНДЕРА И ПАУЗА НА «ЗЕМЛЕ»
  // =========================================================================
  const camVec = new THREE.Vector3();
  const lookVec = new THREE.Vector3();
  const tmpC1 = new THREE.Color();
  const tmpC2 = new THREE.Color();
  const tmpC3 = new THREE.Color();
  const fogC1 = new THREE.Color();
  const fogC2 = new THREE.Color();
  const keyC1 = new THREE.Color();
  const keyC2 = new THREE.Color();
  let wasOnGround = false;
  let lastScrollY = -1;
  let prevTime = performance.now();

  function blendColors(hexA, hexB, t, out) {
    tmpC1.set(hexA);
    tmpC2.set(hexB);
    return out.copy(tmpC1).lerp(tmpC2, t);
  }

  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - prevTime) / 1000);
    prevTime = now;
    const tSec = now * 0.001;

    const scrollY = window.scrollY;
    const totalFlightPx = N_STOPS * SEG;
    const groundThreshold = totalFlightPx + vh * 0.35;

    if (scrollY > groundThreshold) {
      if (!wasOnGround) {
        wasOnGround = true;
        spaceEl.classList.add('is-gone');
        horizonNav.classList.add('is-hidden');
        plateEl.classList.add('is-hidden');
        if (hintEl) hintEl.classList.add('is-hidden');
        topbarEl.classList.remove('on-dark', 'on-light-sky');
        topbarEl.classList.add('is-solid');
      }
      return; // Полностью останавливаем WebGL рендер, когда пользователь в разделах «На земле»
    }

    if (wasOnGround) {
      wasOnGround = false;
      spaceEl.classList.remove('is-gone');
      horizonNav.classList.remove('is-hidden');
      plateEl.classList.remove('is-hidden');
      topbarEl.classList.add('on-dark');
      topbarEl.classList.remove('is-solid');
    }

    // Если пользователь начал скроллить — плавно возвращаем орбит-офсет к центру
    if (Math.abs(scrollY - lastScrollY) > 2) {
      targetYaw *= 0.86;
      targetPitch *= 0.86;
      lastScrollY = scrollY;
    }
    if (!dragging) {
      targetYaw *= 0.96;
      targetPitch *= 0.96;
    }
    orbitYaw += (targetYaw - orbitYaw) * 0.1;
    orbitPitch += (targetPitch - orbitPitch) * 0.1;

    const rawS = Math.max(0, Math.min(7.7, scrollY / SEG));
    const s = applyStopDwell(rawS);
    const prog = Math.max(0, Math.min(1, rawS / 7.0));

    // Камера и взгляд
    sampleFlight(s, camVec, lookVec);

    // Смещаем направление взгляда при орбит-перетаскивании и параллаксе курсора
    const offset = lookVec.clone().sub(camVec);
    const yawAxis = new THREE.Vector3(0, 1, 0);
    offset.applyAxisAngle(yawAxis, orbitYaw - ptrX * 0.055);
    offset.y += (orbitPitch - ptrY * 0.045) * offset.length() * 0.5;
    camera.position.copy(camVec);
    camera.lookAt(camVec.clone().add(offset));
    // Лёгкий естественный крен на поворотах
    camera.rotation.z += Math.sin(s * 1.4) * 0.025;

    skyDome.position.copy(camera.position);

    // Интерполяция неба, тумана и света
    const ai = Math.min(ATMOSPHERES.length - 2, Math.floor(rawS));
    const af = Math.max(0, Math.min(1, rawS - ai));
    const A = ATMOSPHERES[ai], B = ATMOSPHERES[ai + 1];

    skyMat.uniforms.uTop.value.copy(blendColors(A.top, B.top, af, tmpC3));
    skyMat.uniforms.uHor.value.copy(blendColors(A.hor, B.hor, af, tmpC3));
    skyMat.uniforms.uBot.value.copy(blendColors(A.bot, B.bot, af, tmpC3));

    fogC1.set(A.fog); fogC2.set(B.fog);
    scene.fog.color.copy(fogC1).lerp(fogC2, af);
    scene.fog.density = A.fd + (B.fd - A.fd) * af;

    keyC1.set(A.key); keyC2.set(B.key);
    keyLight.color.copy(keyC1).lerp(keyC2, af);
    keyLight.intensity = A.ki + (B.ki - A.ki) * af;
    hemiLight.intensity = A.hemi + (B.hemi - A.hemi) * af;

    // Световые акценты конкретных сцен
    const brestProximity = Math.max(0, 1 - Math.abs(rawS - 2.0) / 1.1);
    flameLight.intensity = brestProximity * (3.2 + Math.sin(tSec * 13.0) * 0.7 + Math.cos(tSec * 7.5) * 0.4);
    flameMat.uniforms.uTime.value = tSec;

    const orbitProximity = Math.max(0, 1 - Math.abs(rawS - 6.0) / 1.2);
    starMat.opacity = orbitProximity * 0.92;

    // Меняем цвет пыли на пепел/золото/звёздную пыль в зависимости от сцены
    if (rawS > 3.5 && rawS < 4.7) {
      dustMat.color.setHex(0xd9484f); // искры памяти над Хатынью
    } else if (rawS > 6.3) {
      dustMat.color.setHex(0xfff9ea); // дневной свет Минска
      dustMat.opacity = 0.42;
    } else {
      dustMat.color.setHex(0xe8e0cf);
      dustMat.opacity = 0.58;
    }

    // Нить
    threadMat.uniforms.uTime.value = tSec;
    threadMat.uniforms.uProg.value = prog;
    threadKnots.forEach((k, idx) => {
      k.rotation.y = tSec * 0.9 + idx;
      k.rotation.x = Math.sin(tSec * 1.2 + idx) * 0.3;
    });

    // Анимации 3D-скульптур
    if (openBookNode) {
      openBookNode.position.y = Math.sin(tSec * 1.4) * 0.08;
    }
    if (khatynBellNode) {
      if (bellStrikeImpulse > 0.002) bellStrikeImpulse *= Math.pow(0.45, dt);
      else bellStrikeImpulse = 0;
      const swing = Math.sin(tSec * 1.25) * 0.035 + Math.sin(tSec * 3.8) * 0.24 * bellStrikeImpulse;
      khatynBellNode.rotation.z = swing;
    }
    if (bellRippleProgress >= 0) {
      bellRippleProgress += dt * 0.45;
      if (bellRippleProgress >= 1) {
        bellRippleProgress = -1;
        bellWaveMat.opacity = 0;
      } else {
        const sc = 1 + bellRippleProgress * 9.5;
        bellWaveMesh.scale.set(sc, sc, 1);
        bellWaveMat.opacity = (1 - bellRippleProgress) * 0.72;
      }
    }

    // Изоляция эпох: не даём далёким будущим сценам и орбитальной Земле просвечивать сквозь предыдущие
    monumentRoots.forEach((m, idx) => {
      if (m) m.visible = Math.abs(rawS - idx) < 1.38;
    });
    groundDiscs.forEach((gd) => {
      gd.m.visible = Math.abs(rawS - gd.stop) < 1.25;
    });
    haloSprites.forEach((hs) => {
      hs.sp.visible = Math.abs(rawS - hs.stop) < 1.25;
    });

    const showOrbitEarth = rawS > 5.2 && rawS < 6.85;
    earthGroup.visible = showOrbitEarth;
    if (showOrbitEarth) {
      const orbitFade = Math.min(1, (rawS - 5.2) / 0.55, (6.85 - rawS) / 0.55);
      earthGroup.position.y = -33.5 - (1 - orbitFade) * 18.0;
    }

    const showKhatynExtras = rawS > 2.8 && rawS < 5.2;
    khatynSparks.visible = showKhatynExtras;
    stelaeMesh.visible = showKhatynExtras;
    bellWaveMesh.visible = showKhatynExtras;
    flameMesh.visible = rawS > 0.8 && rawS < 3.4;

    // 149 искр Хатыни (только когда камера рядом с Хатынью)
    if (showKhatynExtras) {
      for (let i = 0; i < 149; i++) {
        const sp = sparkData[i];
        const a = sp.ang + tSec * sp.speed;
        dummy.position.set(
          3.8 + Math.cos(a) * sp.rad,
          sp.yBase + Math.sin(tSec * 0.8 + sp.phase) * 0.28,
          -146.0 + Math.sin(a) * sp.rad
        );
        dummy.rotation.set(tSec + sp.phase, tSec * 0.7, 0);
        dummy.scale.setScalar(1.0);
        dummy.updateMatrix();
        khatynSparks.setMatrixAt(i, dummy.matrix);
      }
      khatynSparks.instanceMatrix.needsUpdate = true;
    }

    if (soyuzNode && Math.abs(rawS - 6.0) < 1.5) {
      soyuzNode.rotation.y = -0.62 + Math.sin(tSec * 0.35) * 0.08;
      soyuzNode.position.y = 12.2 + Math.sin(tSec * 0.6) * 0.14;
    }
    earthMesh.rotation.y = tSec * 0.015;

    // Белый аист парит над Минском
    if (wingLeftNode && wingRightNode) {
      const flap = Math.sin(tSec * 2.15) * 0.16;
      wingLeftNode.rotation.z = flap;
      wingRightNode.rotation.z = -flap;
    }
    if (storkNode) {
      storkNode.position.y = 5.55 + Math.sin(tSec * 1.1) * 0.18;
    }

    // Мягкое покачивание фотопластин
    plaqueMeshes.forEach((p, i) => {
      p.grp.visible = Math.abs(rawS - p.stop) < 1.2;
      if (p.grp.visible) p.grp.position.y = p.baseY + Math.sin(tSec * 0.8 + i) * 0.08;
    });

    // Переходная пелена при приземлении на «Землю»
    const landOpacity = Math.max(0, Math.min(1, (rawS - 7.12) / 0.55));
    if (veilEl) veilEl.style.opacity = landOpacity.toFixed(3);

    // Обновление HUD и строго согласованные светлая/тёмная темы
    const nearest = Math.max(0, Math.min(N_STOPS - 1, Math.round(rawS)));
    renderPlate(nearest);
    const isDaySky = rawS >= 6.55;
    const isSolidHeader = landOpacity >= 0.55 || scrollY >= totalFlightPx - vh * 0.45;
    spaceEl.classList.toggle('is-daylight', isDaySky);
    horizonDots.forEach((btn, k) => {
      btn.classList.toggle('is-active', k === nearest);
      btn.setAttribute('aria-current', k === nearest ? 'step' : 'false');
    });
    if (horizonFill) horizonFill.style.transform = `scaleX(${prog.toFixed(4)})`;
    if (hintEl) hintEl.classList.toggle('is-hidden', scrollY > 45);
    topbarEl.classList.toggle('on-light-sky', isDaySky && !isSolidHeader);
    topbarEl.classList.toggle('on-dark', !isSolidHeader);
    topbarEl.classList.toggle('is-solid', isSolidHeader);

    renderer.render(scene, camera);
  }

  window.addEventListener('resize', () => {
    updateFlightHeight();
    camera.aspect = vw / vh;
    camera.updateProjectionMatrix();
    renderer.setSize(vw, vh);
    if (hasGsap) ScrollTrigger.refresh();
  });

  // Горизонтальное обновление через scroll сразу после инициализации
  requestAnimationFrame(animate);
})();
