import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Box,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  Columns2,
  Compass,
  Crosshair,
  Download,
  Eraser,
  Eye,
  Film,
  Focus,
  FolderTree,
  Image as ImageIcon,
  Lamp,
  Layers,
  Loader2,
  MapPin,
  MessageSquarePlus,
  Mic,
  Moon,
  Move3D,
  Music,
  Pause,
  Pencil,
  Pin,
  Play,
  Plus,
  Redo2,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Spline,
  Square,
  Sun,
  Trash2,
  Undo2,
  Volume2,
  Wrench,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { InlineMediaPrompt } from '../components/InlineMediaPrompt';
import { ResizeHandle } from '../components/ResizeHandle';
import { ScrubNumberInput } from '../components/ScrubNumberInput';
import { pinFloatingReference } from '../components/FloatingRefPin';
import { downloadDataUrlPng } from '../utils/colorPalette';
import {
  StudioContextMenu,
  useContextMenu,
  type ContextMenuItem,
} from '../components/StudioContextMenu';
import {
  getCachedGlbSnapshot,
  getGlbSnapshot,
  type GlbRenderResult,
} from '../components/glbThumbnailEngine';
import { useGlobalPaste } from '../hooks/useGlobalPaste';
import { useReviewTriage } from '../hooks/useReviewTriage';
import { isEditableTarget, useStudioHistory } from '../hooks/useStudioHistory';
import type {
  GalleryAssetItem,
  InlinePromptSegment,
  ReviewQueueAction,
  SoundAssetItem,
  StudioSimulationDataset,
} from '../types/studio';

export interface Model3DInspectorTabProps {
  dataset: StudioSimulationDataset;
  asset: GalleryAssetItem;
  draftsByAssetId: Record<string, InlinePromptSegment[]>;
  onUpdateAssetDraft: (assetId: string, segments: InlinePromptSegment[]) => void;
  initialMarkupMode?: boolean;
  darkMode: boolean;
  onBackToGallery: () => void;
  onSelectAsset?: (assetId: string) => void;
  onTriggerUndoToast?: (message: string, undo: () => void) => void;
  onAddToReviewQueue: (item: {
    targetId: string;
    targetName: string;
    tab: 'gallery';
    note: string;
    attachments: { name: string; previewUrl?: string }[];
    action: ReviewQueueAction;
  }) => void;
}

type ToolMode = 'orbit' | 'select-part' | 'pin-3d' | 'pencil' | 'silhouette';
type MarkupShape = 'draw' | 'circle' | 'box' | 'arrow' | 'pin';
type RegionScale = 'tight' | 'medium' | 'wide';
type BgTonePreset = 'auto' | 'light' | 'mid-gray' | 'black' | 'sky';
type TurntableSpeed = 0.5 | 1 | 2;

interface World3DPin {
  id: string;
  number: number;
  point: [number, number, number];
  camera: CameraSnapshot;
  note: string;
}

interface Selectable3DPart {
  id: string;
  label: string;
  kind: 'mesh' | 'zone' | 'custom-point';
  meshName?: string;
  meshUuid?: string;
  box: THREE.Box3;
  triCount?: number;
}

function prettifyMeshName(raw: string, fallbackIdx: number): string {
  const cleaned = raw
    .replace(/^(mesh_|geo_|node_|object_|sm_|sk_)/i, '')
    .replace(/[_.-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim();
  if (!cleaned || /^mesh\s*\d*$/i.test(cleaned)) {
    return `Part ${fallbackIdx + 1}`;
  }
  return cleaned
    .split(/\s+/)
    .slice(0, 3)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function buildSelectable3DParts(
  root: THREE.Object3D,
  isCourt: boolean,
  isBall: boolean
): Selectable3DPart[] {
  root.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh && m.visible && m.geometry) {
      meshes.push(m);
    }
  });

  const meshParts: Selectable3DPart[] = [];
  if (meshes.length >= 2) {
    meshes.slice(0, 10).forEach((m, idx) => {
      const box = new THREE.Box3().setFromObject(m);
      if (box.isEmpty()) return;
      const posAttr = m.geometry.getAttribute('position');
      const triCount = m.geometry.index
        ? Math.round(m.geometry.index.count / 3)
        : posAttr
          ? Math.round(posAttr.count / 3)
          : undefined;
      meshParts.push({
        id: `mesh-${idx}-${m.uuid.slice(0, 6)}`,
        label: prettifyMeshName(m.name || `Part ${idx + 1}`, idx),
        kind: 'mesh',
        meshName: m.name || `Mesh_${idx + 1}`,
        meshUuid: m.uuid,
        box,
        triCount,
      });
    });
    if (meshParts.length >= 4) return meshParts;
  }

  // Derive real world-space anatomical/spatial zones from the full model Box3
  // (used alone on single-mesh GLBs, or paired alongside coarse 2-3 mesh GLBs like Armor + Body)
  const fullBox = new THREE.Box3().setFromObject(root);
  if (fullBox.isEmpty()) return meshParts;
  const min = fullBox.min;
  const max = fullBox.max;
  const sz = new THREE.Vector3();
  fullBox.getSize(sz);

  const makeZone = (
    id: string,
    label: string,
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number
  ): Selectable3DPart => ({
    id,
    label,
    kind: 'zone',
    meshName: meshes[0]?.name || 'UnifiedMesh',
    box: new THREE.Box3(
      new THREE.Vector3(min.x + sz.x * x0, min.y + sz.y * y0, min.z + sz.z * z0),
      new THREE.Vector3(min.x + sz.x * x1, min.y + sz.y * y1, min.z + sz.z * z1)
    ),
  });

  if (isCourt) {
    return [
      ...meshParts,
      makeZone('zone-hoop-rim', 'Hoop & Backboard', 0.25, 0.75, 0.45, 1.0, 0.0, 0.42),
      makeZone('zone-floor', 'Court Floor', 0.0, 1.0, 0.0, 0.22, 0.0, 1.0),
      makeZone('zone-left', 'Left Sideline', 0.0, 0.32, 0.0, 0.85, 0.1, 0.9),
      makeZone('zone-right', 'Right Sideline', 0.68, 1.0, 0.0, 0.85, 0.1, 0.9),
    ];
  }
  if (isBall) {
    return [
      ...meshParts,
      makeZone('zone-top-cap', 'Top Seam', 0.15, 0.85, 0.55, 1.0, 0.15, 0.85),
      makeZone('zone-front-panel', 'Front Panel', 0.15, 0.85, 0.15, 0.85, 0.48, 1.0),
      makeZone('zone-side-grip', 'Side Grip', 0.52, 1.0, 0.15, 0.85, 0.15, 0.85),
      makeZone('zone-base', 'Bottom Seam', 0.15, 0.85, 0.0, 0.45, 0.15, 0.85),
    ];
  }

  return [
    makeZone('zone-head', 'Head / Helmet', 0.2, 0.8, 0.64, 1.0, 0.14, 0.86),
    makeZone('zone-torso', 'Chest / Torso', 0.25, 0.75, 0.35, 0.66, 0.18, 0.82),
    makeZone('zone-arm-l', 'Left Arm', 0.0, 0.32, 0.34, 0.7, 0.15, 0.85),
    makeZone('zone-arm-r', 'Right Arm', 0.68, 1.0, 0.34, 0.7, 0.15, 0.85),
    makeZone('zone-legs', 'Legs / Boots', 0.16, 0.84, 0.0, 0.4, 0.12, 0.88),
    ...meshParts,
  ];
}

function getScaledPartBox(box: THREE.Box3, scaleMode: RegionScale): THREE.Box3 {
  const factor = scaleMode === 'tight' ? 0.86 : scaleMode === 'wide' ? 1.24 : 1.04;
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);
  size.multiplyScalar(factor);
  return new THREE.Box3().setFromCenterAndSize(center, size);
}

/**
 * Builds a seamless world-space silhouette outline BufferGeometry (inverted-hull extruded along
 * position-averaged smooth normals) + an exact surface overlay BufferGeometry for either a full
 * mesh or only the triangles inside a world-space clipBox (for anatomical zones on unified meshes).
 * Zero cubes or bounding boxes — hugs the actual 3D geometry contour like Blender's selection outline.
 */
function buildPartSilhouetteGeometries(
  mesh: THREE.Mesh,
  clipBox: THREE.Box3 | null,
  outlineOffset: number
): { outlineGeom: THREE.BufferGeometry; surfaceGeom: THREE.BufferGeometry } | null {
  const srcGeom = mesh.geometry;
  const posAttr = srcGeom.getAttribute('position');
  if (!posAttr || posAttr.count === 0) return null;

  mesh.updateMatrixWorld(true);
  const matWorld = mesh.matrixWorld;
  const indexAttr = srcGeom.getIndex();
  const triCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(posAttr.count / 3);
  if (triCount === 0) return null;

  const paddedClip = clipBox ? clipBox.clone().expandByScalar(0.012) : null;
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const centroid = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const faceNorm = new THREE.Vector3();

  const keptPositions: number[] = [];
  const smoothNormalMap = new Map<string, THREE.Vector3>();
  const vertKeys: string[] = [];

  const posKey = (v: THREE.Vector3) =>
    `${Math.round(v.x * 500)},${Math.round(v.y * 500)},${Math.round(v.z * 500)}`;

  for (let t = 0; t < triCount; t += 1) {
    const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
    const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;

    vA.fromBufferAttribute(posAttr, i0).applyMatrix4(matWorld);
    vB.fromBufferAttribute(posAttr, i1).applyMatrix4(matWorld);
    vC.fromBufferAttribute(posAttr, i2).applyMatrix4(matWorld);

    if (paddedClip) {
      centroid.copy(vA).add(vB).add(vC).multiplyScalar(1 / 3);
      if (!paddedClip.containsPoint(centroid)) continue;
    }

    e1.subVectors(vB, vA);
    e2.subVectors(vC, vA);
    faceNorm.crossVectors(e1, e2);
    if (faceNorm.lengthSq() < 1e-12) continue;

    keptPositions.push(vA.x, vA.y, vA.z, vB.x, vB.y, vB.z, vC.x, vC.y, vC.z);
    for (const v of [vA, vB, vC]) {
      const k = posKey(v);
      vertKeys.push(k);
      let acc = smoothNormalMap.get(k);
      if (!acc) {
        acc = new THREE.Vector3();
        smoothNormalMap.set(k, acc);
      }
      acc.add(faceNorm);
    }
  }

  if (keptPositions.length === 0) return null;

  smoothNormalMap.forEach((n) => {
    if (n.lengthSq() > 1e-12) n.normalize();
  });

  const inflatedPositions = new Float32Array(keptPositions.length);
  const surfacePositions = new Float32Array(keptPositions);
  const numVerts = keptPositions.length / 3;

  for (let i = 0; i < numVerts; i += 1) {
    const n = smoothNormalMap.get(vertKeys[i]);
    const nx = n ? n.x : 0;
    const ny = n ? n.y : 1;
    const nz = n ? n.z : 0;
    inflatedPositions[i * 3] = keptPositions[i * 3] + nx * outlineOffset;
    inflatedPositions[i * 3 + 1] = keptPositions[i * 3 + 1] + ny * outlineOffset;
    inflatedPositions[i * 3 + 2] = keptPositions[i * 3 + 2] + nz * outlineOffset;
  }

  const outlineGeom = new THREE.BufferGeometry();
  outlineGeom.setAttribute('position', new THREE.BufferAttribute(inflatedPositions, 3));

  const surfaceGeom = new THREE.BufferGeometry();
  surfaceGeom.setAttribute('position', new THREE.BufferAttribute(surfacePositions, 3));

  return { outlineGeom, surfaceGeom };
}
type ShadingMode = 'normal' | 'wireframe' | 'clay';
type SurfaceInspectMode =
  | 'lit'
  | 'base-color'
  | 'surface-detail'
  | 'shine'
  | 'metal'
  | 'uv-checker'
  | 'matcap'
  | 'wire-shaded';
type CameraPresetId = 'front' | 'back' | 'left' | 'right' | 'top' | 'hero';
type ModelVersion = 'v1' | 'v2';
type CompareLayout = 'side-by-side' | 'wipe' | 'ghost';
type LightingPreset = 'studio' | 'day' | 'night';
type DossierTab = 'model' | 'animations' | 'sounds' | 'scene';
type AnimRenderMode = 'textured' | 'clay';

interface CameraSnapshot {
  pos: [number, number, number];
  target: [number, number, number];
}

interface SavedMarkupView {
  id: string;
  chipName: string;
  label: string;
  kind: DrawStroke['kind'] | 'capture';
  pinNumber?: number;
  camera: CameraSnapshot;
  thumbnailUrl?: string;
}

type InspectorContextTarget =
  | { kind: 'part'; part: Selectable3DPart }
  | { kind: 'viewport' };

const CAMERA_PRESETS: {
  id: CameraPresetId;
  keyNum: string;
  label: string;
  shortLabel: string;
  az: number;
  el: number;
}[] = [
  { id: 'front', keyNum: '1', label: 'Front', shortLabel: 'Front', az: 0, el: 0.06 },
  { id: 'back', keyNum: '2', label: 'Back', shortLabel: 'Back', az: Math.PI, el: 0.06 },
  { id: 'left', keyNum: '3', label: 'Left', shortLabel: 'Left', az: -Math.PI / 2, el: 0.06 },
  { id: 'right', keyNum: '4', label: 'Right', shortLabel: 'Right', az: Math.PI / 2, el: 0.06 },
  { id: 'top', keyNum: '5', label: 'Top', shortLabel: 'Top', az: 0, el: Math.PI * 0.45 },
  { id: 'hero', keyNum: '6', label: '3/4 Hero', shortLabel: '3/4', az: Math.PI * 0.22, el: 0.18 },
];

const SURFACE_INSPECT_MODES: {
  id: SurfaceInspectMode;
  label: string;
  description: string;
}[] = [
  { id: 'lit', label: 'Lit (Default)', description: 'Full lighting, shadows, and finish' },
  { id: 'base-color', label: 'Base Color', description: 'Flat paint colors without lighting' },
  { id: 'surface-detail', label: 'Surface Detail', description: 'Bumps, bevels, and surface angles' },
  { id: 'shine', label: 'Shine', description: 'Bright = matte, dark = glossy' },
  { id: 'metal', label: 'Metal', description: 'Bright = metallic, dark = non-metal' },
  { id: 'uv-checker', label: 'UV Checker', description: 'Check texture stretching & seams' },
  { id: 'matcap', label: 'MatCap Clay', description: 'Sculpting gloss check for curvature' },
  { id: 'wire-shaded', label: 'Wire + Shaded', description: 'Shaded surface with clean wireframe edges' },
];

function buildUvCheckerTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cells = 8;
    const step = canvas.width / cells;
    const palette = ['#f8fafc', '#cbd5e1', '#fef08a', '#bae6fd'];
    for (let y = 0; y < cells; y += 1) {
      for (let x = 0; x < cells; x += 1) {
        const dark = (x + y) % 2 === 1;
        ctx.fillStyle = dark ? '#1e293b' : palette[(x + y * 2) % palette.length];
        ctx.fillRect(x * step, y * step, step, step);
        ctx.strokeStyle = 'rgba(239,68,68,0.45)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x * step + 0.5, y * step + 0.5, step - 1, step - 1);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildMatcapTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(92, 82, 8, 128, 128, 128);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.28, '#e2d4c8');
    grad.addColorStop(0.65, '#8c6b58');
    grad.addColorStop(0.92, '#3b2922');
    grad.addColorStop(1, '#1c1412');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSurfaceOverrideMaterial(
  origMat: THREE.Material,
  mode: SurfaceInspectMode,
  sharedTextures?: { uvTex?: THREE.CanvasTexture; matcapTex?: THREE.CanvasTexture }
): THREE.Material {
  if (mode === 'lit' || mode === 'wire-shaded') return origMat;
  const std = origMat as THREE.MeshStandardMaterial;

  if (mode === 'uv-checker') {
    return new THREE.MeshStandardMaterial({
      map: sharedTextures?.uvTex ?? null,
      roughness: 0.55,
      metalness: 0.05,
      side: origMat.side,
    });
  }

  if (mode === 'matcap') {
    return new THREE.MeshMatcapMaterial({
      matcap: sharedTextures?.matcapTex ?? null,
      side: origMat.side,
    });
  }

  if (mode === 'base-color') {
    return new THREE.MeshBasicMaterial({
      map: std.map ?? null,
      color: std.color ? std.color.clone() : new THREE.Color(0xd1d5db),
      side: origMat.side,
      transparent: origMat.transparent,
      opacity: origMat.opacity,
    });
  }

  if (mode === 'surface-detail') {
    return new THREE.MeshNormalMaterial({
      normalMap: std.normalMap ?? null,
      bumpMap: std.bumpMap ?? null,
      bumpScale: typeof std.bumpScale === 'number' ? std.bumpScale : 1,
      flatShading: false,
      side: origMat.side,
    });
  }

  if (mode === 'shine') {
    if (std.roughnessMap) {
      const rFactor = typeof std.roughness === 'number' ? THREE.MathUtils.clamp(std.roughness, 0.2, 1) : 1;
      return new THREE.MeshBasicMaterial({
        map: std.roughnessMap,
        color: new THREE.Color(rFactor, rFactor, rFactor),
        side: origMat.side,
      });
    }
    const rVal = typeof std.roughness === 'number' ? THREE.MathUtils.clamp(std.roughness, 0.08, 0.96) : 0.65;
    return new THREE.MeshBasicMaterial({
      color: new THREE.Color(rVal, rVal, rVal),
      side: origMat.side,
    });
  }

  // 'metal'
  if (std.metalnessMap) {
    const mFactor = typeof std.metalness === 'number' ? THREE.MathUtils.clamp(std.metalness, 0.25, 1) : 1;
    return new THREE.MeshBasicMaterial({
      map: std.metalnessMap,
      color: new THREE.Color(mFactor, mFactor, mFactor),
      side: origMat.side,
    });
  }
  const mVal = typeof std.metalness === 'number' ? THREE.MathUtils.clamp(std.metalness, 0.06, 0.96) : 0.08;
  return new THREE.MeshBasicMaterial({
    color: new THREE.Color(mVal, mVal, mVal),
    side: origMat.side,
  });
}
type EntityAnimPose =
  | 'dunk'
  | 'block'
  | 'idle'
  | 'dribble'
  | 'jumpshot'
  | 'walk'
  | 'lantern'
  | 'attack'
  | 'ambient'
  | 'impact';

interface EntityAnimationClip {
  id: string;
  label: string;
  cue: string;
  durationLabel: string;
  frames: number;
  pose: EntityAnimPose;
  spriteSheet?: string;
  noteTemplate: string;
}

interface EntityAudioClip {
  id: string;
  name: string;
  kind: 'SFX' | 'Voice' | 'Narration' | 'Music' | 'Ambience';
  purpose: string;
  audioPath?: string;
  scriptLine?: string;
  whereUsed: string;
  version: string;
  synthProfile:
    | 'slam'
    | 'swish'
    | 'buzzer'
    | 'hum'
    | 'cannon'
    | 'ice'
    | 'fire'
    | 'music'
    | 'voice'
    | 'steps';
  noteTemplate: string;
}

const DOSSIER_WAVE_BARS = [
  32, 58, 82, 46, 94, 68, 88, 52, 40, 76, 90, 62, 48, 84, 70, 42, 66, 80, 54, 38,
];

function getEntityAnimations(asset: GalleryAssetItem): EntityAnimationClip[] {
  if (asset.linkedAnimations && asset.linkedAnimations.length > 0) {
    return asset.linkedAnimations.map((clip) => {
      const lower = `${clip.label} ${clip.clipName ?? ''}`.toLowerCase();
      const pose: EntityAnimPose = lower.includes('dunk')
        ? 'dunk'
        : lower.includes('block') || lower.includes('jump')
          ? 'block'
          : lower.includes('dribble')
            ? 'dribble'
            : lower.includes('shot')
              ? 'jumpshot'
              : lower.includes('walk') || lower.includes('run')
                ? 'walk'
                : lower.includes('attack') || lower.includes('eat') || lower.includes('swing')
                  ? 'attack'
                  : lower.includes('impact') || lower.includes('hit')
                    ? 'impact'
                    : lower.includes('lantern') || lower.includes('glow')
                      ? 'lantern'
                      : 'idle';
      const frames = clip.frames ?? Math.max(12, Math.round((clip.durationSec ?? 1.0) * 30));
      const sec = clip.durationSec ?? Number((frames / 30).toFixed(1));
      return {
        id: clip.id,
        label: clip.label,
        cue:
          clip.cue ||
          (clip.clipName ? `Engine clip: ${clip.clipName}` : `Linked animation for ${asset.name}`),
        durationLabel: `${sec}s · ${frames}f`,
        frames,
        pose,
        noteTemplate: `Refine ${asset.name}'s "${clip.label}" animation timing, silhouette, and contact frames.`,
      };
    });
  }

  const key = `${asset.id} ${asset.name}`.toLowerCase();

  if (key.includes('mech')) {
    return [
      {
        id: `${asset.id}-anim-dunk`,
        label: 'Power Dunk',
        cue: 'Explosive two-hand rim slam with back thruster burst',
        durationLabel: '1.2s · 36f',
        frames: 36,
        pose: 'dunk',
        noteTemplate: `Tune ${asset.name}'s Power Dunk apex hang-time and rim impact follow-through.`,
      },
      {
        id: `${asset.id}-anim-block`,
        label: 'Block',
        cue: 'High-reach defensive jump swat protecting the cargo bay paint',
        durationLabel: '0.9s · 28f',
        frames: 28,
        pose: 'block',
        noteTemplate: `Make ${asset.name}'s Block swat read faster on the upward leap with crisp shoulder pose.`,
      },
      {
        id: `${asset.id}-anim-idle`,
        label: 'Idle Stance',
        cue: 'Heavy defensive crouch and subtle thruster vent breathing loop',
        durationLabel: '1.6s · 48f',
        frames: 48,
        pose: 'idle',
        noteTemplate: `Keep ${asset.name}'s Idle Stance grounded with slightly wider knee bend.`,
      },
    ];
  }

  if (key.includes('guard')) {
    return [
      {
        id: `${asset.id}-anim-dribble`,
        label: 'Crossover Dribble',
        cue: 'Snappy left-to-right hand switch (Z/C) with locked foot plant',
        durationLabel: '1.0s · 32f',
        frames: 32,
        pose: 'dribble',
        noteTemplate: `Tighten ${asset.name}'s Crossover Dribble torso lean and keep both sneakers planted.`,
      },
      {
        id: `${asset.id}-anim-jumpshot`,
        label: 'Jump Shot',
        cue: 'Smooth vertical lift into green-release wrist flick',
        durationLabel: '1.1s · 34f',
        frames: 34,
        pose: 'jumpshot',
        noteTemplate: `Hold ${asset.name}'s Jump Shot wrist follow-through 3 frames longer at the top.`,
      },
      {
        id: `${asset.id}-anim-idle`,
        label: 'Idle Stance',
        cue: 'Loose streetball bounce waiting at the 3-point arc',
        durationLabel: '1.5s · 44f',
        frames: 44,
        pose: 'idle',
        noteTemplate: `Give ${asset.name}'s Idle Stance a looser shoulder sway between dribbles.`,
      },
    ];
  }

  if (key.includes('strawjack')) {
    return [
      {
        id: `${asset.id}-anim-walk`,
        label: 'Walk Cycle',
        cue: '8-frame floppy scarecrow shamble with trailing straw wisps',
        durationLabel: '0.8s · 24f',
        frames: 24,
        pose: 'walk',
        spriteSheet: '/assets/last-lantern/walk-cycle.webp',
        noteTemplate: `Speed up ${asset.name}'s Walk Cycle cadence by 15% and add trailing straw wisps.`,
      },
      {
        id: `${asset.id}-anim-lantern`,
        label: 'Lantern Raise',
        cue: 'Startled shield-eyes recoil when stepping into warm tower firelight',
        durationLabel: '1.0s · 30f',
        frames: 30,
        pose: 'lantern',
        noteTemplate: `Exaggerate ${asset.name}'s recoil silhouette when hit by warm lantern light.`,
      },
      {
        id: `${asset.id}-anim-attack`,
        label: 'Attack',
        cue: 'Overhead harvest rake chop against road-blocking Wickguards',
        durationLabel: '0.9s · 26f',
        frames: 26,
        pose: 'attack',
        noteTemplate: `Add a crisp 2-frame anticipation wind-up before ${asset.name}'s rake Attack lands.`,
      },
    ];
  }

  if (key.includes('lamplighter') || key.includes('cast')) {
    return [
      {
        id: `${asset.id}-anim-walk`,
        label: 'Walk Cycle',
        cue: 'Steady cloak-swaying patrol stride along Emberfall cobbles',
        durationLabel: '1.1s · 32f',
        frames: 32,
        pose: 'walk',
        noteTemplate: `Keep ${asset.name}'s Walk Cycle cloak motion crisp and readable at game zoom.`,
      },
      {
        id: `${asset.id}-anim-lantern`,
        label: 'Lantern Raise',
        cue: 'Lifts the great brass lantern high to push back Snuffer shadows',
        durationLabel: '1.2s · 36f',
        frames: 36,
        pose: 'lantern',
        noteTemplate: `Boost warm amber flare at the peak of ${asset.name}'s Lantern Raise.`,
      },
      {
        id: `${asset.id}-anim-attack`,
        label: 'Attack',
        cue: 'Sweeping ember burst arcing across approaching shadow swarms',
        durationLabel: '0.9s · 28f',
        frames: 28,
        pose: 'attack',
        noteTemplate: `Sharpen the spark trail on ${asset.name}'s Attack swing for clear combat readability.`,
      },
    ];
  }

  if (asset.category === 'towers') {
    return [
      {
        id: `${asset.id}-anim-ambient`,
        label: 'Idle Ambient',
        cue: 'Warm flickering brazier flame and lookout sway on the stone deck',
        durationLabel: '1.6s · 48f',
        frames: 48,
        pose: 'ambient',
        noteTemplate: `Keep ${asset.name}'s Idle Ambient brazier flicker cozy without distracting from enemies.`,
      },
      {
        id: `${asset.id}-anim-impact`,
        label: 'Volley / Impact',
        cue: 'Crisp firing recoil, ember sparks, and impact hit-stop',
        durationLabel: '0.8s · 24f',
        frames: 24,
        pose: 'impact',
        noteTemplate: `Give ${asset.name}'s Volley / Impact a punchier firing recoil and spark burst.`,
      },
    ];
  }

  return [
    {
      id: `${asset.id}-anim-ambient`,
      label: 'Idle Ambient',
      cue:
        asset.gameId === 'space-hoops'
          ? 'Subtle orbital light shimmer and zero-G seam pulse'
          : 'Moonlit atmosphere drift and warm firelight breathing',
      durationLabel: '1.6s · 48f',
      frames: 48,
      pose: 'ambient',
      noteTemplate: `Refine ${asset.name}'s Idle Ambient motion so the scene feels alive without visual clutter.`,
    },
    {
      id: `${asset.id}-anim-impact`,
      label: 'Impact',
      cue:
        asset.gameId === 'space-hoops'
          ? 'Rim bounce shockwave and green-release plasma flare'
          : 'Combat shockwave, lantern surge, and subtle camera punch',
      durationLabel: '0.8s · 24f',
      frames: 24,
      pose: 'impact',
      noteTemplate: `Add punchier visual feedback to ${asset.name}'s Impact state.`,
    },
  ];
}

function getEntitySoundsAndVoice(
  asset: GalleryAssetItem,
  datasetSounds: SoundAssetItem[]
): EntityAudioClip[] {
  if (asset.linkedSounds && asset.linkedSounds.length > 0) {
    return asset.linkedSounds.map((s) => {
      const kindMap: Record<NonNullable<GalleryAssetItem['linkedSounds']>[number]['kind'], EntityAudioClip['kind']> = {
        sfx: 'SFX',
        voice: 'Voice',
        narration: 'Narration',
        music: 'Music',
        ambience: 'Ambience',
      };
      const synthProfile: EntityAudioClip['synthProfile'] =
        s.kind === 'voice' || s.kind === 'narration'
          ? 'voice'
          : s.kind === 'music'
            ? 'music'
            : s.kind === 'ambience'
              ? 'hum'
              : 'slam';
      return {
        id: s.id,
        name: s.label,
        kind: kindMap[s.kind] ?? 'SFX',
        purpose: s.purpose || `${kindMap[s.kind] ?? 'SFX'} linked to ${asset.name}`,
        audioPath: s.audioPath,
        scriptLine: s.scriptLine,
        whereUsed: s.whereUsed || 'Linked scene',
        version: s.version || asset.version,
        synthProfile,
        noteTemplate: `Tune ${asset.name}'s "${s.label}" (${kindMap[s.kind] ?? 'SFX'}) loudness, timing, and feel.`,
      };
    });
  }

  const key = `${asset.id} ${asset.name}`.toLowerCase();
  const gameSounds = datasetSounds.filter((s) => s.gameId === asset.gameId);

  const mapDatasetSound = (s: SoundAssetItem): EntityAudioClip => {
    const lower = `${s.name} ${s.purpose} ${s.category}`.toLowerCase();
    const synthProfile: EntityAudioClip['synthProfile'] = lower.includes('cannon')
      ? 'cannon'
      : lower.includes('ice')
        ? 'ice'
        : lower.includes('fire') || lower.includes('lantern')
          ? 'fire'
          : lower.includes('buzzer') || lower.includes('horn')
            ? 'buzzer'
            : lower.includes('swish') || lower.includes('net')
              ? 'swish'
              : s.category === 'Music'
                ? 'music'
                : s.category === 'Ambience'
                  ? 'hum'
                  : 'slam';

    return {
      id: `${asset.id}-ds-${s.id}`,
      name: s.name,
      kind:
        s.category === 'Music'
          ? 'Music'
          : s.category === 'Ambience'
            ? 'Ambience'
            : s.category === 'Voice Cast'
              ? 'Voice'
              : 'SFX',
      purpose: s.purpose,
      audioPath: s.audioPath || undefined,
      whereUsed: s.whereUsed,
      version: s.version,
      synthProfile,
      noteTemplate: `Adjust "${s.name}" for ${asset.name}: tighten mix balance and punch.`,
    };
  };

  const customCues: EntityAudioClip[] = [];

  if (key.includes('mech')) {
    customCues.push(
      {
        id: `${asset.id}-sfx-slam`,
        name: 'Servo Stomp & Rim Slam',
        kind: 'SFX',
        purpose: 'Heavy hydraulic step + steel rim shudder when Rook contests a dunk',
        whereUsed: 'Mech #21 · Power Dunk & Block',
        version: 'v2',
        synthProfile: 'slam',
        noteTemplate: `Make ${asset.name}'s Servo Stomp & Rim Slam hit slightly heavier in the sub-bass.`,
      },
      {
        id: `${asset.id}-vo-taunt`,
        name: 'Rook Voice · Block Callout',
        kind: 'Voice',
        purpose: 'Deep vocoded rival callout triggered on clean paint blocks',
        scriptLine: '"Paint is closed, rookie — try the perimeter."',
        whereUsed: 'Mech #21 · Block Trigger',
        version: 'v1',
        synthProfile: 'voice',
        noteTemplate: `Keep Rook's Block Callout crisp and dry so it cuts over the synth beat.`,
      },
      {
        id: `${asset.id}-vo-intro`,
        name: 'Rook Voice · Match Intro',
        kind: 'Narration',
        purpose: 'Short rival banter line as Rook steps onto Cargo Bay Court',
        scriptLine: '"Unit 21 online. First to eleven."',
        whereUsed: 'Mech #21 · Tip-Off Intro',
        version: 'v1',
        synthProfile: 'voice',
        noteTemplate: `Trim 0.3s of silence before Rook's Match Intro voice line.`,
      }
    );
  } else if (key.includes('guard')) {
    customCues.push(
      {
        id: `${asset.id}-sfx-steps`,
        name: 'Sneaker Squeak & Crossover Snap',
        kind: 'SFX',
        purpose: 'Sharp deck grip squeak + leather ball slap on Z/C crossover',
        whereUsed: 'Guard #7 · Crossover Dribble',
        version: 'v2',
        synthProfile: 'steps',
        noteTemplate: `Keep ${asset.name}'s Sneaker Squeak snappy without sounding harsh on headphones.`,
      },
      {
        id: `${asset.id}-vo-splash`,
        name: 'Guard #7 Voice · Green Release',
        kind: 'Voice',
        purpose: 'Hype streetball callout when nailing a green-bar jump shot',
        scriptLine: '"Green light — pure splash!"',
        whereUsed: 'Guard #7 · Perfect Release',
        version: 'v1',
        synthProfile: 'voice',
        noteTemplate: `Layer ${asset.name}'s Green Release callout right after the net swish transient.`,
      }
    );
  } else if (key.includes('strawjack')) {
    customCues.push(
      {
        id: `${asset.id}-sfx-rustle`,
        name: 'Dry Straw Shamble & Rake Scrape',
        kind: 'SFX',
        purpose: 'Rustling burlap footsteps and iron rake drag along harvest cobbles',
        whereUsed: 'Strawjack · Walk Cycle',
        version: 'v2',
        synthProfile: 'steps',
        noteTemplate: `Make ${asset.name}'s straw footsteps slightly softer so waves never sound noisy.`,
      },
      {
        id: `${asset.id}-vo-cackle`,
        name: 'Strawjack Voice · Scarecrow Cackle',
        kind: 'Voice',
        purpose: 'Goofy raspy 90s-cartoon cackle when spawning from Marigold gate',
        scriptLine: '"Hee-hee… harvest road is ours!"',
        whereUsed: 'Strawjack · Wave Spawn & Attack',
        version: 'v1',
        synthProfile: 'voice',
        noteTemplate: `Give ${asset.name}'s Scarecrow Cackle a touch more playful bassoon echo.`,
      }
    );
  } else if (key.includes('lamplighter') || key.includes('cast')) {
    customCues.push(
      {
        id: `${asset.id}-sfx-lantern`,
        name: 'Brass Lantern Swing & Ember Whoosh',
        kind: 'SFX',
        purpose: 'Warm brass chain clink + bright flame surge on Lantern Raise',
        whereUsed: 'Lamplighter · Lantern Raise',
        version: 'v2',
        synthProfile: 'fire',
        noteTemplate: `Brighten the brass chain clink on ${asset.name}'s Lantern Raise.`,
      },
      {
        id: `${asset.id}-vo-hero`,
        name: 'Lamplighter Voice · Rally Call',
        kind: 'Voice',
        purpose: 'Heroic defender cue when lighting a fresh stone tower pad',
        scriptLine: '"Hold the bridge — keep the great lantern burning!"',
        whereUsed: 'Lamplighter · Wave Rally',
        version: 'v1',
        synthProfile: 'voice',
        noteTemplate: `Warm up the reverb tail on ${asset.name}'s Rally Call so it fits Emberfall night.`,
      }
    );
  } else if (asset.category === 'towers') {
    customCues.push(
      {
        id: `${asset.id}-sfx-volley`,
        name: `${asset.name} · Fire & Reload`,
        kind: 'SFX',
        purpose: 'Crisp bowstring / bronze mechanism release with subtle ember crackle',
        whereUsed: `${asset.name} · Combat Volley`,
        version: 'v2',
        synthProfile: 'cannon',
        noteTemplate: `Give ${asset.name}'s Fire & Reload a cleaner high-end transient.`,
      },
      {
        id: `${asset.id}-vo-crew`,
        name: 'Tower Crew Voice · Ready Cue',
        kind: 'Voice',
        purpose: 'Short defender bark when upgrading to Tier III',
        scriptLine: '"Brazier lit — target locked on the road!"',
        whereUsed: `${asset.name} · Tier Upgrade`,
        version: 'v1',
        synthProfile: 'voice',
        noteTemplate: `Keep the Tower Crew Ready Cue punchy and under 1.5 seconds.`,
      }
    );
  } else {
    customCues.push({
      id: `${asset.id}-vo-narrator`,
      name:
        asset.gameId === 'space-hoops'
          ? 'Arena PA Announcer · Scene Cue'
          : 'Storybook Narrator · Scene Cue',
      kind: 'Narration',
      purpose:
        asset.gameId === 'space-hoops'
          ? 'Crisp orbital loudspeaker sting introducing the half-court matchup'
          : 'Warm 90s fantasy narration sting opening this scene',
      scriptLine:
        asset.gameId === 'space-hoops'
          ? '"Cargo Bay Four live — check ball at the arc!"'
          : '"When moonlight cools the cobbles, only the brass lantern holds the pass."',
      whereUsed: `${asset.name} · Scene Entry`,
      version: 'v1',
      synthProfile: 'voice',
      noteTemplate: `Balance the ${asset.name} narration cue cleanly over the background music bed.`,
    });
  }

  // Pick the 2-3 most relevant dataset.sounds for this entity (strictly same gameId)
  const prioritizedDataset = [...gameSounds].sort((a, b) => {
    const score = (snd: SoundAssetItem) => {
      const text = `${snd.name} ${snd.purpose} ${snd.whereUsed}`.toLowerCase();
      let s = 0;
      if (key.includes('mech') && (text.includes('horn') || text.includes('beat'))) s += 3;
      if (key.includes('guard') && (text.includes('swish') || text.includes('beat'))) s += 3;
      if (key.includes('ball') && text.includes('swish')) s += 4;
      if (key.includes('court') && (text.includes('dome') || text.includes('beat'))) s += 4;
      if (asset.category === 'towers' && (text.includes('cannon') || text.includes('fire'))) s += 4;
      if (asset.category === 'worlds' && (text.includes('theme') || text.includes('fire'))) s += 4;
      if (asset.category === 'characters' && (text.includes('ice') || text.includes('fire'))) s += 2;
      return s;
    };
    return score(b) - score(a);
  });

  return [...customCues, ...prioritizedDataset.slice(0, 3).map(mapDatasetSound)];
}

function synthesizeEntityClip(
  ctx: AudioContext,
  clip: EntityAudioClip
): { durationMs: number; stop: () => void } {
  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.28, now);
  master.connect(ctx.destination);

  const stopFns: (() => void)[] = [];
  let durationMs = 1150;

  const scheduleTone = (
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    startOffset: number,
    dur: number,
    peakGain: number
  ) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now + startOffset);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), now + startOffset + dur);
    g.gain.setValueAtTime(0.001, now + startOffset);
    g.gain.linearRampToValueAtTime(peakGain, now + startOffset + Math.min(0.03, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.001, now + startOffset + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(now + startOffset);
    osc.stop(now + startOffset + dur + 0.02);
    stopFns.push(() => {
      try {
        osc.stop();
      } catch {
        // already stopped
      }
    });
  };

  if (clip.synthProfile === 'slam' || clip.synthProfile === 'cannon') {
    scheduleTone('triangle', 155, 42, 0, 0.42, 0.9);
    scheduleTone('sawtooth', 95, 36, 0.02, 0.35, 0.4);
    durationMs = 850;
  } else if (clip.synthProfile === 'swish' || clip.synthProfile === 'ice') {
    scheduleTone('sine', 740, 1180, 0, 0.18, 0.45);
    scheduleTone('triangle', 1120, 1560, 0.12, 0.24, 0.35);
    durationMs = 820;
  } else if (clip.synthProfile === 'buzzer') {
    scheduleTone('sawtooth', 185, 178, 0, 0.65, 0.45);
    scheduleTone('square', 277, 272, 0, 0.65, 0.25);
    durationMs = 950;
  } else if (clip.synthProfile === 'voice') {
    // Expressive short 3-syllable vocal cadence preview
    scheduleTone('triangle', 220, 265, 0, 0.18, 0.45);
    scheduleTone('triangle', 280, 245, 0.22, 0.22, 0.48);
    scheduleTone('sine', 250, 310, 0.48, 0.28, 0.42);
    durationMs = 1050;
  } else if (clip.synthProfile === 'steps') {
    scheduleTone('triangle', 340, 160, 0, 0.09, 0.45);
    scheduleTone('triangle', 390, 180, 0.24, 0.09, 0.45);
    scheduleTone('triangle', 320, 150, 0.48, 0.1, 0.45);
    durationMs = 900;
  } else if (clip.synthProfile === 'music') {
    [261.6, 329.6, 392.0, 523.2].forEach((freq, i) => {
      scheduleTone('triangle', freq, freq, i * 0.22, 0.3, 0.32);
    });
    durationMs = 1350;
  } else {
    // fire / hum ambient swell
    scheduleTone('sine', 130, 146, 0, 1.0, 0.32);
    scheduleTone('triangle', 260, 248, 0.1, 0.85, 0.18);
    durationMs = 1250;
  }

  return {
    durationMs,
    stop: () => {
      stopFns.forEach((fn) => fn());
      try {
        master.disconnect();
      } catch {
        // ignore
      }
    },
  };
}

