// Giriş bölümündeki 3B voksel regresyon (three.js).
// WebGL yoksa veya kütüphane yüklenemezse sayfadaki 2B piksel grafik kalır.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const box = document.getElementById('c3d');
const svg = document.getElementById('chart');
const eq = document.getElementById('eq');
const hint = document.getElementById('c3dHint');
// ?intro ile açılış zorla oynatılıyorsa (demo) hareket azaltma tercihi yok sayılır
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
// açılış animasyonu oynarken sahnenin kurulma animasyonu da oynar; sürekli dönme ise tercihe uyar
const reduce = reduceMotion && !document.documentElement.classList.contains('intro-force');
const coarse = matchMedia('(pointer: coarse)').matches;
const intro = document.documentElement.classList.contains('intro');

const PX = 3;          // bir "piksel" kaç ekran pikseli
const MAXN = 64;       // en fazla nokta
const HALF = 4;        // zemin -4..4

function hasWebGL() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); }
  catch (e) { return false; }
}

if (box && svg && hasWebGL()) init();

function init() {
  /* --- Sahne --- */
  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true });
  renderer.setPixelRatio(1);
  box.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  cam.position.set(12, 12.5, 12);

  scene.add(new THREE.AmbientLight(0xffffff, 0.75));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(6, 12, 3);
  scene.add(sun);

  const controls = new OrbitControls(cam, renderer.domElement);
  controls.target.set(0, 1.5, 0);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.minPolarAngle = 0.55;
  controls.maxPolarAngle = 1.4;
  controls.autoRotate = !reduceMotion;
  controls.autoRotateSpeed = 0.9;
  if (coarse) {             // dokunmatikte sayfa kaydırmayı engellemesin
    controls.enableRotate = false;
    renderer.domElement.style.touchAction = 'pan-y';
    if (hint) hint.hidden = true;
  }
  controls.update();

  /* --- Malzemeler (renkler CSS değişkenlerinden) --- */
  const mInk = new THREE.MeshLambertMaterial();
  const mAcc = new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.72, depthWrite: false });
  const mAxis = new THREE.MeshLambertMaterial();
  const mGrid = new THREE.LineBasicMaterial();
  const mRes = new THREE.LineBasicMaterial();
  function applyColors() {
    const cs = getComputedStyle(document.documentElement);
    const v = n => cs.getPropertyValue(n).trim();
    mInk.color.set(v('--ink'));
    mAcc.color.set(v('--accent'));
    mAxis.color.set(v('--muted'));
    mGrid.color.set(v('--line'));
    mRes.color.set(v('--muted'));
  }
  applyColors();
  new MutationObserver(applyColors).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  /* --- Zemin ızgarası ve eksenler --- */
  const g = [];
  for (let i = -HALF; i <= HALF; i++) {
    g.push(i, 0, -HALF, i, 0, HALF, -HALF, 0, i, HALF, 0, i);
  }
  const gridGeo = new THREE.BufferGeometry();
  gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(g, 3));
  scene.add(new THREE.LineSegments(gridGeo, mGrid));
  const gridVerts = g.length / 3;

  // eksenler köşeden büyüyebilsin diye geometri başlangıç noktasına kaydırıldı
  const axes = [];
  const axis = (w, h, d, x, y, z, key) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    geo.translate(key === 'x' ? w / 2 : 0, key === 'y' ? h / 2 : 0, key === 'z' ? -d / 2 : 0);
    const m = new THREE.Mesh(geo, mAxis); m.position.set(x, y, z); m.userData.key = key;
    scene.add(m); axes.push(m);
  };
  const c0 = -HALF - .15, c1 = HALF + .15;                // ortak köşe
  axis(2 * HALF + .3, .15, .15, c0, 0, c1, 'x');          // x
  axis(.15, .15, 2 * HALF + .3, c0, 0, c1, 'z');          // y (sahnede z)
  axis(.15, 5.2, .15, c0, 0, c1, 'y');                    // z (yükseklik)

  /* --- Noktalar, düzlem karoları, artık çizgileri --- */
  const pts = new THREE.InstancedMesh(new THREE.BoxGeometry(.34, .34, .34), mInk, MAXN);
  scene.add(pts);

  const CELLS = 8;
  const tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(.84, .09, .84), mAcc, CELLS * CELLS);
  scene.add(tiles);

  const resGeo = new THREE.BufferGeometry();
  resGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(MAXN * 6), 3));
  const res = new THREE.LineSegments(resGeo, mRes);
  scene.add(res);

  /* --- Veri ve en küçük kareler --- */
  let data = [], coef = [2, 0, 0], from = [2, 0, 0], target = [2, 0, 0], t0 = 0, born = 0;
  let introStart = performance.now();
  if (document.documentElement.classList.contains('intro-skip')) introStart -= 1e5;   // kütüphane yüklenmeden atlandıysa
  const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

  function sample() {
    const a = (Math.random() * .25 + .25) * (Math.random() < .5 ? -1 : 1);
    const b = (Math.random() * .2 + .12) * (Math.random() < .5 ? -1 : 1);
    const c = 2.3 + Math.random() * .4;
    data = [];
    for (let i = 0; i < 36; i++) {
      const x = (Math.random() * 2 - 1) * (HALF - .4), y = (Math.random() * 2 - 1) * (HALF - .4);
      data.push([x, y, Math.min(4.8, Math.max(.2, c + a * x + b * y + gauss() * .3))]);
    }
  }

  // z = b0 + b1*x + b2*y (normal denklemler, 3x3 Gauss eleme)
  function ols() {
    const A = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
    for (const [x, y, z] of data) {
      const r = [1, x, y];
      for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) A[i][j] += r[i] * r[j]; A[i][3] += r[i] * z; }
    }
    for (let i = 0; i < 3; i++) {
      let p = i; for (let k = i + 1; k < 3; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k;
      [A[i], A[p]] = [A[p], A[i]];
      for (let k = 0; k < 3; k++) if (k !== i) { const f = A[k][i] / A[i][i]; for (let j = i; j < 4; j++) A[k][j] -= f * A[i][j]; }
    }
    return [A[0][3] / A[0][0], A[1][3] / A[1][1], A[2][3] / A[2][2]];
  }

  const plane = (c, x, y) => c[0] + c[1] * x + c[2] * y;
  const fmt = (v, s) => (v < 0 ? ' − ' : ' + ') + Math.abs(v).toFixed(2) + s;

  function caption(c) {
    const mean = data.reduce((s, d) => s + d[2], 0) / data.length;
    let ssr = 0, sst = 0;
    for (const [x, y, z] of data) { ssr += (z - plane(c, x, y)) ** 2; sst += (z - mean) ** 2; }
    eq.textContent = 'z = ' + c[0].toFixed(2) + fmt(c[1], 'x') + fmt(c[2], 'y') + ' · n = ' + data.length + ' · R² = ' + (1 - ssr / sst).toFixed(2);
  }

  // İlk çizimde düzlem verinin ortalamasında düz başlar ve "oturur".
  // Açılışta: ızgara (0,1-0,55 sn) → noktalar düşer (0,45 sn~) → düzlem uyar (~1,1 sn).
  function refit(first) {
    const now = performance.now();
    const mean = data.reduce((s, d) => s + d[2], 0) / data.length;
    from = first ? [mean, 0, 0] : coef.slice();
    target = ols();
    born = first && intro ? introStart + 450 : now;
    t0 = born + data.length * 10 + 250;
    if (reduce) coef = target.slice();
    caption(target);
  }

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3();
  const ease = t => 1 - Math.pow(1 - t, 3);

  const clamp = v => Math.min(1, Math.max(0, v));

  function update(now) {
    // açılış: ızgara çizgileri ve eksenler köşeden büyür
    const gp = reduce || !intro ? 1 : ease(clamp((now - introStart - 100) / 450));
    gridGeo.setDrawRange(0, 2 * Math.round(gridVerts / 2 * gp));
    axes.forEach(m => m.scale.set(1, 1, 1)[m.userData.key] = Math.max(gp, 1e-4));

    // katsayıları yumuşakça yeni değere taşı (düzlem noktalara oturur)
    const k = reduce ? 1 : clamp((now - t0) / 750);
    coef = from.map((v, i) => v + (target[i] - v) * ease(k));
    mAcc.opacity = reduce ? .72 : .72 * clamp((now - t0) / 300);
    tiles.visible = mAcc.opacity > 0;

    // noktalar sırayla yukarıdan düşer
    data.forEach(([x, y, z], i) => {
      const p = reduce ? 1 : clamp((now - born - i * 10) / 380);
      M.compose(P.set(x, z + (1 - ease(p)) * 5.5, y), Q, S.setScalar(p > 0 ? 1 : 1e-4));
      pts.setMatrixAt(i, M);
    });
    pts.count = data.length;
    pts.instanceMatrix.needsUpdate = true;

    // düzlem: merdiven basamaklı voksel karolar
    let n = 0;
    for (let i = 0; i < CELLS; i++) for (let j = 0; j < CELLS; j++) {
      const x = -HALF + .5 + i, y = -HALF + .5 + j;
      const z = Math.round(plane(coef, x, y) * 8) / 8;
      M.compose(P.set(x, z, y), Q, S.setScalar(1));
      tiles.setMatrixAt(n++, M);
    }
    tiles.instanceMatrix.needsUpdate = true;

    // artıklar: noktadan düzleme dikey çizgi
    const a = resGeo.attributes.position.array;
    data.forEach(([x, y, z], i) => { a.set([x, z, y, x, plane(coef, x, y), y], i * 6); });
    resGeo.setDrawRange(0, reduce || now >= t0 ? data.length * 2 : 0);
    resGeo.attributes.position.needsUpdate = true;
  }

  /* --- Boyut ve döngü --- */
  function resize() {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    renderer.setSize(Math.ceil(w / PX), Math.ceil(h / PX), false);
    const f = 4.6, asp = w / h;
    cam.left = -f * asp; cam.right = f * asp; cam.top = f; cam.bottom = -f;
    cam.updateProjectionMatrix();
  }

  let visible = true;
  function frame(now) {
    if (!visible || document.hidden) return;
    controls.update();
    update(now);
    renderer.render(scene, cam);
  }
  new IntersectionObserver(e => { visible = e[0].isIntersecting; }).observe(box);

  /* --- 2B grafiğin yerine geç --- */
  box.hidden = false;
  svg.style.display = 'none';
  const old = document.getElementById('reset');
  const btn = old.cloneNode(true);       // 2B grafiğin dinleyicilerini bırak
  btn.textContent = 'Yeni örneklem';
  old.replaceWith(btn);
  btn.addEventListener('click', () => { sample(); refit(); });

  // açılış atlanırsa her şeyi son hâline getir
  window.addEventListener('ocs:intro-skip', () => {
    const past = performance.now() - 1e5;
    introStart = past; born = past; t0 = past;
  });

  new ResizeObserver(resize).observe(box);
  resize();
  sample();
  refit(true);
  renderer.setAnimationLoop(frame);
}
