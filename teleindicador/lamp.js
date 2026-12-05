/* Piloto de estado en 3D: una bola de cristal con luz dentro, reflejo y halo.
   Verde = tiempo real; rojo = sin conexión.
   Es decorativo: el estado se dice en el texto de al lado. */
import * as T from '../vendor/three-0.186.1-sb3.min.js?v=a46808d7af';

const COLORS = { live: new T.Color('#12e07a'), stale: new T.Color('#ff3b2f') };

function radial(size, stops) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([o, col]) => grd.addColorStop(o, col));
  g.fillStyle = grd; g.fillRect(0, 0, size, size);
  const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; return tex;
}

export function createLamp(host, { reducedMotion = false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'lamp3d'; canvas.setAttribute('aria-hidden', 'true');
  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' }); }
  catch (e) { return null; }
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 3));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  host.appendChild(canvas);

  const scene = new T.Scene();
  const pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new T.RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .9;

  const camera = new T.PerspectiveCamera(30, 1, .1, 50);
  camera.position.set(0, 0, 7.4); camera.lookAt(0, 0, 0);   // la bola ocupa ~la mitad del lienzo; el resto es halo

  // Núcleo de luz: brilla de dentro afuera (centro intenso, borde más suave)
  const core = new T.Sprite(new T.SpriteMaterial({ map: radial(128, [[0, 'rgba(255,255,255,1)'], [.45, 'rgba(255,255,255,.85)'], [.8, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,0)']]),
    transparent: true, depthWrite: false, toneMapped: false }));
  core.scale.setScalar(2.05); scene.add(core);

  // Bola de cristal: refleja el entorno y deja ver el núcleo
  const glassMat = new T.MeshPhysicalMaterial({ color: '#ffffff', metalness: 0, roughness: .04, clearcoat: 1, clearcoatRoughness: .03,
    transparent: true, opacity: .28, envMapIntensity: 1.8, emissive: '#000000' });
  scene.add(new T.Mesh(new T.SphereGeometry(1, 64, 48), glassMat));

  // Reflejo especular arriba a la izquierda
  const shine = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const grd = g.createRadialGradient(44, 38, 1, 44, 38, 30);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(.5, 'rgba(255,255,255,.45)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.beginPath(); g.ellipse(44, 38, 28, 17, -Math.PI / 4, 0, Math.PI * 2); g.fill();
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  })();
  const gloss = new T.Mesh(new T.PlaneGeometry(2, 2), new T.MeshBasicMaterial({ map: shine, transparent: true, opacity: .85, depthWrite: false, toneMapped: false }));
  gloss.position.z = 1.05; scene.add(gloss);

  // Halo exterior, aditivo y contenido
  const halo = new T.Sprite(new T.SpriteMaterial({ map: radial(128, [[0, 'rgba(255,255,255,.6)'], [.35, 'rgba(255,255,255,.18)'], [1, 'rgba(255,255,255,0)']]),
    blending: T.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
  halo.position.z = -.5; scene.add(halo);

  scene.add(new T.AmbientLight('#ffffff', .3));
  const key = new T.DirectionalLight('#ffffff', 1.4); key.position.set(-2, 3, 4); scene.add(key);

  const color = COLORS.live.clone(), target = COLORS.live.clone();
  function apply(k) {
    core.material.color.copy(color).multiplyScalar(.85 + .35 * k);
    glassMat.color.copy(color); glassMat.emissive.copy(color).multiplyScalar(.3 * k);
    halo.material.color.copy(color); halo.material.opacity = .45 + .4 * k;
    halo.scale.setScalar(3.2 + .5 * k);
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(() => { resize(); draw(performance.now()); }); ro.observe(canvas);

  let raf = 0, last = 0, visible = true;
  function draw(t) {
    color.lerp(target, .12);
    // Destello lento de faro: respiración de 2,6 s; con movimiento reducido, luz fija
    const k = reducedMotion ? 1 : .72 + .28 * (.5 + .5 * Math.sin(t / 2600 * Math.PI * 2)) ** 2;
    apply(k);
    renderer.render(scene, camera);
  }
  function frame(t) {
    raf = 0;
    if (!visible || document.hidden) return;
    if (t - last > 33) { last = t; draw(t); }   // 30 fps bastan para una luz que respira
    const settling = Math.abs(color.r - target.r) + Math.abs(color.g - target.g) + Math.abs(color.b - target.b) > .01;
    if (!reducedMotion || settling) raf = requestAnimationFrame(frame);
  }
  const loop = () => { if (!raf) raf = requestAnimationFrame(frame); };
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) loop(); });
  io.observe(canvas);
  const onVis = () => { if (!document.hidden) loop(); };
  document.addEventListener('visibilitychange', onVis);
  resize(); loop();

  return {
    setState(state) { target.copy(COLORS[state] || COLORS.live); loop(); },
    destroy() {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      renderer.dispose(); pmrem.dispose(); canvas.remove();
    }
  };
}