const SiblingCardThumb: React.FC<{
  sibling: GalleryAssetItem;
  darkMode: boolean;
}> = ({ sibling, darkMode }) => {
  const [glbSnap, setGlbSnap] = useState<GlbRenderResult | undefined>(() =>
    sibling.glbPath && !sibling.image ? getCachedGlbSnapshot(sibling.glbPath) : undefined
  );

  useEffect(() => {
    if (!sibling.glbPath || sibling.image) return;
    let alive = true;
    const cached = getCachedGlbSnapshot(sibling.glbPath);
    if (cached) {
      setGlbSnap(cached);
      return;
    }
    getGlbSnapshot(sibling.glbPath)
      .then((res) => {
        if (alive) setGlbSnap(res);
      })
      .catch(() => {
        // keep clean fallback
      });
    return () => {
      alive = false;
    };
  }, [sibling.glbPath, sibling.image]);

  const imgSrc = sibling.image || glbSnap?.dataUrl;

  if (imgSrc) {
    return (
      <img
        src={imgSrc}
        alt={sibling.name}
        className={`w-full h-full ${
          sibling.glbPath && !sibling.image ? 'object-contain p-1.5' : 'object-cover'
        }`}
      />
    );
  }

  return (
    <div
      className={`w-full h-full flex items-center justify-center text-[11px] ${
        darkMode ? 'text-slate-400' : 'text-[#6b7280]'
      }`}
    >
      <Box className="w-4 h-4 opacity-70" />
    </div>
  );
};

interface NormPoint {
  x: number;
  y: number;
}

interface DrawStroke {
  id: string;
  kind: 'freehand' | 'preset_callout' | 'circle' | 'arrow' | 'box' | 'pin';
  mode: 'pencil' | 'silhouette';
  points: NormPoint[];
  pinNumber?: number;
  cameraSnapshot?: CameraSnapshot;
  callout?: {
    cx: number;
    cy: number;
    rx: number;
    ry: number;
    label: string;
  };
}

function buildHumanScaleSilhouette(): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.88,
    metalness: 0.05,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 16), mat);
  head.position.set(0, 1.585, 0);
  group.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.055, 0.08, 12), mat);
  neck.position.set(0, 1.44, 0);
  group.add(neck);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.165, 0.38, 8, 16), mat);
  torso.scale.set(1.18, 1, 0.68);
  torso.position.set(0, 1.13, 0);
  group.add(torso);

  const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.5, 6, 12), mat);
  leftArm.position.set(-0.245, 1.07, 0);
  leftArm.rotation.z = 0.07;
  group.add(leftArm);

  const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.5, 6, 12), mat);
  rightArm.position.set(0.245, 1.07, 0);
  rightArm.rotation.z = -0.07;
  group.add(rightArm);

  const leftLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.68, 8, 12), mat);
  leftLeg.position.set(-0.105, 0.41, 0);
  group.add(leftLeg);

  const rightLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.68, 8, 12), mat);
  rightLeg.position.set(0.105, 0.41, 0);
  group.add(rightLeg);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.24, 0.265, 36),
    new THREE.MeshBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.002;
  group.add(ring);

  return group;
}

function createFloorShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 122);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.22)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.08)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function renderStrokesToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  strokes: DrawStroke[],
  darkMode: boolean
) {
  ctx.clearRect(0, 0, width, height);

  for (const stroke of strokes) {
    if (stroke.kind === 'preset_callout' && stroke.callout) {
      const { cx, cy, rx, ry, label } = stroke.callout;
      const px = cx * width;
      const py = cy * height;
      const prx = Math.max(38, rx * width);
      const pry = Math.max(34, ry * height);

      ctx.save();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = 'rgba(220, 38, 38, 0.18)';
      ctx.shadowBlur = 4;

      const steps = 44;
      const pts: { x: number; y: number }[] = [];
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * Math.PI * 2.08 - 0.35;
        const wobbleX = Math.sin(t * 3.1 + 0.5) * 0.045 + Math.cos(t * 2.0) * 0.03;
        const wobbleY = Math.cos(t * 2.7 - 0.3) * 0.05;
        pts.push({
          x: px + Math.cos(t) * prx * (1 + wobbleX),
          y: py + Math.sin(t) * pry * (1 + wobbleY),
        });
      }

      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (pts[i].x + pts[i + 1].x) / 2;
        const my = (pts[i].y + pts[i + 1].y) / 2;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
      }
      ctx.stroke();

      const arrowEndX = px + prx * 0.88;
      const arrowEndY = py - pry * 0.52;
      const arrowStartX = Math.min(width - 154, arrowEndX + Math.max(58, width * 0.075));
      const arrowStartY = Math.max(70, arrowEndY - Math.max(32, height * 0.055));
      const ctrlX = (arrowStartX + arrowEndX) * 0.52;
      const ctrlY = arrowStartY - 10;

      ctx.beginPath();
      ctx.moveTo(arrowStartX, arrowStartY);
      ctx.quadraticCurveTo(ctrlX, ctrlY, arrowEndX, arrowEndY);
      ctx.stroke();

      const angle = Math.atan2(arrowEndY - ctrlY, arrowEndX - ctrlX);
      const headLen = 11;
      ctx.beginPath();
      ctx.moveTo(
        arrowEndX - headLen * Math.cos(angle - 0.45),
        arrowEndY - headLen * Math.sin(angle - 0.45)
      );
      ctx.lineTo(arrowEndX, arrowEndY);
      ctx.lineTo(
        arrowEndX - headLen * Math.cos(angle + 0.45),
        arrowEndY - headLen * Math.sin(angle + 0.45)
      );
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.font = '500 12px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      const textMetrics = ctx.measureText(label);
      const padX = 10;
      const boxH = 26;
      const boxW = Math.ceil(textMetrics.width) + padX * 2;
      const boxX = Math.min(width - boxW - 14, arrowStartX + 6);
      const boxY = Math.max(58, arrowStartY - boxH / 2);

      drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, 7);
      ctx.fillStyle = darkMode ? 'rgba(17, 24, 39, 0.94)' : 'rgba(255, 255, 255, 0.96)';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = darkMode ? 'rgba(248, 113, 113, 0.55)' : 'rgba(220, 38, 38, 0.35)';
      ctx.stroke();

      ctx.fillStyle = darkMode ? '#fca5a5' : '#b91c1c';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, boxX + padX, boxY + boxH / 2 + 0.5);
      ctx.restore();
      continue;
    }

    if (stroke.kind === 'pin' && stroke.points.length >= 1) {
      const p = stroke.points[0];
      const px = p.x * width;
      const py = p.y * height;
      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, 12, 0, Math.PI * 2);
      ctx.fillStyle = '#dc2626';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 11px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(stroke.pinNumber ?? 1), px, py + 0.5);
      ctx.restore();
      continue;
    }

    if (stroke.points.length < 2) continue;

    if (stroke.kind === 'arrow') {
      const start = stroke.points[0];
      const end = stroke.points[stroke.points.length - 1];
      const sx = start.x * width;
      const sy = start.y * height;
      const ex = end.x * width;
      const ey = end.y * height;
      const angle = Math.atan2(ey - sy, ex - sx);
      const headLen = 13;

      ctx.save();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(ex - headLen * Math.cos(angle - 0.45), ey - headLen * Math.sin(angle - 0.45));
      ctx.lineTo(ex, ey);
      ctx.lineTo(ex - headLen * Math.cos(angle + 0.45), ey - headLen * Math.sin(angle + 0.45));
      ctx.stroke();
      ctx.restore();
      continue;
    }

    if (stroke.kind === 'circle') {
      const start = stroke.points[0];
      const end = stroke.points[stroke.points.length - 1];
      const cx = ((start.x + end.x) / 2) * width;
      const cy = ((start.y + end.y) / 2) * height;
      const rx = (Math.abs(end.x - start.x) / 2) * width;
      const ry = (Math.abs(end.y - start.y) / 2) * height;
      if (rx < 3 || ry < 3) continue;

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(220, 38, 38, 0.08)';
      ctx.fill();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 2.75;
      ctx.stroke();
      ctx.restore();
      continue;
    }

    if (stroke.kind === 'box') {
      const start = stroke.points[0];
      const end = stroke.points[stroke.points.length - 1];
      const x = Math.min(start.x, end.x) * width;
      const y = Math.min(start.y, end.y) * height;
      const w = Math.abs(end.x - start.x) * width;
      const h = Math.abs(end.y - start.y) * height;
      if (w < 4 || h < 4) continue;

      ctx.save();
      drawRoundedRectPath(ctx, x, y, w, h, 8);
      ctx.fillStyle = 'rgba(220, 38, 38, 0.08)';
      ctx.fill();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
      continue;
    }

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (stroke.mode === 'silhouette') {
      ctx.strokeStyle = '#2563eb';
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 5]);
    } else {
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 3;
    }

    ctx.beginPath();
    ctx.moveTo(stroke.points[0].x * width, stroke.points[0].y * height);
    for (let i = 1; i < stroke.points.length - 1; i++) {
      const xc = ((stroke.points[i].x + stroke.points[i + 1].x) / 2) * width;
      const yc = ((stroke.points[i].y + stroke.points[i + 1].y) / 2) * height;
      ctx.quadraticCurveTo(stroke.points[i].x * width, stroke.points[i].y * height, xc, yc);
    }
    const last = stroke.points[stroke.points.length - 1];
    ctx.lineTo(last.x * width, last.y * height);
    ctx.stroke();
    ctx.restore();
  }
}

function isMarkupChipName(name?: string): boolean {
  return Boolean(name && /(-mark|-markup|-angle)(-\d+)?\.(png|jpe?g)$/i.test(name));
}

function getNextMarkupChipName(
  segments: InlinePromptSegment[],
  slug: string,
  kind: 'markup' | 'angle'
): string {
  const existingNames = new Set(
    segments
      .filter((s) => s.type === 'media' && s.mediaName)
      .map((s) => s.mediaName as string)
  );
  const base = kind === 'markup' ? `${slug}-markup.jpg` : `${slug}-angle-1.jpg`;
  if (!existingNames.has(base)) return base;
  let n = 2;
  while (existingNames.has(`${slug}-${kind}-${n}.jpg`)) {
    n += 1;
  }
  return `${slug}-${kind}-${n}.jpg`;
}

function appendMarkupChipToDraft(
  prev: InlinePromptSegment[],
  chipName: string,
  sizeLabel: string,
  dataUrl: string
): InlinePromptSegment[] {
  const chip: InlinePromptSegment = {
    type: 'media',
    mediaName: chipName,
    mediaSize: sizeLabel,
    mediaUrl: dataUrl,
  };
  if (prev.length === 0) {
    return [
      { type: 'text', text: 'Marked on 3D view ' },
      chip,
      { type: 'text', text: ' ' },
    ];
  }
  const next = prev.map((seg) => ({ ...seg }));
  const last = next[next.length - 1];
  if (last.type === 'text') {
    const txt = last.text ?? '';
    if (txt.length > 0 && !/\s$/.test(txt)) {
      last.text = `${txt} `;
    }
  } else {
    next.push({ type: 'text', text: ' ' });
  }
  next.push(chip, { type: 'text', text: ' ' });
  return next;
}

function getInitialSegments(
  dataset: StudioSimulationDataset,
  asset: GalleryAssetItem
): InlinePromptSegment[] {
  const preset = dataset.inlinePromptExamples?.['3d-inspect'];
  if (preset && preset.length > 0 && asset.id === 'sh-mech-v2') {
    return preset.map((seg) => ({ ...seg }));
  }
  const slug = asset.id.replace(/^sh-/, '');
  return [
    { type: 'text', text: 'In the area I marked in red on ' },
    {
      type: 'media',
      mediaName: `${slug}-mark.png`,
      mediaSize: '114 KB',
      mediaUrl: asset.image || '/assets/space-hoops/mech-views.webp',
    },
    {
      type: 'text',
      text: `, refine the surface finish and proportions on ${asset.name} while preserving the silhouette.`,
    },
  ];
}

function getLightingTheme(preset: LightingPreset, darkMode: boolean) {
  if (preset === 'night') {
    return {
      bgHex: 0x0f172a,
      bgCss: '#0f172a',
      hemiSky: 0x93c5fd,
      hemiGround: 0x1e293b,
      hemiInt: 0.72,
      keyColor: 0xe0f2fe,
      keyInt: 1.85,
      rimColor: 0xf59e0b,
      rimInt: 1.55,
      fillColor: 0x60a5fa,
      fillInt: 0.45,
      exposure: 1.05,
    };
  }
  if (preset === 'day') {
    return {
      bgHex: darkMode ? 0x1e293b : 0xf4f7fb,
      bgCss: darkMode ? '#1e293b' : '#f4f7fb',
      hemiSky: 0xffffff,
      hemiGround: 0xdbeafe,
      hemiInt: 1.25,
      keyColor: 0xfff7ed,
      keyInt: 2.35,
      rimColor: 0xbae6fd,
      rimInt: 1.05,
      fillColor: 0xfef3c7,
      fillInt: 0.65,
      exposure: 1.22,
    };
  }
  return {
    bgHex: darkMode ? 0x111827 : 0xf2f4f7,
    bgCss: darkMode ? '#111827' : '#f2f4f7',
    hemiSky: 0xffffff,
    hemiGround: 0xcbd5e1,
    hemiInt: 1.05,
    keyColor: 0xfffaf2,
    keyInt: 2.05,
    rimColor: 0xdbeafe,
    rimInt: 1.2,
    fillColor: 0xf8fafc,
    fillInt: 0.55,
    exposure: 1.15,
  };
}

