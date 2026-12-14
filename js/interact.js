/* ==========================================================
   Интерактив: истории героинь, вопросы бабушке,
   редактор вышивки, стена памяти
   ========================================================== */
(function () {
  'use strict';
  const S = window.Stitch;
  const reduce = () => document.documentElement.classList.contains('flat');
  const hasGsap = !!window.gsap;
  const refresh = () => { window.__lenis?.resize(); window.ScrollTrigger?.refresh(); };

  /* ---------- Героини: раскрывающиеся истории ---------- */
  document.querySelectorAll('.heroine-btn').forEach((btn) => {
    const body = document.getElementById(btn.getAttribute('aria-controls'));
    body.inert = true;
    btn.addEventListener('click', () => {
      const open = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', String(open));
      body.inert = !open;
      if (hasGsap && !reduce()) {
        gsap.to(body, {
          height: open ? 'auto' : 0, duration: 0.6, ease: 'power3.inOut', onComplete: refresh
        });
        if (open) gsap.from(body.querySelectorAll('p'), { opacity: 0, y: 14, duration: 0.6, stagger: 0.08, delay: 0.15 });
      } else {
        body.style.height = open ? 'auto' : '0';
        refresh();
      }
    });
  });

  /* ---------- Вопросы бабушке ---------- */
  const QUESTIONS = [
    'Как в нашей семье узнали об окончании войны? Кто рассказывал об этом?',
    'Как звали твоих родителей и что ты помнишь о них?',
    'Какую песню пели у вас дома, когда собиралась вся семья?',
    'Кто в нашей семье воевал или был в партизанах? Что о них рассказывали?',
    'Каким было твоё детство? Во что вы играли?',
    'Есть ли у нас дома вещь, которая осталась с военных лет?',
    'Кто научил тебя вышивать, печь хлеб или чинить одежду?',
    'Какой день ты считаешь самым счастливым в своей жизни?',
    'Какую семейную традицию нам стоит передать детям?',
    'Как выглядела наша деревня или улица в твоём детстве?',
    'Какое место в Беларуси для тебя самое родное и почему?',
    'Какие белорусские слова или пословицы чаще всего говорили у вас в доме?'
  ];
  const deck = document.getElementById('deck');
  let qi = 0;
  function makeCard(i) {
    const card = document.createElement('div');
    card.className = 'card';
    const q = document.createElement('p');
    q.className = 'card-q';
    q.textContent = QUESTIONS[i % QUESTIONS.length];
    const n = document.createElement('span');
    n.className = 'card-n';
    n.textContent = `Вопрос ${(i % QUESTIONS.length) + 1} из ${QUESTIONS.length}`;
    card.append(q, n);
    return card;
  }
  function layoutDeck() {
    const cards = Array.from(deck.children);
    cards.forEach((c, k) => {
      const depth = cards.length - 1 - k; // 0 — верхняя
      const t = `translate(${depth * 10}px, ${depth * 12}px) rotate(${depth * 1.6}deg)`;
      if (hasGsap && !reduce()) gsap.to(c, { transform: t, duration: 0.5, ease: 'power2.out' });
      else c.style.transform = t;
      c.setAttribute('aria-hidden', depth === 0 ? 'false' : 'true');
    });
  }
  for (let k = 2; k >= 0; k--) deck.appendChild(makeCard(k));
  layoutDeck();
  document.getElementById('deckNext').addEventListener('click', () => {
    const top = deck.lastElementChild;
    if (top.dataset.leaving) return;
    top.dataset.leaving = "true";
    qi++;
    const next = makeCard(qi + 2);
    const finish = () => { top.remove(); deck.prepend(next); layoutDeck(); };
    if (hasGsap && !reduce()) {
      gsap.to(top, { x: 360, y: -40, rotation: 14, opacity: 0, duration: 0.5, ease: 'power2.in', onComplete: finish });
    } else finish();
  });
  document.getElementById('deckCopy').addEventListener('click', (e) => {
    const text = deck.lastElementChild.querySelector('.card-q').textContent;
    const btn = e.currentTarget;
    const done = () => { btn.textContent = 'Скопировано'; setTimeout(() => (btn.textContent = 'Скопировать вопрос'), 1600); };
    const fallback = () => {
      const range = document.createRange();
      range.selectNodeContents(deck.lastElementChild.querySelector('.card-q'));
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      btn.textContent = 'Скопируйте выделенный текст';
      setTimeout(() => btn.textContent = 'Скопировать вопрос', 2500);
    };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
  });

  /* ---------- Редактор вышивки ---------- */
  const N = 25;
  const studio = document.getElementById('studio');
  let grid = Array.from({ length: N }, () => Array(N).fill(null));
  let color = '#a8142a';
  let mirror = true;

  function stampMotif(name, col) {
    const m = S.patternToGrid(name);
    grid = Array.from({ length: N }, () => Array(N).fill(null));
    // рамка
    for (let i = 0; i < N; i++) {
      if (i % 2 === 0) { grid[0][i] = grid[N - 1][i] = grid[i][0] = grid[i][N - 1] = '#22262b'; }
    }
    for (let y = 0; y < 15; y++) for (let x = 0; x < 15; x++) if (m[y][x]) grid[y + 5][x + 5] = col;
  }


  // Один шаг истории — целый жест, смена мотива или очистка.
  const undo = document.getElementById('undoBtn');
  const snapshots = [];
  function checkpoint() {
    snapshots.push({ cells:grid.map(row => row.slice()), text:meaning.textContent,
      active:document.querySelector('#motifs [aria-pressed=true]')?.dataset.motif });
    if (snapshots.length>30) snapshots.shift();
    undo.disabled = false;
  }
  undo.onclick = () => {
    const saved = snapshots.pop();
    if (!saved) return;
    grid = saved.cells;
    meaning.textContent = saved.text;
    document.querySelectorAll('#motifs .motif-btn').forEach(b =>
      b.setAttribute('aria-pressed',String(b.dataset.motif===saved.active)));
    undo.disabled = snapshots.length===0;
    drawStudio();
  };

  let stitchFrame, cursor = null;
  studio.addEventListener('focus', () => { cursor = [12,12]; drawStudio(); });
  studio.addEventListener('blur', () => { cursor = null; drawStudio(); });
  studio.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (!cursor) cursor = [12,12];
    const delta = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if (delta) cursor = cursor.map((n,i) => Math.min(N-1,Math.max(0,n+delta[i])));
    else if ([' ', 'Enter', 'Delete'].includes(e.key)) {
      checkpoint();
      stitchCell(cursor[0], cursor[1], e.key === 'Delete');
    } else return;
    e.preventDefault();
    drawStudio();
    studio.setAttribute('aria-label', 'Канва. Столбец ' + (cursor[0]+1) + ', ряд ' + (cursor[1]+1));
  });
  function drawStudio(animateList) {
    cancelAnimationFrame(stitchFrame);
    const w = studio.clientWidth;
    const ctx = S.fit(studio, w, w);
    const s = w / N;
    ctx.fillStyle = '#f1efe8';
    ctx.fillRect(0, 0, w, w);
    // дырочки канвы
    ctx.fillStyle = 'rgba(34, 38, 43, 0.13)';
    for (let y = 0; y <= N; y++) for (let x = 0; x <= N; x++) { ctx.fillRect(x * s - 0.75, y * s - 0.75, 1.5, 1.5); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (grid[y][x] && !(animateList && animateList.has(y * N + x))) S.cross(ctx, x * s, y * s, s, grid[y][x]);
    }
    if (cursor && studio.matches(':focus-visible')) {
      ctx.strokeStyle = '#145795';
      ctx.lineWidth = 2;
      ctx.strokeRect(cursor[0]*s+1,cursor[1]*s+1,s-2,s-2);
    }
    return { ctx, s };
  }

  // анимация вышивания выбранного знака
  function stitchIn() {
    if (reduce()) { drawStudio(); return; }
    const cells = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (grid[y][x]) cells.push({ x, y, c: grid[y][x], k: y + Math.random() * 2 });
    cells.sort((a, b) => a.k - b.k);
    const pending = new Set(cells.map((c) => c.y * N + c.x));
    const { ctx, s } = drawStudio(pending);
    let i = 0;
    const per = Math.max(2, Math.ceil(cells.length / 50));
    (function step() {
      for (let k = 0; k < per && i < cells.length; k++, i++) S.cross(ctx, cells[i].x * s, cells[i].y * s, s, cells[i].c);
      if (i < cells.length) stitchFrame = requestAnimationFrame(step);
    })();
  }

  function cellAt(evt) {
    const r = studio.getBoundingClientRect();
    return [Math.floor(((evt.clientX - r.left) / r.width) * N), Math.floor(((evt.clientY - r.top) / r.height) * N)];
  }
  function stitchCell(x, y, erase = false) {
    if (x < 0 || y < 0 || x >= N || y >= N) return false;
    const v = erase || color === 'erase' ? null : color;
    const pts = mirror ? [[x, y], [N - 1 - x, y], [x, N - 1 - y], [N - 1 - x, N - 1 - y]] : [[x, y]];
    let changed = false;
    pts.forEach(([px, py]) => { if (grid[py][px] !== v) { grid[py][px] = v; changed = true; } });
    return changed;
  }
  let painting = false, last = null;
  function paintTo(evt) {
    const [x, y] = cellAt(evt);
    cursor = null;
    let changed = false;
    if (last) {
      // заполняем промежуток между событиями мыши, чтобы линия была без дырок
      const steps = Math.max(Math.abs(x - last[0]), Math.abs(y - last[1]));
      for (let i = 1; i <= steps; i++) {
        changed = stitchCell(Math.round(last[0] + ((x - last[0]) * i) / steps), Math.round(last[1] + ((y - last[1]) * i) / steps)) || changed;
      }
    } else changed = stitchCell(x, y);
    last = [x, y];
    if (changed) drawStudio();
  }
  studio.addEventListener('pointerdown', (e) => { if (!e.isPrimary || e.button !== 0) return; checkpoint(); painting = true; last = null; studio.setPointerCapture(e.pointerId); paintTo(e); });
  studio.addEventListener('pointermove', (e) => { if (painting && e.isPrimary) paintTo(e); });
  ['pointerup', 'pointercancel'].forEach((t) => studio.addEventListener(t, () => { painting = false; last = null; }));

  const meaning = document.getElementById('motifMeaning');
  document.querySelectorAll('#motifs .motif-btn').forEach((b) => {
    b.addEventListener('click', () => {
      checkpoint();
      document.querySelectorAll('#motifs .motif-btn').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      stampMotif(b.dataset.motif, color === 'erase' ? '#a8142a' : color);
      meaning.textContent = S.MEANINGS[b.dataset.motif];
      stitchIn();
    });
  });
  document.querySelectorAll('#colors .swatch').forEach((b) => {
    b.addEventListener('click', () => {
      document.querySelectorAll('#colors .swatch').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      color = b.dataset.color;
    });
  });
  const mirrorBtn = document.getElementById('mirrorBtn');
  mirrorBtn.addEventListener('click', () => { mirror = !mirror; mirrorBtn.setAttribute('aria-pressed', String(mirror)); });
  document.getElementById('clearBtn').addEventListener('click', () => {
    checkpoint();
    grid = Array.from({ length: N }, () => Array(N).fill(null));
    document.querySelectorAll('#motifs .motif-btn').forEach((o) => o.setAttribute('aria-pressed', 'false'));
    meaning.textContent = 'Канва чистая. Вышивайте сами или выберите знак.';
    drawStudio();
  });
  document.getElementById('saveBtn').addEventListener('click', () => {
    if (!grid.some(row => row.some(Boolean))) {
      meaning.textContent = 'Сначала добавьте хотя бы один стежок или выберите знак.';
      return;
    }
    const out = document.createElement('canvas');
    const s = 32, pad = 48;
    out.width = out.height = N * s + pad * 2;
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#efede6';
    ctx.fillRect(0, 0, out.width, out.height);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (grid[y][x]) S.cross(ctx, pad + x * s, pad + y * s, s, grid[y][x]);
    ctx.fillStyle = '#4d5157';
    ctx.font = '500 20px Golos, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Связь поколений: мы помним', out.width / 2, out.height - 14);
    const a = document.createElement('a');
    a.download = 'moy-znak-pamyati.png';
    a.href = out.toDataURL('image/png');
    a.click();
  });

  stampMotif('bereginya', '#a8142a');
  meaning.textContent = S.MEANINGS.bereginya;
  document.querySelector('#motifs [data-motif="bereginya"]').setAttribute('aria-pressed', 'true');
  drawStudio();
  let sw = studio.clientWidth;
  window.addEventListener('resize', () => { if (studio.clientWidth !== sw) { sw = studio.clientWidth; drawStudio(); } });
  // первый показ — вышиваем, когда редактор появился на экране
  if ('IntersectionObserver' in window && !reduce()) {
    const io = new IntersectionObserver((ents) => {
      if (ents[0].isIntersecting) { stitchIn(); io.disconnect(); }
    }, { threshold: 0.4 });
    io.observe(studio);
  }

  /* ---------- Стена памяти ---------- */
  // Орнамент и подпись собираются в браузере. На сервер ничего не отправляется.
  function createCard(item) {
    const card = document.createElement('canvas');
    card.width = 1200;
    card.height = 1500;
    const ctx = card.getContext('2d');
    ctx.fillStyle = '#f7f1e3';
    ctx.fillRect(0,0,1200,1500);
    ctx.strokeStyle = '#a8142a';
    ctx.lineWidth = 2;
    ctx.strokeRect(44,44,1112,1412);
    ctx.strokeRect(52,52,1096,1396);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ac2035';
    ctx.font = '500 29px Golos, sans-serif';
    ctx.letterSpacing = '6px';
    ctx.fillText('СВЯЗЬ ПОКОЛЕНИЙ',600,150);
    ctx.letterSpacing = '0px';
    const ornament = item.pattern?.some(row => row.some(Boolean)) ? item.pattern : S.patternToGrid('ruzha');
    const size = 430 / ornament.length;
    ornament.forEach((row, y) => row.forEach((value, x) => {
      if (value) S.cross(ctx,385 + x*size,235 + y*size,size,value === true ? '#a8142a' : value);
    }));
    function lines(text,y,weight,px,font,maxLines) {
      let rows;
      do {
        ctx.font = weight + ' ' + px + 'px ' + font;
        rows = [''];
        for (const word of text.split(/\s+/)) {
          const line = rows.at(-1);
          const next = line ? line + ' ' + word : word;
          if (line && ctx.measureText(next).width > 990) rows.push(word);
          else rows[rows.length-1] = next;
        }
        if (rows.length <= maxLines && rows.every(r => ctx.measureText(r).width <= 990)) break;
        px -= 2;
      } while (px > 32);
      rows.forEach((r, i) => ctx.fillText(r,600,y + (i-(rows.length-1)*.5)*px*1.25,990));
    }
    ctx.fillStyle = '#172d29';
    lines(item.name,item.note ? 845 : 965,500,84,'Literata, serif',2);
    if (item.note) lines(item.note,1105,400,46,'Golos, sans-serif',3);
    ctx.fillStyle = '#a8142a';
    ctx.font = 'italic 400 55px Literata, serif';
    ctx.fillText('Памятаем. Любім. Беражэм.',600,1340);
    return card.toDataURL('image/png');
  }

  const preview = document.getElementById('postcard');
  function openCard(item) {
    const image = preview.querySelector('img');
    image.src = preview.querySelector('a').href = createCard(item);
    image.alt = [item.name, item.note].filter(Boolean).join('. ');
    preview.showModal();
  }
  preview.addEventListener('click', e => {
    if (e.target === preview || e.target.closest('button')) preview.close();
  });
  document.addEventListener('keydown', e => {
    if (!preview.open) return;
    if (['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown'].includes(e.key)) e.stopPropagation();
  }, true);

  const KEY = 'svyaz-pokoleniy-wall';
  const BASE = [
    { name: 'Вера Хоружая', note: 'подпольщица, Витебск' },
    { name: 'Татьяна Мариненко', note: 'разведчица отряда «Неуловимые»' },
    { name: 'Зинаида Портнова', note: '«Юные мстители», Оболь' },
    { name: 'Ефросинья Зенькова', note: 'руководитель «Юных мстителей»' },
    { name: 'Елена Мазаник', note: 'Минское подполье' },
    { name: 'Мария Осипова', note: 'Минское подполье' },
    { name: 'Надежда Троян', note: 'партизанская разведчица' }
  ];
  const wall = document.getElementById('wall');
  const msg = document.getElementById('wallNoteMsg');
  let memory = null; // запасной вариант, если браузер не даёт сохранять
  function load() {
    if (memory) return memory.slice();
    try {
      const records = JSON.parse(localStorage.getItem(KEY));
      if (!Array.isArray(records)) return [];
      return records.filter(item => item && typeof item.name==='string').map(item => ({
        name:item.name.slice(0,60), note:typeof item.note==='string' ? item.note.slice(0,80) : '',
        pattern:Array.isArray(item.pattern) && item.pattern.length===N &&
          item.pattern.every(row => Array.isArray(row) && row.length===N &&
            row.every(v => [null,'#a8142a','#22262b','#36603a'].includes(v))) ? item.pattern : null
      }));
    } catch { return []; }
  }
  function save(list) { try { localStorage.setItem(KEY, JSON.stringify(list)); memory = null; return true; } catch (e) { memory = list.slice(); return false; } }
  const restore = document.createElement('button');
  restore.type = 'button';
  restore.className = 'card-download';
  restore.hidden = true;
  restore.textContent = 'Вернуть запись';
  msg.after(restore);
  function render(highlightLast) {
    wall.innerHTML = '';
    const mine = load();
    mine.slice().reverse().forEach((item, ri) => {
      const idx = mine.length - 1 - ri;
      const li = document.createElement('li');
      li.className = 'tag tag--mine';
      const b = document.createElement('b'); b.textContent = item.name;
      const sp = document.createElement('span'); sp.textContent = item.note || 'Помним';
      const del = document.createElement('button');
      del.className = 'tag-del'; del.type = 'button'; del.textContent = '×';
      del.setAttribute('aria-label', 'Убрать имя ' + item.name);
      del.addEventListener('click', () => {
        const list = load();
        const removed = list.splice(idx,1)[0];
        if (!removed) return render();
        const ok = save(list);
        render();
        msg.textContent = ok ? 'Запись убрана.' : 'Запись скрыта только до перезагрузки.';
        restore.hidden = false;
        restore.onclick = () => {
          const saved = load();
          saved.splice(idx,0,removed);
          msg.textContent = save(saved) ? 'Запись восстановлена.' : 'Запись восстановлена до перезагрузки.';
          restore.hidden = true;
          render();
          wall.querySelector('.card-download')?.focus({preventScroll:true});
        };
        restore.focus({preventScroll:true});
      });
      const cardBtn = document.createElement('button');
      cardBtn.type = 'button';
      cardBtn.className = 'card-download';
      cardBtn.textContent = 'Открыть открытку';
      cardBtn.addEventListener('click', () => openCard(item));
      li.append(b, sp, cardBtn, del);
      wall.appendChild(li);
      if (highlightLast && ri === 0 && hasGsap && !reduce()) gsap.from(li, { scale: 0.6, opacity: 0, duration: 0.6, ease: 'back.out(2)' });
    });
    BASE.forEach((item) => {
      const li = document.createElement('li');
      li.className = 'tag';
      const b = document.createElement('b'); b.textContent = item.name;
      const sp = document.createElement('span'); sp.textContent = item.note;
      li.append(b, sp);
      wall.appendChild(li);
    });
  }
  document.getElementById('wallForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('wallName').value.trim();
    const note = document.getElementById('wallNote').value.trim();
    if (name.length < 2) { msg.textContent = 'Впишите имя — хотя бы две буквы.'; document.getElementById('wallName').focus(); return; }
    const list = load();
    const pattern = grid.map(row => row.slice());
    list.push({ name, note, pattern });
    restore.hidden = true;
    const ok = save(list);
    msg.textContent = ok ? `Имя «${name}» вышито на стене памяти.` : 'Браузер не разрешает сохранять данные: имя видно только до перезагрузки страницы.';
    e.target.reset();
    render(true);
    refresh();
    openCard(list.at(-1));
  });
  render();
  window.addEventListener('storage',e => { if (!memory && (e.key===KEY || !e.key)) render(); });
})();
