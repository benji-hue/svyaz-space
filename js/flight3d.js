import * as THREE from 'three';
import { GLTFLoader } from '../vendor/three/GLTFLoader.js';
import { RoomEnvironment } from '../vendor/three/environments/RoomEnvironment.js';
import { EffectComposer } from '../vendor/three/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/three/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/three/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from '../vendor/three/postprocessing/ShaderPass.js';
import { OutputPass } from '../vendor/three/postprocessing/OutputPass.js';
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

  // HUD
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

  // Музейный ящик и лайтбокс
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

  // Мобильное меню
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

  const N_STOPS = STOPS.length; // 8 (0..7)
  let vh = window.innerHeight || 800;
  let vw = window.innerWidth || 1280;
  let SEG = vh * 1.18;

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
    if (d.facts && d.facts.length) {
      const ul = document.createElement('ul');
      ul.className = 'drawer-facts';
      d.facts.forEach((f) => {
        const li = document.createElement('li');
        li.textContent = f;
        ul.appendChild(li);
      });
      drawerBody.appendChild(ul);
    }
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
      scrollToStop(parseInt(btn.dataset.stop, 10), 2.0);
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

  // Автополёт для живой презентации на сцене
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
      const s = curY / SEG;
      const distToStop = Math.abs(s - Math.round(s));
      const speedMult = 0.52 + Math.min(1, distToStop * 2.5) * 0.95;
      const nextY = Math.min(maxFlightY, curY + SEG * 0.135 * speedMult * dt);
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

  renderPlate(0);
  if (!use3D) return;

  // =========================================================================
  // THREE.JS: СТУДИЙНЫЙ HDR IBL, PBR-МАТЕРИАЛЫ И КИНЕМАТОГРАФИЧЕСКИЙ ПОСТПРОЦЕСС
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
  renderer.toneMappingExposure = 1.10;
  canvasHost.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x161e1b, 0.015);

  const camera = new THREE.PerspectiveCamera(46, vw / vh, 0.15, 380);

  // Реальные физические отражения (PMREM Studio IBL)
  const pmremGen = new THREE.PMREMGenerator(renderer);
  const envTex = pmremGen.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.82;
  pmremGen.dispose();

  // Постпроцессинг: Bloom только на ярких источниках + лёгкая киноплёнка и виньетка
  let composer = null;
  let bloomPass = null;
  let gradePass = null;
  try {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(new THREE.Vector2(vw, vh), 0.24, 0.48, 0.96);
    composer.addPass(bloomPass);

    gradePass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        uTime: { value: 0 },
        uVignette: { value: 0.34 }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float uTime;
        uniform float uVignette;
        varying vec2 vUv;
        float hash(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * 0.1031);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }
        void main() {
          vec4 c = texture2D(tDiffuse, vUv);
          vec2 d = vUv - 0.5;
          float vig = smoothstep(0.96, 0.28, length(d));
          c.rgb *= mix(1.0 - uVignette, 1.0, vig);
          float grain = (hash(gl_FragCoord.xy + fract(uTime) * 71.0) - 0.5) * 0.014;
          c.rgb += grain;
          gl_FragColor = c;
        }
      `
    });
    composer.addPass(gradePass);
    composer.addPass(new OutputPass());
  } catch (e) {
    console.warn('EffectComposer fallback:', e);
    composer = null;
  }

  // Источники света
  const hemiLight = new THREE.HemisphereLight(0xdce6f2, 0x26201c, 0.72);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffecd0, 2.3);
  keyLight.position.set(16, 22, 18);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xc93b4b, 0.95);
  rimLight.position.set(-18, 12, -22);
  scene.add(rimLight);

  const flameLight = new THREE.PointLight(0xff6b26, 0.0, 28, 1.45);
  flameLight.position.set(1.2, -1.7, -66.1);
  scene.add(flameLight);

  const bookLight = new THREE.PointLight(0xffd28c, 0.85, 16, 1.6);
  bookLight.position.set(1.8, 3.2, -30.5);
  scene.add(bookLight);

  const libraryLight = new THREE.PointLight(0xffd699, 1.25, 22, 1.5);
  libraryLight.position.set(3.2, 4.4, -259.0);
  scene.add(libraryLight);

  // Атмосферы 8 глав
  const ATMOSPHERES = [
    { top: '#0e1715', hor: '#353129', bot: '#0d1310', fog: '#141c19', fd: 0.015, key: '#ffd9a8', ki: 1.95, hemi: 0.65, env: 0.80 }, // 0: Налибокский рассвет
    { top: '#111621', hor: '#423124', bot: '#120f0f', fog: '#181517', fd: 0.015, key: '#ffd096', ki: 1.75, hemi: 0.60, env: 0.78 }, // 1: Полоцк и Скорина
    { top: '#0b0f16', hor: '#2e1817', bot: '#0c0a0d', fog: '#141014', fd: 0.016, key: '#ffbfa0', ki: 1.75, hemi: 0.56, env: 0.72 }, // 2: Брестская крепость
    { top: '#07100e', hor: '#16261d', bot: '#080e0a', fog: '#0d1712', fd: 0.022, key: '#bfd8cb', ki: 1.45, hemi: 0.60, env: 0.65 }, // 3: Партизанский край
    { top: '#0e0f13', hor: '#261f1f', bot: '#0f0d0f', fog: '#151316', fd: 0.017, key: '#ecd5c5', ki: 1.65, hemi: 0.58, env: 0.76 }, // 4: Хатынь
    { top: '#142030', hor: '#664a34', bot: '#171c18', fog: '#202428', fd: 0.014, key: '#ffe2ad', ki: 2.05, hemi: 0.68, env: 0.92 }, // 5: Курган Славы
    { top: '#02040a', hor: '#091630', bot: '#010308', fog: '#03060e', fd: 0.002, key: '#f2f6ff', ki: 1.75, hemi: 0.36, env: 0.82 }, // 6: Орбита Земли
    { top: '#17273b', hor: '#4e6c88', bot: '#1a2430', fog: '#223347', fd: 0.010, key: '#ffe8c2', ki: 2.05, hemi: 0.78, env: 1.08 }  // 7: Вечерне-золотой Минск
  ];

  // Атмосферный купол неба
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
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(240, 32, 20), skyMat);
  scene.add(skyDome);

  // =========================================================================
  // БИБЛИОТЕКА PBR-МАТЕРИАЛОВ (1024px Albedo + Normal + Roughness + Anisotropy)
  // =========================================================================
  const texLoader = new THREE.TextureLoader();
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  function loadTex(url, isColor = true, clamp = false, flipY = true) {
    const t = texLoader.load(url);
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    t.flipY = flipY;
    t.anisotropy = maxAniso;
    return t;
  }

  const PBR_LIBRARY = {
    mat_concrete: new THREE.MeshPhysicalMaterial({
      map: loadTex('tex/concrete_albedo.webp', true),
      normalMap: loadTex('tex/concrete_normal.webp', false),
      normalScale: new THREE.Vector2(1.45, 1.45),
      roughnessMap: loadTex('tex/concrete_rough.webp', false),
      roughness: 0.94,
      metalness: 0.03,
      envMapIntensity: 0.75
    }),
    mat_bronze: new THREE.MeshPhysicalMaterial({
      map: loadTex('tex/bronze_albedo.webp', true),
      normalMap: loadTex('tex/bronze_normal.webp', false),
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: loadTex('tex/bronze_rough.webp', false),
      metalness: 0.88,
      roughness: 0.62,
      clearcoat: 0.25,
      clearcoatRoughness: 0.35,
      envMapIntensity: 1.5
    }),
    mat_granite: new THREE.MeshPhysicalMaterial({
      map: loadTex('tex/granite_albedo.webp', true),
      normalMap: loadTex('tex/granite_normal.webp', false),
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: loadTex('tex/granite_rough.webp', false),
      metalness: 0.08,
      roughness: 0.52,
      clearcoat: 0.52,
      clearcoatRoughness: 0.20,
      envMapIntensity: 1.25
    }),
    mat_oak: new THREE.MeshPhysicalMaterial({
      map: loadTex('tex/oak_albedo.webp', true),
      normalMap: loadTex('tex/oak_normal.webp', false),
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughnessMap: loadTex('tex/oak_rough.webp', false),
      metalness: 0.02,
      roughness: 0.88,
      envMapIntensity: 0.7
    }),
    mat_linen: new THREE.MeshPhysicalMaterial({
      map: loadTex('tex/linen_albedo.webp', true),
      normalMap: loadTex('tex/linen_normal.webp', false),
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: loadTex('tex/linen_rough.webp', false),
      color: new THREE.Color(0xd8d2c6),
      metalness: 0.0,
      roughness: 0.92,
      envMapIntensity: 0.55
    }),
    mat_limestone: new THREE.MeshPhysicalMaterial({
      map: loadTex('tex/limestone_albedo.webp', true),
      normalMap: loadTex('tex/limestone_normal.webp', false),
      normalScale: new THREE.Vector2(1.3, 1.3),
      roughnessMap: loadTex('tex/limestone_rough.webp', false),
      color: new THREE.Color(0xd4cbb8),
      metalness: 0.02,
      roughness: 0.90,
      envMapIntensity: 0.65
    }),
    mat_titanium: new THREE.MeshPhysicalMaterial({
      map: loadTex('tex/titanium_albedo.webp', true),
      normalMap: loadTex('tex/titanium_normal.webp', false),
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: loadTex('tex/titanium_rough.webp', false),
      metalness: 0.94,
      roughness: 0.44,
      clearcoat: 0.35,
      clearcoatRoughness: 0.18,
      envMapIntensity: 1.7
    }),
    mat_glass_facade: new THREE.MeshPhysicalMaterial({
      map: loadTex('tex/glass_facade_albedo.webp', true),
      normalMap: loadTex('tex/glass_facade_normal.webp', false),
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: loadTex('tex/glass_facade_rough.webp', false),
      metalness: 0.25,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      emissive: new THREE.Color(0x3a526e),
      emissiveIntensity: 0.35,
      envMapIntensity: 1.9
    }),
    mat_skaryna_page: new THREE.MeshPhysicalMaterial({
      map: loadTex('tex/skaryna_page_albedo.webp', true, true, false),
      normalMap: loadTex('tex/skaryna_page_normal.webp', false, true, false),
      normalScale: new THREE.Vector2(0.85, 0.85),
      color: new THREE.Color(0xe6dcc8),
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.45
    }),
    mat_solar_cell: new THREE.MeshPhysicalMaterial({
      map: loadTex('tex/solar_cell_albedo.webp', true, true),
      normalMap: loadTex('tex/solar_cell_normal.webp', false, true),
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: loadTex('tex/solar_cell_rough.webp', false, true),
      metalness: 0.65,
      roughness: 0.30,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.65
    }),
    mat_crimson_silk: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x8e0b1b),
      normalMap: loadTex('tex/linen_normal.webp', false),
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.48,
      metalness: 0.08,
      emissive: new THREE.Color(0x7c0815),
      emissiveIntensity: 0.48,
      envMapIntensity: 0.9
    }),
    mat_gold_foil: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xe6be5c),
      normalMap: loadTex('tex/bronze_normal.webp', false),
      normalScale: new THREE.Vector2(1.35, 1.35),
      metalness: 0.95,
      roughness: 0.24,
      clearcoat: 0.3,
      envMapIntensity: 1.75
    })
  };

  // =========================================================================
  // КРИВАЯ ПОЛЁТА (кусочная Catmull-Rom по s в [0 .. 7.7])
  // =========================================================================
  const KNOTS = [
    [0.00,  0.1,  0.2,   11.8,   1.5,  0.2,    0.0], // Stop 0: Ворота Ружи
    [0.45,  1.5,  0.2,   -2.5,   2.2,  0.6,  -22.0], // Пролёт сквозь Ружу
    [1.00, -2.9,  1.1,  -23.2,   2.5,  0.6,  -34.0], // Stop 1: Полоцк · Книга Скорины и Крест
    [1.48,  6.2,  1.8,  -43.5,   2.5,  0.6,  -35.0],
    [2.00, -0.8, -0.2,  -55.5,   1.2,  0.1,  -70.0], // Stop 2: Брестская крепость и Вечный огонь
    [2.48,  1.2,  0.2,  -74.0,   0.4,  0.0,  -95.0], // Пролёт сквозь Звезду
    [3.00,  0.4, -0.3, -102.5,  -0.4,  0.5, -116.0], // Stop 3: Партизанский сосновый коридор
    [3.48, -1.2,  0.2, -118.5,   1.6,  0.6, -135.0],
    [4.00, -4.4,  1.0, -131.5,   2.9,  1.1, -146.0], // Stop 4: Хатынь и колокол
    [4.50,  7.4,  2.2, -150.5,   3.5,  1.1, -146.5],
    [5.00, -5.6,  0.7, -166.0,   2.3,  1.6, -182.0], // Stop 5: Курган Славы (4 титановых штыка)
    [5.52,  4.8,  6.4, -185.0,   2.2,  4.4, -184.0],
    [6.00, -3.8, 12.6, -210.5,   2.4, 11.4, -224.0], // Stop 6: Орбита · Союз МС-25
    [6.50,  4.2, 10.2, -234.0,   1.5,  6.2, -248.0],
    [7.00, -4.4,  2.3, -248.0,   2.2,  2.4, -262.0], // Stop 7: Минск · Кристалл и Крылья
    [7.70, -0.6,  3.6, -267.5,   0.8,  3.8, -276.0]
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

  function applyStopDwell(rawS) {
    if (rawS >= 7.0) return rawS;
    const i = Math.floor(rawS);
    const f = rawS - i;
    const eased = f - 0.16 * Math.sin(f * Math.PI * 2) / (Math.PI * 2) * 2.2;
    return i + Math.max(0, Math.min(1, eased));
  }

  // =========================================================================
  // ТОНКАЯ ШЁЛКОВАЯ КРАСНАЯ НИТЬ + ЗОЛОТАЯ ЖИЛА (утончённая, с Bloom-импульсом)
  // =========================================================================
  const threadControlPts = [
    new THREE.Vector3(1.1, -0.95, 10.5),
    new THREE.Vector3(1.5, -0.65, 0.0),
    new THREE.Vector3(2.2, -0.90, -23.0),
    new THREE.Vector3(0.4, -1.25, -36.5),
    new THREE.Vector3(1.2, -1.55, -58.0),
    new THREE.Vector3(1.2, -0.75, -70.0),
    new THREE.Vector3(0.3, -1.35, -96.0),
    new THREE.Vector3(0.8, -1.25, -108.0),
    new THREE.Vector3(-0.7, -1.15, -120.0),
    new THREE.Vector3(0.8, -1.65, -136.0),
    new THREE.Vector3(4.9, -1.45, -148.0),
    new THREE.Vector3(0.6, -1.75, -170.0),
    new THREE.Vector3(4.2,  3.2, -183.5),
    new THREE.Vector3(0.2, 10.6, -214.0),
    new THREE.Vector3(3.2, 10.3, -225.0),
    new THREE.Vector3(0.0, -0.55, -252.5),
    new THREE.Vector3(3.1, -0.75, -265.0)
  ];
  const threadCurve = new THREE.CatmullRomCurve3(threadControlPts, false, 'centripetal', 0.4);
  const threadGeo = new THREE.TubeGeometry(threadCurve, 420, 0.024, 8, false);
  const threadMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uProg: { value: 0 } },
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
        float twist = 0.5 + 0.5 * sin(vUv.x * 780.0 + vUv.y * 12.56);
        float pulse = exp(-pow((vUv.x - uProg) * 18.0, 2.0));
        float flow = 0.5 + 0.5 * sin(vUv.x * 48.0 - uTime * 2.6);
        vec3 deepCrimson = vec3(0.42, 0.02, 0.05);
        vec3 silkRed = vec3(0.95, 0.08, 0.14);
        vec3 rubyPulse = vec3(1.50, 0.24, 0.30);
        vec3 col = mix(deepCrimson, silkRed, twist * 0.65 + flow * 0.22);
        col = mix(col, rubyPulse, pulse * 0.80);
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  scene.add(new THREE.Mesh(threadGeo, threadMat));

  // Тончайшая золотая нить-спутник
  const goldPts = threadCurve.getPoints(160).map((p, i) => {
    const a = i * 0.45;
    return new THREE.Vector3(p.x + Math.cos(a) * 0.045, p.y + Math.sin(a) * 0.045, p.z);
  });
  const goldCurve = new THREE.CatmullRomCurve3(goldPts);
  const goldThreadMesh = new THREE.Mesh(
    new THREE.TubeGeometry(goldCurve, 320, 0.007, 6, false),
    new THREE.MeshBasicMaterial({ color: 0xdfb15a, transparent: true, opacity: 0.72 })
  );
  scene.add(goldThreadMesh);

  // =========================================================================
  // ИЗОГНУТЫЕ 2000px ПАНОРАМНЫЕ ЦИКЛОРАМЫ (бесшовное растворение в тумане!)
  // =========================================================================
  const PANO_SPECS = [
    { stop: 0, src: 'img/full/forest.webp',  pos: [1.8, 0.5, -16.5],   rotY: -0.05, r: 22, h: 17, tint: '#d8e3d6', bright: 0.72 },
    { stop: 1, src: 'img/full/sophia.webp',  pos: [5.5, 1.8, -46.5],   rotY: -0.26, r: 22, h: 17, tint: '#ffe3bf', bright: 0.76 },
    { stop: 2, src: 'img/full/brest2.webp',  pos: [1.5, 1.0, -86.0],   rotY:  0.00, r: 23, h: 18, tint: '#e6c8bc', bright: 0.68 },
    { stop: 3, src: 'img/full/pine.webp',    pos: [-1.5, 0.8, -124.5], rotY:  0.06, r: 24, h: 19, tint: '#bdd8c8', bright: 0.64 },
    { stop: 4, src: 'img/full/khatyn1.webp', pos: [6.4, 1.4, -159.5],  rotY: -0.28, r: 23, h: 18, tint: '#ded4cc', bright: 0.66 },
    { stop: 5, src: 'img/full/kurgan.webp',  pos: [5.8, 2.5, -196.5],  rotY: -0.25, r: 24, h: 19, tint: '#ffe3bd', bright: 0.76 },
    { stop: 7, src: 'img/full/minsk.webp',   pos: [6.0, 2.4, -276.0],  rotY: -0.24, r: 25, h: 19, tint: '#dceaff', bright: 0.88 }
  ];

  const panoramas = PANO_SPECS.map((sp) => {
    // Открытый цилиндр, обращённый вогнутой стороной к камере
    const geo = new THREE.CylinderGeometry(sp.r, sp.r, sp.h, 48, 1, true, Math.PI - 0.68, 1.36);
    const tex = loadTex(sp.src, true, true);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      uniforms: {
        uMap: { value: tex },
        uTint: { value: new THREE.Color(sp.tint) },
        uOpacity: { value: 0.0 },
        uBright: { value: sp.bright }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = vec2(1.0 - uv.x, uv.y);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform vec3 uTint;
        uniform float uOpacity;
        uniform float uBright;
        varying vec2 vUv;
        void main() {
          vec4 tx = texture2D(uMap, vUv);
          // Мягкое эллиптическое растворение всех 4 краёв в туман
          float fx = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
          float fy = smoothstep(0.0, 0.24, vUv.y) * smoothstep(1.0, 0.76, vUv.y);
          float alpha = fx * fy * uOpacity;
          vec3 col = tx.rgb * uTint * uBright;
          gl_FragColor = vec4(col, alpha);
        }
      `
    });
    const mesh = new THREE.Mesh(geo, mat);
    // Смещаем центр цилиндра вперёд так, чтобы вогнутая стенка находилась точно на sp.pos
    mesh.position.set(sp.pos[0], sp.pos[1], sp.pos[2] + sp.r);
    mesh.rotation.y = sp.rotY;
    scene.add(mesh);
    return { mesh, mat, stop: sp.stop };
  });

  // =========================================================================
  // СПЕЦИАЛЬНЫЕ ЭФФЕКТЫ: ВЕЧНЫЙ ОГОНЬ, 149 МЯГКИХ СВЕЧЕЙ ХАТЫНИ, ЗЕМЛЯ И ПЫЛЬЦА
  // =========================================================================

  // 1. Живой многослойный Вечный огонь Брестской крепости
  const flameGeo = new THREE.ConeGeometry(0.46, 1.72, 24, 16, true);
  flameGeo.translate(0, 0.85, 0);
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
        p.x += sin(uTime * 5.6 + h * 6.5) * 0.11 * h + cos(uTime * 9.0 + h * 10.0) * 0.045 * h;
        p.z += cos(uTime * 4.8 + h * 5.5) * 0.08 * h;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float h = vUv.y;
        float flick = 0.68 + 0.32 * sin(uTime * 12.0 + vUv.x * 18.0 - h * 15.0);
        float alpha = (1.0 - smoothstep(0.14, 1.0, h)) * smoothstep(0.0, 0.10, h) * flick * 0.95;
        vec3 core = vec3(1.5, 1.32, 0.82);
        vec3 mid  = vec3(1.35, 0.48, 0.12);
        vec3 tip  = vec3(0.85, 0.10, 0.12);
        vec3 col = mix(core, mid, smoothstep(0.0, 0.45, h));
        col = mix(col, tip, smoothstep(0.45, 0.96, h));
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
  const flameMesh = new THREE.Mesh(flameGeo, flameMat);
  flameMesh.position.set(1.2, -2.62, -66.22);
  scene.add(flameMesh);

  // Восходящие искры Вечного огня (мягкие боке-точки)
  const emberCount = 60;
  const emberPos = new Float32Array(emberCount * 3);
  const emberPhase = new Float32Array(emberCount);
  for (let i = 0; i < emberCount; i++) {
    emberPhase[i] = i / emberCount;
    emberPos[i * 3] = 1.2;
    emberPos[i * 3 + 1] = -2.4;
    emberPos[i * 3 + 2] = -66.2;
  }
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  const softDotMat = (colorHex, sizePx, opacity = 0.9) => new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uSize: { value: sizePx * Math.min(window.devicePixelRatio || 1, 2) },
      uOpacity: { value: opacity }
    },
    vertexShader: `
      uniform float uSize;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = uSize * (14.0 / max(2.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float glow = smoothstep(0.5, 0.04, d);
        gl_FragColor = vec4(uColor * (0.9 + glow * 0.9), glow * glow * uOpacity);
      }
    `
  });
  const brestEmbers = new THREE.Points(emberGeo, softDotMat(0xff7e33, 9.5, 0.95));
  scene.add(brestEmbers);

  // 2. Хатынь: 149 мягких светящихся огоньков памяти (75 рубиновых детей, 74 тёплых взрослых)
  const kPos = new Float32Array(149 * 3);
  const kCol = new Float32Array(149 * 3);
  const sparkData = [];
  const cChild = new THREE.Color('#ff2e45');
  const cAdult = new THREE.Color('#fff2d6');
  for (let i = 0; i < 149; i++) {
    const isChild = i < 75;
    const ang = (i / 149) * Math.PI * 16 + (i % 5) * 0.7;
    const rad = 2.0 + ((i * 37) % 100) / 100 * 5.6;
    const yBase = -2.4 + ((i * 53) % 100) / 100 * 7.8;
    sparkData.push({ ang, rad, yBase, speed: 0.06 + (i % 7) * 0.012, phase: i * 0.4 });
    const cc = isChild ? cChild : cAdult;
    kCol[i * 3] = cc.r; kCol[i * 3 + 1] = cc.g; kCol[i * 3 + 2] = cc.b;
  }
  const kGeo = new THREE.BufferGeometry();
  kGeo.setAttribute('position', new THREE.BufferAttribute(kPos, 3));
  kGeo.setAttribute('color', new THREE.BufferAttribute(kCol, 3));
  const kMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
    uniforms: { uDpr: { value: Math.min(window.devicePixelRatio || 1, 2) } },
    vertexShader: `
      uniform float uDpr;
      varying vec3 vColor;
      void main() {
        vColor = color;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = 15.0 * uDpr * (15.0 / max(3.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float core = smoothstep(0.24, 0.0, d);
        float halo = smoothstep(0.50, 0.05, d);
        vec3 col = vColor * (0.8 + core * 1.4);
        gl_FragColor = vec4(col, halo * halo * 0.92);
      }
    `
  });
  const khatynSparks = new THREE.Points(kGeo, kMat);
  scene.add(khatynSparks);

  // Золотая волна звона колокола Хатыни
  const bellWaveMesh = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.66, 56),
    new THREE.MeshBasicMaterial({ color: 0xf2c977, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
  );
  bellWaveMesh.position.set(3.8, 4.78, -146.0);
  bellWaveMesh.rotation.x = Math.PI * 0.35;
  scene.add(bellWaveMesh);

  // 30 гранитных стел «Каждый третий» вокруг Хатыни
  const stelaeMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 2.1, 0.11), PBR_LIBRARY.mat_granite, 30);
  const dummy = new THREE.Object3D();
  const sAlive = new THREE.Color('#c8c3b8');
  const sLost = new THREE.Color('#2a2d33');
  for (let i = 0; i < 30; i++) {
    const row = Math.floor(i / 10);
    const col = i % 10;
    const ang = -1.15 + (col / 9) * 2.3;
    const r = 8.4 + row * 2.5;
    dummy.position.set(3.8 + Math.sin(ang) * r, -2.55, -146.0 - Math.cos(ang) * r);
    dummy.rotation.set(0, -ang, 0);
    const lost = i % 3 === 2;
    dummy.scale.set(1, lost ? 0.62 : 1.0, 1);
    dummy.updateMatrix();
    stelaeMesh.setMatrixAt(i, dummy.matrix);
    stelaeMesh.setColorAt(i, lost ? sLost : sAlive);
  }
  stelaeMesh.instanceColor.needsUpdate = true;
  scene.add(stelaeMesh);

  // 3. Орбитальная Земля (2048x1024 поверхность + облака + оптика Френеля)
  const earthGroup = new THREE.Group();
  earthGroup.position.set(2.0, -33.5, -242.0);
  scene.add(earthGroup);

  const earthMesh = new THREE.Mesh(
    new THREE.SphereGeometry(42, 64, 40),
    new THREE.MeshStandardMaterial({
      map: loadTex('tex/earth_orbit_albedo.webp', true),
      color: new THREE.Color(0xa6b8cc),
      roughness: 0.88,
      metalness: 0.04
    })
  );
  earthGroup.add(earthMesh);

  const cloudsMesh = new THREE.Mesh(
    new THREE.SphereGeometry(42.45, 64, 40),
    new THREE.MeshStandardMaterial({
      map: loadTex('tex/earth_orbit_clouds.webp', true),
      color: new THREE.Color(0xcfdaf0),
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      roughness: 0.95
    })
  );
  earthGroup.add(cloudsMesh);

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
        float rim = pow(clamp(1.0 + dot(vNormal, vView), 0.0, 1.0), 3.4);
        vec3 col = mix(vec3(0.24, 0.62, 1.15), vec3(1.25, 0.88, 0.52), rim * 0.38);
        gl_FragColor = vec4(col, rim * 0.95);
      }
    `
  });
  earthGroup.add(new THREE.Mesh(new THREE.SphereGeometry(44.4, 56, 36), atmosMat));

  // Звёздное поле на орбите (тонкие точки)
  const starCount = 900;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    starPos[i * 3] = (Math.sin(i * 12.9898) * 43758.5453 % 1) * 140 - 70;
    starPos[i * 3 + 1] = 6 + Math.abs((Math.sin(i * 78.233) * 19341.12 % 1)) * 68;
    starPos[i * 3 + 2] = -180 - Math.abs((Math.sin(i * 39.42) * 31415.9 % 1)) * 120;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = softDotMat(0xf4f6ff, 5.0, 0.0);
  scene.add(new THREE.Points(starGeo, starMat));

  // 4. Взвешенная мягкая пыльца/пыль в воздухе
  const dustCount = 380;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = ((i * 79) % 100 / 100 - 0.5) * 32;
    dustPos[i * 3 + 1] = ((i * 53) % 100 / 100 - 0.5) * 22;
    dustPos[i * 3 + 2] = -((i / dustCount) * 280) + 14;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = softDotMat(0xefe6d4, 5.5, 0.45);
  scene.add(new THREE.Points(dustGeo, dustMat));

  // Земляные отражающие основания под скульптурами
  function makeRadialTexture(innerRgba) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const cx = c.getContext('2d');
    const g = cx.createRadialGradient(128, 128, 6, 128, 128, 128);
    g.addColorStop(0, innerRgba);
    g.addColorStop(0.5, innerRgba.replace(/[\d.]+\)$/, '0.28)'));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    cx.fillStyle = g;
    cx.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  }
  const groundDiscTex = makeRadialTexture('rgba(20, 24, 28, 0.85)');
  const groundDiscGeo = new THREE.CircleGeometry(14, 36);
  groundDiscGeo.rotateX(-Math.PI / 2);
  const groundDiscs = [
    { pos: [3.1, -2.55, -34.0], col: 0x26211c, stop: 1 },
    { pos: [1.2, -3.25, -70.0], col: 0x1c1e24, stop: 2 },
    { pos: [0.0, -3.85, -108.0], col: 0x121c15, stop: 3 },
    { pos: [3.8, -3.65, -146.0], col: 0x1e1c1e, stop: 4 },
    { pos: [3.5, -4.45, -182.0], col: 0x1d2320, stop: 5 },
    { pos: [3.3, -1.65, -262.0], col: 0x1f2d3d, stop: 7 }
  ].map((cfg) => {
    const m = new THREE.Mesh(
      groundDiscGeo,
      new THREE.MeshBasicMaterial({ map: groundDiscTex, color: cfg.col, transparent: true, depthWrite: false })
    );
    m.position.set(...cfg.pos);
    scene.add(m);
    return { m, stop: cfg.stop };
  });

  // =========================================================================
  // ЗАГРУЗКА 8 UV-РАЗВЁРНУТЫХ СКУЛЬПТУР BLENDER + ПРИВЯЗКА PBR-ТЕКСТУР
  // =========================================================================
  const MONUMENT_SPECS = [
    { file: 'models/01_ruzha_gate.glb',      pos: [1.5, 0.2, 0.0],     scale: 1.15, rotY: 0.0 },
    { file: 'models/02_sophia_polotsk.glb',  pos: [3.0, -2.4, -34.0],  scale: 1.08, rotY: -0.32 },
    { file: 'models/03_brest_star.glb',      pos: [1.2, -3.2, -70.0],  scale: 1.08, rotY: 0.0 },
    { file: 'models/04_partisan_forest.glb', pos: [0.0, -3.8, -108.0], scale: 1.14, rotY: 0.0 },
    { file: 'models/05_khatyn_bell.glb',     pos: [3.8, -3.6, -146.0], scale: 1.08, rotY: -0.22 },
    { file: 'models/06_kurgan_slavy.glb',    pos: [3.5, -4.4, -182.0], scale: 1.06, rotY: -0.22 },
    { file: 'models/07_orbital_soyuz.glb',   pos: [2.9, 12.2, -222.0], scale: 1.04, rot: [0.42, -0.62, 0.34] },
    { file: 'models/08_minsk_stork.glb',     pos: [3.3, -1.6, -262.0], scale: 1.08, rotY: -0.30 }
  ];

  const monumentRoots = new Array(MONUMENT_SPECS.length).fill(null);
  let khatynBellNode = null;
  let wingLeftNode = null;
  let wingRightNode = null;
  let storkNode = null;
  let soyuzNode = null;
  let openBookNode = null;
  let bronzeCrossNode = null;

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

        obj.traverse((child) => {
          if (child.name === 'KhatynBell') khatynBellNode = child;
          if (child.name === 'WingLeft') wingLeftNode = child;
          if (child.name === 'WingRight') wingRightNode = child;
          if (child.name === 'WhiteStork') storkNode = child;
          if (child.name === 'SkarynaOpenBook') openBookNode = child;
          if (child.name === 'PolotskBronzeCross') bronzeCrossNode = child;

          if (child.isMesh && child.material && child.material.name) {
            const matKey = child.material.name.split('.')[0];
            if (PBR_LIBRARY[matKey]) {
              child.material = PBR_LIBRARY[matKey];
            }
          }
        });

        scene.add(obj);
        monumentRoots[idx] = obj;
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
  // ОРБИТ-ДРАГ И ПАРАЛЛАКС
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
    targetPitch = Math.max(-0.24, Math.min(0.24, targetPitch - dy * 0.9));
  }, { passive: true });
  ['pointerup', 'pointercancel'].forEach((ev) => {
    window.addEventListener(ev, () => {
      dragging = false;
      renderer.domElement.classList.remove('is-dragging');
    });
  });

  // =========================================================================
  // ГЛАВНЫЙ ЦИКЛ РЕНДЕРА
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
      return;
    }

    if (wasOnGround) {
      wasOnGround = false;
      spaceEl.classList.remove('is-gone');
      horizonNav.classList.remove('is-hidden');
      plateEl.classList.remove('is-hidden');
      topbarEl.classList.add('on-dark');
      topbarEl.classList.remove('is-solid');
    }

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

    sampleFlight(s, camVec, lookVec);
    const offset = lookVec.clone().sub(camVec);
    offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), orbitYaw - ptrX * 0.05);
    offset.y += (orbitPitch - ptrY * 0.04) * offset.length() * 0.45;
    camera.position.copy(camVec);
    camera.lookAt(camVec.clone().add(offset));
    camera.rotation.z += Math.sin(s * 1.4) * 0.02;

    skyDome.position.copy(camera.position);

    // Атмосфера, туман, HDR IBL и свет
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
    scene.environmentIntensity = A.env + (B.env - A.env) * af;

    // Изоляция эпох и панорам (строгое разделение, чтобы будущие объекты не «влезали» в кадр)
    monumentRoots.forEach((m, idx) => {
      if (m) m.visible = Math.abs(rawS - idx) < 0.88;
    });
    groundDiscs.forEach((gd) => {
      gd.m.visible = Math.abs(rawS - gd.stop) < 1.2;
    });
    panoramas.forEach((pn) => {
      const dist = Math.abs(rawS - pn.stop);
      pn.mesh.visible = dist < 1.25;
      if (pn.mesh.visible) {
        pn.mat.uniforms.uOpacity.value = Math.max(0, 1 - Math.pow(dist / 1.12, 1.8));
      }
    });

    // Брестский огонь и искры
    const brestProx = Math.max(0, 1 - Math.abs(rawS - 2.0) / 1.15);
    flameMesh.visible = brestProx > 0.01;
    brestEmbers.visible = brestProx > 0.01;
    flameLight.intensity = brestProx * (4.2 + Math.sin(tSec * 14.0) * 0.9 + Math.cos(tSec * 8.2) * 0.5);
    flameMat.uniforms.uTime.value = tSec;
    if (brestEmbers.visible) {
      const ep = emberGeo.attributes.position.array;
      for (let i = 0; i < emberCount; i++) {
        const life = (tSec * 0.36 + emberPhase[i]) % 1.0;
        const swirl = life * 5.2 + i * 1.7;
        ep[i * 3] = 1.2 + Math.cos(swirl) * (0.14 + life * 0.55);
        ep[i * 3 + 1] = -2.45 + life * 3.8;
        ep[i * 3 + 2] = -66.22 + Math.sin(swirl) * (0.14 + life * 0.45);
      }
      emberGeo.attributes.position.needsUpdate = true;
    }

    // Орбитальная Земля и звёзды
    const showOrbit = rawS > 5.25 && rawS < 6.85;
    earthGroup.visible = showOrbit;
    if (showOrbit) {
      const fOrb = Math.min(1, (rawS - 5.25) / 0.55, (6.85 - rawS) / 0.55);
      earthGroup.position.y = -33.5 - (1 - fOrb) * 18.0;
      earthMesh.rotation.y = tSec * 0.014;
      cloudsMesh.rotation.y = tSec * 0.020;
    }
    starMat.uniforms.uOpacity.value = Math.max(0, 1 - Math.abs(rawS - 6.0) / 1.1) * 0.95;

    // Нить
    threadMat.uniforms.uTime.value = tSec;
    threadMat.uniforms.uProg.value = prog;

    // Скульптурные анимации
    if (openBookNode) openBookNode.position.y = 2.55 + Math.sin(tSec * 1.2) * 0.05;
    if (bronzeCrossNode) bronzeCrossNode.rotation.y = Math.sin(tSec * 0.55) * 0.14;
    if (khatynBellNode) {
      if (bellStrikeImpulse > 0.002) bellStrikeImpulse *= Math.pow(0.45, dt);
      else bellStrikeImpulse = 0;
      khatynBellNode.rotation.z = Math.sin(tSec * 1.25) * 0.032 + Math.sin(tSec * 3.8) * 0.24 * bellStrikeImpulse;
    }
    if (bellRippleProgress >= 0) {
      bellRippleProgress += dt * 0.42;
      if (bellRippleProgress >= 1) {
        bellRippleProgress = -1;
        bellWaveMesh.material.opacity = 0;
      } else {
        const sc = 1 + bellRippleProgress * 9.5;
        bellWaveMesh.scale.set(sc, sc, 1);
        bellWaveMesh.material.opacity = (1 - bellRippleProgress) * 0.72;
      }
    }

    // 149 свечей памяти Хатыни
    const showKhatyn = rawS > 2.9 && rawS < 5.1;
    khatynSparks.visible = showKhatyn;
    stelaeMesh.visible = showKhatyn;
    bellWaveMesh.visible = showKhatyn;
    if (showKhatyn) {
      const arr = kGeo.attributes.position.array;
      for (let i = 0; i < 149; i++) {
        const sp = sparkData[i];
        const a = sp.ang + tSec * sp.speed;
        arr[i * 3] = 3.8 + Math.cos(a) * sp.rad;
        arr[i * 3 + 1] = sp.yBase + Math.sin(tSec * 0.8 + sp.phase) * 0.26;
        arr[i * 3 + 2] = -146.0 + Math.sin(a) * sp.rad;
      }
      kGeo.attributes.position.needsUpdate = true;
    }

    if (soyuzNode && Math.abs(rawS - 6.0) < 1.5) {
      soyuzNode.rotation.y = -0.62 + Math.sin(tSec * 0.35) * 0.08;
      soyuzNode.position.y = 12.2 + Math.sin(tSec * 0.6) * 0.14;
    }

    // Грациозное парение крыльев над Минском
    if (wingLeftNode && wingRightNode) {
      const flap = Math.sin(tSec * 1.8) * 0.14;
      wingLeftNode.rotation.z = flap;
      wingRightNode.rotation.z = -flap;
    }
    if (storkNode) {
      storkNode.position.y = 5.95 + Math.sin(tSec * 1.0) * 0.16;
    }

    // Пелена приземления на «Землю»
    const landOpacity = Math.max(0, Math.min(1, (rawS - 7.12) / 0.55));
    if (veilEl) veilEl.style.opacity = landOpacity.toFixed(3);

    // HUD и согласованные темы
    const nearest = Math.max(0, Math.min(N_STOPS - 1, Math.round(rawS)));
    renderPlate(nearest);
    const isSolidHeader = landOpacity >= 0.55 || scrollY >= totalFlightPx - vh * 0.45;
    spaceEl.classList.remove('is-daylight');
    horizonDots.forEach((btn, k) => {
      btn.classList.toggle('is-active', k === nearest);
      btn.setAttribute('aria-current', k === nearest ? 'step' : 'false');
    });
    if (horizonFill) horizonFill.style.transform = `scaleX(${prog.toFixed(4)})`;
    if (hintEl) hintEl.classList.toggle('is-hidden', scrollY > 45);
    topbarEl.classList.toggle('on-dark', !isSolidHeader);
    topbarEl.classList.toggle('is-solid', isSolidHeader);

    if (gradePass) gradePass.uniforms.uTime.value = tSec;
    if (composer) composer.render();
    else renderer.render(scene, camera);
  }

  window.addEventListener('resize', () => {
    updateFlightHeight();
    camera.aspect = vw / vh;
    camera.updateProjectionMatrix();
    renderer.setSize(vw, vh);
    if (composer) composer.setSize(vw, vh);
    if (bloomPass) bloomPass.resolution.set(vw, vh);
    if (hasGsap) ScrollTrigger.refresh();
  });

  requestAnimationFrame(animate);
})();