export const Model3DInspectorTab: React.FC<Model3DInspectorTabProps> = ({
  dataset,
  asset: propAsset,
  draftsByAssetId,
  onUpdateAssetDraft,
  initialMarkupMode = true,
  darkMode,
  onBackToGallery,
  onSelectAsset,
  onTriggerUndoToast,
  onAddToReviewQueue,
}) => {
  const [activeAsset, setActiveAsset] = useState<GalleryAssetItem>(propAsset);
  const [dossierTab, setDossierTab] = useState<DossierTab>('model');
  const [directionWidth, setDirectionWidth] = useState<number>(400);

  useEffect(() => {
    setActiveAsset(propAsset);
    setDossierTab('model');
  }, [propAsset]);

  const asset = activeAsset;

  const viewportHostRef = useRef<HTMLDivElement | null>(null);
  const webglMountRef = useRef<HTMLDivElement | null>(null);
  const image2DRef = useRef<HTMLImageElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const promptContainerRef = useRef<HTMLDivElement | null>(null);
  const surfaceMenuRef = useRef<HTMLDivElement | null>(null);

  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const v2RootRef = useRef<THREE.Object3D | null>(null);
  const v1RootRef = useRef<THREE.Object3D | null>(null);
  const v2BaseTransformRef = useRef<{ y: number; z: number; rotY: number }>({
    y: 0,
    z: 0,
    rotY: 0,
  });
  const animPhaseRef = useRef<number>(0);
  const humanRefObj = useRef<THREE.Group | null>(null);
  const targetBoxGroupRef = useRef<THREE.Group | null>(null);
  const partPickPointerRef = useRef<{ x: number; y: number; down: boolean }>({
    x: 0,
    y: 0,
    down: false,
  });
  const rightClickStartRef = useRef<{ x: number; y: number } | null>(null);
  const shadowLeftRef = useRef<THREE.Mesh | null>(null);
  const shadowRightRef = useRef<THREE.Mesh | null>(null);
  const lightsRef = useRef<{
    hemi: THREE.HemisphereLight;
    key: THREE.DirectionalLight;
    rim: THREE.DirectionalLight;
    fill: THREE.DirectionalLight;
  } | null>(null);

  const v2OrigMatsRef = useRef<Map<THREE.Mesh, THREE.Material | THREE.Material[]>>(new Map());
  const v1OrigMatsRef = useRef<Map<THREE.Mesh, THREE.Material | THREE.Material[]>>(new Map());
  const v2OrigVisRef = useRef<Map<THREE.Mesh, boolean>>(new Map());
  const surfaceOverrideMatsRef = useRef<THREE.Material[]>([]);
  const clayMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const ghostMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const defaultFramingRef = useRef<{
    pos: THREE.Vector3;
    target: THREE.Vector3;
    center: THREE.Vector3;
    dist: number;
  } | null>(null);
  const cameraAnimRef = useRef<{
    active: boolean;
    startTime: number;
    durationMs: number;
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
  } | null>(null);
  const captureCompositeSnapshotRef = useRef<
    (mode: 'init' | 'stroke' | 'capture' | 'update') => string | null
  >(() => null);
  const baseOffsetsRef = useRef<{
    v2CenterX: number;
    v1CenterX: number;
    singleOffsetX: number;
    compareSpreadX: number;
  }>({
    v2CenterX: 0,
    v1CenterX: 0,
    singleOffsetX: 0,
    compareSpreadX: 0.85,
  });

  const is3DAsset = Boolean(asset.glbPath);
  const glbUrl = asset.glbPath ?? '';
  const rawGlbUrl = asset.rawGlbPath;
  const isMech = is3DAsset && (asset.id === 'sh-mech-v2' || glbUrl.endsWith('/mech.glb'));
  const isCourt = is3DAsset && glbUrl.endsWith('/court.glb');
  const isBall = is3DAsset && glbUrl.endsWith('/ball.glb');
  const isRawSculpt = is3DAsset && glbUrl.includes('-raw.glb');

  // Entity Dossier derived data: Animations, Sounds & Voice, and Same Scene siblings
  const entityAnimations = useMemo(() => getEntityAnimations(asset), [asset]);
  const [selectedAnimId, setSelectedAnimId] = useState<string>(() => entityAnimations[0]?.id ?? '');
  const [animPlaying, setAnimPlaying] = useState<boolean>(true);
  const [animRenderMode, setAnimRenderMode] = useState<AnimRenderMode>('textured');
  const [animProgress, setAnimProgress] = useState<number>(0);
  const [queuedAnimId, setQueuedAnimId] = useState<string | null>(null);

  const selectedAnim = useMemo(
    () => entityAnimations.find((c) => c.id === selectedAnimId) ?? entityAnimations[0],
    [entityAnimations, selectedAnimId]
  );

  const entitySounds = useMemo(
    () => getEntitySoundsAndVoice(asset, dataset.sounds ?? []),
    [asset, dataset.sounds]
  );
  const [playingSoundId, setPlayingSoundId] = useState<string | null>(null);
  const [queuedSoundId, setQueuedSoundId] = useState<string | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const activeHtmlAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeSynthStopRef = useRef<(() => void) | null>(null);
  const audioEndTimerRef = useRef<number | null>(null);

  const entityZoneLabels = useMemo(() => {
    const zones = (dataset.gameZones ?? []).filter((z) => z.gameId === asset.gameId);
    const matched = zones.filter((z) => asset.zoneIds?.includes(z.id));
    return matched.length > 0 ? matched.map((z) => z.label) : ['Current Scene'];
  }, [dataset.gameZones, asset.gameId, asset.zoneIds]);

  const sameSceneSiblings = useMemo(() => {
    const sameGame = dataset.galleryAssets.filter(
      (a) => a.gameId === asset.gameId && a.id !== asset.id
    );
    const assetZones = asset.zoneIds ?? [];
    const direct =
      assetZones.length > 0
        ? sameGame.filter((a) => (a.zoneIds ?? []).some((z) => assetZones.includes(z)))
        : sameGame;
    const directIds = new Set(direct.map((a) => a.id));
    const others = sameGame.filter((a) => !directIds.has(a.id));
    return { direct, others, total: sameGame.length };
  }, [dataset.galleryAssets, asset.gameId, asset.id, asset.zoneIds]);

  const stopDossierAudio = useCallback(() => {
    if (audioEndTimerRef.current !== null) {
      window.clearTimeout(audioEndTimerRef.current);
      audioEndTimerRef.current = null;
    }
    if (activeHtmlAudioRef.current) {
      activeHtmlAudioRef.current.pause();
      activeHtmlAudioRef.current.currentTime = 0;
      activeHtmlAudioRef.current = null;
    }
    if (activeSynthStopRef.current) {
      activeSynthStopRef.current();
      activeSynthStopRef.current = null;
    }
    setPlayingSoundId(null);
  }, []);

  useEffect(() => {
    return () => {
      stopDossierAudio();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [stopDossierAudio]);

  useEffect(() => {
    setSelectedAnimId(entityAnimations[0]?.id ?? '');
    setAnimPlaying(true);
    setAnimRenderMode('textured');
    setAnimProgress(0);
    setQueuedAnimId(null);
    setQueuedSoundId(null);
    stopDossierAudio();
  }, [asset.id, entityAnimations, stopDossierAudio]);

  useEffect(() => {
    if (dossierTab !== 'sounds') {
      stopDossierAudio();
    }
  }, [dossierTab, stopDossierAudio]);

  useEffect(() => {
    if (dossierTab !== 'animations' || !animPlaying) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      setAnimProgress((prev) => (prev + dt * 75) % 100);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [dossierTab, animPlaying, selectedAnim?.id]);

  const handleTogglePlaySound = useCallback(
    (clip: EntityAudioClip) => {
      if (playingSoundId === clip.id) {
        stopDossierAudio();
        return;
      }
      stopDossierAudio();
      setPlayingSoundId(clip.id);

      const playSynthFallback = () => {
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (!AudioCtx) {
            audioEndTimerRef.current = window.setTimeout(() => setPlayingSoundId(null), 900);
            return;
          }
          if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
            audioCtxRef.current = new AudioCtx();
          }
          const ctx = audioCtxRef.current;
          if (ctx.state === 'suspended') {
            ctx.resume().catch(() => {});
          }
          const handle = synthesizeEntityClip(ctx, clip);
          activeSynthStopRef.current = handle.stop;
          audioEndTimerRef.current = window.setTimeout(() => {
            activeSynthStopRef.current = null;
            setPlayingSoundId(null);
          }, handle.durationMs);
        } catch {
          audioEndTimerRef.current = window.setTimeout(() => setPlayingSoundId(null), 900);
        }
      };

      if (clip.audioPath) {
        try {
          const el = new Audio(clip.audioPath);
          el.volume = 0.72;
          activeHtmlAudioRef.current = el;
          el.onended = () => {
            activeHtmlAudioRef.current = null;
            setPlayingSoundId(null);
          };
          el.onerror = () => {
            activeHtmlAudioRef.current = null;
            playSynthFallback();
          };
          const p = el.play();
          if (p) {
            p.catch(() => {
              activeHtmlAudioRef.current = null;
              playSynthFallback();
            });
          }
          return;
        } catch {
          // fallback to Web Audio synth
        }
      }
      playSynthFallback();
    },
    [playingSoundId, stopDossierAudio]
  );

  const handleQueueAnimationNote = (clip: EntityAnimationClip) => {
    const modeNote =
      animRenderMode === 'clay' ? ' (reviewed in Flat Clay untextured view)' : ' (reviewed in Textured view)';
    onAddToReviewQueue({
      targetId: asset.id,
      targetName: `${asset.name} · ${clip.label}`,
      tab: 'gallery',
      note: `${clip.noteTemplate}${modeNote}`,
      attachments: [
        {
          name: `${asset.id}-${clip.pose}.png`,
          previewUrl: clip.spriteSheet || capturedSnapshotUrl,
        },
      ],
      action: 'note',
    });
    setQueuedAnimId(clip.id);
    window.setTimeout(() => setQueuedAnimId((cur) => (cur === clip.id ? null : cur)), 2000);
  };

  const handleQueueAudioNote = (clip: EntityAudioClip) => {
    onAddToReviewQueue({
      targetId: asset.id,
      targetName: `${asset.name} · ${clip.name}`,
      tab: 'gallery',
      note: clip.noteTemplate,
      attachments: [],
      action: 'note',
    });
    setQueuedSoundId(clip.id);
    window.setTimeout(() => setQueuedSoundId((cur) => (cur === clip.id ? null : cur)), 2000);
  };

  const handleInspectSibling = useCallback(
    (sibling: GalleryAssetItem) => {
      stopDossierAudio();
      setActiveAsset(sibling);
      setDossierTab('model');
      onSelectAsset?.(sibling.id);
    },
    [onSelectAsset, stopDossierAudio]
  );

  const [toolMode, setToolMode] = useState<ToolMode>(() =>
    !is3DAsset || initialMarkupMode ? 'pencil' : 'orbit'
  );
  const [zoom2D, setZoom2D] = useState<boolean>(false);
  const [markupShape, setMarkupShape] = useState<MarkupShape>('draw');
  const [detectedParts, setDetectedParts] = useState<Selectable3DPart[]>([]);
  const [selectedPartIds, setSelectedPartIds] = useState<string[]>([]);
  const [hoveredPartId, setHoveredPartId] = useState<string | null>(null);
  const [isolatedPartId, setIsolatedPartId] = useState<string | null>(null);
  const [regionScale, setRegionScale] = useState<RegionScale>('medium');
  const [sixViewSheetUrl, setSixViewSheetUrl] = useState<string | null>(null);
  const [sixViewFlash, setSixViewFlash] = useState<boolean>(false);
  const [partsTreeOpen, setPartsTreeOpen] = useState<boolean>(false);
  const [partsSearch, setPartsSearch] = useState<string>('');
  const [expandedBranches, setExpandedBranches] = useState<{ zones: boolean; meshes: boolean }>({
    zones: true,
    meshes: true,
  });
  const [versionMenuOpen, setVersionMenuOpen] = useState<boolean>(false);
  const versionMenuRef = useRef<HTMLDivElement | null>(null);
  const [shadingMode, setShadingMode] = useState<ShadingMode>('normal');
  const [surfaceMode, setSurfaceMode] = useState<SurfaceInspectMode>('lit');
  const [lightYawDeg, setLightYawDeg] = useState<number>(38);
  const lightDragRef = useRef<{ active: boolean; startX: number; startYaw: number }>({
    active: false,
    startX: 0,
    startYaw: 38,
  });

  // Shift+1..6 PBR Channel Solo hotkeys (Lit / Albedo / Normal / Roughness / Metallic / Wire)
  useEffect(() => {
    const channelMap: SurfaceInspectMode[] = [
      'lit',
      'base-color',
      'surface-detail',
      'shine',
      'metal',
      'wire-shaded',
    ];
    const onKey = (e: KeyboardEvent) => {
      if (!e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      const m = /^Digit([1-6])$/.exec(e.code);
      if (!m) return;
      e.preventDefault();
      const next = channelMap[Number(m[1]) - 1];
      if (next) {
        setSurfaceMode(next);
        if (next !== 'lit') setShadingMode('normal');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Rotate real Three.js Key & Rim lights around the model when lightYawDeg changes
  useEffect(() => {
    const lights = lightsRef.current;
    if (!lights) return;
    const rad = (lightYawDeg * Math.PI) / 180;
    const keyR = 6.8;
    lights.key.position.set(Math.sin(rad) * keyR, 6.2, Math.cos(rad) * keyR);
    lights.rim.position.set(-Math.sin(rad) * 5.2, 4.4, -Math.cos(rad) * 5.2);
  }, [lightYawDeg]);
  const [surfaceMenuOpen, setSurfaceMenuOpen] = useState<boolean>(false);
  const [turntableEnabled, setTurntableEnabled] = useState<boolean>(false);
  const [turntableSpeed, setTurntableSpeed] = useState<TurntableSpeed>(1);
  const [turntableReverse, setTurntableReverse] = useState<boolean>(false);
  const [cameraFov, setCameraFov] = useState<number>(35);
  const [bgTone, setBgTone] = useState<BgTonePreset>('auto');
  const [showBoundingBox, setShowBoundingBox] = useState<boolean>(false);
  const [bboxDimsLabel, setBboxDimsLabel] = useState<string | null>(null);
  const [worldPins, setWorldPins] = useState<World3DPin[]>([]);
  const [activeWorldPinId, setActiveWorldPinId] = useState<string | null>(null);
  const [pendingPinDraft, setPendingPinDraft] = useState<{
    point: [number, number, number];
    camera: CameraSnapshot;
    screenX: number;
    screenY: number;
    note: string;
  } | null>(null);
  const worldPinsRef = useRef<World3DPin[]>([]);
  const pinDomMapRef = useRef<Map<string, HTMLButtonElement>>(new Map());
  const bboxHelperRef = useRef<THREE.Box3Helper | null>(null);
  const wireOverlayGroupRef = useRef<THREE.Group | null>(null);
  const uvCheckerTexRef = useRef<THREE.CanvasTexture | null>(null);
  const matcapTexRef = useRef<THREE.CanvasTexture | null>(null);
  const [activeCameraPreset, setActiveCameraPreset] = useState<CameraPresetId | null>('hero');
  const [activeVersion, setActiveVersion] = useState<ModelVersion>('v2');
  const [compareEnabled, setCompareEnabled] = useState<boolean>(false);
  const [compareLayout, setCompareLayout] = useState<CompareLayout>('side-by-side');
  const [wipePct, setWipePct] = useState<number>(50);
  const [holdingOld, setHoldingOld] = useState<boolean>(false);
  const [promotedVersion, setPromotedVersion] = useState<ModelVersion>('v2');
  const [setActiveFlash, setSetActiveFlash] = useState<boolean>(false);
  const [lightingPreset, setLightingPreset] = useState<LightingPreset>('studio');
  const [lightAzimuth, setLightAzimuth] = useState<number>(0);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState<number>(0);
  const [is3DReady, setIs3DReady] = useState(false);

  const [approvedAssetIds, setApprovedAssetIds] = useState<Record<string, boolean>>({});
  const [savedMarkupViewsByAsset, setSavedMarkupViewsByAsset] = useState<
    Record<string, SavedMarkupView[]>
  >({});
  const [activeMarkupViewId, setActiveMarkupViewId] = useState<string | null>(null);

  const contextMenu = useContextMenu<InspectorContextTarget>();

  const markupHistory = useStudioHistory<DrawStroke[]>([], {
    scopeId: 'model-3d-markup',
    enabled: dossierTab === 'model',
    maxSteps: 50,
    onUndoToast: () => {
      requestAnimationFrame(() => captureCompositeSnapshotRef.current('stroke'));
    },
    onRedoToast: () => {
      requestAnimationFrame(() => captureCompositeSnapshotRef.current('stroke'));
    },
  });
  const strokes = markupHistory.state;
  const strokesRef = useRef<DrawStroke[]>([]);
  const drawingStrokeRef = useRef<DrawStroke | null>(null);
  const altLightDragRef = useRef<{ active: boolean; lastX: number }>({ active: false, lastX: 0 });
  const wipeDraggingRef = useRef<boolean>(false);

  const fallback2DImage =
    asset.image || '/assets/last-lantern/concept/01-keyframe-emberfall.png';
  const [capturedSnapshotUrl, setCapturedSnapshotUrl] = useState<string>(
    asset.image || (is3DAsset ? '/assets/space-hoops/mech-views.webp' : fallback2DImage)
  );
  const [captureFlash, setCaptureFlash] = useState(false);
  const [queueConfirm, setQueueConfirm] = useState<'note' | 'revert' | null>(null);
  const fallbackSegments = useMemo(() => getInitialSegments(dataset, asset), [dataset, asset]);
  const promptSegments = draftsByAssetId[asset.id] ?? fallbackSegments;
  const promptSegmentsRef = useRef<InlinePromptSegment[]>(promptSegments);
  promptSegmentsRef.current = promptSegments;
  const activeMarkupChipNameRef = useRef<string | null>(null);
  const angleDirtyRef = useRef<boolean>(false);

  const updatePromptSegments = useCallback(
    (
      nextOrUpdater:
        | InlinePromptSegment[]
        | ((prev: InlinePromptSegment[]) => InlinePromptSegment[])
    ) => {
      const current = promptSegmentsRef.current;
      const next = typeof nextOrUpdater === 'function' ? nextOrUpdater(current) : nextOrUpdater;
      promptSegmentsRef.current = next;
      onUpdateAssetDraft(asset.id, next);
    },
    [asset.id, onUpdateAssetDraft]
  );

  const focusPromptEditor = useCallback(() => {
    const container = promptContainerRef.current;
    if (!container) return;
    const textarea = container.querySelector<HTMLTextAreaElement>('textarea');
    if (textarea) {
      textarea.focus();
      textarea.setSelectionRange(textarea.value.length, textarea.value.length);
      return;
    }
    const editables = container.querySelectorAll<HTMLElement>('[contenteditable="true"]');
    const last = editables.length > 0 ? editables[editables.length - 1] : null;
    if (last) {
      last.focus();
      const range = document.createRange();
      range.selectNodeContents(last);
      range.collapse(false);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    }
  }, []);

  const getCurrentCameraSnapshot = useCallback((): CameraSnapshot | null => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return null;
    return {
      pos: [camera.position.x, camera.position.y, camera.position.z],
      target: [controls.target.x, controls.target.y, controls.target.z],
    };
  }, []);

  const flyCameraTo = useCallback(
    (toPos: THREE.Vector3, toTarget: THREE.Vector3, durationMs = 420) => {
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      if (!camera || !controls) return;
      cameraAnimRef.current = {
        active: true,
        startTime: performance.now(),
        durationMs,
        fromPos: camera.position.clone(),
        toPos: toPos.clone(),
        fromTarget: controls.target.clone(),
        toTarget: toTarget.clone(),
      };
    },
    []
  );

  const resetCameraToDefault = useCallback(() => {
    const framing = defaultFramingRef.current;
    if (!framing) return;
    setActiveCameraPreset('hero');
    flyCameraTo(framing.pos, framing.target, 420);
  }, [flyCameraTo]);

  const applyCameraPreset = useCallback(
    (presetId: CameraPresetId) => {
      const framing = defaultFramingRef.current;
      const preset = CAMERA_PRESETS.find((p) => p.id === presetId);
      if (!framing || !preset) return;
      const target = framing.target.clone();
      const d = framing.dist;
      const horiz = d * Math.cos(preset.el);
      const pos = new THREE.Vector3(
        target.x + Math.sin(preset.az) * horiz,
        target.y + d * Math.sin(preset.el),
        target.z + Math.cos(preset.az) * horiz
      );
      setActiveCameraPreset(presetId);
      setTurntableEnabled(false);
      flyCameraTo(pos, target, 420);
    },
    [flyCameraTo]
  );

  const focusCameraOnPart = useCallback(
    (part: Selectable3DPart) => {
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      if (!camera || !controls || part.box.isEmpty()) return;
      const center = new THREE.Vector3();
      const sphere = new THREE.Sphere();
      part.box.getCenter(center);
      part.box.getBoundingSphere(sphere);
      const fovRad = THREE.MathUtils.degToRad(camera.fov);
      const dist = Math.max(0.55, (sphere.radius / Math.sin(fovRad / 2)) * 1.45);
      const dir = camera.position.clone().sub(controls.target);
      if (dir.lengthSq() < 1e-6) dir.set(0.3, 0.2, 1);
      dir.normalize();
      const toPos = center.clone().addScaledVector(dir, dist);
      setActiveCameraPreset(null);
      setTurntableEnabled(false);
      flyCameraTo(toPos, center, 420);
    },
    [flyCameraTo]
  );

  const currentSavedMarkupViews = useMemo(
    () => savedMarkupViewsByAsset[asset.id] ?? [],
    [savedMarkupViewsByAsset, asset.id]
  );

  const recordMarkupView = useCallback(
    (entry: SavedMarkupView) => {
      setSavedMarkupViewsByAsset((prev) => {
        const list = prev[asset.id] ?? [];
        const idx = list.findIndex(
          (item) => item.id === entry.id || item.chipName === entry.chipName
        );
        const nextList =
          idx >= 0
            ? list.map((item, i) => (i === idx ? { ...item, ...entry } : item))
            : [...list, entry];
        return { ...prev, [asset.id]: nextList };
      });
    },
    [asset.id]
  );

  const flyToMarkupView = useCallback(
    (view: SavedMarkupView) => {
      if (!is3DAsset) return;
      setDossierTab('model');
      setTurntableEnabled(false);
      setActiveCameraPreset(null);
      setActiveMarkupViewId(view.id);
      flyCameraTo(
        new THREE.Vector3(...view.camera.pos),
        new THREE.Vector3(...view.camera.target),
        460
      );
      window.setTimeout(() => {
        setActiveMarkupViewId((cur) => (cur === view.id ? null : cur));
      }, 1800);
    },
    [flyCameraTo, is3DAsset]
  );

  const sameGame3DAssets = useMemo(() => {
    const only3D = dataset.galleryAssets.filter(
      (a) => a.gameId === asset.gameId && Boolean(a.glbPath)
    );
    if (only3D.length > 0 && only3D.some((a) => a.id === asset.id)) return only3D;
    return dataset.galleryAssets.filter((a) => a.gameId === asset.gameId);
  }, [dataset.galleryAssets, asset.gameId, asset.id]);

  const handleCycleAsset = useCallback(
    (dir: 1 | -1) => {
      if (sameGame3DAssets.length <= 1) return;
      const idx = sameGame3DAssets.findIndex((a) => a.id === asset.id);
      if (idx < 0) return;
      const nextIdx = (idx + dir + sameGame3DAssets.length) % sameGame3DAssets.length;
      const nextAsset = sameGame3DAssets[nextIdx];
      if (!nextAsset || nextAsset.id === asset.id) return;
      stopDossierAudio();
      setActiveAsset(nextAsset);
      setDossierTab('model');
      onSelectAsset?.(nextAsset.id);
    },
    [asset.id, onSelectAsset, sameGame3DAssets, stopDossierAudio]
  );

  const isAssetApproved = approvedAssetIds[asset.id] ?? asset.status === 'approved';

  const handleApproveCurrentAsset = useCallback(() => {
    const targetId = asset.id;
    const targetName = asset.name;
    const prevOverride = approvedAssetIds[targetId];
    setApprovedAssetIds((prev) => ({ ...prev, [targetId]: true }));
    onTriggerUndoToast?.(`Approved ${targetName}`, () => {
      setApprovedAssetIds((prev) => {
        const next = { ...prev };
        if (prevOverride === undefined) {
          delete next[targetId];
        } else {
          next[targetId] = prevOverride;
        }
        return next;
      });
    });
  }, [approvedAssetIds, asset.id, asset.name, onTriggerUndoToast]);

  // Review Triage: ←/→ cycles 3D assets, A approves current asset, R focuses prompt editor.
  // Camera reset uses Shift+R or Home (plus double-click on empty viewport) so R never wipes a framed angle.
  useReviewTriage({
    enabled: !contextMenu.state.open,
    onApprove: handleApproveCurrentAsset,
    onRequestChange: () => {
      focusPromptEditor();
    },
    onNext: () => handleCycleAsset(1),
    onPrev: () => handleCycleAsset(-1),
  });

  // Global Paste (Ctrl+V outside editable inputs): attach pasted reference images into active asset prompt draft
  const handleGlobalPasteFiles = useCallback(
    (files: File[]) => {
      const imageFiles = files.filter((f) => f.type.startsWith('image/'));
      const targetFiles = imageFiles.length > 0 ? imageFiles : files;
      if (targetFiles.length === 0) return;

      const readPromises = targetFiles.map(
        (file, idx) =>
          new Promise<InlinePromptSegment>((resolve) => {
            const fallbackName = `pasted-ref-${Date.now()}-${idx + 1}.png`;
            const mediaName = file.name && file.name.trim().length > 0 ? file.name : fallbackName;
            const mediaSize = `${Math.max(1, Math.round(file.size / 1024))} KB`;
            if (file.type.startsWith('image/')) {
              const reader = new FileReader();
              reader.onload = () => {
                resolve({
                  type: 'media',
                  mediaName,
                  mediaSize,
                  mediaUrl: typeof reader.result === 'string' ? reader.result : undefined,
                });
              };
              reader.onerror = () => {
                resolve({ type: 'media', mediaName, mediaSize });
              };
              reader.readAsDataURL(file);
            } else {
              resolve({ type: 'media', mediaName, mediaSize });
            }
          })
      );

      Promise.all(readPromises).then((added) => {
        if (added.length === 0) return;
        const prevSnapshot = promptSegmentsRef.current;
        updatePromptSegments((prev) => {
          const next = prev.map((seg) => ({ ...seg }));
          if (next.length > 0) {
            const last = next[next.length - 1];
            if (last.type === 'text') {
              const txt = last.text ?? '';
              if (txt.length > 0 && !/\s$/.test(txt)) {
                last.text = `${txt} `;
              }
            } else {
              next.push({ type: 'text', text: ' ' });
            }
          }
          added.forEach((chip) => {
            next.push(chip, { type: 'text', text: ' ' });
          });
          return next;
        });
        onTriggerUndoToast?.(
          `Attached ${added.length} pasted ${added.length === 1 ? 'reference' : 'references'} to prompt`,
          () => updatePromptSegments(prevSnapshot)
        );
      });
    },
    [onTriggerUndoToast, updatePromptSegments]
  );

  useGlobalPaste(handleGlobalPasteFiles, { enabled: true });

  const viewStateRef = useRef({
    activeVersion,
    compareEnabled,
    compareLayout,
    wipePct,
    holdingOld,
    shadingMode,
    surfaceMode,
    isolatedPartId,
    detectedParts,
    turntableEnabled,
    bgTone,
    showBoundingBox,
    lightingPreset,
    lightAzimuth,
    darkMode,
    dossierTab,
    animPlaying,
    animRenderMode,
    animPose: selectedAnim?.pose ?? ('idle' as EntityAnimPose),
  });

  useEffect(() => {
    viewStateRef.current = {
      activeVersion,
      compareEnabled,
      compareLayout,
      wipePct,
      holdingOld,
      shadingMode,
      surfaceMode,
      isolatedPartId,
      detectedParts,
      turntableEnabled,
      bgTone,
      showBoundingBox,
      lightingPreset,
      lightAzimuth,
      darkMode,
      dossierTab,
      animPlaying,
      animRenderMode,
      animPose: selectedAnim?.pose ?? 'idle',
    };
  }, [
    activeVersion,
    compareEnabled,
    compareLayout,
    wipePct,
    holdingOld,
    shadingMode,
    surfaceMode,
    isolatedPartId,
    detectedParts,
    turntableEnabled,
    bgTone,
    showBoundingBox,
    lightingPreset,
    lightAzimuth,
    darkMode,
    dossierTab,
    animPlaying,
    animRenderMode,
    selectedAnim?.pose,
  ]);

  useEffect(() => {
    worldPinsRef.current = worldPins;
  }, [worldPins]);

  useEffect(() => {
    const cam = cameraRef.current;
    if (!cam) return;
    cam.fov = cameraFov;
    cam.updateProjectionMatrix();
  }, [cameraFov]);

  useEffect(() => {
    strokesRef.current = strokes;
  }, [strokes]);

  useEffect(() => {
    activeMarkupChipNameRef.current = null;
    angleDirtyRef.current = false;
    setCapturedSnapshotUrl(
      asset.image ||
        (asset.glbPath
          ? '/assets/space-hoops/mech-views.webp'
          : '/assets/last-lantern/concept/01-keyframe-emberfall.png')
    );
    setShadingMode('normal');
    setSurfaceMode('lit');
    setSurfaceMenuOpen(false);
    setTurntableEnabled(false);
    setActiveCameraPreset('hero');
    setIsolatedPartId(null);
    setToolMode(!asset.glbPath || initialMarkupMode ? 'pencil' : 'orbit');
    setMarkupShape('draw');
    setDetectedParts([]);
    setSelectedPartIds([]);
    setHoveredPartId(null);
    setRegionScale('medium');
    setSixViewSheetUrl(null);
    setSixViewFlash(false);
    setPartsTreeOpen(false);
    setPartsSearch('');
    setVersionMenuOpen(false);
    setZoom2D(false);
    setActiveVersion('v2');
    setCompareEnabled(false);
    setCompareLayout('side-by-side');
    setWipePct(50);
    setHoldingOld(false);
    setPromotedVersion('v2');
    setSetActiveFlash(false);
    setLightingPreset('studio');
    setLightAzimuth(0);
    setLoadError(null);
    setLoadAttempt(0);
    if (!asset.glbPath) {
      strokesRef.current = [];
      markupHistory.reset([]);
      setLoading(false);
      setIs3DReady(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asset, initialMarkupMode]);

  // Keyboard shortcuts for 3D viewport: Hold B (v1 Original), 1-6 camera presets, T turntable, Shift+R / Home reset camera
  useEffect(() => {
    if (!is3DAsset) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableTarget(e.target) || isEditableTarget(document.activeElement)) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"], [role="menu"]') !== null) {
        return;
      }

      const lower = e.key.toLowerCase();
      if (lower === 'b' && !e.shiftKey && !e.repeat) {
        setHoldingOld(true);
        return;
      }
      if (dossierTab !== 'model') return;

      if ((e.key === 'Home' || (e.shiftKey && lower === 'r')) && !e.repeat) {
        e.preventDefault();
        resetCameraToDefault();
        return;
      }
      if (e.shiftKey) return;

      if (lower === 't' && !e.repeat) {
        e.preventDefault();
        setTurntableEnabled((v) => !v);
        return;
      }
      const preset = CAMERA_PRESETS.find((p) => p.keyNum === e.key);
      if (preset && !e.repeat) {
        e.preventDefault();
        applyCameraPreset(preset.id);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'b') {
        setHoldingOld(false);
      }
    };
    const onBlur = () => setHoldingOld(false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [applyCameraPreset, dossierTab, is3DAsset, resetCameraToDefault]);

  const disposeSurfaceOverrideMats = useCallback(() => {
    if (surfaceOverrideMatsRef.current.length === 0) return;
    surfaceOverrideMatsRef.current.forEach((m) => m.dispose());
    surfaceOverrideMatsRef.current = [];
  }, []);

  const applyMaterialsToRoot = useCallback(
    (
      root: THREE.Object3D | null,
      origMap: Map<THREE.Mesh, THREE.Material | THREE.Material[]>,
      mode: ShadingMode,
      useGhost: boolean,
      surface: SurfaceInspectMode
    ) => {
      if (!root) return;
      if (!clayMatRef.current) {
        clayMatRef.current = new THREE.MeshStandardMaterial({
          color: 0xd1d5db,
          roughness: 0.68,
          metalness: 0.06,
        });
      }
      if (!ghostMatRef.current) {
        ghostMatRef.current = new THREE.MeshStandardMaterial({
          color: 0x3b82f6,
          roughness: 0.45,
          metalness: 0.1,
          transparent: true,
          opacity: 0.34,
          depthWrite: false,
        });
      }

      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        const orig = origMap.get(mesh);
        if (!orig) return;

        if (useGhost) {
          mesh.material = ghostMatRef.current!;
          return;
        }
        if (surface !== 'lit' && surface !== 'wire-shaded') {
          if (surface === 'uv-checker' && !uvCheckerTexRef.current) {
            uvCheckerTexRef.current = buildUvCheckerTexture();
          }
          if (surface === 'matcap' && !matcapTexRef.current) {
            matcapTexRef.current = buildMatcapTexture();
          }
          const sharedTextures = {
            uvTex: uvCheckerTexRef.current ?? undefined,
            matcapTex: matcapTexRef.current ?? undefined,
          };
          if (Array.isArray(orig)) {
            const overrides = orig.map((m) =>
              createSurfaceOverrideMaterial(m, surface, sharedTextures)
            );
            overrides.forEach((m) => {
              if (!orig.includes(m)) surfaceOverrideMatsRef.current.push(m);
            });
            mesh.material = overrides;
          } else {
            const override = createSurfaceOverrideMaterial(orig, surface, sharedTextures);
            if (override !== orig) surfaceOverrideMatsRef.current.push(override);
            mesh.material = override;
          }
          return;
        }
        if (mode === 'clay') {
          mesh.material = clayMatRef.current!;
        } else {
          mesh.material = orig;
          const mats = Array.isArray(orig) ? orig : [orig];
          mats.forEach((m) => {
            if (m && 'wireframe' in m) {
              (m as THREE.MeshStandardMaterial).wireframe = mode === 'wireframe';
            }
          });
        }
      });
    },
    []
  );

  const syncSceneVisuals = useCallback(() => {
    const {
      activeVersion: ver,
      compareEnabled: cmpOn,
      compareLayout: cmpLayout,
      holdingOld: holdB,
      shadingMode: shade,
      surfaceMode: surf,
      isolatedPartId: isoId,
      detectedParts: partsList,
      lightingPreset: lightPre,
      lightAzimuth: az,
      darkMode: dm,
      dossierTab: dTab,
      animRenderMode: animMode,
    } = viewStateRef.current;

    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    const lights = lightsRef.current;
    const v2 = v2RootRef.current;
    const v1 = v1RootRef.current;
    const human = humanRefObj.current;
    const shadowL = shadowLeftRef.current;
    const shadowR = shadowRightRef.current;

    // Dispose previous temporary surface override materials before re-applying
    disposeSurfaceOverrideMats();

    if (scene && renderer && lights) {
      const theme = getLightingTheme(lightPre, dm);
      const toneHexMap: Record<Exclude<BgTonePreset, 'auto'>, number> = {
        light: 0xf2f4f7,
        'mid-gray': 0x64748b,
        black: 0x05070b,
        sky: 0xcbe3ff,
      };
      const bgChoice = viewStateRef.current.bgTone;
      scene.background = new THREE.Color(
        bgChoice === 'auto' ? theme.bgHex : toneHexMap[bgChoice]
      );
      renderer.toneMappingExposure = theme.exposure;

      lights.hemi.color.setHex(theme.hemiSky);
      lights.hemi.groundColor.setHex(theme.hemiGround);
      lights.hemi.intensity = theme.hemiInt;

      lights.key.color.setHex(theme.keyColor);
      lights.key.intensity = theme.keyInt;
      const keyRadius = Math.hypot(4.2, 5.4);
      const baseKeyAngle = Math.atan2(5.4, 4.2) + az;
      lights.key.position.set(
        Math.cos(baseKeyAngle) * keyRadius,
        6.2,
        Math.sin(baseKeyAngle) * keyRadius
      );

      lights.rim.color.setHex(theme.rimColor);
      lights.rim.intensity = theme.rimInt;
      const rimRadius = Math.hypot(4.5, 4.0);
      const baseRimAngle = Math.atan2(-4.0, -4.5) + az;
      lights.rim.position.set(
        Math.cos(baseRimAngle) * rimRadius,
        3.8,
        Math.sin(baseRimAngle) * rimRadius
      );

      lights.fill.color.setHex(theme.fillColor);
      lights.fill.intensity = theme.fillInt;
    }

    // Apply or restore per-mesh isolation visibility on v2 root without mutating hidden baseline meshes
    if (v2 && v2OrigVisRef.current.size > 0) {
      const isoPart = isoId && dTab === 'model' ? partsList.find((p) => p.id === isoId) : null;
      if (!isoPart) {
        v2OrigVisRef.current.forEach((origVis, mesh) => {
          mesh.visible = origVis;
        });
      } else if (isoPart.kind === 'mesh' && isoPart.meshUuid) {
        v2OrigVisRef.current.forEach((origVis, mesh) => {
          mesh.visible = origVis && mesh.uuid === isoPart.meshUuid;
        });
      } else {
        // Zone/custom part: hide non-intersecting meshes when multi-mesh, otherwise keep unified mesh visible
        const visibleMeshes: THREE.Mesh[] = [];
        const intersecting = new Set<THREE.Mesh>();
        const tmpBox = new THREE.Box3();
        v2OrigVisRef.current.forEach((origVis, mesh) => {
          if (!origVis) return;
          visibleMeshes.push(mesh);
          tmpBox.setFromObject(mesh);
          if (!tmpBox.isEmpty() && tmpBox.intersectsBox(isoPart.box)) {
            intersecting.add(mesh);
          }
        });
        if (intersecting.size > 0 && intersecting.size < visibleMeshes.length) {
          v2OrigVisRef.current.forEach((origVis, mesh) => {
            mesh.visible = origVis && intersecting.has(mesh);
          });
        } else {
          v2OrigVisRef.current.forEach((origVis, mesh) => {
            mesh.visible = origVis;
          });
        }
      }
    }

    const { v2CenterX, v1CenterX, singleOffsetX, compareSpreadX } = baseOffsetsRef.current;

    if (dTab === 'animations') {
      if (v2) {
        v2.visible = true;
        v2.position.x = singleOffsetX - v2CenterX;
      }
      if (v1) v1.visible = false;
      if (human) human.visible = true;
      if (shadowL) {
        shadowL.visible = true;
        shadowL.position.x = singleOffsetX;
      }
      if (shadowR) shadowR.visible = false;
      const animShade: ShadingMode = animMode === 'clay' ? 'clay' : 'normal';
      applyMaterialsToRoot(v2, v2OrigMatsRef.current, animShade, false, 'lit');
      applyMaterialsToRoot(v1, v1OrigMatsRef.current, animShade, false, 'lit');
      return;
    }

    if (holdB) {
      if (v2) v2.visible = false;
      if (v1) {
        v1.visible = true;
        v1.position.x = singleOffsetX - v1CenterX;
      }
      if (human) human.visible = true;
      if (shadowL) {
        shadowL.visible = true;
        shadowL.position.x = singleOffsetX;
      }
      if (shadowR) shadowR.visible = false;
      applyMaterialsToRoot(v2, v2OrigMatsRef.current, shade, false, surf);
      applyMaterialsToRoot(v1, v1OrigMatsRef.current, shade, false, surf);
      return;
    }

    if (cmpOn && cmpLayout === 'side-by-side') {
      if (v1) {
        v1.visible = true;
        v1.position.x = -compareSpreadX - v1CenterX;
      }
      if (v2) {
        v2.visible = true;
        v2.position.x = compareSpreadX - v2CenterX;
      }
      if (human) human.visible = false;
      if (shadowL) {
        shadowL.visible = true;
        shadowL.position.x = -compareSpreadX;
      }
      if (shadowR) {
        shadowR.visible = true;
        shadowR.position.x = compareSpreadX;
      }
      applyMaterialsToRoot(v2, v2OrigMatsRef.current, shade, false, surf);
      applyMaterialsToRoot(v1, v1OrigMatsRef.current, shade, false, surf);
    } else if (cmpOn && cmpLayout === 'ghost') {
      if (v2) {
        v2.visible = true;
        v2.position.x = singleOffsetX - v2CenterX;
      }
      if (v1) {
        v1.visible = true;
        v1.position.x = singleOffsetX - v1CenterX;
      }
      if (human) human.visible = true;
      if (shadowL) {
        shadowL.visible = true;
        shadowL.position.x = singleOffsetX;
      }
      if (shadowR) shadowR.visible = false;
      applyMaterialsToRoot(v2, v2OrigMatsRef.current, shade, false, surf);
      applyMaterialsToRoot(v1, v1OrigMatsRef.current, shade, true, 'lit');
    } else if (cmpOn && cmpLayout === 'wipe') {
      if (v2) {
        v2.visible = true;
        v2.position.x = singleOffsetX - v2CenterX;
      }
      if (v1) {
        v1.visible = true;
        v1.position.x = singleOffsetX - v1CenterX;
      }
      if (human) human.visible = true;
      if (shadowL) {
        shadowL.visible = true;
        shadowL.position.x = singleOffsetX;
      }
      if (shadowR) shadowR.visible = false;
      applyMaterialsToRoot(v2, v2OrigMatsRef.current, shade, false, surf);
      applyMaterialsToRoot(v1, v1OrigMatsRef.current, shade, false, surf);
    } else {
      const showV1 = ver === 'v1';
      if (v2) {
        v2.visible = !showV1;
        v2.position.x = singleOffsetX - v2CenterX;
      }
      if (v1) {
        v1.visible = showV1;
        v1.position.x = singleOffsetX - v1CenterX;
      }
      if (human) human.visible = true;
      if (shadowL) {
        shadowL.visible = true;
        shadowL.position.x = singleOffsetX;
      }
      if (shadowR) shadowR.visible = false;
      applyMaterialsToRoot(v2, v2OrigMatsRef.current, shade, false, surf);
      applyMaterialsToRoot(v1, v1OrigMatsRef.current, shade, false, surf);
    }
  }, [applyMaterialsToRoot, disposeSurfaceOverrideMats]);

  const renderFrame = useCallback(() => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    if (!renderer || !scene || !camera) return;

    const {
      compareEnabled: cmpOn,
      compareLayout: cmpLayout,
      wipePct: wp,
      holdingOld: holdB,
      dossierTab: dTab,
    } = viewStateRef.current;
    const v1 = v1RootRef.current;
    const v2 = v2RootRef.current;

    if (dTab === 'model' && cmpOn && cmpLayout === 'wipe' && !holdB && v1 && v2) {
      const size = new THREE.Vector2();
      renderer.getSize(size);
      const splitX = Math.round((wp / 100) * size.x);

      renderer.setScissorTest(true);

      // Left half: v1 Original
      renderer.setScissor(0, 0, splitX, size.y);
      v1.visible = true;
      v2.visible = false;
      renderer.render(scene, camera);

      // Right half: v2 Current
      renderer.setScissor(splitX, 0, Math.max(0, size.x - splitX), size.y);
      v1.visible = false;
      v2.visible = true;
      renderer.render(scene, camera);

      renderer.setScissorTest(false);
      v1.visible = true;
      v2.visible = true;
    } else {
      renderer.setScissorTest(false);
      renderer.render(scene, camera);
    }
  }, []);

  useEffect(() => {
    syncSceneVisuals();

    // Update Wire + Shaded overlay cleanly
    const scene = sceneRef.current;
    const v2 = v2RootRef.current;
    if (wireOverlayGroupRef.current) {
      wireOverlayGroupRef.current.traverse((obj) => {
        const line = obj as THREE.LineSegments;
        if (line.isLineSegments) {
          line.geometry?.dispose();
          if (Array.isArray(line.material)) line.material.forEach((m) => m.dispose());
          else line.material?.dispose();
        }
      });
      wireOverlayGroupRef.current.parent?.remove(wireOverlayGroupRef.current);
      wireOverlayGroupRef.current = null;
    }
    if (scene && v2 && surfaceMode === 'wire-shaded' && dossierTab === 'model') {
      const wireGroup = new THREE.Group();
      const wireMat = new THREE.LineBasicMaterial({
        color: darkMode ? 0x38bdf8 : 0x111827,
        transparent: true,
        opacity: 0.42,
      });
      v2.updateMatrixWorld(true);
      v2.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh && mesh.visible && mesh.geometry) {
          const edges = new THREE.EdgesGeometry(mesh.geometry, 24);
          const seg = new THREE.LineSegments(edges, wireMat);
          seg.applyMatrix4(mesh.matrixWorld);
          wireGroup.add(seg);
        }
      });
      scene.add(wireGroup);
      wireOverlayGroupRef.current = wireGroup;
    }

    // Update Bounding Box helper & W × H × D readout
    if (bboxHelperRef.current) {
      bboxHelperRef.current.geometry?.dispose();
      (bboxHelperRef.current.material as THREE.Material)?.dispose();
      bboxHelperRef.current.parent?.remove(bboxHelperRef.current);
      bboxHelperRef.current = null;
    }
    if (scene && v2 && showBoundingBox && dossierTab === 'model') {
      v2.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(v2);
      if (!box.isEmpty()) {
        const sz = new THREE.Vector3();
        box.getSize(sz);
        setBboxDimsLabel(`${sz.x.toFixed(2)} × ${sz.y.toFixed(2)} × ${sz.z.toFixed(2)} m`);
        const helper = new THREE.Box3Helper(box, new THREE.Color(0x6366f1));
        scene.add(helper);
        bboxHelperRef.current = helper;
      }
    } else {
      setBboxDimsLabel(null);
    }
  }, [
    activeVersion,
    compareEnabled,
    compareLayout,
    holdingOld,
    shadingMode,
    surfaceMode,
    isolatedPartId,
    detectedParts,
    bgTone,
    showBoundingBox,
    lightingPreset,
    lightAzimuth,
    darkMode,
    dossierTab,
    animRenderMode,
    syncSceneVisuals,
  ]);

  const redrawOverlay = useCallback(
    (list?: DrawStroke[]) => {
      const canvas = overlayCanvasRef.current;
      const host = viewportHostRef.current;
      if (!canvas || !host) return;

      const w = Math.max(host.clientWidth, 1);
      const h = Math.max(host.clientHeight, 1);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(w * dpr);
      const targetH = Math.round(h * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderStrokesToCanvas(ctx, w, h, list ?? strokesRef.current, darkMode);
      ctx.restore();
    },
    [darkMode]
  );

  const captureCompositeSnapshot = useCallback(
    (mode: 'init' | 'stroke' | 'capture' | 'update') => {
      const overlayCanvas = overlayCanvasRef.current;
      const host = viewportHostRef.current;
      if (!overlayCanvas || !host) return null;

      const isSideBySide =
        is3DAsset &&
        viewStateRef.current.compareEnabled &&
        viewStateRef.current.compareLayout === 'side-by-side' &&
        !viewStateRef.current.holdingOld;

      const outW = 960;
      let outH = 600;
      const comp = document.createElement('canvas');

      if (is3DAsset) {
        const renderer = rendererRef.current;
        if (!renderer) return null;

        syncSceneVisuals();
        renderFrame();

        const webglCanvas = renderer.domElement;
        const aspect =
          webglCanvas.width > 0 && webglCanvas.height > 0
            ? webglCanvas.width / webglCanvas.height
            : 16 / 10;
        outH = Math.max(320, Math.round(outW / aspect));
        comp.width = outW;
        comp.height = outH;
        const ctx = comp.getContext('2d');
        if (!ctx) return null;

        const theme = getLightingTheme(viewStateRef.current.lightingPreset, darkMode);
        ctx.fillStyle = theme.bgCss;
        ctx.fillRect(0, 0, outW, outH);
        ctx.drawImage(webglCanvas, 0, 0, outW, outH);
        if (!isSideBySide) {
          ctx.drawImage(overlayCanvas, 0, 0, outW, outH);
        }
      } else {
        const hostW = Math.max(host.clientWidth, 1);
        const hostH = Math.max(host.clientHeight, 1);
        const aspect = hostW / hostH;
        outH = Math.max(320, Math.round(outW / aspect));
        comp.width = outW;
        comp.height = outH;
        const ctx = comp.getContext('2d');
        if (!ctx) return null;

        ctx.fillStyle = darkMode ? '#111827' : '#f2f4f7';
        ctx.fillRect(0, 0, outW, outH);

        const imgEl = image2DRef.current;
        if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
          const hostRect = host.getBoundingClientRect();
          const imgRect = imgEl.getBoundingClientRect();
          if (hostRect.width > 0 && hostRect.height > 0 && imgRect.width > 0 && imgRect.height > 0) {
            const dx = ((imgRect.left - hostRect.left) / hostRect.width) * outW;
            const dy = ((imgRect.top - hostRect.top) / hostRect.height) * outH;
            const dw = (imgRect.width / hostRect.width) * outW;
            const dh = (imgRect.height / hostRect.height) * outH;
            ctx.drawImage(imgEl, dx, dy, dw, dh);
          } else {
            ctx.drawImage(imgEl, 0, 0, outW, outH);
          }
        }
        ctx.drawImage(overlayCanvas, 0, 0, outW, outH);
      }

      try {
        const dataUrl = comp.toDataURL('image/jpeg', 0.85);
        const sizeKb = Math.max(12, Math.round((dataUrl.length * 0.75) / 1024));
        const sizeLabel = `${sizeKb} KB`;
        const slug = asset.id.replace(/^(sh-|ll-)/, '');
        setCapturedSnapshotUrl(dataUrl);

        if (mode === 'init') {
          // Only refresh an existing seeded markup chip; never overwrite Gallery ref chips!
          const cur = promptSegmentsRef.current;
          const seededIdx = cur.findIndex(
            (seg) => seg.type === 'media' && isMarkupChipName(seg.mediaName)
          );
          if (seededIdx >= 0) {
            activeMarkupChipNameRef.current = cur[seededIdx].mediaName ?? null;
            updatePromptSegments((prev) =>
              prev.map((seg, idx) =>
                idx === seededIdx ? { ...seg, mediaUrl: dataUrl, mediaSize: sizeLabel } : seg
              )
            );
          }
        } else if (mode === 'update') {
          updatePromptSegments((prev) => {
            const targetName = activeMarkupChipNameRef.current;
            let matchIdx = targetName
              ? prev.findIndex((seg) => seg.type === 'media' && seg.mediaName === targetName)
              : -1;
            if (matchIdx < 0) {
              for (let i = prev.length - 1; i >= 0; i -= 1) {
                if (prev[i].type === 'media' && isMarkupChipName(prev[i].mediaName)) {
                  matchIdx = i;
                  break;
                }
              }
            }
            if (matchIdx >= 0) {
              activeMarkupChipNameRef.current = prev[matchIdx].mediaName ?? null;
              angleDirtyRef.current = false;
              return prev.map((seg, idx) =>
                idx === matchIdx ? { ...seg, mediaUrl: dataUrl, mediaSize: sizeLabel } : seg
              );
            }
            const chipName = getNextMarkupChipName(prev, slug, 'angle');
            activeMarkupChipNameRef.current = chipName;
            angleDirtyRef.current = false;
            return appendMarkupChipToDraft(prev, chipName, sizeLabel, dataUrl);
          });
        } else {
          // 'stroke' or 'capture': update active chip for current angle or cleanly append a new markup chip
          const kind = mode === 'stroke' ? 'markup' : 'angle';
          updatePromptSegments((prev) => {
            const targetName = activeMarkupChipNameRef.current;
            let existingIdx =
              targetName && !angleDirtyRef.current
                ? prev.findIndex((seg) => seg.type === 'media' && seg.mediaName === targetName)
                : -1;
            if (existingIdx < 0 && mode === 'stroke' && !angleDirtyRef.current) {
              for (let i = prev.length - 1; i >= 0; i -= 1) {
                if (prev[i].type === 'media' && isMarkupChipName(prev[i].mediaName)) {
                  existingIdx = i;
                  activeMarkupChipNameRef.current = prev[i].mediaName ?? null;
                  break;
                }
              }
            }
            if (existingIdx >= 0) {
              return prev.map((seg, idx) =>
                idx === existingIdx ? { ...seg, mediaUrl: dataUrl, mediaSize: sizeLabel } : seg
              );
            }
            const chipName = getNextMarkupChipName(prev, slug, kind);
            activeMarkupChipNameRef.current = chipName;
            angleDirtyRef.current = false;
            return appendMarkupChipToDraft(prev, chipName, sizeLabel, dataUrl);
          });
        }

        if (mode === 'capture' || mode === 'update') {
          setCaptureFlash(true);
          window.setTimeout(() => setCaptureFlash(false), 1600);
        }
        if (is3DAsset && mode !== 'init') {
          const camSnap = getCurrentCameraSnapshot();
          const chipName = activeMarkupChipNameRef.current;
          if (camSnap && chipName) {
            const latestStroke = strokesRef.current[strokesRef.current.length - 1];
            const label =
              mode === 'capture'
                ? `Angle: ${chipName.replace(/\.(png|jpe?g)$/i, '')}`
                : latestStroke?.kind === 'pin'
                  ? `Pin #${latestStroke.pinNumber ?? 1}`
                  : latestStroke?.callout?.label ||
                    `Markup ${strokesRef.current.length > 0 ? `#${strokesRef.current.length}` : 'view'}`;
            recordMarkupView({
              id: latestStroke?.id || `view-${chipName}`,
              chipName,
              label,
              kind: mode === 'capture' ? 'capture' : latestStroke?.kind ?? 'freehand',
              pinNumber: latestStroke?.pinNumber,
              camera: camSnap,
              thumbnailUrl: dataUrl,
            });
          }
        }
        return dataUrl;
      } catch {
        return null;
      }
    },
    [
      asset.id,
      darkMode,
      getCurrentCameraSnapshot,
      is3DAsset,
      recordMarkupView,
      renderFrame,
      syncSceneVisuals,
      updatePromptSegments,
    ]
  );

  captureCompositeSnapshotRef.current = captureCompositeSnapshot;

  useEffect(() => {
    redrawOverlay(strokes);
  }, [strokes, redrawOverlay]);

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.enabled =
        dossierTab === 'animations' ||
        toolMode === 'orbit' ||
        toolMode === 'select-part' ||
        toolMode === 'pin-3d';
      controlsRef.current.autoRotate = turntableEnabled && dossierTab === 'model';
      controlsRef.current.autoRotateSpeed =
        2.0 * turntableSpeed * (turntableReverse ? -1 : 1);
    }
    if (toolMode === 'select-part' && is3DAsset) {
      setPartsTreeOpen(true);
    }
  }, [toolMode, dossierTab, is3DAsset, turntableEnabled, turntableSpeed, turntableReverse]);

  // Close scalable version dropdown & Surface popover on outside click / Escape
  useEffect(() => {
    if (!versionMenuOpen && !surfaceMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        versionMenuOpen &&
        versionMenuRef.current &&
        !versionMenuRef.current.contains(e.target as Node)
      ) {
        setVersionMenuOpen(false);
      }
      if (
        surfaceMenuOpen &&
        surfaceMenuRef.current &&
        !surfaceMenuRef.current.contains(e.target as Node)
      ) {
        setSurfaceMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setVersionMenuOpen(false);
        setSurfaceMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [versionMenuOpen, surfaceMenuOpen]);

  // Compute combined world Box3 for currently selected (or hovered) 3D parts
  const selectedParts = useMemo(
    () => detectedParts.filter((p) => selectedPartIds.includes(p.id)),
    [detectedParts, selectedPartIds]
  );

  const activeHighlightParts = useMemo(() => {
    if (selectedParts.length > 0) return selectedParts;
    if (hoveredPartId) {
      const h = detectedParts.find((p) => p.id === hoveredPartId);
      if (h) return [h];
    }
    return [];
  }, [detectedParts, hoveredPartId, selectedParts]);

  // Render real geometry-conforming 3D silhouette outline around selected/hovered parts (ZERO boxy cubes!)
  useEffect(() => {
    const group = targetBoxGroupRef.current;
    const root = v2RootRef.current;
    if (!group) return;

    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) {
        child.geometry?.dispose();
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => m?.dispose());
      }
    }

    const showOutline =
      is3DAsset &&
      Boolean(root) &&
      dossierTab === 'model' &&
      !(compareEnabled && compareLayout === 'side-by-side' && !holdingOld) &&
      activeHighlightParts.length > 0;

    if (!showOutline || !root) {
      renderFrame();
      return;
    }

    const isHoverOnly = selectedParts.length === 0;
    const outlineColor = isHoverOnly ? 0xfb923c : 0xf97316;
    const outlineOffset = isHoverOnly ? 0.017 : 0.024;

    const allMeshes: THREE.Mesh[] = [];
    root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh && m.visible && m.geometry) allMeshes.push(m);
    });

    const outlineMat = new THREE.MeshBasicMaterial({
      color: outlineColor,
      side: THREE.BackSide,
      depthTest: true,
      depthWrite: false,
    });
    const surfaceMat = new THREE.MeshBasicMaterial({
      color: outlineColor,
      transparent: true,
      opacity: isHoverOnly ? 0.08 : 0.14,
      depthTest: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    let addedAny = false;
    activeHighlightParts.forEach((part) => {
      const targetMeshes =
        part.kind === 'mesh' && part.meshUuid
          ? allMeshes.filter((m) => m.uuid === part.meshUuid)
          : allMeshes;
      const clipBox = part.kind === 'mesh' ? null : part.box;

      targetMeshes.forEach((mesh) => {
        const built = buildPartSilhouetteGeometries(mesh, clipBox, outlineOffset);
        if (!built) return;
        const hull = new THREE.Mesh(built.outlineGeom, outlineMat.clone());
        hull.renderOrder = 20;
        group.add(hull);

        const glow = new THREE.Mesh(built.surfaceGeom, surfaceMat.clone());
        glow.renderOrder = 21;
        group.add(glow);
        addedAny = true;
      });
    });

    outlineMat.dispose();
    surfaceMat.dispose();

    if (addedAny) {
      renderFrame();
    } else {
      renderFrame();
    }
  }, [
    activeHighlightParts,
    compareEnabled,
    compareLayout,
    dossierTab,
    holdingOld,
    is3DAsset,
    renderFrame,
    selectedParts.length,
  ]);

  // Render a crisp 3x2 6-view close-up PNG (Front, 3/4, Right, Back, Left, Top) for any 3D part(s)
  const renderSixViewDataUrl = useCallback(
    (targets: Selectable3DPart[]): string | null => {
      const renderer = rendererRef.current;
      const scene = sceneRef.current;
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      if (!is3DAsset || !renderer || !scene || !camera || !controls || targets.length === 0) {
        return null;
      }

      const combined = new THREE.Box3();
      targets.forEach((p) => combined.union(p.box));
      if (combined.isEmpty()) return null;

      const scaled = getScaledPartBox(combined, regionScale);
      const center = new THREE.Vector3();
      const sphere = new THREE.Sphere();
      scaled.getCenter(center);
      scaled.getBoundingSphere(sphere);

      const savedCamPos = camera.position.clone();
      const savedTarget = controls.target.clone();
      const savedAspect = camera.aspect;
      const savedSize = new THREE.Vector2();
      renderer.getSize(savedSize);
      const humanWasVisible = humanRefObj.current?.visible ?? false;
      const boxWasVisible = targetBoxGroupRef.current?.visible ?? false;

      if (humanRefObj.current) humanRefObj.current.visible = false;
      if (targetBoxGroupRef.current) targetBoxGroupRef.current.visible = false;

      const cellW = 400;
      const cellH = 340;
      const headerH = 44;
      const outW = cellW * 3;
      const outH = headerH + cellH * 2;

      const sheet = document.createElement('canvas');
      sheet.width = outW;
      sheet.height = outH;
      const ctx = sheet.getContext('2d');
      if (!ctx) {
        if (humanRefObj.current) humanRefObj.current.visible = humanWasVisible;
        if (targetBoxGroupRef.current) targetBoxGroupRef.current.visible = boxWasVisible;
        return null;
      }

      ctx.fillStyle = darkMode ? '#0f172a' : '#f8fafc';
      ctx.fillRect(0, 0, outW, outH);

      const partNames = targets.map((p) => p.label).join(' + ');
      ctx.fillStyle = darkMode ? '#1e293b' : '#ffffff';
      ctx.fillRect(0, 0, outW, headerH);
      ctx.fillStyle = darkMode ? '#f8fafc' : '#0f172a';
      ctx.font = '600 15px system-ui, -apple-system, sans-serif';
      ctx.fillText(`6-View Focus: ${asset.name} — ${partNames}`, 16, 27);
      ctx.fillStyle = darkMode ? '#94a3b8' : '#475569';
      ctx.font = '500 12px system-ui, -apple-system, sans-serif';
      const bSize = new THREE.Vector3();
      scaled.getSize(bSize);
      const dimsText = `${bSize.x.toFixed(2)}×${bSize.y.toFixed(2)}×${bSize.z.toFixed(2)}m · 6 views`;
      const dimsW = ctx.measureText(dimsText).width;
      ctx.fillText(dimsText, outW - dimsW - 16, 27);

      const fovRad = THREE.MathUtils.degToRad(camera.fov);
      const dist = Math.max(0.45, (sphere.radius / Math.sin(fovRad / 2)) * 1.18);
      const views: { label: string; az: number; el: number }[] = [
        { label: '1 · Front', az: 0, el: 0.08 },
        { label: '2 · 3/4 Right', az: Math.PI * 0.26, el: 0.22 },
        { label: '3 · Right', az: Math.PI * 0.5, el: 0.08 },
        { label: '4 · Back', az: Math.PI, el: 0.1 },
        { label: '5 · Left', az: -Math.PI * 0.5, el: 0.08 },
        { label: '6 · Top', az: 0, el: Math.PI * 0.44 },
      ];

      camera.aspect = cellW / cellH;
      camera.updateProjectionMatrix();
      renderer.setSize(cellW, cellH, false);

      views.forEach((v, idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const dx = col * cellW;
        const dy = headerH + row * cellH;
        const horiz = dist * Math.cos(v.el);
        camera.position.set(
          center.x + Math.sin(v.az) * horiz,
          center.y + dist * Math.sin(v.el),
          center.z + Math.cos(v.az) * horiz
        );
        camera.lookAt(center);
        camera.updateMatrixWorld(true);
        renderer.render(scene, camera);
        ctx.drawImage(renderer.domElement, dx, dy, cellW, cellH);

        ctx.strokeStyle = darkMode ? '#334155' : '#e2e8f0';
        ctx.lineWidth = 2;
        ctx.strokeRect(dx + 1, dy + 1, cellW - 2, cellH - 2);

        ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
        ctx.beginPath();
        ctx.roundRect(dx + 10, dy + 10, 92, 24, 6);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '600 12px system-ui, -apple-system, sans-serif';
        ctx.fillText(v.label, dx + 18, dy + 26);
      });

      renderer.setSize(savedSize.x, savedSize.y, false);
      camera.aspect = savedAspect;
      camera.position.copy(savedCamPos);
      controls.target.copy(savedTarget);
      camera.updateProjectionMatrix();
      controls.update();
      if (humanRefObj.current) humanRefObj.current.visible = humanWasVisible;
      if (targetBoxGroupRef.current) targetBoxGroupRef.current.visible = boxWasVisible;
      renderFrame();

      try {
        return sheet.toDataURL('image/jpeg', 0.88);
      } catch {
        return null;
      }
    },
    [asset.name, darkMode, is3DAsset, regionScale, renderFrame]
  );

  // Sync a 3D part directly as a clickable orange inline chip inside the chat box (just like dropped files!)
  const upsertPartChipInChat = useCallback(
    (part: Selectable3DPart) => {
      const dataUrl = renderSixViewDataUrl([part]);
      if (dataUrl) setSixViewSheetUrl(dataUrl);
      const slug = asset.id.replace(/^(sh-|ll-)/, '');
      const partSlug = part.label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 18);
      const chipFileName = `${slug}-${partSlug || 'part'}-6views.png`;

      updatePromptSegments((prev) => {
        const existingIdx = prev.findIndex((s) => s.type === 'media' && s.partId === part.id);
        const chipSeg: InlinePromptSegment = {
          type: 'media',
          partId: part.id,
          partLabel: part.label,
          mediaName: chipFileName,
          mediaSize: '6 views',
          mediaUrl: dataUrl ?? undefined,
        };
        if (existingIdx >= 0) {
          return prev.map((s, idx) => (idx === existingIdx ? chipSeg : s));
        }
        const next = [...prev];
        if (next.length > 0 && next[next.length - 1].type === 'text') {
          const tail = next[next.length - 1].text ?? '';
          if (tail.length > 0 && !/\s$/.test(tail)) {
            next[next.length - 1] = { ...next[next.length - 1], text: `${tail} ` };
          }
        }
        next.push(chipSeg, { type: 'text', text: ' ' });
        return next;
      });
    },
    [asset.id, renderSixViewDataUrl, updatePromptSegments]
  );

  const removePartChipFromChat = useCallback(
    (partId: string) => {
      updatePromptSegments((prev) => prev.filter((s) => !(s.type === 'media' && s.partId === partId)));
    },
    [updatePromptSegments]
  );

  const togglePartSelection = useCallback(
    (part: Selectable3DPart, multi = true) => {
      setSelectedPartIds((prev) => {
        const exists = prev.includes(part.id);
        if (exists) {
          removePartChipFromChat(part.id);
          return prev.filter((id) => id !== part.id);
        }
        if (!multi) {
          prev.forEach((oldId) => removePartChipFromChat(oldId));
          upsertPartChipInChat(part);
          return [part.id];
        }
        upsertPartChipInChat(part);
        return [...prev, part.id];
      });
    },
    [removePartChipFromChat, upsertPartChipInChat]
  );

  const clearSelectedParts = useCallback(() => {
    setSelectedPartIds([]);
    updatePromptSegments((prev) => prev.filter((s) => !(s.type === 'media' && s.partId)));
  }, [updatePromptSegments]);

  // Refresh 6-view close-up chips for all currently selected 3D parts (e.g. after switching lighting/version)
  const captureSixViewPartSheet = useCallback(() => {
    const targets = selectedParts.length > 0 ? selectedParts : detectedParts.slice(0, 1);
    if (targets.length === 0) return;
    if (selectedParts.length === 0) {
      setSelectedPartIds([targets[0].id]);
    }
    targets.forEach((p) => upsertPartChipInChat(p));
    setSixViewFlash(true);
    window.setTimeout(() => setSixViewFlash(false), 1800);
  }, [detectedParts, selectedParts, upsertPartChipInChat]);

  useEffect(() => {
    if (dossierTab === 'model') {
      requestAnimationFrame(() => {
        redrawOverlay();
        renderFrame();
      });
    }
  }, [dossierTab, redrawOverlay, renderFrame]);

  // Mount live Three.js viewport + load v2 & v1 GLBs + draw default callout + auto-snapshot (3D assets ONLY!)
  useEffect(() => {
    if (!is3DAsset || !glbUrl) {
      const host = viewportHostRef.current;
      setLoading(false);
      setLoadError(null);
      setIs3DReady(true);
      if (!host) return;
      const resizeObs2D = new ResizeObserver(() => {
        redrawOverlay();
      });
      resizeObs2D.observe(host);
      requestAnimationFrame(() => {
        redrawOverlay();
        captureCompositeSnapshot('init');
      });
      return () => {
        resizeObs2D.disconnect();
      };
    }

    const mount = webglMountRef.current;
    const host = viewportHostRef.current;
    if (!mount || !host) return;

    let cancelled = false;
    let rafId = 0;

    setLoading(true);
    setLoadError(null);
    setIs3DReady(false);

    const width = Math.max(host.clientWidth, 480);
    const height = Math.max(host.clientHeight, 360);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(darkMode ? 0x111827 : 0xf2f4f7);
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envMap = pmrem.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    scene.environment = envMap;

    const hemi = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.05);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffaf2, 2.05);
    keyLight.position.set(4.2, 6.2, 5.4);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdbeafe, 1.2);
    rimLight.position.set(-4.5, 3.8, -4.0);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0xf8fafc, 0.55);
    fillLight.position.set(-3.2, 2.0, 3.6);
    scene.add(fillLight);

    lightsRef.current = { hemi, key: keyLight, rim: rimLight, fill: fillLight };

    const grid = new THREE.GridHelper(
      6.0,
      24,
      darkMode ? 0x334155 : 0xd1d5db,
      darkMode ? 0x1f2937 : 0xe5e7eb
    );
    grid.position.y = -0.002;
    scene.add(grid);

    const shadowTex = createFloorShadowTexture();
    const shadowMat1 = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    });
    const shadowPlaneLeft = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), shadowMat1);
    shadowPlaneLeft.rotation.x = -Math.PI / 2;
    shadowPlaneLeft.position.y = -0.001;
    scene.add(shadowPlaneLeft);
    shadowLeftRef.current = shadowPlaneLeft;

    const shadowMat2 = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    });
    const shadowPlaneRight = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), shadowMat2);
    shadowPlaneRight.rotation.x = -Math.PI / 2;
    shadowPlaneRight.position.y = -0.001;
    shadowPlaneRight.visible = false;
    scene.add(shadowPlaneRight);
    shadowRightRef.current = shadowPlaneRight;

    const targetBoxGroup = new THREE.Group();
    scene.add(targetBoxGroup);
    targetBoxGroupRef.current = targetBoxGroup;

    let humanRef: THREE.Group | null = null;
    if (!isCourt && !isBall) {
      humanRef = buildHumanScaleSilhouette();
      humanRef.position.set(-1.12, 0, -0.06);
      scene.add(humanRef);
      humanRefObj.current = humanRef;
    } else {
      humanRefObj.current = null;
    }

    const camera = new THREE.PerspectiveCamera(cameraFov, width / height, 0.05, 100);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = true;
    controls.screenSpacePanning = true;
    controls.autoRotate = viewStateRef.current.turntableEnabled && viewStateRef.current.dossierTab === 'model';
    controls.autoRotateSpeed = 2.0 * turntableSpeed * (turntableReverse ? -1 : 1);
    controls.enabled = toolMode === 'orbit' || toolMode === 'select-part' || toolMode === 'pin-3d';
    controls.addEventListener('start', () => {
      cameraAnimRef.current = null;
      setActiveCameraPreset(null);
    });
    controls.addEventListener('end', () => {
      angleDirtyRef.current = true;
    });
    controlsRef.current = controls;

    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    let loadedV2: THREE.Object3D | null = null;
    let loadedV1: THREE.Object3D | null = null;

    const normalizeAndPosition = (
      root: THREE.Object3D,
      targetHeight: number,
      rotY: number,
      rotYOffset = 0
    ): { centerX: number; size: THREE.Vector3 } => {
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

      const normScale = isCourt ? 3.2 / maxDim : targetHeight / Math.max(rawSize.y, 0.001);
      root.scale.multiplyScalar(normScale);
      root.rotation.y = rotY + rotYOffset;
      root.updateMatrixWorld(true);

      const box = new THREE.Box3();
      root.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.isMesh && m.visible) box.expandByObject(m);
      });
      if (box.isEmpty()) box.setFromObject(root);
      const center = new THREE.Vector3();
      const size = new THREE.Vector3();
      box.getCenter(center);
      box.getSize(size);

      root.position.z -= center.z;
      root.position.y -= box.min.y;
      root.updateMatrixWorld(true);

      return { centerX: center.x, size };
    };

    const loadModels = async () => {
      try {
        await MeshoptDecoder.ready;

        const [v2Result, v1Result] = await Promise.allSettled([
          loader.loadAsync(glbUrl),
          rawGlbUrl ? loader.loadAsync(rawGlbUrl) : Promise.resolve(null),
        ]);
        if (cancelled) return;

        if (v2Result.status !== 'fulfilled' || !v2Result.value) {
          throw new Error('Failed to load primary GLB');
        }

        const root = v2Result.value.scene;
        loadedV2 = root;
        v2RootRef.current = root;

        if (isRawSculpt) {
          const rawClay = new THREE.MeshStandardMaterial({
            color: 0x94a3b8,
            roughness: 0.58,
            metalness: 0.14,
          });
          root.traverse((obj) => {
            const m = obj as THREE.Mesh;
            if (m.isMesh) {
              m.geometry?.computeVertexNormals();
              m.material = rawClay;
            }
          });
        } else if (isBall) {
          try {
            const tex = await new THREE.TextureLoader().loadAsync(
              '/assets/space-hoops/ballskin_c.webp'
            );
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
            // keep default material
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
                  : nm.includes('rim') || nm.includes('hoop') || nm.includes('hazard')
                    ? 0xea580c
                    : nm.includes('board_face') || nm.includes('glass')
                      ? 0x93c5fd
                      : palette[idx++ % palette.length];
              m.material = new THREE.MeshStandardMaterial({
                color,
                roughness: 0.54,
                metalness: 0.28,
              });
            }
          });
        }

        v2OrigMatsRef.current.clear();
        v2OrigVisRef.current.clear();
        root.traverse((obj) => {
          const m = obj as THREE.Mesh;
          if (m.isMesh) {
            v2OrigMatsRef.current.set(m, m.material);
            v2OrigVisRef.current.set(m, m.visible);
          }
        });

        const targetHeight = isMech
          ? 2.15
          : asset.id === 'sh-guard-v2'
            ? 1.86
            : isBall
              ? 1.15
              : 2.1;
        const rotY = isCourt ? Math.PI * 0.16 : Math.PI * 0.12;
        const v2RotYOffset = isRawSculpt ? -Math.PI / 2 : 0;
        const v2Info = normalizeAndPosition(root, targetHeight, rotY, v2RotYOffset);
        const xOffset = humanRef ? 0.14 : 0;
        root.position.x = xOffset - v2Info.centerX;
        v2BaseTransformRef.current = {
          y: root.position.y,
          z: root.position.z,
          rotY: root.rotation.y,
        };
        root.updateMatrixWorld(true);
        scene.add(root);
        setDetectedParts(buildSelectable3DParts(root, isCourt, isBall));

        // Prepare v1 Original model (either real rawGlbPath or clay fallback clone)
        let v1Scene: THREE.Object3D;
        let v1LoadedFromRaw = false;
        if (v1Result.status === 'fulfilled' && v1Result.value) {
          v1Scene = v1Result.value.scene;
          v1LoadedFromRaw = Boolean(rawGlbUrl && rawGlbUrl.includes('-raw.glb'));
        } else {
          v1Scene = root.clone(true);
          v1Scene.position.set(0, 0, 0);
          v1Scene.rotation.set(0, 0, 0);
          v1Scene.scale.set(1, 1, 1);
        }

        const v1ClayMat = new THREE.MeshStandardMaterial({
          color: 0x94a3b8,
          roughness: 0.62,
          metalness: 0.12,
        });
        v1OrigMatsRef.current.clear();
        v1Scene.traverse((obj) => {
          const m = obj as THREE.Mesh;
          if (m.isMesh) {
            if (!m.material || rawGlbUrl) {
              m.geometry?.computeVertexNormals();
              m.material = v1ClayMat;
            } else {
              m.material = v1ClayMat;
            }
            v1OrigMatsRef.current.set(m, m.material);
          }
        });

        const v1RotYOffset = v1LoadedFromRaw ? -Math.PI / 2 : isRawSculpt ? -Math.PI / 2 : 0;
        const v1Info = normalizeAndPosition(v1Scene, targetHeight, rotY, v1RotYOffset);
        v1Scene.position.x = xOffset - v1Info.centerX;
        v1Scene.visible = false;
        v1Scene.updateMatrixWorld(true);
        scene.add(v1Scene);
        loadedV1 = v1Scene;
        v1RootRef.current = v1Scene;

        const spreadX = Math.max(v2Info.size.x * 0.78, isCourt ? 1.7 : 0.84);
        baseOffsetsRef.current = {
          v2CenterX: v2Info.centerX,
          v1CenterX: v1Info.centerX,
          singleOffsetX: xOffset,
          compareSpreadX: spreadX,
        };

        if (humanRef) {
          humanRef.position.set(xOffset - Math.max(v2Info.size.x * 0.72, 0.92), 0, -0.05);
        }

        const finalBox = new THREE.Box3();
        root.traverse((obj) => {
          const m = obj as THREE.Mesh;
          if (m.isMesh && m.visible) finalBox.expandByObject(m);
        });
        if (finalBox.isEmpty()) finalBox.setFromObject(root);

        const finalCenter = new THREE.Vector3();
        const finalSize = new THREE.Vector3();
        finalBox.getCenter(finalCenter);
        finalBox.getSize(finalSize);

        const sphere = new THREE.Sphere();
        finalBox.getBoundingSphere(sphere);

        const fovRad = THREE.MathUtils.degToRad(34);
        const distFactor = isCourt ? 0.88 : isBall ? 1.18 : 1.16;
        const dist = (sphere.radius / Math.sin(fovRad / 2)) * distFactor;
        const elev = isCourt ? 0.42 : 0.15;

        const targetX = humanRef ? finalCenter.x - 0.18 : finalCenter.x;
        const targetY = finalCenter.y - finalSize.y * 0.03;

        camera.position.set(
          targetX + dist * 0.08,
          targetY + dist * elev,
          finalCenter.z + dist * Math.cos(elev)
        );
        controls.target.set(targetX, targetY, finalCenter.z);
        controls.update();
        camera.updateMatrixWorld(true);

        defaultFramingRef.current = {
          pos: camera.position.clone(),
          target: controls.target.clone(),
          center: finalCenter.clone(),
          dist,
        };
        const initialCamSnapshot: CameraSnapshot = {
          pos: [camera.position.x, camera.position.y, camera.position.z],
          target: [controls.target.x, controls.target.y, controls.target.z],
        };

        const focusWorld = new THREE.Vector3(
          finalCenter.x,
          finalBox.min.y + finalSize.y * (isCourt ? 0.55 : isBall ? 0.55 : 0.78),
          finalCenter.z + finalSize.z * 0.18
        );
        const edgeRightWorld = new THREE.Vector3(
          finalCenter.x + finalSize.x * (isCourt ? 0.25 : 0.31),
          finalBox.min.y + finalSize.y * (isCourt ? 0.55 : isBall ? 0.55 : 0.78),
          finalCenter.z + finalSize.z * 0.18
        );
        const edgeTopWorld = new THREE.Vector3(
          finalCenter.x,
          finalBox.min.y + finalSize.y * (isCourt ? 0.74 : isBall ? 0.8 : 0.96),
          finalCenter.z + finalSize.z * 0.18
        );

        const pCenter = focusWorld.clone().project(camera);
        const pRight = edgeRightWorld.clone().project(camera);
        const pTop = edgeTopWorld.clone().project(camera);

        const cx = THREE.MathUtils.clamp((pCenter.x + 1) * 0.5, 0.25, 0.78);
        const cy = THREE.MathUtils.clamp((1 - pCenter.y) * 0.5, 0.22, 0.65);
        const rx = THREE.MathUtils.clamp(Math.abs((pRight.x - pCenter.x) * 0.5) * 1.15, 0.075, 0.15);
        const ry = THREE.MathUtils.clamp(Math.abs((pTop.y - pCenter.y) * 0.5) * 1.05, 0.095, 0.18);

        const defaultStroke: DrawStroke = {
          id: 'default-visor-mark',
          kind: 'preset_callout',
          mode: 'pencil',
          points: [],
          cameraSnapshot: initialCamSnapshot,
          callout: {
            cx,
            cy,
            rx,
            ry,
            label: isMech ? 'Visor + chest trim' : 'Focus area',
          },
        };

        strokesRef.current = [defaultStroke];
        markupHistory.reset([defaultStroke]);

        syncSceneVisuals();
        renderFrame();
        requestAnimationFrame(() => {
          if (cancelled) return;
          renderFrame();
          redrawOverlay([defaultStroke]);
          requestAnimationFrame(() => {
            if (cancelled) return;
            renderFrame();
            redrawOverlay([defaultStroke]);
            const initThumb = captureCompositeSnapshot('init');
            const seededChipName =
              activeMarkupChipNameRef.current || `${asset.id.replace(/^(sh-|ll-)/, '')}-mark.png`;
            recordMarkupView({
              id: defaultStroke.id,
              chipName: seededChipName,
              label: defaultStroke.callout?.label || 'Focus area',
              kind: 'preset_callout',
              camera: initialCamSnapshot,
              thumbnailUrl: initThumb ?? undefined,
            });
            setLoading(false);
            setIs3DReady(true);
          });
        });
      } catch {
        if (cancelled) return;
        setLoadError('The 3D file failed to load or is temporarily unavailable.');
        setLoading(false);
        setIs3DReady(true);
      }
    };

    loadModels();

    let lastFrameTime = performance.now();
    const projVec = new THREE.Vector3();
    let contextLost = false;
    const animate = () => {
      if (cancelled) return;
      if (document.hidden || contextLost) {
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(animate);
      const now = performance.now();
      const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
      lastFrameTime = now;

      const camAnim = cameraAnimRef.current;
      if (camAnim && camAnim.active) {
        const rawT = Math.min(1, (now - camAnim.startTime) / Math.max(1, camAnim.durationMs));
        const ease = 1 - Math.pow(1 - rawT, 3);
        camera.position.lerpVectors(camAnim.fromPos, camAnim.toPos, ease);
        controls.target.lerpVectors(camAnim.fromTarget, camAnim.toTarget, ease);
        if (rawT >= 1) {
          camAnim.active = false;
          cameraAnimRef.current = null;
        }
      }

      const v2 = v2RootRef.current;
      if (v2) {
        const base = v2BaseTransformRef.current;
        const { dossierTab: dTab, animPlaying: playing, animPose } = viewStateRef.current;
        if (dTab === 'animations') {
          if (playing) {
            animPhaseRef.current = (animPhaseRef.current + dt * 3.1) % (Math.PI * 2);
          }
          const t = animPhaseRef.current;
          if (animPose === 'dunk') {
            const jump = Math.max(0, Math.sin(t)) ** 1.35 * 0.42;
            v2.position.y = base.y + jump;
            v2.position.z = base.z + Math.sin(t) * 0.12;
            v2.rotation.set(Math.sin(t) * 0.18, base.rotY + Math.sin(t * 0.5) * 0.12, 0);
          } else if (animPose === 'block') {
            const leap = Math.max(0, Math.sin(t * 1.15)) * 0.34;
            v2.position.y = base.y + leap;
            v2.position.z = base.z;
            v2.rotation.set(-leap * 0.35, base.rotY + Math.sin(t) * 0.22, Math.sin(t) * 0.08);
          } else if (animPose === 'dribble') {
            v2.position.y = base.y + Math.abs(Math.sin(t * 2)) * 0.09;
            v2.position.z = base.z + Math.sin(t) * 0.08;
            v2.rotation.set(0.08, base.rotY + Math.sin(t) * 0.28, Math.sin(t) * 0.12);
          } else if (animPose === 'jumpshot') {
            const arc = Math.max(0, Math.sin(t)) * 0.36;
            v2.position.y = base.y + arc;
            v2.position.z = base.z - arc * 0.16;
            v2.rotation.set(-arc * 0.28, base.rotY, 0);
          } else if (animPose === 'impact') {
            const bounce = Math.abs(Math.sin(t * 1.6)) * 0.28;
            v2.position.y = base.y + bounce;
            v2.position.z = base.z;
            v2.rotation.set(Math.sin(t * 2) * 0.2, base.rotY + t, 0);
          } else {
            // idle / ambient
            v2.position.y = base.y + Math.sin(t) * 0.045;
            v2.position.z = base.z;
            v2.rotation.set(0, base.rotY + Math.sin(t * 0.5) * 0.16, Math.sin(t) * 0.025);
          }
        } else {
          v2.position.y = base.y;
          v2.position.z = base.z;
          v2.rotation.set(0, base.rotY, 0);
        }
      }

      controls.update();
      renderFrame();

      // Project world-space 3D pins to 2D DOM positions (0 React re-renders per frame)
      if (worldPinsRef.current.length > 0 && host) {
        const w = host.clientWidth;
        const h = host.clientHeight;
        worldPinsRef.current.forEach((pin) => {
          const el = pinDomMapRef.current.get(pin.id);
          if (!el) return;
          projVec.set(pin.point[0], pin.point[1], pin.point[2]).project(camera);
          if (projVec.z > 1 || projVec.z < -1) {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          } else {
            const sx = (projVec.x * 0.5 + 0.5) * w;
            const sy = (-projVec.y * 0.5 + 0.5) * h;
            el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
            el.style.opacity = '1';
            el.style.pointerEvents = 'auto';
          }
        });
      }
    };
    const resumeLoop = () => {
      if (cancelled || document.hidden || contextLost || rafId) return;
      lastFrameTime = performance.now();
      rafId = requestAnimationFrame(animate);
    };
    const onVisibilityChange = () => {
      if (!document.hidden) resumeLoop();
    };
    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      contextLost = true;
    };
    const onContextRestored = () => {
      contextLost = false;
      syncSceneVisuals();
      resumeLoop();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);
    animate();

    const resizeObs = new ResizeObserver(() => {
      if (!host || cancelled) return;
      if (host.clientWidth < 10 || host.clientHeight < 10) return;
      const w = Math.max(host.clientWidth, 120);
      const h = Math.max(host.clientHeight, 120);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      redrawOverlay();
    });
    resizeObs.observe(host);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      resizeObs.disconnect();
      cameraAnimRef.current = null;
      defaultFramingRef.current = null;
      disposeSurfaceOverrideMats();
      if (wireOverlayGroupRef.current) {
        wireOverlayGroupRef.current.traverse((obj) => {
          const line = obj as THREE.LineSegments;
          if (line.isLineSegments) {
            line.geometry?.dispose();
            if (Array.isArray(line.material)) line.material.forEach((m) => m.dispose());
            else line.material?.dispose();
          }
        });
        wireOverlayGroupRef.current = null;
      }
      if (bboxHelperRef.current) {
        bboxHelperRef.current.geometry?.dispose();
        (bboxHelperRef.current.material as THREE.Material)?.dispose();
        bboxHelperRef.current = null;
      }
      if (uvCheckerTexRef.current) {
        uvCheckerTexRef.current.dispose();
        uvCheckerTexRef.current = null;
      }
      if (matcapTexRef.current) {
        matcapTexRef.current.dispose();
        matcapTexRef.current = null;
      }
      v2OrigVisRef.current.clear();
      controls.dispose();
      controlsRef.current = null;
      v2RootRef.current = null;
      v1RootRef.current = null;
      humanRefObj.current = null;
      targetBoxGroupRef.current = null;
      shadowLeftRef.current = null;
      shadowRightRef.current = null;
      lightsRef.current = null;
      rendererRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
      const disposeRoot = (r: THREE.Object3D | null) => {
        if (!r) return;
        r.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.geometry?.dispose();
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            mats.forEach((m) => m?.dispose());
          }
        });
      };
      disposeRoot(loadedV2);
      disposeRoot(loadedV1);
      disposeRoot(humanRef);
      if (clayMatRef.current) {
        clayMatRef.current.dispose();
        clayMatRef.current = null;
      }
      if (ghostMatRef.current) {
        ghostMatRef.current.dispose();
        ghostMatRef.current = null;
      }
      shadowPlaneLeft.geometry.dispose();
      shadowMat1.dispose();
      shadowPlaneRight.geometry.dispose();
      shadowMat2.dispose();
      shadowTex.dispose();
      envMap.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [is3DAsset, glbUrl, rawGlbUrl, asset.id, loadAttempt]);

  // Alt+Drag rotates studio lights; right-click tracks drag distance vs clean context menu; Select Part raycasts 3D mesh
  const handleHostPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 2) {
      rightClickStartRef.current = { x: e.clientX, y: e.clientY };
      return;
    }
    if (e.altKey) {
      e.preventDefault();
      e.stopPropagation();
      altLightDragRef.current = { active: true, lastX: e.clientX };
      if (controlsRef.current) controlsRef.current.enabled = false;
      return;
    }
    if (
      is3DAsset &&
      dossierTab === 'model' &&
      (toolMode === 'select-part' || toolMode === 'pin-3d') &&
      !isSideBySidePaused &&
      webglMountRef.current?.contains(e.target as Node)
    ) {
      partPickPointerRef.current = { x: e.clientX, y: e.clientY, down: true };
    }
  };

  // Double-click on 3D mesh focuses orbit pivot onto hit point; double-click on empty viewport resets camera
  const handleViewportDoubleClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!is3DAsset || (dossierTab !== 'model' && dossierTab !== 'animations')) return;
      if (!webglMountRef.current?.contains(e.target as Node)) return;
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      const host = viewportHostRef.current;
      if (!camera || !controls || !host) return;

      const targetRoot =
        activeVersion === 'v1' && !compareEnabled ? v1RootRef.current : v2RootRef.current;
      if (!targetRoot) {
        resetCameraToDefault();
        return;
      }

      const rect = host.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1,
        -((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1
      );
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObject(targetRoot, true).filter((h) => h.object.visible);

      if (hits.length > 0) {
        const hitPoint = hits[0].point.clone();
        const dir = camera.position.clone().sub(controls.target);
        const curDist = dir.length();
        const framingDist = defaultFramingRef.current?.dist ?? curDist;
        const focusDist = Math.max(0.55, Math.min(curDist, framingDist * 0.72));
        if (dir.lengthSq() < 1e-6) dir.set(0.15, 0.15, 1);
        dir.normalize();
        const nextPos = hitPoint.clone().addScaledVector(dir, focusDist);
        setActiveCameraPreset(null);
        setTurntableEnabled(false);
        flyCameraTo(nextPos, hitPoint, 380);
      } else {
        resetCameraToDefault();
      }
    },
    [activeVersion, compareEnabled, dossierTab, flyCameraTo, is3DAsset, resetCameraToDefault]
  );

  // Right-click on 3D viewport opens StudioContextMenu (while allowing right-drag pan cleanly)
  const handleViewportContextMenu = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!is3DAsset || dossierTab !== 'model') return;
      e.preventDefault();
      const start = rightClickStartRef.current;
      rightClickStartRef.current = null;
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) {
        return;
      }
      contextMenu.openMenu(e, { kind: 'viewport' });
    },
    [contextMenu, dossierTab, is3DAsset]
  );

  const handleHostPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wipeDraggingRef.current && viewportHostRef.current) {
      const rect = viewportHostRef.current.getBoundingClientRect();
      const pct = THREE.MathUtils.clamp(((e.clientX - rect.left) / Math.max(rect.width, 1)) * 100, 12, 88);
      setWipePct(pct);
      return;
    }
    if (altLightDragRef.current.active) {
      const dx = e.clientX - altLightDragRef.current.lastX;
      altLightDragRef.current.lastX = e.clientX;
      setLightAzimuth((a) => a + dx * 0.014);
    }
  };

  const handleHostPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    wipeDraggingRef.current = false;
    if (altLightDragRef.current.active) {
      altLightDragRef.current.active = false;
      if (controlsRef.current) {
        controlsRef.current.enabled = toolMode === 'orbit' || toolMode === 'select-part';
      }
      return;
    }

    if (
      partPickPointerRef.current.down &&
      is3DAsset &&
      dossierTab === 'model' &&
      (toolMode === 'select-part' || toolMode === 'pin-3d') &&
      !isSideBySidePaused &&
      v2RootRef.current &&
      cameraRef.current &&
      viewportHostRef.current
    ) {
      const dx = e.clientX - partPickPointerRef.current.x;
      const dy = e.clientY - partPickPointerRef.current.y;
      partPickPointerRef.current.down = false;
      if (Math.hypot(dx, dy) < 6) {
        const rect = viewportHostRef.current.getBoundingClientRect();
        const ndc = new THREE.Vector2(
          ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1,
          -((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1
        );
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(ndc, cameraRef.current);
        const hits = raycaster.intersectObject(v2RootRef.current, true);
        if (hits.length > 0) {
          const hit = hits[0];
          const hitMesh = hit.object as THREE.Mesh;
          const point = hit.point;
          if (toolMode === 'pin-3d') {
            const camSnap = getCurrentCameraSnapshot();
            if (camSnap) {
              setPendingPinDraft({
                point: [point.x, point.y, point.z],
                camera: camSnap,
                screenX: Math.min(Math.max(e.clientX - rect.left, 90), rect.width - 210),
                screenY: Math.min(Math.max(e.clientY - rect.top, 60), rect.height - 130),
                note: '',
              });
            }
            return;
          }
          // Prefer tight anatomical zone when available, otherwise exact multi-mesh hit
          const zoneHits = detectedParts
            .filter((p) => p.kind === 'zone' && p.box.containsPoint(point))
            .sort((a, b) => {
              const sa = new THREE.Vector3();
              const sb = new THREE.Vector3();
              a.box.getSize(sa);
              b.box.getSize(sb);
              return sa.x * sa.y * sa.z - sb.x * sb.y * sb.z;
            });
          const byMesh = detectedParts.find(
            (p) => p.kind === 'mesh' && p.meshUuid === hitMesh.uuid
          );
          const matchedPart = zoneHits[0] ?? byMesh;
          if (matchedPart) {
            togglePartSelection(matchedPart, e.shiftKey);
          } else {
            // Custom 3D target point centered right where the user clicked
            const p = hit.point;
            const customPart: Selectable3DPart = {
              id: 'custom-click-spot',
              label: 'Clicked Spot',
              kind: 'custom-point',
              meshName: hitMesh.name || 'SurfaceHit',
              box: new THREE.Box3().setFromCenterAndSize(p, new THREE.Vector3(0.42, 0.42, 0.42)),
            };
            setDetectedParts((prev) => [
              ...prev.filter((item) => item.id !== 'custom-click-spot'),
              customPart,
            ]);
            setSelectedPartIds(['custom-click-spot']);
            upsertPartChipInChat(customPart);
          }
        }
      }
    } else {
      partPickPointerRef.current.down = false;
    }
  };

  // Pointer handlers for Draw / Arrow / Box / Pin over the frozen 3D viewport
  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>): NormPoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: THREE.MathUtils.clamp((e.clientX - rect.left) / Math.max(rect.width, 1), 0, 1),
      y: THREE.MathUtils.clamp((e.clientY - rect.top) / Math.max(rect.height, 1), 0, 1),
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (toolMode === 'orbit' || toolMode === 'select-part' || toolMode === 'pin-3d' || e.altKey) return;
    const pt = getNormalizedPoint(e);

    if (toolMode === 'pencil' && markupShape === 'pin') {
      const existingPins = strokesRef.current.filter((s) => s.kind === 'pin').length;
      const camSnap = is3DAsset ? getCurrentCameraSnapshot() ?? undefined : undefined;
      const pinStroke: DrawStroke = {
        id: `pin-${Date.now()}`,
        kind: 'pin',
        mode: 'pencil',
        points: [pt],
        pinNumber: existingPins + 1,
        cameraSnapshot: camSnap,
      };
      const next = [...strokesRef.current, pinStroke];
      strokesRef.current = next;
      markupHistory.commit(next, `Add pin #${existingPins + 1}`);
      redrawOverlay(next);
      requestAnimationFrame(() => captureCompositeSnapshot('stroke'));
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    const kind: DrawStroke['kind'] =
      toolMode === 'silhouette'
        ? 'freehand'
        : markupShape === 'circle'
          ? 'circle'
          : markupShape === 'arrow'
            ? 'arrow'
            : markupShape === 'box'
              ? 'box'
              : 'freehand';

    const camSnap = is3DAsset ? getCurrentCameraSnapshot() ?? undefined : undefined;
    const nextStroke: DrawStroke = {
      id: `stroke-${Date.now()}`,
      kind,
      mode: toolMode,
      points: [pt],
      cameraSnapshot: camSnap,
    };
    drawingStrokeRef.current = nextStroke;
    redrawOverlay([...strokesRef.current, nextStroke]);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingStrokeRef.current) return;
    const pt = getNormalizedPoint(e);
    const cur = drawingStrokeRef.current;

    if (cur.kind === 'circle' || cur.kind === 'arrow' || cur.kind === 'box') {
      cur.points = [cur.points[0], pt];
      redrawOverlay([...strokesRef.current, cur]);
      return;
    }

    const prevPt = cur.points[cur.points.length - 1];
    if (prevPt && Math.hypot(pt.x - prevPt.x, pt.y - prevPt.y) < 0.0025) return;
    cur.points.push(pt);
    redrawOverlay([...strokesRef.current, cur]);
  };

  const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const cur = drawingStrokeRef.current;
    if (!cur) return;
    drawingStrokeRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (cur.points.length >= 2) {
      const next = [...strokesRef.current, cur];
      strokesRef.current = next;
      markupHistory.commit(next, 'Add markup');
      redrawOverlay(next);
      requestAnimationFrame(() => captureCompositeSnapshot('stroke'));
    } else {
      redrawOverlay(strokesRef.current);
    }
  };

  const handleUndo = useCallback(() => {
    markupHistory.undo();
  }, [markupHistory]);

  const handleRedo = useCallback(() => {
    markupHistory.redo();
  }, [markupHistory]);

  const handleClear = useCallback(() => {
    if (strokesRef.current.length === 0) return;
    strokesRef.current = [];
    markupHistory.commit([], 'Clear markups');
    redrawOverlay([]);
    requestAnimationFrame(() => captureCompositeSnapshot('stroke'));
  }, [captureCompositeSnapshot, markupHistory, redrawOverlay]);

  const handleToggleIsolatePart = useCallback(
    (part: Selectable3DPart) => {
      setIsolatedPartId((cur) => {
        const nextId = cur === part.id ? null : part.id;
        if (nextId) {
          setSelectedPartIds([part.id]);
          focusCameraOnPart(part);
        }
        return nextId;
      });
    },
    [focusCameraOnPart]
  );

  const handleQueueFixForPart = useCallback(
    (part: Selectable3DPart) => {
      const sixView = renderSixViewDataUrl([part]);
      onAddToReviewQueue({
        targetId: asset.id,
        targetName: `${asset.name} · ${part.label}`,
        tab: 'gallery',
        note: `Fix and refine ${part.label}${part.meshName ? ` (${part.meshName})` : ''} on ${asset.name}.`,
        attachments: [
          {
            name: `${asset.id}-${part.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`,
            previewUrl: sixView || capturedSnapshotUrl,
          },
        ],
        action: 'request-change',
      });
      setQueueConfirm('note');
      window.setTimeout(() => setQueueConfirm(null), 2000);
    },
    [asset.id, asset.name, capturedSnapshotUrl, onAddToReviewQueue, renderSixViewDataUrl]
  );

  const handlePromptChipFlyToCapture = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!is3DAsset || currentSavedMarkupViews.length === 0) return;
      const target = e.target as HTMLElement | null;
      const chipEl = target?.closest<HTMLElement>('[contenteditable="false"]');
      if (!chipEl) return;
      const chipText = (chipEl.textContent || '').trim();
      const matched = currentSavedMarkupViews.find(
        (v) => chipText.includes(v.chipName) || chipText.includes(v.label)
      );
      if (matched) {
        flyToMarkupView(matched);
      }
    },
    [currentSavedMarkupViews, flyToMarkupView, is3DAsset]
  );

  const isolatedPart = useMemo(
    () => (isolatedPartId ? detectedParts.find((p) => p.id === isolatedPartId) ?? null : null),
    [detectedParts, isolatedPartId]
  );

  const contextMenuTitle = useMemo(() => {
    const t = contextMenu.state.target;
    if (!t) return undefined;
    if (t.kind === 'part') return t.part.label;
    return `${asset.name} · 3D Viewport`;
  }, [asset.name, contextMenu.state.target]);

  const contextMenuItems = useMemo<ContextMenuItem[]>(() => {
    const t = contextMenu.state.target;
    if (!t) return [];
    if (t.kind === 'part') {
      const part = t.part;
      const isSolo = isolatedPartId === part.id;
      return [
        {
          id: 'part-focus',
          label: 'Focus Camera on Part',
          icon: <Focus className="w-3.5 h-3.5" />,
          onSelect: () => {
            setSelectedPartIds((prev) => (prev.includes(part.id) ? prev : [...prev, part.id]));
            focusCameraOnPart(part);
          },
        },
        {
          id: 'part-isolate',
          label: isSolo ? 'Show All Parts' : 'Isolate / Solo Part',
          icon: <Eye className="w-3.5 h-3.5" />,
          onSelect: () => handleToggleIsolatePart(part),
        },
        {
          id: 'part-mention',
          label: 'Add Part Mention to Prompt',
          icon: <MessageSquarePlus className="w-3.5 h-3.5" />,
          dividerBefore: true,
          onSelect: () => {
            setSelectedPartIds((prev) => (prev.includes(part.id) ? prev : [...prev, part.id]));
            upsertPartChipInChat(part);
            focusPromptEditor();
          },
        },
        {
          id: 'part-queue-fix',
          label: 'Queue Fix for Part',
          icon: <Wrench className="w-3.5 h-3.5" />,
          onSelect: () => handleQueueFixForPart(part),
        },
      ];
    }

    // 3D viewport context menu
    return [
      {
        id: 'vp-reset-cam',
        label: 'Reset Camera',
        icon: <Compass className="w-3.5 h-3.5" />,
        shortcut: 'Shift+R',
        onSelect: () => resetCameraToDefault(),
      },
      {
        id: 'vp-turntable',
        label: turntableEnabled ? 'Stop Turntable' : 'Toggle Turntable',
        icon: <RotateCw className="w-3.5 h-3.5" />,
        shortcut: 'T',
        onSelect: () => setTurntableEnabled((v) => !v),
      },
      ...SURFACE_INSPECT_MODES.map((m, idx) => ({
        id: `vp-surface-${m.id}`,
        label: surfaceMode === m.id ? `${m.label} (Active)` : m.label,
        icon:
          surfaceMode === m.id ? (
            <Check className="w-3.5 h-3.5 text-emerald-500" />
          ) : (
            <SlidersHorizontal className="w-3.5 h-3.5 opacity-70" />
          ),
        dividerBefore: idx === 0,
        sectionLabel: idx === 0 ? 'Switch Surface View' : undefined,
        onSelect: () => {
          setSurfaceMode(m.id);
          if (m.id !== 'lit') setShadingMode('normal');
        },
      })),
      {
        id: 'vp-capture',
        label: 'Capture Snapshot to Prompt',
        icon: <Camera className="w-3.5 h-3.5" />,
        dividerBefore: true,
        onSelect: () => {
          captureCompositeSnapshot('capture');
        },
      },
      {
        id: 'vp-clear-markups',
        label: 'Clear Markups',
        icon: <Trash2 className="w-3.5 h-3.5" />,
        danger: true,
        disabled: strokes.length === 0,
        onSelect: () => handleClear(),
      },
    ];
  }, [
    captureCompositeSnapshot,
    contextMenu.state.target,
    focusCameraOnPart,
    focusPromptEditor,
    handleClear,
    handleQueueFixForPart,
    handleToggleIsolatePart,
    isolatedPartId,
    resetCameraToDefault,
    strokes.length,
    surfaceMode,
    turntableEnabled,
    upsertPartChipInChat,
  ]);

  const handleSetV1AsActive = () => {
    setPromotedVersion('v1');
    setSetActiveFlash(true);
    window.setTimeout(() => setSetActiveFlash(false), 2400);
    onAddToReviewQueue({
      targetId: asset.id,
      targetName: asset.name,
      tab: 'gallery',
      note: `Set v1 Original as active for ${asset.name} (keep v2 safely backed up)`,
      attachments: [{ name: `${asset.id}-v1-active.png`, previewUrl: capturedSnapshotUrl }],
      action: 'revert',
    });
  };

  const handleQueueNote = () => {
    const plainText = promptSegments
      .map((s) => (s.type === 'media' ? `[${s.mediaName}]` : s.text || ''))
      .join('')
      .trim();
    const attachments = promptSegments
      .filter((s) => s.type === 'media' && s.mediaName)
      .map((s) => ({ name: s.mediaName!, previewUrl: s.mediaUrl }));

    if (sixViewSheetUrl && !attachments.some((a) => a.name.endsWith('-6views.png'))) {
      attachments.push({
        name: `${asset.id}-focus-6views.png`,
        previewUrl: sixViewSheetUrl,
      });
    }

    const partPrefix =
      selectedParts.length > 0
        ? `[Target 3D Parts: ${selectedParts
            .map((p) => (p.meshName ? `${p.label} (${p.meshName})` : p.label))
            .join(', ')} · Region: ${regionScale}] `
        : '';

    onAddToReviewQueue({
      targetId: asset.id,
      targetName: asset.name,
      tab: 'gallery',
      note: `${partPrefix}${plainText || `Update ${asset.name} from 3D inspector`}`,
      attachments:
        attachments.length > 0
          ? attachments
          : [{ name: 'captured-3d-angle.png', previewUrl: capturedSnapshotUrl }],
      action: 'note',
    });
    setQueueConfirm('note');
    window.setTimeout(() => setQueueConfirm(null), 2200);
  };

  const handleRevert = () => {
    onAddToReviewQueue({
      targetId: asset.id,
      targetName: asset.name,
      tab: 'gallery',
      note: `Revert ${asset.name} back to the original v1 version`,
      attachments: [{ name: `${asset.id}-snapshot.png`, previewUrl: capturedSnapshotUrl }],
      action: 'revert',
    });
    setQueueConfirm('revert');
    window.setTimeout(() => setQueueConfirm(null), 2200);
  };

  const panelBg = darkMode ? 'bg-[#0f141e] border-[#1f2937]' : 'bg-[#ffffff] border-[#e5e7eb]';
  const viewportBg = darkMode ? 'bg-[#111827]' : 'bg-[#f2f4f7]';
  const inkPrimary = darkMode ? 'text-[#f3f4f6]' : 'text-[#111827]';
  const inkSecondary = darkMode ? 'text-[#94a3b8]' : 'text-[#4b5563]';
  const inkMuted = darkMode ? 'text-slate-300' : 'text-[#6b7280]';
  const hairline = darkMode ? 'border-[#1f2937]' : 'border-[#e5e7eb]';
  const wellCls = darkMode
    ? 'bg-slate-800/80 border-slate-700'
    : 'bg-[#f8f9fb] border-[#e5e7eb]';

  const metaLine = !is3DAsset
    ? `${asset.version} · 2D Artwork · ${asset.purpose || 'Visual asset'}`
    : isMech
      ? `${promotedVersion} · 2.15 m · Ready for 1v1`
      : `${asset.version} · ${asset.purpose || '3D model'}`;

  const scaleSummary = !is3DAsset
    ? asset.scaleNote || '2D Asset Frame'
    : isMech
      ? '2.15 m (vs 1.7m human scale)'
      : asset.id === 'sh-guard-v2'
        ? '1.86 m (vs 1.7m human scale)'
        : isCourt
          ? '3.05 m hoop height'
          : isBall
            ? 'Standard basketball size'
            : 'Matched to roster';

  const segBtn = (active: boolean) =>
    `px-2 py-0.5 rounded-md text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
      active
        ? darkMode
          ? 'bg-slate-700 text-white font-medium'
          : 'bg-white text-[#111827] font-medium shadow-2xs ring-1 ring-[#e5e7eb]'
        : darkMode
          ? 'text-slate-400 hover:text-slate-200'
          : 'text-[#6b7280] hover:text-[#111827]'
    }`;

  const pillBtn = (active: boolean) =>
    `inline-flex items-center gap-1 h-8 px-2 rounded-full text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#111827] ${
      active
        ? darkMode
          ? 'bg-[#f3f4f6] text-[#111827]'
          : 'bg-[#111827] text-white'
        : darkMode
          ? 'text-[#cbd5e1] hover:bg-white/10 hover:text-white'
          : 'text-[#374151] hover:bg-[#f3f4f6] hover:text-[#111827]'
    }`;

  const isSideBySidePaused =
    is3DAsset && compareEnabled && compareLayout === 'side-by-side' && !holdingOld;
  const showDrawingDock = toolMode === 'pencil' && !isSideBySidePaused;
  const showPartsOutliner = is3DAsset && dossierTab === 'model' && !isSideBySidePaused && partsTreeOpen;
  const filteredZoneParts = useMemo(() => {
    const q = partsSearch.trim().toLowerCase();
    return detectedParts.filter(
      (p) => p.kind !== 'mesh' && (!q || p.label.toLowerCase().includes(q))
    );
  }, [detectedParts, partsSearch]);
  const filteredMeshParts = useMemo(() => {
    const q = partsSearch.trim().toLowerCase();
    return detectedParts.filter(
      (p) =>
        p.kind === 'mesh' &&
        (!q || p.label.toLowerCase().includes(q) || (p.meshName || '').toLowerCase().includes(q))
    );
  }, [detectedParts, partsSearch]);
  const versionOptions: { id: ModelVersion; code: string; label: string; note: string }[] = [
    { id: 'v2', code: 'v2', label: 'Current', note: 'Active refined build' },
    { id: 'v1', code: 'v1', label: 'Original', note: 'Saved baseline backup' },
  ];
  const currentVersionOption =
    versionOptions.find((v) => v.id === activeVersion) ?? versionOptions[0];
  const showLiveStageHost =
    dossierTab === 'model' || (dossierTab === 'animations' && is3DAsset);

  const anim2DTransform = (() => {
    const rad = (animProgress / 100) * Math.PI * 2;
    const pose = selectedAnim?.pose ?? 'idle';
    if (pose === 'walk') {
      const y = -Math.abs(Math.sin(rad * 2)) * 10;
      const rot = Math.sin(rad * 2) * 4.5;
      return `translateY(${y.toFixed(1)}px) rotate(${rot.toFixed(1)}deg)`;
    }
    if (pose === 'lantern') {
      const y = -Math.max(0, Math.sin(rad)) * 14;
      const scale = 1 + Math.max(0, Math.sin(rad)) * 0.05;
      return `translateY(${y.toFixed(1)}px) scale(${scale.toFixed(3)})`;
    }
    if (pose === 'attack' || pose === 'impact') {
      const x = Math.sin(rad) * 14;
      const rot = Math.sin(rad) * 7;
      return `translateX(${x.toFixed(1)}px) rotate(${rot.toFixed(1)}deg)`;
    }
    const y = Math.sin(rad) * 5;
    return `translateY(${y.toFixed(1)}px)`;
  })();

  const animCurrentFrame = selectedAnim
    ? Math.max(1, Math.min(selectedAnim.frames, Math.round((animProgress / 100) * selectedAnim.frames) + 1))
    : 1;

  return (
    <div
      data-3d-ready={is3DReady ? 'true' : 'false'}
      className={`flex h-full w-full min-w-0 overflow-hidden ${panelBg}`}
    >
      {/* Left ~65% — Unified Entity Dossier (1. Model/Look · 2. Animations · 3. Sounds & Voice · 4. Same Scene) */}
      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden">
        {/* TOP ENTITY DOSSIER SUB-TAB STRIP */}
        <div
          className={`shrink-0 border-b px-3.5 py-2 flex items-center justify-between gap-2 overflow-x-auto ${
            darkMode ? 'bg-slate-950 border-[#1f2937]' : 'bg-[#f8f9fb] border-[#e5e7eb]'
          }`}
        >
          <div
            role="tablist"
            aria-label="Entity dossier sections"
            className={`inline-flex items-center p-0.5 rounded-lg border shrink-0 ${wellCls}`}
          >
            {(
              [
                { id: 'model', label: '1. Model / Look', icon: is3DAsset ? Box : Layers },
                {
                  id: 'animations',
                  label: '2. Animations',
                  icon: Film,
                  count: entityAnimations.length,
                },
                {
                  id: 'sounds',
                  label: '3. Sounds & Voice',
                  icon: Volume2,
                  count: entitySounds.length,
                },
                {
                  id: 'scene',
                  label: '4. Same Scene',
                  icon: MapPin,
                  count: sameSceneSiblings.total,
                },
              ] as {
                id: DossierTab;
                label: string;
                icon: React.ComponentType<{ className?: string }>;
                count?: number;
              }[]
            ).map((tab) => {
              const Icon = tab.icon;
              const active = dossierTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setDossierTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? darkMode
                        ? 'bg-slate-700 text-white shadow-2xs'
                        : 'bg-white text-[#111827] shadow-2xs ring-1 ring-[#e5e7eb]'
                      : darkMode
                        ? 'text-slate-400 hover:text-slate-100'
                        : 'text-[#4b5563] hover:text-[#111827]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0 opacity-85" />
                  <span>{tab.label}</span>
                  {typeof tab.count === 'number' && (
                    <span
                      className={`text-[10.5px] tabular-nums px-1.5 py-0.2 rounded-full ${
                        active
                          ? darkMode
                            ? 'bg-slate-600 text-slate-100'
                            : 'bg-[#f3f4f6] text-[#111827]'
                          : darkMode
                            ? 'bg-slate-800/80 text-slate-400'
                            : 'bg-[#eceef2] text-[#6b7280]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {asset.id !== propAsset.id && (
              <button
                type="button"
                onClick={() => handleInspectSibling(propAsset)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  darkMode
                    ? 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800'
                    : 'bg-white border-[#e5e7eb] text-[#374151] hover:text-[#111827] hover:bg-[#f3f4f6]'
                }`}
              >
                <ArrowLeft className="w-3 h-3" />
                <span>Back to {propAsset.name}</span>
              </button>
            )}
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-medium whitespace-nowrap ${
                darkMode
                  ? 'bg-slate-900 border-slate-800 text-slate-300'
                  : 'bg-white border-[#e5e7eb] text-[#4b5563]'
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>{entityZoneLabels[0]}</span>
            </span>
          </div>
        </div>

        {/* TOP INSPECTOR BAR (Model / Look controls only) */}
        {dossierTab === 'model' &&
          (is3DAsset ? (
            <div
              className={`shrink-0 border-b px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 relative z-30 ${panelBg}`}
            >
              <div className="flex items-center gap-2 shrink-0">
                {/* Scalable Version Dropdown (cleanly handles 2..50+ versions without toolbar overflow) */}
                <div ref={versionMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setVersionMenuOpen((v) => !v)}
                    aria-haspopup="listbox"
                    aria-expanded={versionMenuOpen}
                    title="Switch asset version (scales to any number of versions)"
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      !compareEnabled
                        ? darkMode
                          ? 'bg-slate-800 border-slate-700 text-slate-100 hover:bg-slate-700'
                          : 'bg-white border-[#d1d5db] text-[#111827] hover:bg-[#f8f9fb] shadow-2xs'
                        : darkMode
                          ? 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                          : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#4b5563] hover:bg-white'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    <span className="tabular-nums font-semibold">{currentVersionOption.code}</span>
                    <span className={inkMuted}>{currentVersionOption.label}</span>
                    <ChevronDown className="w-3 h-3 opacity-70" />
                  </button>

                  {versionMenuOpen && (
                    <div
                      role="listbox"
                      aria-label="Model versions"
                      className={`absolute left-0 top-full mt-1.5 w-52 max-h-56 overflow-y-auto rounded-xl border p-1 z-40 ${
                        darkMode
                          ? 'bg-[#0f141e] border-[#253046] shadow-[0_12px_28px_rgba(0,0,0,0.55)]'
                          : 'bg-white border-[#e5e7eb] shadow-[0_10px_24px_rgba(17,24,39,0.12)]'
                      }`}
                    >
                      <div
                        className={`px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider ${inkMuted}`}
                      >
                        Saved Versions ({versionOptions.length})
                      </div>
                      {versionOptions.map((ver) => {
                        const isSelected = !compareEnabled && activeVersion === ver.id;
                        return (
                          <button
                            key={ver.id}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => {
                              setActiveVersion(ver.id);
                              setCompareEnabled(false);
                              setVersionMenuOpen(false);
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left text-[12px] transition-colors cursor-pointer ${
                              isSelected
                                ? darkMode
                                  ? 'bg-slate-800 text-white font-medium'
                                  : 'bg-[#f3f4f6] text-[#111827] font-medium'
                                : darkMode
                                  ? 'text-slate-300 hover:bg-slate-800/60'
                                  : 'text-[#374151] hover:bg-[#f8f9fb]'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="tabular-nums font-semibold">{ver.code}</span>
                                <span>{ver.label}</span>
                              </div>
                              <div className={`text-[10.5px] truncate ${inkMuted}`}>{ver.note}</div>
                            </div>
                            {isSelected && <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Compare Toggle */}
                <button
                  type="button"
                  onClick={() => setCompareEnabled((v) => !v)}
                  aria-pressed={compareEnabled}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    compareEnabled
                      ? darkMode
                        ? 'bg-white text-slate-900 border-white'
                        : 'bg-[#111827] text-white border-[#111827]'
                      : darkMode
                        ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                        : 'bg-white border-[#e5e7eb] text-[#374151] hover:bg-[#f8f9fb]'
                  }`}
                >
                  <Columns2 className="w-3.5 h-3.5" />
                  <span>Compare</span>
                </button>

                {/* Compare Sub-modes: Side-by-Side | Wipe | Ghost */}
                {compareEnabled && (
                  <div className={`flex items-center p-0.5 rounded-lg border ${wellCls}`}>
                    {(
                      [
                        { id: 'side-by-side', label: 'Side-by-Side' },
                        { id: 'wipe', label: 'Wipe' },
                        { id: 'ghost', label: 'Ghost' },
                      ] as { id: CompareLayout; label: string }[]
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setCompareLayout(m.id)}
                        className={segBtn(compareLayout === m.id)}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                )}

                {/* Hold: Old (B) */}
                <button
                  type="button"
                  onPointerDown={() => setHoldingOld(true)}
                  onPointerUp={() => setHoldingOld(false)}
                  onPointerLeave={() => setHoldingOld(false)}
                  onPointerCancel={() => setHoldingOld(false)}
                  title="Press and hold (or hold B key) to preview v1 Original"
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap select-none ${
                    holdingOld
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : darkMode
                        ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                        : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-white'
                  }`}
                >
                  <Eye className="w-3 h-3" />
                  <span>Hold: Old (B)</span>
                </button>

                {/* Non-destructive Set as Active when viewing v1 */}
                {!compareEnabled && activeVersion === 'v1' && (
                  <button
                    type="button"
                    onClick={handleSetV1AsActive}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      setActiveFlash
                        ? 'bg-emerald-600 text-white'
                        : darkMode
                          ? 'bg-white text-slate-900 hover:bg-slate-200'
                          : 'bg-[#111827] text-white hover:bg-[#1f2937]'
                    }`}
                  >
                    <Check className="w-3 h-3" />
                    <span>{setActiveFlash ? 'v1 Active (v2 saved)' : 'Set as Active'}</span>
                  </button>
                )}
              </div>

              {/* Right: Lens FOV + Surface + Bounds + Bg Tone + Turntable + Snapshot/Pin + Lighting */}
              <div className="flex items-center gap-1.5 flex-wrap justify-end">
                <ScrubNumberInput
                  label="Lens"
                  value={cameraFov}
                  min={20}
                  max={75}
                  step={1}
                  defaultValue={35}
                  unit="°"
                  darkMode={darkMode}
                  onChange={setCameraFov}
                  compact
                />

                {/* Surface / Diagnostic Dropdown */}
                <div ref={surfaceMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setSurfaceMenuOpen((v) => !v)}
                    aria-expanded={surfaceMenuOpen}
                    title="Surface & diagnostic overlays (UV Checker, MatCap, Wire+Shaded)"
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      surfaceMode !== 'lit'
                        ? darkMode
                          ? 'bg-indigo-950/80 border-indigo-400 text-indigo-200'
                          : 'bg-indigo-50 border-indigo-500 text-indigo-800'
                        : darkMode
                        ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                        : 'bg-white border-[#e5e7eb] text-[#374151] hover:bg-[#f8f9fb]'
                    }`}
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    <span>
                      {SURFACE_INSPECT_MODES.find((m) => m.id === surfaceMode)?.label ?? 'Surface'}
                    </span>
                    <ChevronDown className="w-3 h-3 opacity-70" />
                  </button>
                  {surfaceMenuOpen && (
                    <div
                      className={`absolute right-0 top-full mt-1.5 w-52 rounded-xl border p-1 z-40 ${
                        darkMode
                          ? 'bg-[#0f141e] border-[#253046] shadow-[0_12px_28px_rgba(0,0,0,0.55)]'
                          : 'bg-white border-[#e5e7eb] shadow-[0_10px_24px_rgba(17,24,39,0.12)]'
                      }`}
                    >
                      {SURFACE_INSPECT_MODES.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setSurfaceMode(m.id);
                            if (m.id !== 'lit') setShadingMode('normal');
                            setSurfaceMenuOpen(false);
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left text-[11.5px] transition-colors cursor-pointer ${
                            surfaceMode === m.id
                              ? darkMode
                                ? 'bg-slate-800 text-white font-semibold'
                                : 'bg-[#f3f4f6] text-[#111827] font-semibold'
                              : darkMode
                              ? 'text-slate-300 hover:bg-slate-800/60'
                              : 'text-[#374151] hover:bg-[#f8f9fb]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div>{m.label}</div>
                            <div className={`text-[10px] truncate ${inkMuted}`}>{m.description}</div>
                          </div>
                          {surfaceMode === m.id && (
                            <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Marmoset / Substance Quick PBR Channel Solo (Shift+1..6) + Light Yaw indicator */}
                <div
                  role="group"
                  aria-label="PBR Channel Solo Inspector"
                  className={`hidden xl:inline-flex items-center p-0.5 rounded-lg border ${
                    darkMode ? 'bg-slate-800/80 border-slate-700' : 'bg-[#f8f9fb] border-[#e5e7eb]'
                  }`}
                >
                  {(
                    [
                      { id: 'lit', label: 'Lit', keyHint: '1' },
                      { id: 'base-color', label: 'Albedo', keyHint: '2' },
                      { id: 'surface-detail', label: 'Normal', keyHint: '3' },
                      { id: 'shine', label: 'Rough', keyHint: '4' },
                      { id: 'metal', label: 'Metal', keyHint: '5' },
                      { id: 'wire-shaded', label: 'Wire', keyHint: '6' },
                    ] as { id: SurfaceInspectMode; label: string; keyHint: string }[]
                  ).map((ch) => {
                    const active = surfaceMode === ch.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        aria-pressed={active}
                        title={`Solo ${ch.label} channel (Shift+${ch.keyHint})`}
                        onClick={() => {
                          setSurfaceMode(ch.id);
                          if (ch.id !== 'lit') setShadingMode('normal');
                        }}
                        className={`px-1.5 py-0.5 rounded text-[10.5px] font-medium cursor-pointer transition-colors ${
                          active
                            ? 'bg-indigo-500 text-white font-semibold'
                            : darkMode
                              ? 'text-slate-300 hover:text-white'
                              : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {ch.label}
                      </button>
                    );
                  })}
                </div>

                {/* Bounding Box Toggle */}
                <button
                  type="button"
                  onClick={() => setShowBoundingBox((v) => !v)}
                  aria-pressed={showBoundingBox}
                  title="Show 3D bounding box & dimensions (W × H × D)"
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    showBoundingBox
                      ? darkMode
                        ? 'bg-indigo-950/80 border-indigo-400 text-indigo-200'
                        : 'bg-indigo-50 border-indigo-500 text-indigo-800'
                      : darkMode
                      ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                      : 'bg-white border-[#e5e7eb] text-[#374151] hover:bg-[#f8f9fb]'
                  }`}
                >
                  <Box className="w-3 h-3" />
                  <span>Bounds</span>
                </button>

                {/* Background Tone Switcher */}
                <div
                  role="group"
                  aria-label="Background tone"
                  className={`flex items-center p-0.5 rounded-lg border shrink-0 ${wellCls}`}
                >
                  {(
                    [
                      { id: 'light', label: 'Light' },
                      { id: 'mid-gray', label: 'Gray' },
                      { id: 'black', label: 'Black' },
                      { id: 'sky', label: 'Sky' },
                    ] as { id: BgTonePreset; label: string }[]
                  ).map((tone) => (
                    <button
                      key={tone.id}
                      type="button"
                      onClick={() => setBgTone((curr) => (curr === tone.id ? 'auto' : tone.id))}
                      title={`Backdrop: ${tone.label}`}
                      className={segBtn(bgTone === tone.id)}
                    >
                      {tone.label}
                    </button>
                  ))}
                </div>

                {/* Turntable Toggle + Speed + Reverse */}
                <div className={`flex items-center p-0.5 rounded-lg border shrink-0 ${wellCls}`}>
                  <button
                    type="button"
                    onClick={() => setTurntableEnabled((v) => !v)}
                    aria-pressed={turntableEnabled}
                    title="Toggle 360° Turntable (T)"
                    className={`inline-flex items-center gap-1 ${segBtn(turntableEnabled)}`}
                  >
                    <RotateCw className="w-3 h-3" />
                    <span>Spin</span>
                  </button>
                  {turntableEnabled && (
                    <>
                      {([0.5, 1, 2] as TurntableSpeed[]).map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => setTurntableSpeed(spd)}
                          className={segBtn(turntableSpeed === spd)}
                        >
                          {spd}×
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setTurntableReverse((r) => !r)}
                        title="Reverse turntable direction"
                        aria-pressed={turntableReverse}
                        className={segBtn(turntableReverse)}
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                    </>
                  )}
                </div>

                {/* Lighting Preset Pill (Studio | Day | Night) */}
                <div
                  title="Alt+Drag to rotate light"
                  className={`flex items-center p-0.5 rounded-lg border shrink-0 ${wellCls}`}
                >
                  {(
                    [
                      { id: 'studio', label: 'Studio', icon: Lamp },
                      { id: 'day', label: 'Day', icon: Sun },
                      { id: 'night', label: 'Night', icon: Moon },
                    ] as {
                      id: LightingPreset;
                      label: string;
                      icon: React.ComponentType<{ className?: string }>;
                    }[]
                  ).map((preset) => {
                    const Icon = preset.icon;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setLightingPreset(preset.id)}
                        title="Alt+Drag to rotate light"
                        className={`inline-flex items-center gap-1 ${segBtn(lightingPreset === preset.id)}`}
                      >
                        <Icon className="w-3 h-3 opacity-80" />
                        <span>{preset.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* 1-Click Hero PNG Snapshot & Pin Floating Ref */}
                <button
                  type="button"
                  onClick={() => {
                    renderFrame();
                    const url = rendererRef.current?.domElement.toDataURL('image/png');
                    if (url) downloadDataUrlPng(`${asset.id}-3d-view.png`, url);
                  }}
                  title="Download clean PNG snapshot of this exact 3D angle"
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    darkMode
                      ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                      : 'bg-white border-[#e5e7eb] text-[#374151] hover:bg-[#f8f9fb]'
                  }`}
                >
                  <Download className="w-3 h-3" />
                  <span>PNG</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    renderFrame();
                    const url = rendererRef.current?.domElement.toDataURL('image/png') || asset.image;
                    if (url) pinFloatingReference(url, asset.name);
                  }}
                  title="Pin this 3D angle as a floating reference window across tabs"
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    darkMode
                      ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                      : 'bg-white border-[#e5e7eb] text-[#374151] hover:bg-[#f8f9fb]'
                  }`}
                >
                  <Pin className="w-3 h-3" />
                  <span>Pin Ref</span>
                </button>
              </div>

              {/* Optional Humanoit 3D Human Character Editor link (characters only) */}
              {asset.entityKind === 'character' && (
                <a
                  href="http://localhost:5848/editor"
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Optional: sculpt body/face/hair/clothes & export rigged .glb in Humanoit (github.com/azakhary/humanoit)"
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors whitespace-nowrap ${
                    darkMode
                      ? 'bg-slate-800 border-slate-700 text-slate-200 hover:border-indigo-400 hover:text-white'
                      : 'bg-white border-[#e5e7eb] text-[#374151] hover:border-indigo-300 hover:text-indigo-700'
                  }`}
                >
                  <span>Edit in Humanoit</span>
                  <span aria-hidden="true">↗</span>
                </a>
              )}
            </div>
          ) : (
            <div
              className={`shrink-0 border-b px-3.5 py-2 flex items-center justify-between gap-2 ${panelBg}`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-medium ${wellCls} ${inkPrimary}`}
                >
                  <ImageIcon className="w-3 h-3 opacity-75" />
                  <span>2D Markup Stage</span>
                </span>
                <span className={`text-[11.5px] truncate ${inkMuted}`}>
                  Draw, circle, or pin callouts directly on {asset.name}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setZoom2D((z) => !z);
                    requestAnimationFrame(() => captureCompositeSnapshot('stroke'));
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                    darkMode
                      ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                      : 'bg-white border-[#e5e7eb] text-[#374151] hover:bg-[#f8f9fb]'
                  }`}
                >
                  {zoom2D ? <ZoomOut className="w-3 h-3" /> : <ZoomIn className="w-3 h-3" />}
                  <span>{zoom2D ? 'Fit' : 'Zoom'}</span>
                </button>
              </div>
            </div>
          ))}

        {/* STAGE HOST (3D WebGL OR 2D Image Annotation Stage — kept mounted for 0ms switching) */}
        <div
          ref={viewportHostRef}
          onPointerDown={(e) => {
            if (is3DAsset && e.shiftKey) {
              e.preventDefault();
              e.stopPropagation();
              lightDragRef.current = { active: true, startX: e.clientX, startYaw: lightYawDeg };
              return;
            }
            if (is3DAsset) handleHostPointerDown(e);
          }}
          onPointerMove={(e) => {
            if (lightDragRef.current.active) {
              const dx = e.clientX - lightDragRef.current.startX;
              const nextYaw = ((lightDragRef.current.startYaw + Math.round(dx * 0.85)) % 360 + 360) % 360;
              setLightYawDeg(nextYaw);
              return;
            }
            if (is3DAsset) handleHostPointerMove(e);
          }}
          onPointerUp={(e) => {
            if (lightDragRef.current.active) {
              lightDragRef.current.active = false;
              return;
            }
            if (is3DAsset) handleHostPointerUp(e);
          }}
          onPointerLeave={(e) => {
            lightDragRef.current.active = false;
            if (is3DAsset) handleHostPointerUp(e);
          }}
          className={`relative flex-1 min-w-0 min-h-0 overflow-hidden select-none ${viewportBg} ${
            showLiveStageHost ? '' : 'hidden'
          }`}
        >
          {is3DAsset && (
            <div
              title="Hold Shift + Drag anywhere on the 3D viewport to rotate Key & Rim lights (Marmoset-style)"
              className={`pointer-events-none absolute top-2.5 left-3 z-20 px-2 py-0.5 rounded-md border text-[10.5px] font-mono-code tabular-nums ${
                darkMode
                  ? 'bg-slate-950/80 border-slate-700 text-amber-300'
                  : 'bg-white/85 border-slate-200 text-slate-700'
              }`}
            >
              Shift+Drag Light · {lightYawDeg}°
            </div>
          )}
          {is3DAsset ? (
            /* Three.js WebGL stage */
            <div
              ref={webglMountRef}
              className={`absolute inset-0 w-full h-full ${
                dossierTab === 'animations' || toolMode === 'orbit'
                  ? 'cursor-grab active:cursor-grabbing'
                  : toolMode === 'select-part'
                    ? 'cursor-crosshair'
                    : ''
              }`}
            />
          ) : (
            /* Clean 2D Image Annotation Stage */
            <div className="absolute inset-0 w-full h-full flex items-center justify-center p-8 pb-28 overflow-hidden">
              <img
                ref={image2DRef}
                src={asset.image || fallback2DImage}
                alt={asset.name}
                draggable={false}
                onLoad={() => {
                  setLoading(false);
                  setIs3DReady(true);
                  requestAnimationFrame(() => {
                    redrawOverlay();
                    captureCompositeSnapshot('init');
                  });
                }}
                onError={() => {
                  setLoading(false);
                  setIs3DReady(true);
                }}
                className={`rounded-xl shadow-md border transition-transform duration-200 select-none ${
                  darkMode ? 'border-slate-700/80 bg-slate-900' : 'border-black/10 bg-white'
                } ${zoom2D ? 'max-h-[92%] max-w-[96%] scale-125 object-contain' : 'max-h-full max-w-full object-contain'}`}
              />
            </div>
          )}

          {/* 3D Animation Overlay Badge when viewing 2. Animations on a 3D asset */}
          {dossierTab === 'animations' && is3DAsset && selectedAnim && (
            <>
              <div
                className={`absolute top-3.5 left-3.5 z-10 inline-flex items-center gap-2 px-3 py-1.5 rounded-full border backdrop-blur-sm text-[11.5px] font-medium shadow-2xs ${
                  darkMode
                    ? 'bg-slate-900/90 border-slate-700 text-slate-100'
                    : 'bg-white/95 border-[#e5e7eb] text-[#111827]'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    animPlaying ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                  }`}
                />
                <span>{selectedAnim.label}</span>
                <span className={inkMuted}>·</span>
                <span className="tabular-nums text-[11px] opacity-80">
                  Frame {animCurrentFrame}/{selectedAnim.frames}
                </span>
              </div>
              <div
                className={`absolute top-3.5 right-3.5 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border backdrop-blur-sm text-[11px] font-medium shadow-2xs ${
                  darkMode
                    ? 'bg-slate-900/90 border-slate-700 text-slate-200'
                    : 'bg-white/95 border-[#e5e7eb] text-[#374151]'
                }`}
              >
                <span>
                  {animRenderMode === 'clay' ? 'Flat Clay (untextured)' : 'Textured'}
                </span>
                <span className={inkMuted}>· Drag to orbit</span>
              </div>
            </>
          )}

          {/* 1:1 Draw / Circle / Box / Arrow / Pin Overlay Canvas (Model / Look only) */}
          <canvas
            ref={overlayCanvasRef}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={finishStroke}
            onPointerCancel={finishStroke}
            className={`absolute inset-0 w-full h-full transition-opacity ${
              dossierTab !== 'model' || isSideBySidePaused
                ? 'opacity-0 pointer-events-none'
                : (toolMode === 'orbit' || toolMode === 'select-part' || toolMode === 'pin-3d') && is3DAsset
                  ? 'pointer-events-none'
                  : 'pointer-events-auto cursor-crosshair'
            }`}
          />

          {/* World-Space Numbered 3D Pinned Annotations (Sketchfab-style) */}
          {dossierTab === 'model' && is3DAsset && worldPins.length > 0 && (
            <div className="absolute inset-0 pointer-events-none z-20 overflow-hidden">
              {worldPins.map((pin) => {
                const isActive = activeWorldPinId === pin.id;
                return (
                  <button
                    key={pin.id}
                    type="button"
                    ref={(el) => {
                      if (el) pinDomMapRef.current.set(pin.id, el);
                      else pinDomMapRef.current.delete(pin.id);
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveWorldPinId((curr) => (curr === pin.id ? null : pin.id));
                      flyCameraTo(
                        new THREE.Vector3(...pin.camera.pos),
                        new THREE.Vector3(...pin.camera.target),
                        380
                      );
                    }}
                    title={`Pin #${pin.number}: ${pin.note}`}
                    className={`absolute top-0 left-0 w-6 h-6 rounded-full border-2 text-[11px] font-bold flex items-center justify-center shadow-md cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-indigo-600 border-white text-white scale-110'
                        : 'bg-[#111827]/90 border-white text-white hover:bg-indigo-600'
                    }`}
                  >
                    {pin.number}
                  </button>
                );
              })}
            </div>
          )}

          {/* Active 3D Pin Popover */}
          {dossierTab === 'model' && is3DAsset && activeWorldPinId && (() => {
            const pin = worldPins.find((p) => p.id === activeWorldPinId);
            if (!pin) return null;
            return (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className={`absolute top-3.5 right-3.5 z-30 w-64 rounded-xl border p-3 shadow-xl backdrop-blur-md space-y-2 ${
                  darkMode
                    ? 'bg-slate-900/95 border-slate-700 text-slate-100'
                    : 'bg-white/95 border-[#e5e7eb] text-[#111827]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold">
                    <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-[10.5px] font-bold inline-flex items-center justify-center">
                      {pin.number}
                    </span>
                    <span>3D Pin Note</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveWorldPinId(null)}
                    className="p-1 rounded hover:bg-black/10 cursor-pointer"
                    aria-label="Close pin note"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className={`text-[12px] leading-snug ${darkMode ? 'text-slate-300' : 'text-[#374151]'}`}>
                  {pin.note}
                </p>
                <div className="flex items-center justify-between gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      const ptStr = pin.point.map((n) => n.toFixed(2)).join(', ');
                      onAddToReviewQueue({
                        targetId: asset.id,
                        targetName: asset.name,
                        tab: 'gallery',
                        note: `[3D Pin #${pin.number} at (${ptStr})]: ${pin.note}`,
                        attachments: capturedSnapshotUrl
                          ? [{ name: `${asset.id}-pin-${pin.number}.png`, previewUrl: capturedSnapshotUrl }]
                          : [],
                        action: 'request-change',
                      });
                      setActiveWorldPinId(null);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-medium cursor-pointer"
                  >
                    Queue note →
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWorldPins((prev) =>
                        prev
                          .filter((p) => p.id !== pin.id)
                          .map((p, i) => ({ ...p, number: i + 1 }))
                      );
                      setActiveWorldPinId(null);
                    }}
                    className="px-2 py-1 rounded-lg text-[11px] font-medium text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Pending New 3D Pin Draft Input */}
          {dossierTab === 'model' && is3DAsset && pendingPinDraft && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              style={{ left: pendingPinDraft.screenX, top: pendingPinDraft.screenY }}
              className={`absolute z-30 w-60 rounded-xl border p-2.5 shadow-xl backdrop-blur-md space-y-2 ${
                darkMode
                  ? 'bg-slate-900/95 border-slate-700 text-slate-100'
                  : 'bg-white/95 border-[#e5e7eb] text-[#111827]'
              }`}
            >
              <div className="text-[11.5px] font-semibold flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-indigo-500" />
                <span>Add 3D Pin #{worldPins.length + 1}</span>
              </div>
              <input
                type="text"
                autoFocus
                value={pendingPinDraft.note}
                onChange={(e) =>
                  setPendingPinDraft((prev) => (prev ? { ...prev, note: e.target.value } : null))
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && pendingPinDraft.note.trim()) {
                    const nextPin: World3DPin = {
                      id: `wpin-${Date.now()}`,
                      number: worldPins.length + 1,
                      point: pendingPinDraft.point,
                      camera: pendingPinDraft.camera,
                      note: pendingPinDraft.note.trim(),
                    };
                    setWorldPins((prev) => [...prev, nextPin]);
                    setActiveWorldPinId(nextPin.id);
                    setPendingPinDraft(null);
                  } else if (e.key === 'Escape') {
                    setPendingPinDraft(null);
                  }
                }}
                placeholder="What should change here?"
                className={`w-full px-2 py-1 rounded-lg border text-[12px] outline-none ${
                  darkMode
                    ? 'bg-slate-800 border-slate-600 text-white'
                    : 'bg-[#f8f9fb] border-[#d1d5db] text-[#111827]'
                }`}
              />
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setPendingPinDraft(null)}
                  className={`px-2 py-1 rounded-md text-[11px] cursor-pointer ${
                    darkMode ? 'text-slate-400 hover:text-white' : 'text-[#6b7280] hover:text-[#111827]'
                  }`}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!pendingPinDraft.note.trim()}
                  onClick={() => {
                    if (!pendingPinDraft.note.trim()) return;
                    const nextPin: World3DPin = {
                      id: `wpin-${Date.now()}`,
                      number: worldPins.length + 1,
                      point: pendingPinDraft.point,
                      camera: pendingPinDraft.camera,
                      note: pendingPinDraft.note.trim(),
                    };
                    setWorldPins((prev) => [...prev, nextPin]);
                    setActiveWorldPinId(nextPin.id);
                    setPendingPinDraft(null);
                  }}
                  className="px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-[11px] font-medium cursor-pointer"
                >
                  Save Pin
                </button>
              </div>
            </div>
          )}

          {/* Bounding Box Dimensions Readout */}
          {dossierTab === 'model' && is3DAsset && bboxDimsLabel && (
            <div
              className={`absolute top-3.5 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-2.5 py-1 rounded-full border text-[11px] font-semibold tabular-nums backdrop-blur-sm shadow-2xs ${
                darkMode
                  ? 'bg-indigo-950/90 border-indigo-500/60 text-indigo-200'
                  : 'bg-indigo-50/95 border-indigo-300 text-indigo-900'
              }`}
            >
              Bounds: {bboxDimsLabel}
            </div>
          )}

          {/* Side-by-Side Markup Paused Notice */}
          {dossierTab === 'model' && isSideBySidePaused && (
            <div className="absolute top-3.5 left-1/2 -translate-x-1/2 z-10 pointer-events-none px-3 py-1 rounded-full border backdrop-blur-sm text-[11px] font-medium shadow-2xs bg-white/92 border-[#e5e7eb] text-[#374151]">
              Markup paused in Side-by-Side
            </div>
          )}

          {/* Side-by-Side Labels (Top-aligned so bottom Drawing Dock never overlaps them) */}
          {dossierTab === 'model' &&
            is3DAsset &&
            compareEnabled &&
            compareLayout === 'side-by-side' &&
            !holdingOld && (
              <>
                <div
                  className={`absolute top-14 left-1/4 -translate-x-1/2 pointer-events-none px-2.5 py-1 rounded-md border text-[11.5px] font-medium shadow-2xs ${
                    darkMode
                      ? 'border-slate-700 bg-slate-900/92 text-slate-100'
                      : 'border-[#e5e7eb] bg-white/92 text-[#111827]'
                  }`}
                >
                  v1 Original
                </div>
                <div
                  className={`absolute top-14 left-3/4 -translate-x-1/2 pointer-events-none px-2.5 py-1 rounded-md border text-[11.5px] font-medium shadow-2xs ${
                    darkMode
                      ? 'border-slate-700 bg-slate-900/92 text-slate-100'
                      : 'border-[#e5e7eb] bg-white/92 text-[#111827]'
                  }`}
                >
                  v2 Current
                </div>
              </>
            )}

          {/* Wipe Split Divider + Labels */}
          {dossierTab === 'model' &&
            is3DAsset &&
            compareEnabled &&
            compareLayout === 'wipe' &&
            !holdingOld && (
              <>
                <div className="absolute top-14 left-4 pointer-events-none px-2 py-0.5 rounded bg-white/90 border border-[#e5e7eb] text-[11px] font-medium text-[#111827]">
                  v1 Original
                </div>
                <div className="absolute top-14 right-4 pointer-events-none px-2 py-0.5 rounded bg-white/90 border border-[#e5e7eb] text-[11px] font-medium text-[#111827]">
                  v2 Current
                </div>
                <div
                  style={{ left: `${wipePct}%` }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    wipeDraggingRef.current = true;
                  }}
                  className="absolute inset-y-0 -translate-x-1/2 w-5 flex items-center justify-center cursor-ew-resize z-20"
                  title="Drag to wipe between v1 and v2"
                >
                  <div className="w-0.5 h-full bg-[#111827]/70" />
                  <div className="absolute w-7 h-7 rounded-full bg-white border border-[#d1d5db] shadow-sm flex items-center justify-center text-[11px] font-semibold text-[#111827]">
                    ↔
                  </div>
                </div>
              </>
            )}

          {/* Ghost Mode Legend */}
          {dossierTab === 'model' &&
            is3DAsset &&
            compareEnabled &&
            compareLayout === 'ghost' &&
            !holdingOld && (
              <div className="absolute top-3.5 right-3.5 pointer-events-none flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/92 border border-[#e5e7eb] text-[11px] font-medium text-[#374151] shadow-2xs">
                <span className="w-2 h-2 rounded-full bg-blue-500/60" />
                <span>Ghost: v1 over v2</span>
              </div>
            )}

          {/* Hold-B Active Banner */}
          {dossierTab === 'model' && is3DAsset && holdingOld && (
            <div className="absolute top-3.5 right-3.5 pointer-events-none px-2.5 py-1 rounded-full bg-amber-50 border border-amber-300 text-[11px] font-semibold text-amber-900 shadow-2xs">
              Previewing v1 Original
            </div>
          )}

          {/* Left-Side Collapsible Parts Outliner Tree (zero overlap with center 3D model; scales to 100+ meshes) */}
          {is3DAsset && dossierTab === 'model' && !isSideBySidePaused && (
            showPartsOutliner ? (
              <aside
                aria-label="3D model parts tree outliner"
                onPointerDown={(e) => e.stopPropagation()}
                onPointerUp={(e) => e.stopPropagation()}
                className={`absolute top-3 left-3 bottom-16 w-[216px] z-20 rounded-xl border backdrop-blur-md flex flex-col overflow-hidden ${
                  darkMode
                    ? 'bg-[#0f141e]/94 border-[#253046] shadow-[0_8px_24px_rgba(0,0,0,0.45)]'
                    : 'bg-white/94 border-[#e5e7eb] shadow-[0_6px_20px_rgba(17,24,39,0.08)]'
                }`}
              >
                <div
                  className={`px-3 py-2 border-b flex items-center justify-between gap-1.5 shrink-0 ${hairline}`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <FolderTree
                      className={`w-3.5 h-3.5 shrink-0 ${darkMode ? 'text-orange-400' : 'text-orange-600'}`}
                    />
                    <span className={`text-[12px] font-semibold truncate ${inkPrimary}`}>
                      Model Parts
                    </span>
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-medium tabular-nums ${
                        darkMode ? 'bg-slate-800 text-slate-300' : 'bg-[#f3f4f6] text-[#4b5563]'
                      }`}
                    >
                      {detectedParts.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPartsTreeOpen(false)}
                    title="Collapse Parts Tree"
                    aria-label="Collapse Parts Tree"
                    className={`p-1 rounded-md transition-colors cursor-pointer ${
                      darkMode
                        ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                        : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#f3f4f6]'
                    }`}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Instant search filter for complex models with dozens of parts */}
                <div className={`px-2.5 py-2 border-b shrink-0 ${hairline}`}>
                  <div
                    className={`flex items-center gap-1.5 px-2 h-7 rounded-lg border text-[11.5px] ${
                      darkMode
                        ? 'bg-slate-900/90 border-slate-700 text-slate-200'
                        : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#111827]'
                    }`}
                  >
                    <Search className="w-3 h-3 opacity-55 shrink-0" />
                    <input
                      type="text"
                      value={partsSearch}
                      onChange={(e) => setPartsSearch(e.target.value)}
                      placeholder="Filter parts..."
                      aria-label="Filter model parts"
                      className="w-full bg-transparent outline-none text-[11.5px] placeholder:opacity-60"
                    />
                    {partsSearch && (
                      <button
                        type="button"
                        onClick={() => setPartsSearch('')}
                        className="opacity-60 hover:opacity-100 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Hierarchical scrollable outliner tree */}
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-2 py-2 space-y-2">
                  {filteredZoneParts.length > 0 && (
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedBranches((b) => ({ ...b, zones: !b.zones }))
                        }
                        className={`w-full flex items-center gap-1 px-1 py-1 rounded text-[10.5px] font-semibold uppercase tracking-wider cursor-pointer ${inkMuted} hover:opacity-100`}
                      >
                        {expandedBranches.zones ? (
                          <ChevronDown className="w-3 h-3" />
                        ) : (
                          <ChevronRight className="w-3 h-3" />
                        )}
                        <span>Regions ({filteredZoneParts.length})</span>
                      </button>
                      {expandedBranches.zones && (
                        <div
                          className={`mt-0.5 ml-2 pl-2 border-l space-y-0.5 ${
                            darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'
                          }`}
                        >
                          {filteredZoneParts.map((part) => {
                            const active = selectedPartIds.includes(part.id);
                            return (
                              <button
                                key={part.id}
                                type="button"
                                onMouseEnter={() => setHoveredPartId(part.id)}
                                onMouseLeave={() =>
                                  setHoveredPartId((cur) => (cur === part.id ? null : cur))
                                }
                                onClick={() => {
                                  setToolMode('select-part');
                                  togglePartSelection(part, true);
                                }}
                                aria-pressed={active}
                                className={`w-full flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg text-left text-[12px] transition-colors cursor-pointer ${
                                  active
                                    ? darkMode
                                      ? 'bg-orange-500/20 text-orange-200 font-semibold ring-1 ring-orange-500/50'
                                      : 'bg-orange-50 text-orange-900 font-semibold ring-1 ring-orange-300'
                                    : darkMode
                                      ? 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                                      : 'text-[#374151] hover:bg-[#f3f4f6] hover:text-[#111827]'
                                }`}
                              >
                                <span className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                      active
                                        ? 'bg-orange-500'
                                        : darkMode
                                          ? 'bg-slate-600'
                                          : 'bg-slate-300'
                                    }`}
                                  />
                                  <span className="truncate">{part.label}</span>
                                </span>
                                {active && <Check className="w-3 h-3 text-orange-500 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {filteredMeshParts.length > 0 && (
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedBranches((b) => ({ ...b, meshes: !b.meshes }))
                        }
                        className={`w-full flex items-center gap-1 px-1 py-1 rounded text-[10.5px] font-semibold uppercase tracking-wider cursor-pointer ${inkMuted} hover:opacity-100`}
                      >
                        {expandedBranches.meshes ? (
                          <ChevronDown className="w-3 h-3" />
                        ) : (
                          <ChevronRight className="w-3 h-3" />
                        )}
                        <span>GLB Meshes ({filteredMeshParts.length})</span>
                      </button>
                      {expandedBranches.meshes && (
                        <div
                          className={`mt-0.5 ml-2 pl-2 border-l space-y-0.5 ${
                            darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'
                          }`}
                        >
                          {filteredMeshParts.map((part) => {
                            const active = selectedPartIds.includes(part.id);
                            return (
                              <button
                                key={part.id}
                                type="button"
                                onMouseEnter={() => setHoveredPartId(part.id)}
                                onMouseLeave={() =>
                                  setHoveredPartId((cur) => (cur === part.id ? null : cur))
                                }
                                onClick={() => {
                                  setToolMode('select-part');
                                  togglePartSelection(part, true);
                                }}
                                aria-pressed={active}
                                className={`w-full flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg text-left text-[12px] transition-colors cursor-pointer ${
                                  active
                                    ? darkMode
                                      ? 'bg-orange-500/20 text-orange-200 font-semibold ring-1 ring-orange-500/50'
                                      : 'bg-orange-50 text-orange-900 font-semibold ring-1 ring-orange-300'
                                    : darkMode
                                      ? 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                                      : 'text-[#374151] hover:bg-[#f3f4f6] hover:text-[#111827]'
                                }`}
                              >
                                <span className="flex items-center gap-1.5 min-w-0">
                                  <Box className="w-3 h-3 shrink-0 opacity-70" />
                                  <span className="truncate">{part.label}</span>
                                </span>
                                {part.triCount ? (
                                  <span className="text-[10px] tabular-nums opacity-65 shrink-0">
                                    {part.triCount >= 1000
                                      ? `${(part.triCount / 1000).toFixed(1)}k`
                                      : part.triCount}
                                  </span>
                                ) : null}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {filteredZoneParts.length === 0 && filteredMeshParts.length === 0 && (
                    <div className={`px-2 py-4 text-center text-[11.5px] ${inkMuted}`}>
                      No matching parts
                    </div>
                  )}
                </div>

                {/* Compact footer: auto-syncs selected parts into chat chips + Refresh 6 Views / Clear */}
                <div className={`p-2.5 border-t space-y-1.5 shrink-0 ${hairline}`}>
                  <button
                    type="button"
                    onClick={captureSixViewPartSheet}
                    disabled={detectedParts.length === 0}
                    title="Re-capture 6 close-up views (Front, 3/4, Right, Back, Left, Top) into chat chips"
                    className={`w-full h-8 px-2.5 rounded-lg text-[11.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 ${
                      sixViewFlash
                        ? 'bg-emerald-600 text-white'
                        : darkMode
                          ? 'bg-orange-500 text-slate-950 hover:bg-orange-400'
                          : 'bg-[#111827] text-white hover:bg-[#1f2937]'
                    }`}
                  >
                    {sixViewFlash ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>6 Views Updated</span>
                      </>
                    ) : (
                      <>
                        <Focus className="w-3.5 h-3.5" />
                        <span>{selectedPartIds.length > 0 ? 'Refresh 6 Views' : 'Capture 6 Views'}</span>
                      </>
                    )}
                  </button>
                  <div className="flex items-center justify-between text-[10.5px] px-0.5">
                    <span className={inkMuted}>Click part → adds to chat</span>
                    {selectedPartIds.length > 0 && (
                      <button
                        type="button"
                        onClick={clearSelectedParts}
                        className={`font-medium hover:underline cursor-pointer ${
                          darkMode ? 'text-slate-300' : 'text-[#374151]'
                        }`}
                      >
                        Clear ({selectedPartIds.length})
                      </button>
                    )}
                  </div>
                </div>
              </aside>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setToolMode('select-part');
                  setPartsTreeOpen(true);
                }}
                onPointerDown={(e) => e.stopPropagation()}
                onPointerUp={(e) => e.stopPropagation()}
                title="Open 3D Model Parts tree"
                className={`absolute top-3 left-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11.5px] font-medium backdrop-blur-sm transition-colors cursor-pointer ${
                  selectedPartIds.length > 0
                    ? darkMode
                      ? 'bg-orange-950/85 border-orange-500/60 text-orange-200'
                      : 'bg-orange-50/95 border-orange-300 text-orange-900'
                    : darkMode
                      ? 'bg-[#0f141e]/85 border-[#253046] text-slate-200 hover:bg-slate-800'
                      : 'bg-white/90 border-[#e5e7eb] text-[#374151] hover:bg-white shadow-2xs'
                }`}
              >
                <FolderTree className="w-3.5 h-3.5" />
                <span>Parts</span>
                {selectedPartIds.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-orange-500 text-white text-[10px] font-semibold tabular-nums">
                    {selectedPartIds.length}
                  </span>
                )}
              </button>
            )
          )}

          {/* Quiet bottom-left 1.70m scale legend when human reference is visible (3D only) */}
          {dossierTab === 'model' &&
            is3DAsset &&
            !isCourt &&
            !isBall &&
            !(compareEnabled && compareLayout === 'side-by-side') && (
              <div
                className={`absolute bottom-20 ${showPartsOutliner ? 'left-[236px]' : 'left-5'} px-2.5 py-1 rounded-md border text-[12px] tabular-nums backdrop-blur-sm transition-[left,background-color,border-color] ${
                  darkMode
                    ? 'bg-[#0f141e]/80 border-[#253046] text-[#94a3b8]'
                    : 'bg-white/85 border-[#e5e7eb] text-[#4b5563]'
                }`}
              >
                1.7m human scale
              </div>
            )}

          {/* Loading overlay (3D only) */}
          {is3DAsset && loading && (
            <div
              className={`absolute inset-0 flex items-center justify-center backdrop-blur-[1px] ${
                darkMode ? 'bg-[#111827]/70' : 'bg-[#f2f4f7]/75'
              }`}
            >
              <div
                className={`flex items-center gap-2 px-3.5 py-2 rounded-full border text-[13px] ${
                  darkMode
                    ? 'bg-[#141926] border-[#253046] text-[#e2e8f0]'
                    : 'bg-white border-[#e5e7eb] text-[#374151] shadow-xs'
                }`}
              >
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading 3D model…</span>
              </div>
            </div>
          )}

          {/* Error overlay */}
          {loadError && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#f2f4f7]/90 px-6 text-center">
              <div className="max-w-sm">
                <p className="text-[14px] font-medium text-[#111827]">{loadError}</p>
                <div className="mt-3 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setLoadError(null);
                      setLoadAttempt((n) => n + 1);
                    }}
                    className="h-8 px-3 rounded-lg bg-[#111827] hover:bg-[#1f2937] text-white text-[13px] font-medium transition-colors cursor-pointer"
                  >
                    Retry
                  </button>
                  <button
                    type="button"
                    onClick={onBackToGallery}
                    className="h-8 px-3 rounded-lg border border-[#d1d5db] bg-white hover:bg-[#f8f9fb] text-[#111827] text-[13px] font-medium transition-colors cursor-pointer"
                  >
                    Back to Gallery
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Bottom Floating Stack: Unified Close-By Drawing Dock + Main Tool Pill (Model / Look only) */}
          {dossierTab === 'model' && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 max-w-[96%] flex flex-col items-center gap-1.5 z-20">
            {/* Compact Unified Drawing Dock directly above main pill when Markup is active */}
            {showDrawingDock && (
              <div
                role="toolbar"
                aria-label="Markup drawing tools"
                className={`inline-flex flex-wrap items-center justify-center gap-0.5 px-1.5 py-1 rounded-2xl border backdrop-blur-md ${
                  darkMode
                    ? 'bg-[#0f141e]/94 border-[#253046] shadow-[0_6px_18px_rgba(0,0,0,0.45)]'
                    : 'bg-white/95 border-[#e5e7eb] shadow-[0_4px_14px_rgba(17,24,39,0.08)]'
                }`}
              >
                {(
                  [
                    { id: 'draw', label: 'Draw', icon: Pencil },
                    { id: 'circle', label: 'Circle', icon: Circle },
                    { id: 'box', label: 'Box', icon: Square },
                    { id: 'arrow', label: 'Arrow', icon: ArrowUpRight },
                    { id: 'pin', label: 'Pin', icon: MapPin },
                  ] as {
                    id: MarkupShape;
                    label: string;
                    icon: React.ComponentType<{ className?: string }>;
                  }[]
                ).map((item) => {
                  const Icon = item.icon;
                  const active = markupShape === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setToolMode('pencil');
                        setMarkupShape(item.id);
                      }}
                      aria-pressed={active}
                      title={item.label}
                      className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-full text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? darkMode
                            ? 'bg-[#f3f4f6] text-[#111827]'
                            : 'bg-[#111827] text-white'
                          : darkMode
                            ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                            : 'text-[#374151] hover:bg-[#f3f4f6] hover:text-[#111827]'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}

                <span
                  className={`mx-1 h-4 w-px shrink-0 ${darkMode ? 'bg-[#253046]' : 'bg-[#e5e7eb]'}`}
                />

                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={strokes.length === 0}
                  title="Undo 1-by-1 (Ctrl+Z)"
                  className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-full text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap disabled:opacity-35 disabled:cursor-not-allowed ${
                    darkMode
                      ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                      : 'text-[#374151] hover:bg-[#f3f4f6] hover:text-[#111827]'
                  }`}
                >
                  <Undo2 className="w-3 h-3" />
                  <span>Undo</span>
                </button>

                <button
                  type="button"
                  onClick={handleClear}
                  disabled={strokes.length === 0}
                  title="Clear all"
                  className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-full text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap disabled:opacity-35 disabled:cursor-not-allowed ${
                    darkMode
                      ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                      : 'text-[#374151] hover:bg-[#f3f4f6] hover:text-[#111827]'
                  }`}
                >
                  <Eraser className="w-3 h-3" />
                  <span>Clear</span>
                </button>
              </div>
            )}

            {/* Main Bottom Floating Tool & Shading Pill */}
            <div className="max-w-full">
              <div
                role="toolbar"
                aria-label={is3DAsset ? '3D viewport and draw-over tools' : '2D markup tools'}
                className={`inline-flex items-center justify-center gap-0.5 px-1.5 py-1.5 rounded-2xl border backdrop-blur-md ${
                  darkMode
                    ? 'bg-[#0f141e]/92 border-[#253046] shadow-[0_6px_20px_rgba(0,0,0,0.45)]'
                    : 'bg-white/95 border-[#e5e7eb] shadow-[0_4px_16px_rgba(17,24,39,0.08)]'
                }`}
              >
                {is3DAsset && (
                  <>
                    <button
                      type="button"
                      onClick={() => setToolMode('orbit')}
                      aria-pressed={toolMode === 'orbit'}
                      className={pillBtn(toolMode === 'orbit')}
                    >
                      <Move3D className="w-3.5 h-3.5" />
                      <span>Orbit</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setToolMode('select-part');
                        setPartsTreeOpen(true);
                      }}
                      aria-pressed={toolMode === 'select-part'}
                      title="Click any part of the 3D model or pick from the left Parts tree"
                      className={pillBtn(toolMode === 'select-part')}
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                      <span>Select Part</span>
                      {selectedPartIds.length > 0 && (
                        <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-orange-500 text-white text-[10px] font-semibold tabular-nums">
                          {selectedPartIds.length}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setToolMode('pin-3d')}
                      aria-pressed={toolMode === 'pin-3d'}
                      title="Click anywhere on the 3D model to drop a numbered world-space pin"
                      className={pillBtn(toolMode === 'pin-3d')}
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span>Pin 3D</span>
                      {worldPins.length > 0 && (
                        <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-indigo-500 text-white text-[10px] font-semibold tabular-nums">
                          {worldPins.length}
                        </span>
                      )}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setToolMode('pencil')}
                  aria-pressed={toolMode === 'pencil'}
                  className={pillBtn(toolMode === 'pencil')}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Markup</span>
                </button>

                <button
                  type="button"
                  onClick={() => setToolMode('silhouette')}
                  aria-pressed={toolMode === 'silhouette'}
                  className={pillBtn(toolMode === 'silhouette')}
                >
                  <Spline className="w-3.5 h-3.5" />
                  <span>Silhouette</span>
                </button>

                {is3DAsset && (
                  <>
                    <span
                      className={`mx-1 h-4 w-px shrink-0 ${darkMode ? 'bg-[#253046]' : 'bg-[#e5e7eb]'}`}
                    />

                    {(['normal', 'wireframe', 'clay'] as ShadingMode[]).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setShadingMode(mode)}
                        aria-pressed={shadingMode === mode}
                        className={pillBtn(shadingMode === mode)}
                      >
                        <span>
                          {mode === 'normal'
                            ? 'Normal'
                            : mode === 'wireframe'
                              ? 'Wireframe'
                              : 'Clay'}
                        </span>
                      </button>
                    ))}
                  </>
                )}

                <span
                  className={`mx-1 h-4 w-px shrink-0 ${darkMode ? 'bg-[#253046]' : 'bg-[#e5e7eb]'}`}
                />

                <button
                  type="button"
                  onClick={() => captureCompositeSnapshot('capture')}
                  className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#111827] ${
                    captureFlash
                      ? 'bg-[#059669] text-white'
                      : darkMode
                        ? 'bg-[#1e293b] text-[#f3f4f6] hover:bg-[#334155]'
                        : 'bg-[#f3f4f6] text-[#111827] hover:bg-[#e5e7eb]'
                  }`}
                >
                  {captureFlash ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Captured</span>
                    </>
                  ) : (
                    <>
                      <Camera className="w-3.5 h-3.5" />
                      <span>{is3DAsset ? 'Capture angle' : 'Capture markup'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
          )}
        </div>

        {/* SUB-TAB 2: ENTITY ANIMATIONS (Live 3D stage above OR 2D animated preview + Clip Deck) */}
        {dossierTab === 'animations' && selectedAnim && (
          <div
            className={`${
              is3DAsset ? 'shrink-0 border-t' : 'flex-1 min-h-0 flex flex-col'
            } overflow-hidden ${panelBg}`}
          >
            {/* 2D Animation Stage (shown when inspecting a 2D asset) */}
            {!is3DAsset && (
              <div
                className={`relative flex-1 min-h-[220px] flex flex-col items-center justify-center p-6 overflow-hidden border-b ${viewportBg} ${hairline}`}
              >
                <div
                  className={`absolute top-3.5 left-3.5 inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[11.5px] font-medium ${
                    darkMode
                      ? 'bg-slate-900/90 border-slate-700 text-slate-100'
                      : 'bg-white/95 border-[#e5e7eb] text-[#111827]'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      animPlaying ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                    }`}
                  />
                  <span>{selectedAnim.label}</span>
                  <span className={inkMuted}>·</span>
                  <span className="tabular-nums text-[11px] opacity-80">
                    Frame {animCurrentFrame}/{selectedAnim.frames}
                  </span>
                </div>

                <div
                  className={`absolute top-3.5 right-3.5 px-2.5 py-1 rounded-full border text-[11px] font-medium ${
                    darkMode
                      ? 'bg-slate-900/90 border-slate-700 text-slate-200'
                      : 'bg-white/95 border-[#e5e7eb] text-[#374151]'
                  }`}
                >
                  {animRenderMode === 'clay' ? 'Flat Clay (untextured)' : 'Textured'}
                </div>

                <div
                  style={{ transform: anim2DTransform }}
                  className="transition-transform duration-75 max-h-[260px] max-w-[82%] flex items-center justify-center"
                >
                  <img
                    src={selectedAnim.spriteSheet || asset.image || fallback2DImage}
                    alt={`${asset.name} — ${selectedAnim.label}`}
                    style={
                      animRenderMode === 'clay'
                        ? { filter: 'grayscale(1) brightness(1.08) contrast(0.92)' }
                        : undefined
                    }
                    className={`max-h-[245px] max-w-full rounded-xl border shadow-md object-contain ${
                      darkMode ? 'border-slate-700 bg-slate-900/90' : 'border-black/10 bg-white'
                    }`}
                  />
                </div>
              </div>
            )}

            {/* Playback Toolbar + Textured vs Flat Clay Toggle + Entity Clip Cards */}
            <div className="p-4 space-y-3 overflow-y-auto max-h-[300px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => setAnimPlaying((p) => !p)}
                    className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-[12px] font-medium transition-colors cursor-pointer shrink-0 ${
                      darkMode
                        ? 'bg-white text-slate-900 hover:bg-slate-200'
                        : 'bg-[#111827] text-white hover:bg-[#1f2937]'
                    }`}
                  >
                    {animPlaying ? (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        <span>Play</span>
                      </>
                    )}
                  </button>

                  {/* Textured vs Flat Clay (untextured) Toggle */}
                  <div
                    role="group"
                    aria-label="Animation preview shading"
                    className={`inline-flex items-center p-0.5 rounded-lg border ${wellCls}`}
                  >
                    <button
                      type="button"
                      onClick={() => setAnimRenderMode('textured')}
                      aria-pressed={animRenderMode === 'textured'}
                      className={segBtn(animRenderMode === 'textured')}
                    >
                      Textured
                    </button>
                    <button
                      type="button"
                      onClick={() => setAnimRenderMode('clay')}
                      aria-pressed={animRenderMode === 'clay'}
                      className={segBtn(animRenderMode === 'clay')}
                    >
                      Flat Clay (untextured)
                    </button>
                  </div>
                </div>

                {/* 1-Click Add Animation Note to Queue */}
                <button
                  type="button"
                  onClick={() => handleQueueAnimationNote(selectedAnim)}
                  className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    queuedAnimId === selectedAnim.id
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : darkMode
                        ? 'bg-slate-800 border-slate-700 text-slate-100 hover:bg-slate-700'
                        : 'bg-white border-[#e5e7eb] text-[#111827] hover:bg-[#f8f9fb]'
                  }`}
                >
                  {queuedAnimId === selectedAnim.id ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Added to Queue</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add animation note to Queue</span>
                    </>
                  )}
                </button>
              </div>

              {/* Scrubber Bar */}
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(animProgress)}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setAnimProgress(val);
                    animPhaseRef.current = (val / 100) * Math.PI * 2;
                  }}
                  aria-label="Animation timeline scrubber"
                  className={`flex-1 cursor-pointer ${
                    darkMode ? 'accent-white' : 'accent-[#111827]'
                  }`}
                />
                <span className={`text-[11px] tabular-nums shrink-0 ${inkMuted}`}>
                  {selectedAnim.durationLabel}
                </span>
              </div>

              {/* ONLY this entity's animation clips */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {entityAnimations.map((clip) => {
                  const active = clip.id === selectedAnim.id;
                  return (
                    <button
                      key={clip.id}
                      type="button"
                      onClick={() => {
                        setSelectedAnimId(clip.id);
                        setAnimPlaying(true);
                        setAnimProgress(0);
                        animPhaseRef.current = 0;
                      }}
                      className={`text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
                        active
                          ? darkMode
                            ? 'bg-slate-800 border-white text-white'
                            : 'bg-[#f8f9fb] border-[#111827] text-[#111827] shadow-2xs'
                          : darkMode
                            ? 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600'
                            : 'bg-white border-[#e5e7eb] text-[#374151] hover:border-[#d1d5db]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12.5px] font-semibold truncate">{clip.label}</span>
                        <span className={`text-[10.5px] tabular-nums shrink-0 ${inkMuted}`}>
                          {clip.durationLabel}
                        </span>
                      </div>
                      <p className={`mt-1 text-[11px] leading-snug line-clamp-2 ${inkMuted}`}>
                        {clip.cue}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* SUB-TAB 3: ENTITY SOUNDS & VOICE */}
        {dossierTab === 'sounds' && (
          <div className={`flex-1 min-h-0 overflow-y-auto p-5 space-y-4 ${viewportBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className={`text-[15px] font-semibold ${inkPrimary}`}>
                  {asset.name} — Sounds &amp; Voice
                </h2>
                <p className={`text-[12px] mt-0.5 ${inkMuted}`}>
                  Entity SFX, voice callouts, and scene audio cues · Play directly or queue a note
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full border text-[11px] font-medium tabular-nums ${
                  darkMode
                    ? 'bg-slate-900 border-slate-700 text-slate-300'
                    : 'bg-white border-[#e5e7eb] text-[#4b5563]'
                }`}
              >
                {entitySounds.length} clips
              </span>
            </div>

            <div className="space-y-2.5">
              {entitySounds.map((clip) => {
                const isPlaying = playingSoundId === clip.id;
                const isQueued = queuedSoundId === clip.id;
                const KindIcon =
                  clip.kind === 'Voice' || clip.kind === 'Narration'
                    ? Mic
                    : clip.kind === 'Music'
                      ? Music
                      : Volume2;
                return (
                  <div
                    key={clip.id}
                    className={`rounded-xl border p-3.5 transition-colors ${
                      isPlaying
                        ? darkMode
                          ? 'bg-slate-900 border-emerald-500/70'
                          : 'bg-white border-[#111827] shadow-xs'
                        : darkMode
                          ? 'bg-slate-900/90 border-slate-800'
                          : 'bg-white border-[#e5e7eb]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => handleTogglePlaySound(clip)}
                          aria-label={isPlaying ? `Pause ${clip.name}` : `Play ${clip.name}`}
                          className={`mt-0.5 w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                            isPlaying
                              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                              : darkMode
                                ? 'bg-white text-slate-900 hover:bg-slate-200'
                                : 'bg-[#111827] text-white hover:bg-[#1f2937]'
                          }`}
                        >
                          {isPlaying ? (
                            <Pause className="w-4 h-4" />
                          ) : (
                            <Play className="w-4 h-4 translate-x-0.5" />
                          )}
                        </button>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`text-[13px] font-semibold ${inkPrimary}`}>
                              {clip.name}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-medium ${
                                clip.kind === 'Voice' || clip.kind === 'Narration'
                                  ? darkMode
                                    ? 'bg-violet-950/60 border-violet-800/70 text-violet-300'
                                    : 'bg-violet-50 border-violet-200 text-violet-800'
                                  : darkMode
                                    ? 'bg-slate-800 border-slate-700 text-slate-300'
                                    : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#4b5563]'
                              }`}
                            >
                              <KindIcon className="w-2.5 h-2.5" />
                              <span>{clip.kind}</span>
                            </span>
                            <span className={`text-[10.5px] tabular-nums ${inkMuted}`}>
                              {clip.version}
                            </span>
                          </div>
                          <p className={`mt-0.5 text-[12px] leading-snug ${inkSecondary}`}>
                            {clip.purpose}
                          </p>
                          {clip.scriptLine && (
                            <p
                              className={`mt-1.5 text-[12px] italic px-2.5 py-1 rounded-md border inline-block ${
                                darkMode
                                  ? 'bg-slate-950/80 border-slate-800 text-slate-200'
                                  : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#1f2937]'
                              }`}
                            >
                              {clip.scriptLine}
                            </p>
                          )}
                          <div className={`mt-1.5 text-[11px] ${inkMuted}`}>{clip.whereUsed}</div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleQueueAudioNote(clip)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                          isQueued
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                            : darkMode
                              ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                              : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#111827] hover:bg-white'
                        }`}
                      >
                        {isQueued ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Queued</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3 h-3" />
                            <span>Queue audio note</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Subtle Waveform Visualizer Strip */}
                    <div className="mt-3 flex items-end gap-1 h-5 pl-12">
                      {DOSSIER_WAVE_BARS.map((bar, idx) => (
                        <span
                          key={idx}
                          style={{
                            height: `${Math.max(22, isPlaying ? ((bar + idx * 17) % 100) : bar)}%`,
                          }}
                          className={`flex-1 rounded-full transition-[height,background-color] duration-200 ${
                            isPlaying
                              ? 'bg-emerald-500 animate-pulse'
                              : darkMode
                                ? 'bg-slate-700'
                                : 'bg-[#d1d5db]'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* SUB-TAB 4: SAME SCENE SIBLINGS */}
        {dossierTab === 'scene' && (
          <div className={`flex-1 min-h-0 overflow-y-auto p-5 space-y-5 ${viewportBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className={`text-[15px] font-semibold ${inkPrimary}`}>
                  Same Scene — {entityZoneLabels.join(' · ')}
                </h2>
                <p className={`text-[12px] mt-0.5 ${inkMuted}`}>
                  Click any sibling character, prop, or map to inspect it immediately
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full border text-[11px] font-medium tabular-nums ${
                  darkMode
                    ? 'bg-slate-900 border-slate-700 text-slate-300'
                    : 'bg-white border-[#e5e7eb] text-[#4b5563]'
                }`}
              >
                {sameSceneSiblings.direct.length} in scene
              </span>
            </div>

            {sameSceneSiblings.direct.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {sameSceneSiblings.direct.map((sibling) => {
                  const sharedZones = (dataset.gameZones ?? [])
                    .filter(
                      (z) =>
                        z.gameId === sibling.gameId &&
                        sibling.zoneIds?.includes(z.id) &&
                        asset.zoneIds?.includes(z.id)
                    )
                    .map((z) => z.label);
                  return (
                    <button
                      key={sibling.id}
                      type="button"
                      onClick={() => handleInspectSibling(sibling)}
                      className={`group text-left rounded-xl border overflow-hidden transition-colors cursor-pointer flex flex-col ${
                        darkMode
                          ? 'bg-slate-900 border-slate-800 hover:border-slate-500'
                          : 'bg-white border-[#e5e7eb] hover:border-[#111827] shadow-2xs'
                      }`}
                    >
                      <div
                        className={`relative h-[116px] w-full border-b overflow-hidden ${
                          darkMode
                            ? 'bg-slate-800 border-slate-800'
                            : 'bg-[#f8f9fb] border-[#e5e7eb]'
                        }`}
                      >
                        <SiblingCardThumb sibling={sibling} darkMode={darkMode} />
                        <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-[#111827]/80 text-white text-[10px] font-medium">
                          {sibling.glbPath ? '3D' : '2D'}
                        </span>
                        <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-[#111827]/80 text-white text-[10px] font-medium tabular-nums">
                          {sibling.version}
                        </span>
                      </div>
                      <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                        <div>
                          <div className={`text-[13px] font-semibold truncate ${inkPrimary}`}>
                            {sibling.name}
                          </div>
                          <p className={`mt-0.5 text-[11.5px] line-clamp-2 ${inkMuted}`}>
                            {sibling.purpose}
                          </p>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#f3f4f6] dark:border-slate-800">
                          <span className={`text-[10.5px] truncate ${inkMuted}`}>
                            {sharedZones[0] || entityZoneLabels[0]}
                          </span>
                          <span
                            className={`inline-flex items-center gap-0.5 text-[11px] font-medium shrink-0 ${inkPrimary} group-hover:underline`}
                          >
                            <span>Inspect</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {sameSceneSiblings.others.length > 0 && (
              <div className="space-y-2.5 pt-2">
                <div className={`text-[12px] font-medium ${inkMuted}`}>
                  Other assets in this game ({sameSceneSiblings.others.length})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {sameSceneSiblings.others.map((sibling) => (
                    <button
                      key={sibling.id}
                      type="button"
                      onClick={() => handleInspectSibling(sibling)}
                      className={`group text-left rounded-xl border overflow-hidden transition-colors cursor-pointer flex items-center gap-3 p-2.5 ${
                        darkMode
                          ? 'bg-slate-900 border-slate-800 hover:border-slate-500'
                          : 'bg-white border-[#e5e7eb] hover:border-[#111827]'
                      }`}
                    >
                      <div
                        className={`w-14 h-12 rounded-lg overflow-hidden border shrink-0 ${
                          darkMode
                            ? 'bg-slate-800 border-slate-700'
                            : 'bg-[#f8f9fb] border-[#e5e7eb]'
                        }`}
                      >
                        <SiblingCardThumb sibling={sibling} darkMode={darkMode} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className={`text-[12.5px] font-semibold truncate ${inkPrimary}`}>
                          {sibling.name}
                        </div>
                        <div className={`text-[11px] truncate ${inkMuted}`}>{sibling.purpose}</div>
                      </div>
                      <ArrowUpRight className={`w-3.5 h-3.5 shrink-0 ${inkMuted}`} />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Resizable Right Direction & Review Panel */}
      <ResizeHandle
        side="left"
        width={directionWidth}
        minWidth={320}
        maxWidth={560}
        defaultSize={380}
        onResize={setDirectionWidth}
        darkMode={darkMode}
        ariaLabel="Resize direction panel"
      />
      <aside
        aria-label={
          is3DAsset ? '3D model review and direction panel' : '2D asset review and direction panel'
        }
        style={{ width: directionWidth }}
        className={`shrink-0 h-full border-l flex flex-col min-w-0 ${panelBg}`}
      >
        <div className={`px-6 pt-5 pb-4 border-b shrink-0 ${hairline}`}>
          <button
            type="button"
            onClick={onBackToGallery}
            className={`inline-flex items-center gap-1.5 -ml-1.5 px-1.5 py-1 rounded-md text-[13px] font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#111827] ${
              darkMode
                ? 'text-[#94a3b8] hover:text-[#f3f4f6] hover:bg-white/5'
                : 'text-[#4b5563] hover:text-[#111827] hover:bg-[#f3f4f6]'
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Gallery</span>
          </button>

          <h1
            className={`mt-2.5 text-[20px] font-semibold tracking-[-0.02em] leading-[1.2] ${inkPrimary}`}
          >
            {asset.name}
          </h1>
          <p className={`mt-1 text-[13px] tabular-nums ${inkMuted}`}>{metaLine}</p>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-6 py-5 space-y-4">
          {/* Inline Media Prompt (selected 3D parts, markup captures & 6-view sheets live directly as clickable chips inside chat!) */}
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <label className={`text-[13px] font-medium ${inkPrimary}`}>
                Tell your AI what to change
              </label>
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10.5px] font-medium ${
                  darkMode
                    ? 'bg-emerald-950/60 border-emerald-800/70 text-emerald-300'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <span>Click any chip to preview</span>
              </span>
            </div>
            <InlineMediaPrompt
              key={asset.id}
              segments={promptSegments}
              onChangeSegments={updatePromptSegments}
              onRemoveSegment={(removed) => {
                if (removed.partId) {
                  setSelectedPartIds((prev) => prev.filter((id) => id !== removed.partId));
                }
              }}
              darkMode={darkMode}
              minHeightClass="min-h-[208px]"
              maxHeightClass="max-h-[340px]"
            />
          </div>

          {/* Single primary CTA + secondary neutral revert */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleQueueNote}
              className={`flex-1 h-9 px-4 rounded-lg text-[13px] font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111827] ${
                darkMode
                  ? 'bg-[#f3f4f6] text-[#111827] hover:bg-white'
                  : 'bg-[#111827] text-white hover:bg-[#1f2937]'
              }`}
            >
              {queueConfirm === 'note' ? (
                <span className="inline-flex items-center justify-center gap-1.5">
                  <Check className="w-3.5 h-3.5" />
                  <span>Added to Review Queue</span>
                </span>
              ) : (
                'Add to Review Queue'
              )}
            </button>

            <button
              type="button"
              onClick={handleRevert}
              className={`h-9 px-3 rounded-lg border text-[13px] font-medium inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#111827] ${
                darkMode
                  ? 'bg-[#141926] border-[#253046] text-[#cbd5e1] hover:bg-[#1e293b]'
                  : 'bg-white border-[#e5e7eb] text-[#374151] hover:bg-[#f8f9fb] shadow-[0_1px_2px_rgba(17,24,39,0.04)]'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5 opacity-75" />
              <span>{queueConfirm === 'revert' ? 'Revert queued' : 'Revert to v1'}</span>
            </button>
          </div>

          {/* Calm bottom QA summary rows */}
          <div className={`pt-2 border-t ${hairline}`}>
            <dl className={`divide-y text-[13px] ${darkMode ? 'divide-[#1f2937]' : 'divide-[#e5e7eb]'}`}>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className={inkSecondary}>{is3DAsset ? 'Scale' : 'Format'}</dt>
                <dd className={`font-medium tabular-nums text-right ${inkPrimary}`}>
                  {scaleSummary}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className={inkSecondary}>{is3DAsset ? 'Materials' : 'Asset'}</dt>
                <dd className={`font-medium text-right inline-flex items-center gap-1.5 ${inkPrimary}`}>
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10b981]" />
                  <span>{is3DAsset ? 'Textures ready' : 'Artwork ready'}</span>
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className={inkSecondary}>Backup</dt>
                <dd className={`font-medium text-right ${inkPrimary}`}>
                  {promotedVersion === 'v1' ? 'v2 saved as backup' : 'Original v1 saved'}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </aside>
    </div>
  );
};
