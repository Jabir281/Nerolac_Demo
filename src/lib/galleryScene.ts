import * as THREE from 'three';
import { exhibits } from '../data/exhibits';
import {
  EXHIBIT_HEIGHT, EXHIBIT_WIDTH, EXHIBIT_Y, GalleryMotion, INNER_RADIUS,
  OUTER_RADIUS, SMALL_GALLERY, WALL_HEIGHT, exhibitPositions, poseVectors,
  type ExhibitPosition,
} from './galleryMotion';

type Callbacks = {
  onEnter: () => void;
  onFocus: (index: number | null) => void;
  onError: (reason: string) => void;
};

function canvasTexture(width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('The browser could not create a 2D canvas for the gallery textures.');
  paint(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function fillGradient(
  ctx: CanvasRenderingContext2D,
  gradient: CanvasGradient,
  stops: [number, string][],
) {
  for (const [at, colour] of stops) gradient.addColorStop(at, colour);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
}

function wallTexture(stops: [number, string][]) {
  return canvasTexture(4, 256, ctx => {
    fillGradient(ctx, ctx.createLinearGradient(0, 0, 0, 256), stops);
  });
}

function spotTexture(stops: [number, string][]) {
  return canvasTexture(256, 256, ctx => {
    fillGradient(ctx, ctx.createRadialGradient(128, 128, 0, 128, 128, 128), stops);
  });
}

function exhibitLabel({ shade, companion }: (typeof exhibits)[number]) {
  return canvasTexture(640, 260, ctx => {
    ctx.fillStyle = '#30252d';
    ctx.font = '500 58px Georgia, serif';
    ctx.fillText(shade.name, 30, 82, 580);
    ctx.font = 'italic 52px Georgia, serif';
    ctx.fillText(`with ${companion.name}`, 30, 150, 580);
    ctx.globalAlpha = .7;
    ctx.font = '30px monospace';
    ctx.fillText(`${shade.officialCode} · NEROLAC`, 30, 215, 580);
  });
}

function createRenderer() {
  const canvas = document.createElement('canvas');
  let creationError = '';
  const onCreationError = (event: Event) => {
    creationError = (event as WebGLContextEvent).statusMessage;
  };
  canvas.addEventListener('webglcontextcreationerror', onCreationError);
  try {
    const options: WebGLContextAttributes = { alpha: false, antialias: true, powerPreference: 'low-power' };
    const webgl2 = canvas.getContext('webgl2', options) as WebGL2RenderingContext | null;
    const context = webgl2 ?? canvas.getContext('webgl', options) as WebGLRenderingContext | null;
    if (!context) throw new Error(creationError || 'The browser could not create a WebGL 2 or WebGL 1 context.');
    const renderer = new THREE.WebGLRenderer({ canvas, context, ...options });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    return renderer;
  } finally {
    canvas.removeEventListener('webglcontextcreationerror', onCreationError);
  }
}

const wallColour = '#FFF9EC';

export function createGallery(host: HTMLElement, callbacks: Callbacks) {
  const renderer = createRenderer();
  const canvas = renderer.domElement;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(wallColour);
  scene.fog = new THREE.Fog(wallColour, 10, 46);
  const camera = new THREE.PerspectiveCamera(56, 1, 0.05, 100);
  const small = matchMedia(SMALL_GALLERY);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const isPortraitSmall = () => small.matches && host.clientWidth < host.clientHeight;
  const motion = new GalleryMotion(isPortraitSmall(), reduced.matches);
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const lowPower = memory <= 4 || navigator.hardwareConcurrency <= 4;
  const maxPixels = lowPower ? 950_000 : 1_650_000;
  const geometries = new Set<THREE.BufferGeometry>();
  const textures = new Set<THREE.Texture>();
  const materials = new Set<THREE.Material>();
  const batches: THREE.InstancedMesh[] = [];
  const hits = new Map<THREE.Object3D, ExhibitPosition[]>();
  const group = new THREE.Object3D();
  const local = new THREE.Matrix4();
  const matrix = new THREE.Matrix4();
  const loader = new THREE.TextureLoader();
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let disposed = false;
  let entered = false;
  let raf = 0;
  let previous = 0;
  let entranceTimer = 0;
  let drag: { id: number; x: number; y: number; angle: number; moved: boolean } | null = null;

  function surface(geometry: THREE.BufferGeometry, options: THREE.MeshBasicMaterialParameters) {
    const material = new THREE.MeshBasicMaterial(options);
    geometries.add(geometry);
    materials.add(material);
    if (options.map) textures.add(options.map);
    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);
    return mesh;
  }

  const outside = surface(new THREE.CylinderGeometry(OUTER_RADIUS, OUTER_RADIUS, WALL_HEIGHT, 160, 1, true), {
    side: THREE.BackSide,
    map: wallTexture([[0, '#F5EBD8'], [.2, '#FBF3E3'], [.6, '#FBF3E3'], [.86, '#F8EDD9'], [1, '#EFDFC4']]),
  });
  const inside = surface(new THREE.CylinderGeometry(INNER_RADIUS, INNER_RADIUS, WALL_HEIGHT, 120, 1, true), {
    side: THREE.FrontSide,
    map: wallTexture([[0, '#F7EEDD'], [.3, '#FFFAF0'], [.8, '#FDF5E6'], [1, '#F1E1C6']]),
  });
  outside.position.y = inside.position.y = WALL_HEIGHT / 2;

  const circle = new THREE.CircleGeometry(OUTER_RADIUS, 160);
  const floor = surface(circle, {
    map: canvasTexture(1024, 1024, ctx => {
      const gradient = ctx.createRadialGradient(512, 512, 512 * INNER_RADIUS / OUTER_RADIUS, 512, 512, 512);
      fillGradient(ctx, gradient, [[0, '#EDD6B0'], [.55, '#F3E1C3'], [1, '#EFDAB8']]);
    }),
  });
  const ceiling = surface(circle, { color: '#FAF1E0', side: THREE.BackSide });
  floor.rotation.x = ceiling.rotation.x = -Math.PI / 2;
  ceiling.position.y = WALL_HEIGHT;

  function instances(
    positions: ExhibitPosition[],
    geometry: THREE.BufferGeometry,
    options: THREE.MeshBasicMaterialParameters,
    x: number, y: number, z: number,
  ) {
    const material = new THREE.MeshBasicMaterial(options);
    geometries.add(geometry);
    materials.add(material);
    if (options.map) textures.add(options.map);
    const mesh = new THREE.InstancedMesh(geometry, material, positions.length);
    local.makeTranslation(x, y, z);
    positions.forEach((exhibit, i) => {
      const radius = exhibit.outer ? OUTER_RADIUS - .02 : INNER_RADIUS + .02;
      const px = radius * Math.cos(exhibit.angle);
      const pz = radius * Math.sin(exhibit.angle);
      group.position.set(px, 0, pz);
      group.lookAt(exhibit.outer ? 0 : 2 * px, 0, exhibit.outer ? 0 : 2 * pz);
      group.updateMatrix();
      mesh.setMatrixAt(i, matrix.multiplyMatrices(group.matrix, local));
    });
    mesh.computeBoundingSphere();
    scene.add(mesh);
    batches.push(mesh);
    return mesh;
  }

  instances(exhibitPositions, new THREE.PlaneGeometry(2.1 * EXHIBIT_WIDTH, 1.75 * EXHIBIT_HEIGHT), {
    map: spotTexture([[0, 'rgba(255,255,255,.95)'], [.35, 'rgba(255,255,255,.95)'], [1, 'rgba(255,255,255,0)']]),
    transparent: true, depthWrite: false,
  }, 0, EXHIBIT_Y + .05, .005);
  instances(exhibitPositions, new THREE.PlaneGeometry(1.25 * EXHIBIT_WIDTH, 1.18 * EXHIBIT_HEIGHT), {
    map: spotTexture([[0, 'rgba(120,90,50,.28)'], [.25, 'rgba(120,90,50,.28)'], [1, 'rgba(120,90,50,0)']]),
    transparent: true, depthWrite: false,
  }, .05, EXHIBIT_Y - .06, .01);
  instances(exhibitPositions, new THREE.BoxGeometry(EXHIBIT_WIDTH + .07, EXHIBIT_HEIGHT + .07, .06), {
    color: '#D3AA72',
  }, 0, EXHIBIT_Y, .045);

  const art = new THREE.PlaneGeometry(EXHIBIT_WIDTH, EXHIBIT_HEIGHT);
  const label = new THREE.PlaneGeometry(.92, .92 * 260 / 640);
  const loading = exhibits.map((exhibit, index) => {
    const positions = exhibitPositions.filter(slot => slot.index === index);
    const photos = instances(positions, art, { color: exhibit.shade.hex }, 0, EXHIBIT_Y, .077);
    hits.set(photos, positions);
    instances(positions, label, {
      map: exhibitLabel(exhibit), transparent: true, depthWrite: false,
    }, -EXHIBIT_WIDTH / 2 + .46, EXHIBIT_Y - EXHIBIT_HEIGHT / 2 - .42, .02);
    return new Promise<void>(resolve => {
      const texture = loader.load(exhibit.image, (loaded: THREE.Texture) => {
        if (!disposed) {
          photos.material.map = loaded;
          photos.material.color.set('#fff');
          photos.material.needsUpdate = true;
          requestFrame();
        }
        resolve();
      }, undefined, () => resolve());
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      textures.add(texture);
    });
  });
  const pickable = [...hits.keys(), outside, inside];
  scene.updateMatrixWorld(true);

  function applyPose() {
    const { x, y, z, lookX, lookY, lookZ } = poseVectors(motion.pose);
    camera.position.set(x, y, z);
    camera.lookAt(lookX, lookY, lookZ);
    camera.updateMatrixWorld();
  }

  function render(now: number) {
    raf = 0;
    if (entered) motion.tick(previous ? (now - previous) / 1000 : 0);
    previous = now;
    applyPose();
    try {
      renderer.render(scene, camera);
    } catch (error) {
      callbacks.onError(error instanceof Error ? error.message : 'WebGL rendering failed.');
      return;
    }
    if (entered && motion.moving) requestFrame();
    else previous = 0;
  }

  function requestFrame() {
    if (!raf && !document.hidden && !disposed) raf = requestAnimationFrame(render);
  }

  function stopFrames() {
    cancelAnimationFrame(raf);
    raf = 0;
    previous = 0;
  }

  function enter() {
    if (disposed || entered) return;
    entered = true;
    window.clearTimeout(entranceTimer);
    motion.enter();
    callbacks.onEnter();
    requestFrame();
  }

  function resize() {
    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1 : 1.5, Math.sqrt(maxPixels / (width * height))));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = width >= height ? 56 : 70;
    camera.updateProjectionMatrix();
    motion.configure(isPortraitSmall(), reduced.matches);
    applyPose();
    requestFrame();
  }

  function pick(event: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    pointer.set(2 * (event.clientX - rect.left) / rect.width - 1, 1 - 2 * (event.clientY - rect.top) / rect.height);
    ray.setFromCamera(pointer, camera);
    const nearest = ray.intersectObjects(pickable, false)[0];
    return nearest?.instanceId === undefined ? null : hits.get(nearest.object)?.[nearest.instanceId] ?? null;
  }

  function focus(exhibit: ExhibitPosition) {
    motion.focus(exhibit);
    callbacks.onFocus(exhibit.index);
    requestFrame();
  }

  function stepBack() {
    if (!motion.focused) return;
    motion.stepBack();
    callbacks.onFocus(null);
    requestFrame();
  }

  function wheel(event: WheelEvent) {
    if (!entered || event.ctrlKey) return;
    event.preventDefault();
    stepBack();
    const delta = event.deltaY * (event.deltaMode === 1 ? 33 : 1);
    motion.walkTo(motion.walkTarget - delta * .0016);
    requestFrame();
  }

  function pointerDown(event: PointerEvent) {
    if (!entered || !event.isPrimary || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, angle: motion.walkTarget, moved: false };
    canvas.setPointerCapture(event.pointerId);
  }

  function pointerMove(event: PointerEvent) {
    if (!entered) return;
    if (!drag) {
      if (event.pointerType === 'mouse') canvas.style.cursor = pick(event) ? 'pointer' : 'grab';
      return;
    }
    if (event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < 6) return;
      if (motion.focused) {
        stepBack();
        drag.angle = motion.walkTarget;
      }
      drag.moved = true;
      canvas.style.cursor = 'grabbing';
    }
    const delta = Math.abs(dx) > Math.abs(dy) ? dx : dy;
    motion.walkTo(drag.angle + delta * (small.matches ? .0042 : .0022));
    requestFrame();
  }

  function pointerUp(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.id) return;
    if (!drag.moved) {
      const exhibit = pick(event);
      if (exhibit && exhibit !== motion.focused) focus(exhibit);
      if (!exhibit) stepBack();
    }
    resetPointer();
  }

  function resetPointer() {
    drag = null;
    canvas.style.cursor = 'grab';
  }

  function visibilityChanged() {
    if (document.hidden) stopFrames();
    else requestFrame();
  }

  function contextLost(event: Event) {
    stopFrames();
    callbacks.onError((event as WebGLContextEvent).statusMessage || 'The browser lost the WebGL rendering context.');
  }

  canvas.setAttribute('aria-hidden', 'true');
  host.replaceChildren(canvas);
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);
  resize();
  canvas.addEventListener('wheel', wheel, { passive: false });
  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointercancel', resetPointer);
  canvas.addEventListener('lostpointercapture', resetPointer);
  canvas.addEventListener('webglcontextlost', contextLost);
  small.addEventListener('change', resize);
  reduced.addEventListener('change', resize);
  document.addEventListener('visibilitychange', visibilityChanged);
  entranceTimer = window.setTimeout(enter, 4000);
  void Promise.all([...loading, document.fonts.ready]).then(enter);

  return {
    step(direction: 1 | -1) {
      if (!entered) return;
      if (motion.focused) stepBack();
      else {
        motion.step(direction);
        requestFrame();
      }
    },
    stepBack,
    dispose() {
      disposed = true;
      window.clearTimeout(entranceTimer);
      stopFrames();
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', visibilityChanged);
      small.removeEventListener('change', resize);
      reduced.removeEventListener('change', resize);
      canvas.removeEventListener('webglcontextlost', contextLost);
      for (const batch of batches) batch.dispose();
      for (const texture of textures) texture.dispose();
      for (const material of materials) material.dispose();
      for (const geometry of geometries) geometry.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
