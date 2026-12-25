import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/**
 * Shared singleton offscreen WebGL snapshot renderer for multi-model 3D gallery cards.
 * Uses ONE WebGLRenderer sequentially + MeshoptDecoder so ALL 6+ GLB models (including
 * compressed raw v1 sculpts, textured ball, and full court) render crisply at 2x DPI.
 */

export interface GlbRenderResult {
  dataUrl: string;
  triangles: number;
  dimensionsLabel: string;
}

const cache = new Map<string, GlbRenderResult>();
const inflight = new Map<string, Promise<GlbRenderResult>>();
const pendingPaths = new Set<string>();
const listeners = new Set<() => void>();

let queueTail: Promise<void> = Promise.resolve();

interface OffscreenRig {
  renderer: THREE.WebGLRenderer;
  pmrem: THREE.PMREMGenerator;
  envMap: THREE.Texture;
  loader: GLTFLoader;
  shadowTexture: THREE.CanvasTexture;
}

let sharedRig: OffscreenRig | null = null;

function notify() {
  listeners.forEach((fn) => fn());
}

export function subscribeGlbQueue(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getPendingGlbCount(): number {
  return pendingPaths.size;
}

function createSoftShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 120);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.22)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.08)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function getRig(): OffscreenRig {
  if (sharedRig) return sharedRig;

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.setSize(768, 528, false);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  const envMap = pmrem.fromScene(envScene, 0.04).texture;
  envScene.dispose();
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const shadowTexture = createSoftShadowTexture();

  sharedRig = { renderer, pmrem, envMap, loader, shadowTexture };
  return sharedRig;
}

function countTriangles(root: THREE.Object3D): number {
  let tris = 0;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) {
      const geo = mesh.geometry;
      if (geo.index) {
        tris += geo.index.count / 3;
      } else if (geo.attributes.position) {
        tris += geo.attributes.position.count / 3;
      }
    }
  });
  return Math.round(tris);
}

function disposeObject(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry?.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((mat) => {
        if (!mat) return;
        const std = mat as THREE.MeshStandardMaterial;
        std.map?.dispose();
        std.normalMap?.dispose();
        std.roughnessMap?.dispose();
        std.metalnessMap?.dispose();
        std.emissiveMap?.dispose();
        mat.dispose();
      });
    }
  });
}

