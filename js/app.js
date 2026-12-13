/* App: session picker, run/pause/stop, simulation loop, compass, sensor panel, export. */
(function () {
  'use strict';
  const S = window.MBotSim;
  const { SimClock, Interpreter } = window.MBotInterp;
  const $ = (id) => document.getElementById(id);

  const els = {
    rail: $('rail'), title: $('demoTitle'), summary: $('demoSummary'), concepts: $('demoConcepts'),
    challenge: $('challengeText'), blocks: $('blocks'), play: $('btnPlay'), pause: $('btnPause'), stop: $('btnStop'),
    speed: $('speedSel'), sound: $('btnSound'), status: $('statusPill'), cpScreen: $('cpScreen'),
    cpLeds: $('cpLeds').children, readouts: $('readouts'), compass: $('compass'),
    rose: $('compassRose'), needle: $('robotNeedle'), ticks: $('compassTicks'),
    cRead: $('compassRead'), cNorth: $('compassNorth'), toast: $('turnToast'),
    inset: $('camInset'), detBox: $('detBox'), detLabel: $('detLabel'), hint: $('hint'),
    follow: $('btnFollow'), top: $('btnTop'), reset: $('btnReset'), mode: $('btnMode'),
    exportBtn: $('btnExport'), exportMenu: $('exportMenu'),
  };

  const LED_CSS = {
    green: '#22c55e', red: '#ef4444', blue: '#3b82f6', yellow: '#facc15', white: '#ffffff',
    orange: '#f97316', cyan: '#06b6d4', purple: '#a855f7', pink: '#ec4899',
  };
  const WARN = { obstacle: 20, parking: 35, train: 15, corridor: 20, person: 30 };

  let course = document.title, demos = [], demo = null;
  let dateOf = () => null, fmtDate = () => '';
  let state = 'idle'; // idle | running | paused | done
  let speed = 1, busy = false, simAcc = 0, last = performance.now();

  const core = new S.SimCore('arena');
  const clock = new SimClock();
  const view = new BlockView(els.blocks);
  const scene = new Scene3D($('viewport'));

  const interp = new Interpreter(core, clock, {
    highlight: (id, lane) => view.highlight(id, lane),
    condResult: (id, ok) => view.condResult(id, ok),
    loopCount: (id, i, n) => view.loopCount(id, i, n),
    sound: (name) => RobotAudio.play(name),
    note: (n, sec) => RobotAudio.note(n, sec / speed),
    onTurn: (from, deg) => showTurnToast(from, deg),
    onEnd: (reason) => setState(reason === 'error' ? 'idle' : 'done'),
  });

  /* compass ticks */
  for (let a = 0; a < 360; a += 30) {
    const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    const r0 = a % 90 === 0 ? 38 : 41;
    l.setAttribute('x1', 0); l.setAttribute('y1', -r0); l.setAttribute('x2', 0); l.setAttribute('y2', -45);
    l.setAttribute('stroke', '#b8c2ce'); l.setAttribute('stroke-width', a % 90 === 0 ? 2 : 1.2);
    l.setAttribute('transform', `rotate(${a})`);
    els.ticks.appendChild(l);
  }

  /* ---------- state ---------- */
  function setState(s) {
    state = s;
    els.status.textContent = { idle: 'Ready', running: 'Running', paused: 'Paused', done: 'Finished' }[s];
    els.status.className = 'status ' + s;
    els.play.disabled = s === 'running';
    els.play.querySelector('span').textContent = s === 'paused' ? 'Resume' : 'Run';
    els.pause.disabled = s !== 'running';
    els.stop.disabled = s === 'idle';
    $('btnRunMini').textContent = s === 'running' ? 'Pause' : s === 'paused' ? 'Resume' : 'Run';
  }

  function play() {
    RobotAudio.unlock();
    if (state === 'paused') { setState('running'); return; }
    if (state === 'running') return;
    if (state === 'done') resetRun();
    view.clearMarks();
    setState('running');
    interp.start({ scripts: demo.scripts });
  }

  function pause() { if (state === 'running') setState('paused'); }

  function resetRun() {
    interp.stop();
    core.reset();
    view.clearMarks();
    scene.screenText = null;
    scene.clearPen();
  }

  function stop() {
    resetRun();
    setState('idle');
    hideToast();
  }

  /* ---------- session picker ---------- */
  const BUILD_DEMO = {
    id: 'build', session: 1, title: 'Build Day', world: 'stage', camera: false, level: 0,
    scripts: [],
    summary: 'Unbox the kit, check every part, measure the screws, build mBot2, then attach AI Camera 2.0.',
    concepts: ['Parts & tools', 'Following instructions', 'Teamwork'],
    challenge: 'Finish all mBot2 and AI Camera 2.0 steps, then turn on your robot and say hello!',
  };

  const PROJECT_DEMO = {
    id: 'project', session: 12, title: 'Project Day', world: 'stage', camera: false, level: 0, scripts: [],
    summary: 'Mix skills you already know into your own robot. Pick an idea, or invent one, then plan it: SENSE, DECIDE, ACT.',
    concepts: ['Combine skills', 'Plan first', 'Present your robot'],
    challenge: 'Use at least one sensor and one AI Camera 2.0 skill. Show your robot and explain its blocks.',
  };

  const CARDS_DEMO = {
    id: 'cards', session: 7, title: 'AI Camera Cards', world: 'stage', camera: false, level: 0, scripts: [],
    summary: 'Put AI Camera 2.0 on a tripod (no robot needed) and show it a card, or copy the gesture or pose. Can the AI name it?',
    concepts: ['Object recognition', 'Gesture recognition', 'Posture recognition'],
    challenge: 'Find a card the AI gets wrong. Change the distance, light or angle until it gets it right.',
  };

  /* ---------- programs inside one session (tabs above the blocks) ---------- */
  function renderProgTabs() {
    const box = $('progTabs');
    box.innerHTML = '';
    box.hidden = !demo.programs;
    if (!demo.programs) return;
    demo.programs.forEach((p, i) => {
      const t = document.createElement('button');
      t.className = 'ptab';
      t.setAttribute('role', 'tab');
      t.textContent = p.name;
      t.onclick = () => selectProgram(i);
      box.appendChild(t);
    });
  }

  function selectProgram(i) {
    resetRun();
    const p = demo.programs[i];
    demo.scripts = p.scripts;
    demo.prog = p.key;
    demo.progName = p.name;
    [...$('progTabs').children].forEach((t, j) => t.setAttribute('aria-selected', j === i));
    els.summary.textContent = p.summary || demo.summary;
    els.summary.title = els.summary.textContent;
    els.challenge.textContent = p.challenge || demo.challenge;
    $('challenge').title = els.challenge.textContent;
    $('nudge').hidden = !p.nudge;
    view.render(demo);
    buildReadouts();
    setState('idle');
    hideToast();
    history.replaceState(null, '', '#' + demo.id + (i ? '/' + p.key : ''));
  }

  /* slide the robot sideways, like moving it by hand over the line */
  function nudge(cm) {
    if ($('nudge').hidden) return;
    const r = core.robot, rv = S.rightv(r.h);
    r.x += rv.x * cm;
    r.z += rv.z * cm;
  }
  $('nudgeL').onclick = () => nudge(-1);
  $('nudgeR').onclick = () => nudge(1);

  function selectDemo(id, progKey) {
    resetRun();
    demo = id === 'build' ? BUILD_DEMO : id === 'project' ? PROJECT_DEMO : id === 'cards' ? CARDS_DEMO : demos.find((d) => d.id === id);
    $('nudge').hidden = true;
    const isBuild = id === 'build';
    document.body.classList.toggle('build-mode', isBuild || id === 'project' || id === 'cards');
    document.body.classList.toggle('project-mode', id === 'project');
    document.body.classList.toggle('cards-mode', id === 'cards');
    scene.turntable = false;
    core.setWorld(demo.world);
    view.render(demo);
    scene.loadWorld(demo.world, demo.camera);
    els.inset.hidden = !demo.camera;
    els.detBox.hidden = true;

    els.rail.querySelectorAll('.sess').forEach((b) => b.setAttribute('aria-current', b.dataset.id === id));
    if ($('railSel').options.length) $('railSel').value = id;
    els.title.textContent = `Session ${demo.session} · ${demo.title}`;
    els.summary.textContent = demo.summary;
    els.summary.title = demo.summary;
    $('challenge').title = demo.challenge;
    els.challenge.textContent = demo.challenge;
    els.concepts.innerHTML = '';
    const cd = dateOf(id);
    if (cd) {
      const chip = document.createElement('span');
      chip.className = 'date-chip';
      chip.textContent = `${fmtDate(cd.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}`;
      els.concepts.appendChild(chip);
    }
    demo.concepts.forEach((c) => {
      const s = document.createElement('span'); s.textContent = c; els.concepts.appendChild(s);
    });
    renderProgTabs();
    if (demo.programs) {
      const k = demo.programs.findIndex((p) => p.key === progKey);
      selectProgram(k < 0 ? 0 : k);
      return;
    }
    buildReadouts();
    setState('idle');
    hideToast();
    history.replaceState(null, '', '#' + id);
  }

  /* ---------- sensor panel ---------- */
  let ro = {};
  function buildReadouts() {
    els.readouts.innerHTML = '';
    ro = {};
    const add = (key, label) => {
      const d = document.createElement('div');
      d.className = 'ro';
      d.innerHTML = `<div class="k">${label}</div><div class="v"></div>`;
      els.readouts.appendChild(d);
      ro[key] = d.querySelector('.v');
    };
    const w = demo.world;
    if (w === 'line' || w === 'train') add('line', 'Quad RGB line sensors');
    if (w === 'traffic' || w === 'train') add('color', 'Quad RGB color');
    if (WARN[w]) add('dist', 'Ultrasonic sensor 2');
    if (demo.camera) add('cam', 'AI Camera 2.0');
    if (JSON.stringify(demo.scripts).includes('"set_var"')) add('vars', 'Variables');
    add('wheels', 'Encoder motors EM1 / EM2');
    add('heading', 'Robot heading (gyro)');
    if (Object.keys(ro).length < 6) add('odo', 'Distance travelled');
  }

  let lastHud = 0;
  function updateHud(sensors, now) {
    if (now - lastHud < 90) return;
    lastHud = now;
    const r = core.robot, t = now / 1000;
    els.cpScreen.textContent = r.display || '…';
    [...els.cpLeds].forEach((el, i) => {
      el.style.background = r.led === 'rainbow'
        ? `hsl(${((t * 0.6 + i / 5) % 1) * 360} 90% 55%)`
        : (LED_CSS[r.led] || (r.led && r.led.startsWith('rgb') ? r.led : '#d7dce3'));
    });
    if (ro.line) {
      const l = sensors.line, names = ['L2', 'L1', 'R1', 'R2'];
      ro.line.innerHTML = [l.L2, l.L1, l.R1, l.R2]
        .map((on, i) => `<span class="linebit ${on ? 'on' : ''}">${names[i]}</span>`).join('');
    }
    if (ro.color) {
      const c = core.floorColor();
      ro.color.innerHTML = `<span class="swatch" style="background:${c === 'white' ? '#fff' : c === 'black' ? '#111' : LED_CSS[c]}"></span>${c}`;
    }
    if (ro.dist) {
      const d = sensors.distance, pct = Math.min(100, (d / 150) * 100);
      ro.dist.innerHTML = `${d >= 300 ? '300+' : d.toFixed(1)}<small>cm</small><span class="bar ${d < sensors.warn ? 'warn' : ''}"><i style="width:${pct}%"></i></span>`;
    }
    if (ro.cam) {
      const c = sensors.camera;
      ro.cam.innerHTML = c
        ? (c.pose ? `person <small>x ${c.x}</small>` : core.ball
          ? `<span class="swatch" style="background:#e11d2e"></span>red blob <small>x ${c.x} · w ${c.size}</small>`
          : `AprilTag ${c.tag} <small>${c.dist.toFixed(0)} cm</small>`)
        : 'nothing <small>searching</small>';
    }
    if (ro.vars) {
      const entries = Object.entries(core.vars);
      ro.vars.innerHTML = entries.length
        ? entries.map(([k, v]) => `<span class="var">${k} = ${typeof v === 'number' ? Math.round(v * 10) / 10 : v}</span>`).join('')
        : '<small>not set yet</small>';
    }
    ro.wheels.innerHTML = `${Math.round(r.rpmL)} / ${Math.round(r.rpmR)}<small>RPM</small>`;
    if (sensBox.hidden) {
      const bits = [`${String(Math.round(r.h) % 360).padStart(3, '0')}° ${S.dirShort(r.h)}`];
      if (ro.dist) bits.push(`${sensors.distance >= 300 ? '300+' : sensors.distance.toFixed(0)} cm`);
      if (ro.cam) bits.push(sensors.camera ? 'camera: sees it' : 'camera: searching');
      if (r.display) bits.push(`screen: "${r.display}"`);
      $('sensorMini').textContent = bits.join('  ·  ');
    }
    ro.heading.innerHTML = `${String(Math.round(r.h) % 360).padStart(3, '0')}°<small>${S.dirName(r.h)}</small>`;
    if (ro.odo) ro.odo.innerHTML = `${(r.odometer / 100).toFixed(2)}<small>m</small>`;
  }

  /* ---------- compass ---------- */
  function updateCompass() {
    const camH = scene.viewHeading(), h = core.robot.h;
    els.rose.setAttribute('transform', `rotate(${-camH})`);
    els.needle.setAttribute('transform', `rotate(${h - camH})`);
    els.cRead.textContent = `Robot ${String(Math.round(h) % 360).padStart(3, '0')}° ${S.dirShort(h)}`;
    els.cNorth.textContent = `North is ${S.northRel(h)}`;
  }

  let toastTimer = null;
  function showTurnToast(from, deg) {
    const to = S.norm360(from + deg);
    const side = deg < 0 ? '↰ Turning left' : '↱ Turning right';
    els.toast.innerHTML =
      `<b>${side} ${Math.abs(deg)}°</b><br>` +
      `${S.dirName(from)} → <b>${S.dirName(to)}</b><br class="extra">` +
      `<span class="extra">Now north is <b>${S.northRel(to)}</b> of the robot</span>`;
    els.toast.classList.add('show');
    els.compass.classList.add('flash');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 2600 / Math.max(speed, 0.5));
  }
  function hideToast() {
    els.toast.classList.remove('show');
    els.compass.classList.remove('flash');
  }

  /* ---------- simulation loop ---------- */
  const settle = (() => {
    const ch = new MessageChannel(), q = [];
    ch.port1.onmessage = () => { const r = q.shift(); r && r(); };
    return () => new Promise((r) => { q.push(r); ch.port2.postMessage(0); });
  })();

  async function advance(dt) {
    let rem = dt, guard = 0;
    while (rem > 1e-9 && guard++ < 5000) {
      if (clock.flushDue()) {
        await settle();
        if (state !== 'running') return;
        continue;
      }
      const nd = clock.nextDue();
      let s = Math.min(rem, 0.01);
      if (nd !== null) s = Math.max(1e-4, Math.min(s, nd - clock.t));
      core.step(s);
      clock.t += s;
      rem -= s;
      simAcc += s;
    }
    if (clock.flushDue()) await settle();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const realDt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (state === 'running' && !busy) {
      busy = true;
      advance(realDt * speed).catch(console.error).finally(() => { busy = false; });
    }
    const sensors = {
      line: core.lineSensors(),
      distance: WARN[demo.world] ? core.distance() : 300,
      warn: WARN[demo.world] || 20,
      camera: demo.camera ? core.cameraDetect() : null,
    };
    scene.update(core, simAcc, realDt, sensors);
    simAcc = 0;
    updateCompass();
    updateHud(sensors, now);
    scene.render(sensors.camera, els.inset, els.detBox, els.detLabel);
  }

  /* ---------- collapsible sensor panel (collapsed by default) ---------- */
  const sensToggle = $('sensorToggle'), sensBox = $('sensors');
  function setSensors(open) {
    sensBox.hidden = !open;
    sensToggle.setAttribute('aria-expanded', open);
    try { localStorage.setItem('mbot2-sensors-open', open ? '1' : '0'); } catch (e) { /* ignore */ }
  }
  sensToggle.onclick = () => setSensors(sensBox.hidden);
  setSensors((() => { try { return localStorage.getItem('mbot2-sensors-open') === '1'; } catch (e) { return false; } })());

  /* ---------- splitter: code pane | 3D view (default 40 : 60) ---------- */
  const layout = document.querySelector('.layout'), splitter = $('splitter');
  const setSplit = (pct) => {
    pct = Math.min(75, Math.max(22, pct));
    layout.style.setProperty('--split', pct + '%');
    try { localStorage.setItem('mbot2-split', String(pct)); } catch (e) { /* ignore */ }
  };
  setSplit((() => { try { return parseFloat(localStorage.getItem('mbot2-split')) || 40; } catch (e) { return 40; } })());
  splitter.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    splitter.setPointerCapture(e.pointerId);
    document.body.classList.add('resizing');
    const move = (ev) => {
      const r = layout.getBoundingClientRect();
      setSplit(((ev.clientX - r.left) / r.width) * 100);
    };
    const up = () => {
      document.body.classList.remove('resizing');
      splitter.removeEventListener('pointermove', move);
      splitter.removeEventListener('pointerup', up);
      window.dispatchEvent(new Event('resize'));
    };
    splitter.addEventListener('pointermove', move);
    splitter.addEventListener('pointerup', up);
  });
  splitter.ondblclick = () => setSplit(40);
  splitter.onkeydown = (e) => {
    const cur = parseFloat(layout.style.getPropertyValue('--split')) || 40;
    if (e.key === 'ArrowLeft') { setSplit(cur - 2); e.preventDefault(); }
    if (e.key === 'ArrowRight') { setSplit(cur + 2); e.preventDefault(); }
  };

  /* ---------- controls ---------- */
  els.play.onclick = play;
  $('btnRunMini').onclick = () => (state === 'running' ? pause() : play());
  els.pause.onclick = pause;
  els.stop.onclick = stop;
  els.speed.onchange = () => { speed = parseFloat(els.speed.value); };
  els.sound.onclick = () => {
    RobotAudio.enabled = !RobotAudio.enabled;
    els.sound.innerHTML = RobotAudio.enabled ? '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' : '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 9l6 6M22 9l-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    els.sound.setAttribute('aria-pressed', RobotAudio.enabled);
  };

  let zoom = window.matchMedia('(max-width: 820px)').matches ? 0.75 : 0.9;
  els.blocks.style.zoom = zoom;
  $('zoomVal').textContent = Math.round(zoom * 100) + '%';
  const setZoom = (z) => {
    zoom = Math.min(1.4, Math.max(0.6, Math.round(z * 10) / 10));
    els.blocks.style.zoom = zoom;
    $('zoomVal').textContent = Math.round(zoom * 100) + '%';
  };
  $('zoomIn').onclick = () => setZoom(zoom + 0.1);
  $('zoomOut').onclick = () => setZoom(zoom - 0.1);

  // export menu
  const closeMenu = () => { els.exportMenu.hidden = true; els.exportBtn.setAttribute('aria-expanded', false); };
  els.exportBtn.onclick = (e) => {
    e.stopPropagation();
    els.exportMenu.hidden = !els.exportMenu.hidden;
    els.exportBtn.setAttribute('aria-expanded', !els.exportMenu.hidden);
  };
  document.addEventListener('click', closeMenu);
  els.exportMenu.querySelectorAll('button').forEach((b) => {
    b.onclick = async (e) => {
      e.stopPropagation();
      closeMenu();
      if (b.dataset.x === 'mblock') {
        const r = MblockExport.exportMblock(demo);
        if (!r.ok) showMissing(r.missing);
      }
      if (b.dataset.x === 'py') Exporter.exportPython(demo, course);
      if (b.dataset.x === 'json') Exporter.exportJSON(demo);
      if (b.dataset.x === 'png') {
        try { await Exporter.exportPNG(demo, course, els.blocks); }
        catch (err) { console.error(err); alert('This browser could not create the picture. Try Chrome or Edge.'); }
      }
    };
  });

  function showMissing(list) {
    const dlg = $('missingDlg');
    $('missingList').innerHTML = list.map((m) => `<li>${m.replace(/</g, '&lt;')}</li>`).join('');
    dlg.showModal();
  }
  $('missingClose').onclick = () => $('missingDlg').close();

  // show / hide the block program (more room for the robot)
  $('btnBlocks').onclick = () => {
    const hidden = document.body.classList.toggle('blocks-hidden');
    $('btnBlocks').setAttribute('aria-pressed', !hidden);
    $('btnBlocks').textContent = hidden ? 'Show blocks' : 'Hide blocks';
    setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
  };

  els.follow.onclick = () => {
    scene.follow = !scene.follow;
    els.follow.setAttribute('aria-pressed', scene.follow);
  };
  els.top.onclick = () => scene.topView();
  els.reset.onclick = () => {
    scene.follow = false;
    els.follow.setAttribute('aria-pressed', false);
    scene.resetView(false);
  };
  els.compass.onclick = () => scene.northUp();

  const HINTS = {
    orbit: 'Left-drag: rotate  |  Right-drag: move  |  Wheel: zoom',
    map: 'Left-drag: move  |  Right-drag or wheel: zoom  |  Ctrl+drag: rotate',
  };
  function setMode(m) {
    scene.setMouseMode(m);
    els.mode.textContent = m === 'map' ? 'Mouse: map (Cesium)' : 'Mouse: 3D orbit';
    els.hint.textContent = HINTS[m];
  }
  els.mode.onclick = () => setMode(scene.mouseMode === 'map' ? 'orbit' : 'map');
  setMode('orbit');

  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'SELECT') return;
    if (document.body.classList.contains('cards-mode')) {   // Session 7 card viewer
      if (e.target.matches('input, textarea')) return;
      if (e.code === 'ArrowRight' || e.code === 'Space' || e.code === 'PageDown') { e.preventDefault(); cardStep(1); }
      if (e.code === 'ArrowLeft' || e.code === 'PageUp') { e.preventDefault(); cardStep(-1); }
      if (e.code === 'KeyF') cardFullscreen();
      return;
    }
    if (e.code === 'Space') { e.preventDefault(); state === 'running' ? pause() : play(); }
    if (e.code === 'Escape') { stop(); closeMenu(); }
    if ((e.code === 'ArrowLeft' || e.code === 'ArrowRight') && !$('nudge').hidden && e.target !== splitter) {
      e.preventDefault();
      nudge(e.code === 'ArrowLeft' ? -1 : 1);
    }
  });

  /* ---------- Session 7: AI Camera Cards (one card at a time) ---------- */
  let cardStep = () => {}, cardFullscreen = () => {};
  function cardsPage(sets) {
    if (!sets || !$('cardsPanel')) return;
    const commons = (f) => 'https://commons.wikimedia.org/wiki/Special:FilePath/' +
      encodeURIComponent(f).replace(/%2C/g, ',').replace(/%28/g, '(').replace(/%29/g, ')') + '?width=900';
    const LIST = {
      objects: sets.objects.map(([w, kind, f]) => ({ word: w, kind, src: commons(f),
        credit: 'Photo: Wikimedia Commons', link: 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(f) })),
      gesture: sets.gesture.map(([w, k]) => ({ word: w, kind: 'Gesture', src: `images/cards/gesture/${k}.svg` })),
      posture: sets.posture.map(([w, k]) => ({ word: w, kind: 'Posture', src: `images/cards/posture/${k}.svg` })),
      face: (sets.face || []).map(([w, id, who, page]) => ({ word: w, kind: 'Emotion',
        src: `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=900`,
        credit: `Photo: ${who} / Pexels (free to use)`, link: page })),
      ocr: (sets.ocr || []).map(([w, k]) => ({ word: w, kind: 'Word', src: `images/cards/ocr/${k}.svg` })),
      tag: (sets.tag || []).map(([w, k, kind]) => ({ word: w, kind, src: `images/cards/tag/${k}.svg` })),
    };
    const TIP = {
      objects: 'Hold the card still. It should fill about half of the camera view.',
      gesture: 'Show the card, or make the same gesture with your hand, 50 cm to 1 m from the camera.',
      posture: 'Show the card, or copy the pose with your whole body, about 2 m from the camera.',
      face: 'Show the photo, or copy the emotion with your own face about 50 cm from the camera. Can the AI read it?',
      tag: 'Switch to Tag mode (Tag icon on the camera, or the Start Tag Recognition block). For AprilTags, measure the black square and set the AprilTag size to it. QR and barcode text shows at the bottom of the camera screen.',
      ocr: 'Use Character recognition. Hold the word flat and straight, 30–50 cm from the camera. Try writing your own word too!',
    };
    let set = 'objects', i = 0;
    try { set = localStorage.getItem('mbot2-cards-set') || 'objects'; } catch (e) { /* ignore */ }
    if (!LIST[set]) set = 'objects';
    // preload so Next is instant
    Object.values(LIST).flat().forEach((c) => { const im = new Image(); im.src = c.src; });

    const img = $('cvImg'), fail = $('cvFail');
    img.onerror = () => { fail.hidden = false; img.hidden = true; };
    img.onload = () => { fail.hidden = true; img.hidden = false; };

    function show(n) {
      const list = LIST[set];
      i = Math.max(0, Math.min(list.length - 1, n));
      const c = list[i];
      fail.hidden = true; img.hidden = false;
      img.src = c.src; img.alt = c.word;
      $('cvWord').textContent = c.word;
      $('cvKind').textContent = c.kind;
      $('cvCredit').hidden = !c.credit;
      $('cvCredit').textContent = c.credit || '';
      if (c.link) $('cvCredit').href = c.link; else $('cvCredit').removeAttribute('href');
      $('cvNum').textContent = i + 1;
      $('cvCount').textContent = `${i + 1} / ${list.length}`;
      $('cvPrev').disabled = i === 0;
      $('cvNext').disabled = i === list.length - 1;
      [...$('cvThumbs').children].forEach((t, j) => t.setAttribute('aria-current', j === i));
      const cur = $('cvThumbs').children[i];
      if (cur) cur.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    function setSet(s) {
      set = s;
      try { localStorage.setItem('mbot2-cards-set', s); } catch (e) { /* ignore */ }
      document.querySelectorAll('.cv-tab').forEach((t) => t.setAttribute('aria-selected', t.dataset.set === s));
      $('cardsPanel').dataset.set = s;
      $('cvTip').textContent = TIP[s];
      $('cvThumbs').innerHTML = LIST[s].map((c, j) =>
        `<button class="cv-thumb" title="${c.word}"><img src="${c.src}" alt="" loading="lazy"><span>${j + 1}. ${c.word}</span></button>`).join('');
      [...$('cvThumbs').children].forEach((t, j) => { t.onclick = () => show(j); });
      show(0);
    }
    document.querySelectorAll('.cv-tab').forEach((t) => { t.onclick = () => setSet(t.dataset.set); });
    $('cvPrev').onclick = () => show(i - 1);
    $('cvNext').onclick = () => show(i + 1);
    $('cvHide').onchange = (e) => $('cardsPanel').classList.toggle('cv-hidewords', e.target.checked);
    cardStep = (d) => show(i + d);
    cardFullscreen = () => {
      const el = $('cardsPanel');
      if (document.fullscreenElement) document.exitFullscreen();
      else if (el.requestFullscreen) el.requestFullscreen();
      else el.classList.toggle('cv-fs');
    };
    $('cvFs').onclick = cardFullscreen;
    document.addEventListener('fullscreenchange', () => {
      $('cvFs').textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
    });
    // swipe on phones and tablets
    let sx = null;
    $('cvStage').addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
    $('cvStage').addEventListener('touchend', (e) => {
      if (sx === null) return;
      const dx = e.changedTouches[0].clientX - sx; sx = null;
      if (Math.abs(dx) > 50) show(i + (dx < 0 ? 1 : -1));
    });
    setSet(set);
  }

  /* ---------- Session 12: Project Day idea diagram ---------- */
  function projectPage(skills, ideas) {
    const el = $('projectPanel');
    if (!el || !skills || !ideas) return;
    const SK = Object.fromEntries(skills.map((k) => [k.id, k]));
    const W = 1000, rowS = 46, rowI = 57, top = 34;
    const H = Math.max(skills.length * rowS, ideas.length * rowI) + top + 10;
    const sy = (i) => top + i * rowS, iy = (j) => top + j * rowI + (H - top - ideas.length * rowI) / 2;
    let lines = '', nodes = '';
    ideas.forEach((idea, j) => {
      idea.skills.forEach((sid) => {
        const i = skills.findIndex((k) => k.id === sid), k = SK[sid];
        const x1 = 262, y1 = sy(i) + 17, x2 = 718, y2 = iy(j) + 22;
        lines += `<path class="ln" data-i="${j}" data-s="${sid}" d="M${x1} ${y1} C${x1 + 200} ${y1}, ${x2 - 200} ${y2}, ${x2} ${y2}" stroke="${k.color}"/>`;
      });
    });
    skills.forEach((k, i) => {
      nodes += `<g class="sk" data-s="${k.id}" transform="translate(20 ${sy(i)})">
        <rect width="242" height="34" rx="17" fill="#fff" stroke="${k.color}" stroke-width="2"/>
        <circle cx="17" cy="17" r="11" fill="${k.color}"/><text x="17" y="21.5" text-anchor="middle" class="sn">${k.s}</text>
        <text x="36" y="22" class="st">${k.label}</text></g>`;
    });
    const LV = { Easy: '#16a34a', Medium: '#d97706', Challenge: '#dc2626' };
    ideas.forEach((idea, j) => {
      nodes += `<g class="id" data-i="${j}" transform="translate(718 ${iy(j)})" tabindex="0" role="button">
        <rect width="262" height="44" rx="10" fill="#fff" stroke="#cbd5e1" stroke-width="1.5"/>
        <rect width="6" height="44" rx="3" fill="${LV[idea.level]}"/>
        <text x="18" y="20" class="it">${idea.title}</text>
        <text x="18" y="36" class="il" fill="${LV[idea.level]}">${idea.level} · ${idea.skills.length} skills</text></g>`;
    });
    el.innerHTML = `
      <div class="pj-wrap">
        <section class="pj-recipe">
          <h3>Every robot project = SENSE + DECIDE + ACT</h3>
          <div class="pj-flow">
            <div class="pj-box"><b>1. SENSE</b><span>What does the robot notice?</span><small>distance · line · floor color · AI Camera (color, ball, tag, person)</small></div>
            <div class="pj-arrow"></div>
            <div class="pj-box"><b>2. DECIDE</b><span>Which rule does it follow?</span><small>if / else · forever · repeat · variables</small></div>
            <div class="pj-arrow"></div>
            <div class="pj-box"><b>3. ACT</b><span>What does it do?</span><small>move · turn · stop · LEDs · sound · screen</small></div>
          </div>
        </section>
        <section>
          <h3>Mix skills you learned into a new robot</h3>
          <p class="bg-lead">Left: skills with their session number. Right: project ideas. Tap an idea to see which skills it mixes and a hint to start.</p>
          <div class="pj-diagram"><svg viewBox="0 0 ${W} ${H}" id="pjSvg">
            <text x="20" y="20" class="hd">SKILLS YOU LEARNED</text><text x="718" y="20" class="hd">PROJECT IDEAS</text>
            ${lines}${nodes}</svg></div>
          <div class="pj-detail" id="pjDetail"></div>
        </section>
        <section class="pj-plan">
          <h3>Plan your project (5 minutes)</h3>
          <ol>
            <li><b>Name</b> your robot and say its job in one sentence.</li>
            <li>Circle <b>2–3 skills</b> on the left that it needs.</li>
            <li>Write your rule: <i>"If the robot senses ____, then it ____."</i></li>
            <li>Start from the session program that is closest, then change it step by step.</li>
            <li><b>Test, fix, test again.</b> Then show the class and explain one block.</li>
          </ol>
        </section>
      </div>`;
    const svg = el.querySelector('#pjSvg'), det = el.querySelector('#pjDetail');
    const pick = (j) => {
      svg.classList.add('focus');
      svg.querySelectorAll('.ln').forEach((l) => l.classList.toggle('on', +l.dataset.i === j));
      svg.querySelectorAll('.id').forEach((g) => g.classList.toggle('on', +g.dataset.i === j));
      const idea = ideas[j];
      svg.querySelectorAll('.sk').forEach((g) => g.classList.toggle('on', idea.skills.includes(g.dataset.s)));
      det.innerHTML = `<div class="pj-card" style="border-left-color:${LV[idea.level]}">
        <div class="pj-top"><h4>${idea.title}</h4><span class="pj-lv" style="background:${LV[idea.level]}">${idea.level}</span></div>
        <p>${idea.idea}</p>
        <div class="pj-mix">${idea.skills.map((sid) => `<span style="border-color:${SK[sid].color}"><i style="background:${SK[sid].color}">${SK[sid].s}</i>${SK[sid].label}</span>`).join('<b>+</b>')}</div>
        <div class="pj-hint"><b>Hint to start</b>${idea.hint.map((h) => `<code>${h}</code>`).join('')}</div></div>`;
    };
    svg.querySelectorAll('.id').forEach((g) => {
      g.onclick = () => pick(+g.dataset.i);
      g.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(+g.dataset.i); } };
    });
    pick(0);
  }

  /* ---------- real-size screw ruler ---------- */
  const SCREWS = [
    { name: 'M4 × 25 mm', len: 25, d: 4, head: 7, hh: 2.8, pitch: 0.7 },
    { name: 'M4 × 14 mm', len: 14, d: 4, head: 7, hh: 2.8, pitch: 0.7 },
    { name: 'M2.5 × 12 mm', len: 12, d: 2.5, head: 4.5, hh: 1.8, pitch: 0.45 },
    { name: 'M4 × 8 mm', len: 8, d: 4, head: 7, hh: 2.8, pitch: 0.7 },
  ];
  const CARD_MM = 85.6; // ISO ID-1 card (bank card / most student ID cards)

  function renderRuler(body) {
    // default: phones ≈ 6 CSS px per mm (iPhone 460 ppi at 3×), desktops 96 dpi
    const phone = window.matchMedia('(max-width: 820px)').matches && 'ontouchstart' in window;
    let px = phone ? 6.0 : 96 / 25.4;
    try { px = parseFloat(localStorage.getItem('mbot2-mm-px')) || px; } catch (e) { /* ignore */ }
    body.innerHTML = `
      <p class="bg-lead"><b>Which screw is which?</b> Lay a screw flat on the screen: put the bottom of the head on the
      <b>0</b> line and see which mark the tip reaches. Length is measured <b>without</b> the head.</p>
      <div class="ruler-wrap"><svg id="rulerSvg"></svg></div>
      <details class="calib" ${localStorage.getItem('mbot2-mm-px') ? '' : 'open'}>
        <summary>Make the ruler real size (do this once per screen)</summary>
        <p>Stand a bank card or student ID card <b>upright</b> on the screen (long side up/down). Move the slider until
        the blue box is exactly as <b>tall</b> as the card.</p>
        <div class="calib-row"><button class="rm-btn" id="calibMinus" aria-label="Smaller">−</button>
          <input type="range" id="calib" min="2" max="9" step="0.01" value="${px}">
          <button class="rm-btn" id="calibPlus" aria-label="Bigger">+</button></div>
        <div class="card-box" id="cardBox"><span>85.6 mm<br>card<br>height</span></div>
      </details>`;
    const svg = body.querySelector('#rulerSvg'), slider = body.querySelector('#calib'), box = body.querySelector('#cardBox');
    const draw = () => {
      const k = px, left = 14 * k, top = 8, rowH = Math.max(12 * k, 42);
      const W = left + 30 * k + 20, H = top + 10 * k + 12 + SCREWS.length * rowH + 10;
      let g = `<rect x="${left}" y="${top}" width="${30 * k}" height="${10 * k}" fill="#fff7d6" stroke="#b8860b"/>`;
      for (let mm = 0; mm <= 30; mm++) {
        const x = left + mm * k, h = mm % 10 === 0 ? 7 * k : mm % 5 === 0 ? 5 * k : 3 * k;
        g += `<line x1="${x}" y1="${top}" x2="${x}" y2="${top + h}" stroke="#1f2a37" stroke-width="${mm % 5 ? 0.8 : 1.4}"/>`;
        if (mm % 5 === 0) g += `<text x="${x + 2}" y="${top + 9.4 * k}" font-size="${Math.max(10, 2.6 * k)}" fill="#1f2a37">${mm}</text>`;
      }
      g += `<text x="${left + 30 * k - 2}" y="${top + 9.4 * k}" font-size="${Math.max(9, 2.2 * k)}" text-anchor="end" fill="#8a6d1a">mm</text>`;
      const y0 = top + 10 * k + 12;
      g += `<line x1="${left}" y1="${top}" x2="${left}" y2="${H - 6}" stroke="#e0342b" stroke-width="2"/>`;
      SCREWS.forEach((sc, i) => {
        const cy = y0 + i * rowH + rowH / 2, xe = left + sc.len * k;
        g += `<line x1="${xe}" y1="${top}" x2="${xe}" y2="${cy + sc.d * k / 2 + 4}" stroke="#94a3b8" stroke-dasharray="3 3"/>`;
        // head (left of 0) + shank (0 → length)
        g += `<rect x="${left - sc.hh * k}" y="${cy - sc.head * k / 2}" width="${sc.hh * k}" height="${sc.head * k}" rx="${sc.hh * k * 0.45}" fill="#9aa5b1" stroke="#475569"/>`;
        g += `<rect x="${left}" y="${cy - sc.d * k / 2}" width="${sc.len * k}" height="${sc.d * k}" fill="#cbd5e1" stroke="#475569"/>`;
        for (let t = sc.pitch; t < sc.len; t += sc.pitch) {
          const x = left + t * k;
          g += `<line x1="${x}" y1="${cy - sc.d * k / 2}" x2="${x + sc.pitch * k * 0.6}" y2="${cy + sc.d * k / 2}" stroke="#64748b" stroke-width="0.7"/>`;
        }
        g += `<text x="${xe + 6}" y="${cy + 4}" font-size="13" font-weight="800" fill="#1f2a37">${sc.name}</text>`;
      });
      svg.setAttribute('width', W + 90); svg.setAttribute('height', H);
      svg.setAttribute('viewBox', `0 0 ${W + 90} ${H}`);
      svg.innerHTML = g;
      box.style.height = CARD_MM * k + 'px';   // upright card: 85.6 mm tall
      box.style.width = 53.98 * k + 'px';
    };
    const setPx = (v) => {
      px = Math.min(9, Math.max(2, v));
      slider.value = px;
      try { localStorage.setItem('mbot2-mm-px', String(px)); } catch (e) { /* ignore */ }
      draw();
    };
    slider.oninput = () => setPx(parseFloat(slider.value));
    body.querySelector('#calibMinus').onclick = () => setPx(px - 0.02);
    body.querySelector('#calibPlus').onclick = () => setPx(px + 0.02);
    draw();
  }

  /* ---------- Session 1: Build Day guide ---------- */
  function buildGuide(g) {
    if (!g) return;
    const tabs = $('buildTabs'), body = $('buildBody');
    const KEY = 'mbot2-build-progress';
    let done = {};
    try { done = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { done = {}; }
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(done)); } catch (e) { /* ignore */ } };
    const buildPages = [{ key: 'parts', label: 'Parts list' }, { key: 'ruler', label: 'Screw ruler' }]
      .concat(g.steps.map((img, i) => ({ key: 'step' + (i + 1), label: 'Step ' + (i + 1), img })))
      .concat([{ key: 'done', label: 'mBot2 done', img: g.completed }])
      .concat((g.camera_steps || []).map((c, i) => ({ key: 'cam' + (i + 1), label: 'Camera ' + (i + 1), cam: c, n: i + 1 })));
    const macSteps = g.mac_install || [];
    const macPages = macSteps.map((m, i) => ({ key: 'mac' + (i + 1), label: `${i + 1}. ${m.tab}`, mac: m, n: i + 1 }));
    const nCam = (g.camera_steps || []).length;
    let sec = 'build', pages = buildPages, stepKeys = [];
    let cur = 0;

    function progress() {
      const n = stepKeys.filter((k) => done[k]).length;
      $('buildProgress').style.width = (n / stepKeys.length) * 100 + '%';
      $('buildCount').textContent = sec === 'mac'
        ? `${n} / ${stepKeys.length} steps done (Install mBlock for Mac)`
        : `${n} / ${stepKeys.length} steps done (mBot2 ${g.steps.length} + camera ${nCam})`;
      [...tabs.children].forEach((t, i) => t.classList.toggle('done', !!done[pages[i].key]));
    }

    function show(i) {
      cur = i;
      const pg = pages[i];
      [...tabs.children].forEach((t, j) => t.setAttribute('aria-selected', j === i));
      tabs.children[i].scrollIntoView({ block: 'nearest', inline: 'nearest' });
      if (pg.mac) {
        const m = pg.mac;
        body.innerHTML = `
          <div class="bg-step-head"><h3><span class="mac-tag">Mac</span> Step ${pg.n} of ${macSteps.length}: ${m.title}</h3>
            <label class="bg-check"><input type="checkbox" ${done[pg.key] ? 'checked' : ''}> I finished this step</label></div>
          <ol class="mac-text">${m.text.map((t) => `<li>${t}</li>`).join('')}</ol>
          ${m.note ? `<p class="cam-note">${m.note}</p>` : ''}
          <div class="mac-imgs">${m.imgs.map((im) => `<div class="bg-img"><img src="images/mac/${im}" alt="${m.title}"></div>`).join('')}</div>
          ${pg.n === macSteps.length ? '<p class="bg-lead"><b>mBlock is ready!</b> See you in Session 2.</p>' : ''}`;
        const cb = body.querySelector('input');
        cb.onchange = () => { done[pg.key] = cb.checked; save(); progress(); if (cb.checked && i < pages.length - 1) setTimeout(() => show(i + 1), 350); };
      } else if (pg.cam) {
        const c = pg.cam;
        body.innerHTML = `
          <div class="bg-step-head"><h3><span class="cam-tag">AI Camera 2.0</span> Step ${pg.n} of ${nCam}: ${c.title}</h3>
            <label class="bg-check"><input type="checkbox" ${done[pg.key] ? 'checked' : ''}> I finished this step</label></div>
          ${c.note ? `<p class="cam-note">${c.note}</p>` : ''}
          <div class="cam-imgs">${c.imgs.map((im) => `<div class="bg-img"><img src="${g.img_base}${im}" alt="${c.title}" referrerpolicy="no-referrer"
            onerror="this.outerHTML='<div class=&quot;bg-fallback&quot;><a href=&quot;${g.camera_guide}&quot; target=&quot;_blank&quot; rel=&quot;noopener&quot;>Open this step in the official camera guide</a></div>'"></div>`).join('')}</div>
          ${pg.n === nCam ? '<p class="bg-lead"><b>All done!</b> Your mBot2 can now see. You will use AI Camera 2.0 from Session 7.</p>' : ''}`;
        const cb = body.querySelector('input');
        cb.onchange = () => { done[pg.key] = cb.checked; save(); progress(); if (cb.checked && i < pages.length - 1) setTimeout(() => show(i + 1), 350); };
      } else if (pg.key === 'camera') {
        body.innerHTML = `<div class="bg-step-head"><h3>Add AI Camera 2.0</h3></div>
          <p class="bg-lead">Your mBot2 is built. Now give it eyes! AI Camera 2.0 is used from Session 7 to Session 11.</p>
          <ol class="cam-steps">
            <li>Attach the block adapter to the camera.</li>
            <li>Install the bracket on the front of mBot2.</li>
            <li>Mount AI Camera 2.0 on the bracket.</li>
            <li>Connect the mBuild cable. <b>Check the connector: front and back must match.</b></li>
          </ol>
          <p><a class="tbtn play" href="${g.camera_guide}" target="_blank" rel="noopener">Open the official camera guide with pictures ↗</a></p>`;
      } else if (pg.key === 'ruler') {
        renderRuler(body);
      } else if (pg.key === 'parts') {
        const found = g.parts.filter((p) => done['part:' + p[0]]).length;
        body.innerHTML = `<p class="bg-lead">Check that you have every part before you start. Tap a part when you find it. <b>${found} / ${g.parts.length}</b> found.</p>
          <div class="parts">${g.parts.map((p) => `
            <button class="part ${done['part:' + p[0]] ? 'found' : ''}" data-part="${p[0]}">
              <img src="${g.img_base}${p[1]}" alt="${p[0]}" loading="lazy" referrerpolicy="no-referrer">
              <span>${p[0]}</span></button>`).join('')}</div>`;
        body.querySelectorAll('.part').forEach((b) => {
          b.onclick = () => { done['part:' + b.dataset.part] = !done['part:' + b.dataset.part]; save(); show(0); };
        });
      } else {
        const isDone = pg.key === 'done';
        body.innerHTML = `
          <div class="bg-step-head"><h3>${isDone ? 'mBot2 completed!' : pg.label + ' of ' + g.steps.length}</h3>
            ${isDone ? '' : `<label class="bg-check"><input type="checkbox" ${done[pg.key] ? 'checked' : ''}> I finished this step</label>`}</div>
          <div class="bg-img"><img src="${g.img_base}${pg.img}" alt="${pg.label}" referrerpolicy="no-referrer"
            onerror="this.outerHTML='<div class=&quot;bg-fallback&quot;>Picture could not load here. <a href=&quot;${g.source}&quot; target=&quot;_blank&quot; rel=&quot;noopener&quot;>Open ${pg.label} in the official guide ↗</a></div>'"></div>
          ${isDone ? '<p class="bg-lead">Great job, your mBot2 is built! Next: give it eyes. Continue with <b>Camera 1</b>.</p>' : ''}`;
        const cb = body.querySelector('input');
        if (cb) cb.onchange = () => { done[pg.key] = cb.checked; save(); progress(); if (cb.checked && i < pages.length - 1) setTimeout(() => show(i + 1), 350); };
      }
      $('buildPrev').disabled = i === 0;
      $('buildNext').disabled = i === pages.length - 1;
      progress();
    }

    // two sections: 1. Build mBot2 (+ camera)  |  2. Install mBlock (Mac)
    function setSection(s) {
      sec = s === 'mac' && macPages.length ? 'mac' : 'build';
      pages = sec === 'mac' ? macPages : buildPages;
      stepKeys = pages.filter((p) => /^(step|cam|mac)\d+$/.test(p.key)).map((p) => p.key);
      document.querySelectorAll('.bsec').forEach((b) => b.setAttribute('aria-selected', b.dataset.sec === sec));
      tabs.innerHTML = '';
      pages.forEach((pg, i) => {
        const t = document.createElement('button');
        t.className = 'btab'; t.textContent = pg.label; t.setAttribute('role', 'tab');
        if (pg.cam) t.dataset.cam = '1';
        t.onclick = () => show(i);
        tabs.appendChild(t);
      });
      if (sec === 'mac') {
        $('buildSource').href = g.mac_source;
        $('buildSource').textContent = 'Download: mblock.cc/pages/downloads';
      } else {
        $('buildSource').href = g.source;
        $('buildSource').textContent = 'Pictures: Makeblock official guides (mBot2 and AI Camera 2.0)';
      }
      try { localStorage.setItem('mbot2-build-section', sec); } catch (e) { /* ignore */ }
      show(0);
    }
    document.querySelectorAll('.bsec').forEach((b) => { b.onclick = () => setSection(b.dataset.sec); });
    $('buildPrev').onclick = () => show(Math.max(0, cur - 1));
    $('buildNext').onclick = () => show(Math.min(pages.length - 1, cur + 1));
    setSection((() => { try { return localStorage.getItem('mbot2-build-section') || 'build'; } catch (e) { return 'build'; } })());
  }

  /* ---------- start ---------- */
  Promise.resolve(window.MBOT_DATA)
    .then((data) => {
      if (!data) throw new Error('data/demos.js is missing');
      demos = data.demos;
      course = data.course || course;
      $('courseTitle').textContent = course;
      document.title = course;
      // ----- session cards with dates (no-class weekends shown between them) -----
      const toDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
      const fmt = (iso, opts) => toDate(iso).toLocaleDateString('en-US', opts || { weekday: 'short', month: 'short', day: 'numeric' });
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const next = data.curriculum.find((c) => toDate(c.date) >= today);
      dateOf = (id) => data.curriculum.find((c) => c.demo === id);
      fmtDate = fmt;
      const items = data.curriculum.map((c) => ({ kind: 'sess', date: c.date, c }))
        .concat((data.no_class || []).map((h) => ({ kind: 'off', date: h.date, h })))
        .sort((a, b) => (a.date < b.date ? -1 : 1));
      items.forEach((it) => {
        const li = document.createElement('li');
        if (it.kind === 'off') {
          li.className = 'off';
          li.innerHTML = `<div class="nocls" title="No class: ${it.h.name} weekend (${fmt(it.date, { month: 'long', day: 'numeric' })})"><b>No<br>class</b><small>${fmt(it.date, { month: 'numeric', day: 'numeric' })}</small></div>`;
          els.rail.appendChild(li);
          return;
        }
        const c = it.c;
        const d = c.demo === 'build' ? BUILD_DEMO : c.demo === 'project' ? PROJECT_DEMO : c.demo === 'cards' ? CARDS_DEMO : demos.find((x) => x.id === c.demo);
        const b = document.createElement('button');
        b.className = 'sess' + (toDate(c.date) < today ? ' past' : '') + (c === next ? ' next' : '');
        b.title = `Session ${c.n}: ${c.title} — ${c.desc} — ${fmt(c.date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}`;
        const tag = c === next ? '<em class="nx">NEXT</em>' : toDate(c.date) < today ? '<em class="dn">✓</em>' : '';
        b.innerHTML = `<span class="t"><b>${c.n}</b> ${c.short || c.title}</span>` +
          `<span class="dt">${fmt(c.date)}${tag}</span>`;
        if (d) { b.dataset.id = d.id; b.onclick = () => selectDemo(d.id); }
        else b.disabled = true;
        li.appendChild(b);
        els.rail.appendChild(li);
      });
      const sel = $('railSel');
      data.curriculum.forEach((c) => {
        const o = document.createElement('option');
        o.value = c.demo || '';
        o.disabled = !c.demo;
        o.textContent = `${c.n}. ${c.title} — ${fmt(c.date, { month: 'short', day: 'numeric' })}${c.demo ? '' : ' (no demo)'}`;
        sel.appendChild(o);
      });
      sel.onchange = () => sel.value && selectDemo(sel.value);
      const stepSess = (d) => {
        const opts = [...sel.options];
        let i = sel.selectedIndex + d;
        while (opts[i] && opts[i].disabled) i += d;
        if (opts[i]) { sel.selectedIndex = i; selectDemo(opts[i].value); }
      };
      $('railPrev').onclick = () => stepSess(-1);
      $('railNext').onclick = () => stepSess(1);
      buildGuide(data.build);
      const [want, wantProg] = location.hash.slice(1).split('/');
      projectPage(data.skills, data.ideas);
      cardsPage(data.cards);
      selectDemo(['build', 'project', 'cards'].includes(want) || demos.some((d) => d.id === want) ? want : demos[0].id, wantProg);
      requestAnimationFrame(frame);
    })
    .catch((err) => {
      console.error(err);
      els.title.textContent = 'Could not load the demos';
      els.summary.textContent = 'Check that data/demos.js is next to index.html.';
    });
})();