async function renderSingleGlb(glbPath: string): Promise<GlbRenderResult> {
  const rig = getRig();
  await MeshoptDecoder.ready;
  const gltf = await rig.loader.loadAsync(glbPath);
  const root = gltf.scene;

  const isRawSculpt = glbPath.includes('-raw.glb');
  const isDemoAsset = glbPath.startsWith('/assets/space-hoops/');
  const isBall = isDemoAsset && glbPath.endsWith('/ball.glb');
  const isCourt = isDemoAsset && glbPath.endsWith('/court.glb');

  if (isRawSculpt) {
    const clayMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.58,
      metalness: 0.14,
    });
    root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) {
        if (m.geometry) m.geometry.computeVertexNormals();
        m.material = clayMat;
      }
    });
  } else if (isBall) {
    try {
      const tex = await new THREE.TextureLoader().loadAsync('/assets/space-hoops/ballskin_c.webp');
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.flipY = false;
      const ballMat = new THREE.MeshStandardMaterial({
        map: tex,
        color: 0xffffff,
        roughness: 0.48,
        metalness: 0.08,
      });
      root.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.isMesh) m.material = ballMat;
      });
    } catch {
      const fallbackMat = new THREE.MeshStandardMaterial({
        color: 0xea580c,
        roughness: 0.48,
        metalness: 0.08,
      });
      root.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.isMesh) m.material = fallbackMat;
      });
    }
  } else if (isCourt) {
    const palette = [0x475569, 0x64748b, 0x334155, 0x94a3b8, 0xb45309];
    let idx = 0;
    root.updateMatrixWorld(true);
    root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      const b = new THREE.Box3().setFromObject(m);
      const c = new THREE.Vector3();
      const s = new THREE.Vector3();
      b.getCenter(c);
      b.getSize(s);
      const nm = (m.name || '').toLowerCase();
      // Hide distant exterior sky/asteroids AND outer ceiling/wall shell so the 3D court & hoop render as a crisp cutaway arena!
      if (
        c.length() > 24 ||
        Math.max(s.x, s.y, s.z) > 42 ||
        nm === 'ceiling' ||
        nm === 'wall' ||
        nm.startsWith('drift_') ||
        nm.startsWith('outside_')
      ) {
        m.visible = false;
        return;
      }
      const mat = m.material as THREE.MeshStandardMaterial | undefined;
      if (!mat || !mat.map) {
        const color =
          nm.includes('court') || nm.includes('slab')
            ? 0x334155
            : nm.includes('rim') || nm.includes('hoop') || nm.includes('hazard') || nm.includes('beacon')
            ? 0xea580c
            : nm.includes('board_face') || nm.includes('glass') || nm.includes('window')
            ? 0x93c5fd
            : nm.includes('container')
            ? 0x2563eb
            : palette[idx++ % palette.length];
        m.material = new THREE.MeshStandardMaterial({
          color,
          roughness: 0.54,
          metalness: 0.28,
        });
      }
    });
  }

  const scene = new THREE.Scene();
  scene.environment = rig.envMap;

  const hemi = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.05);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfffaf2, 2.15);
  keyLight.position.set(4.5, 6.5, 5.2);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xdbeafe, 1.2);
  rimLight.position.set(-4.5, 3.8, -4.0);
  scene.add(rimLight);

  const fillLight = new THREE.DirectionalLight(0xfef3c7, 0.55);
  fillLight.position.set(-3.0, 1.8, 3.5);
  scene.add(fillLight);

  root.updateMatrixWorld(true);
  const rawBox = new THREE.Box3();
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh && m.visible) rawBox.expandByObject(m);
  });
  if (rawBox.isEmpty()) rawBox.setFromObject(root);
  const rawSize = new THREE.Vector3();
  rawBox.getSize(rawSize);
  const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z, 0.001);

  const normScale = 2.0 / maxDim;
  const wrapper = new THREE.Group();
  wrapper.add(root);
  root.scale.multiplyScalar(normScale);
  wrapper.updateMatrixWorld(true);

  const box = new THREE.Box3();
  wrapper.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh && m.visible) box.expandByObject(m);
  });
  if (box.isEmpty()) box.setFromObject(wrapper);
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);

  root.position.x -= center.x;
  root.position.z -= center.z;
  root.position.y -= box.min.y;

  const isWideScene = isCourt || size.x > size.y * 1.45 || size.z > size.y * 1.45;
  wrapper.rotation.y =
    (isCourt ? Math.PI * 0.16 : isWideScene ? -Math.PI * 0.18 : Math.PI * 0.14) +
    (isRawSculpt ? -Math.PI / 2 : 0);
  wrapper.updateMatrixWorld(true);
  scene.add(wrapper);

  const shadowSize = Math.max(size.x, size.z) * 1.38;
  const shadowGeo = new THREE.PlaneGeometry(shadowSize, shadowSize);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: rig.shadowTexture,
    transparent: true,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = -0.005;
  scene.add(shadowMesh);

  const aspect = 768 / 528;
  const fov = 34;
  const camera = new THREE.PerspectiveCamera(fov, aspect, 0.05, 100);
  const finalBox = new THREE.Box3();
  wrapper.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh && m.visible) finalBox.expandByObject(m);
  });
  if (finalBox.isEmpty()) finalBox.setFromObject(wrapper);
  const sphere = new THREE.Sphere();
  finalBox.getBoundingSphere(sphere);

  const fovRad = THREE.MathUtils.degToRad(fov);
  const dist = (sphere.radius / Math.sin(fovRad / 2)) * (isCourt ? 0.78 : isBall ? 1.08 : isWideScene ? 0.96 : 1.02);

  const elev = isCourt ? 0.42 : isBall ? 0.18 : isWideScene ? 0.52 : 0.22;
  camera.position.set(
    sphere.center.x,
    sphere.center.y + dist * elev,
    sphere.center.z + dist * Math.cos(elev)
  );
  camera.lookAt(sphere.center.x, sphere.center.y - size.y * 0.02, sphere.center.z);

  rig.renderer.setClearColor(0x000000, 0);
  rig.renderer.clear();
  rig.renderer.render(scene, camera);

  const dataUrl = rig.renderer.domElement.toDataURL('image/png');
  const triangles = countTriangles(root);
  const dimensionsLabel = `${rawSize.y.toFixed(2)}m H`;

  shadowGeo.dispose();
  shadowMat.dispose();
  disposeObject(root);

  return { dataUrl, triangles, dimensionsLabel };
}

export function getCachedGlbSnapshot(glbPath: string, key = glbPath): GlbRenderResult | undefined {
  return cache.get(key);
}

export function getGlbSnapshot(glbPath: string, key = glbPath): Promise<GlbRenderResult> {
  const existing = cache.get(key);
  if (existing) return Promise.resolve(existing);

  const running = inflight.get(key);
  if (running) return running;

  pendingPaths.add(glbPath);
  notify();

  const task = new Promise<GlbRenderResult>((resolve, reject) => {
    queueTail = queueTail
      .then(async () => {
        try {
          const res = await renderSingleGlb(glbPath);
          if (cache.size >= 80) {
            const oldest = cache.keys().next().value;
            if (oldest) cache.delete(oldest);
          }
          cache.set(key, res);
          resolve(res);
        } catch (err) {
          reject(err);
        } finally {
          pendingPaths.delete(glbPath);
          inflight.delete(key);
          notify();
        }
      })
      .catch(() => {
        pendingPaths.delete(glbPath);
        inflight.delete(key);
        notify();
      });
  });

  inflight.set(key, task);
  return task;
}
