import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { BVHLoader } from 'three/examples/jsm/loaders/BVHLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMAnimationLoaderPlugin } from '@pixiv/three-vrm-animation';
import { VRM_HUMANOID_BONES } from '../humanoidSchema';
import type {
  ExpressionTrackData,
  LoadedAnimationAsset,
  LoadedAnimationClip,
  SourceBoneInfo,
  SourceFormat,
  VrmExpressionPresetName,
} from '../../types/vrma';
import { loadVmdAsAsset } from './vmdParser';

export function detectFormat(fileName: string): SourceFormat {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  switch (ext) {
    case 'fbx':
      return 'fbx';
    case 'bvh':
      return 'bvh';
    case 'glb':
      return 'glb';
    case 'gltf':
      return 'gltf';
    case 'vmd':
      return 'vmd';
    case 'vrma':
      return 'vrma';
    default:
      throw new Error(`Formato no soportado: .${ext || 'desconocido'}. Usa FBX, BVH, GLB, glTF, VMD o VRMA.`);
  }
}

function detectRigConvention(boneNames: string[], format: SourceFormat): string {
  if (format === 'vmd') return 'MMD (VMD)';
  if (format === 'vrma') return 'VRMA 1.0';
  const joined = boneNames.join(' ').toLowerCase();
  if (joined.includes('mixamorig')) return 'Mixamo';
  if (joined.includes('valvebiped')) return 'Valve Biped';
  if (joined.includes('pelvis') && (joined.includes('thigh_l') || joined.includes('upperarm_l'))) return 'Unreal Mannequin';
  if (joined.includes('j_bip_c_hips')) return 'VRoid / VRM';
  if (joined.includes('bip01') || joined.includes('bip001')) return '3ds Max Biped';
  if (boneNames.some((n) => n === 'leftUpperArm' || n === 'rightUpperArm')) return 'VRM Humanoid';
  if (joined.includes('def-spine') || joined.includes('org-spine')) return 'Blender Rigify';
  if (format === 'bvh') return 'BVH Mocap';
  return 'Esqueleto Genérico';
}

/**
 * Inspects a Three.js scene/group hierarchy and builds bone metadata + node map.
 */
function collectSkeletonInfo(
  root: THREE.Object3D,
  clips: THREE.AnimationClip[],
): { nodeMap: Map<string, THREE.Object3D>; bones: SourceBoneInfo[]; estimatedUnitScale: number } {
  root.updateMatrixWorld(true);

  const rotTracked = new Set<string>();
  const posTracked = new Set<string>();

  for (const clip of clips) {
    for (const track of clip.tracks) {
      const dotIdx = track.name.lastIndexOf('.');
      if (dotIdx <= 0) continue;
      const targetName = track.name.slice(0, dotIdx);
      const prop = track.name.slice(dotIdx + 1);
      // Handle Three.js path notation like ".bones[Hips]" or "Armature/Hips"
      const cleanName = extractNodeNameFromTrackTarget(targetName);
      if (prop === 'quaternion') {
        rotTracked.add(targetName);
        rotTracked.add(cleanName);
      } else if (prop === 'position') {
        posTracked.add(targetName);
        posTracked.add(cleanName);
      }
    }
  }

  const nodeMap = new Map<string, THREE.Object3D>();
  const bones: SourceBoneInfo[] = [];

  let minY = Infinity;
  let maxY = -Infinity;
  const wp = new THREE.Vector3();

  const walk = (obj: THREE.Object3D, parentBoneName: string | null, depth: number) => {
    const isBoneLike =
      (obj as THREE.Bone).isBone ||
      rotTracked.has(obj.name) ||
      posTracked.has(obj.name) ||
      (obj.children.length > 0 && !(obj as THREE.Mesh).isMesh && obj !== root);

    if (obj.name && isBoneLike) {
      if (!nodeMap.has(obj.name)) {
        nodeMap.set(obj.name, obj);
        bones.push({
          name: obj.name,
          parentName: parentBoneName,
          depth,
          hasRotationTrack: rotTracked.has(obj.name),
          hasPositionTrack: posTracked.has(obj.name),
        });
        obj.getWorldPosition(wp);
        if (wp.y < minY) minY = wp.y;
        if (wp.y > maxY) maxY = wp.y;
      }
    }

    const nextParent = obj.name && nodeMap.has(obj.name) ? obj.name : parentBoneName;
    for (const child of obj.children) {
      walk(child, nextParent, obj === root ? 0 : depth + 1);
    }
  };

  walk(root, null, 0);

  // Estimate unit scale (cm vs meters) from skeleton height
  const height = Number.isFinite(maxY - minY) ? maxY - minY : 0;
  let estimatedUnitScale = 1.0;
  if (height > 50 && height < 500) {
    // Centimeters (common in Mixamo FBX and BVH)
    estimatedUnitScale = 0.01;
  } else if (height >= 500) {
    // Millimeters
    estimatedUnitScale = 0.001;
  }

  return { nodeMap, bones, estimatedUnitScale };
}

export function extractNodeNameFromTrackTarget(target: string): string {
  const bracketMatch = target.match(/\.bones\[([^\]]+)\]/);
  if (bracketMatch) return bracketMatch[1];
  const slashParts = target.split('/');
  return slashParts[slashParts.length - 1];
}

/**
 * Normalize BVH tracks which use `.bones[BoneName].quaternion` so Three.js AnimationMixer
 * can drive the Bone hierarchy directly by bone name.
 */
function normalizeBvhClip(clip: THREE.AnimationClip): THREE.AnimationClip {
  const tracks = clip.tracks.map((t) => {
    const clone = t.clone();
    clone.name = clone.name.replace(/\.bones\[([^\]]+)\]/g, '$1');
    return clone;
  });
  return new THREE.AnimationClip(clip.name || 'BVH_Clip', clip.duration, tracks);
}

/**
 * Load an animation file (FBX, BVH, GLB, glTF, VMD, VRMA) from an ArrayBuffer.
 */
export async function loadAnimationBuffer(
  fileName: string,
  buffer: ArrayBuffer,
): Promise<LoadedAnimationAsset> {
  const format = detectFormat(fileName);

  if (format === 'vmd') {
    return loadVmdAsAsset(fileName, buffer);
  }

  if (format === 'bvh') {
    const text = new TextDecoder('utf-8').decode(buffer);
    const loader = new BVHLoader();
    const bvh = loader.parse(text);
    const root = new THREE.Group();
    root.name = 'BVH_Root';
    if (bvh.skeleton.bones.length > 0) {
      root.add(bvh.skeleton.bones[0]);
    }
    const normalizedClip = normalizeBvhClip(bvh.clip);
    const { nodeMap, bones, estimatedUnitScale } = collectSkeletonInfo(root, [normalizedClip]);

    return {
      fileName,
      format: 'bvh',
      root,
      nodeMap,
      bones,
      clips: [
        {
          id: 'clip-0',
          name: fileName.replace(/\.bvh$/i, ''),
          duration: normalizedClip.duration,
          clip: normalizedClip,
          expressions: [],
        },
      ],
      detectedRig: detectRigConvention(bones.map((b) => b.name), 'bvh'),
      suggestedUnitScale: estimatedUnitScale,
      metadata: {
        huesos: String(bones.length),
      },
    };
  }

  if (format === 'fbx') {
    const loader = new FBXLoader();
    const group = loader.parse(buffer, '');
    const rawClips = group.animations ?? [];
    if (rawClips.length === 0) {
      throw new Error('El archivo FBX no contiene clips de animación.');
    }

    const { nodeMap, bones, estimatedUnitScale } = collectSkeletonInfo(group, rawClips);
    const clips: LoadedAnimationClip[] = rawClips.map((clip, i) => ({
      id: `clip-${i}`,
      name: clip.name && clip.name !== 'mixamo.com' ? clip.name : `${fileName.replace(/\.fbx$/i, '')}${rawClips.length > 1 ? `_${i + 1}` : ''}`,
      duration: clip.duration,
      clip,
      expressions: [],
    }));

    return {
      fileName,
      format: 'fbx',
      root: group,
      nodeMap,
      bones,
      clips,
      detectedRig: detectRigConvention(bones.map((b) => b.name), 'fbx'),
      suggestedUnitScale: estimatedUnitScale,
      metadata: {
        clips: String(clips.length),
        huesos: String(bones.length),
      },
    };
  }

  // GLB / glTF / VRMA
  const loader = new GLTFLoader();
  loader.register((parser) => new VRMAnimationLoaderPlugin(parser));

  const gltf = await new Promise<import('three/examples/jsm/loaders/GLTFLoader.js').GLTF>((resolve, reject) => {
    loader.parse(buffer, '', resolve, reject);
  });

  const rawClips = gltf.animations ?? [];
  if (rawClips.length === 0) {
    throw new Error('El archivo GLB/glTF no contiene animaciones.');
  }

  const root = gltf.scene || new THREE.Group();
  const { nodeMap, bones, estimatedUnitScale } = collectSkeletonInfo(root, rawClips);

  // If VRMA expressions exist, extract them too
  const vrmAnims = gltf.userData?.vrmAnimations as
    | Array<{
        expressionTracks: {
          preset: Map<string, THREE.NumberKeyframeTrack>;
          custom: Map<string, THREE.NumberKeyframeTrack>;
        };
      }>
    | undefined;

  const clips: LoadedAnimationClip[] = rawClips.map((clip, i) => {
    const expressions: ExpressionTrackData[] = [];
    const va = vrmAnims?.[i];
    if (va) {
      for (const [presetName, track] of va.expressionTracks.preset.entries()) {
        expressions.push({
          name: presetName,
          preset: presetName as VrmExpressionPresetName,
          times: new Float32Array(track.times),
          values: new Float32Array(track.values),
        });
      }
      for (const [customName, track] of va.expressionTracks.custom.entries()) {
        expressions.push({
          name: customName,
          preset: null,
          times: new Float32Array(track.times),
          values: new Float32Array(track.values),
        });
      }
    }

    return {
      id: `clip-${i}`,
      name: clip.name || `${fileName.replace(/\.(glb|gltf|vrma)$/i, '')}${rawClips.length > 1 ? `_${i + 1}` : ''}`,
      duration: clip.duration,
      clip,
      expressions,
    };
  });

  return {
    fileName,
    format,
    root,
    nodeMap,
    bones,
    clips,
    detectedRig: detectRigConvention(bones.map((b) => b.name), format),
    suggestedUnitScale: estimatedUnitScale,
    metadata: {
      clips: String(clips.length),
      huesos: String(bones.length),
    },
  };
}

/**
 * Generates a built-in procedural humanoid animation (using Mixamo-like bone names)
 * so the user can immediately test auto-mapping, 3D preview, trimming, and VRMA export.
 */
export function createSampleAnimationAsset(preset: 'wave' | 'walk' | 'idle' = 'wave'): LoadedAnimationAsset {
  const root = new THREE.Group();
  root.name = 'Sample_Armature';

  const nodeMap = new Map<string, THREE.Object3D>();
  const bones: SourceBoneInfo[] = [];

  // Use Three.js-safe Mixamo naming (FBXLoader strips colons via PropertyBinding.sanitizeNodeName)
  const mixamoName = (vrmName: string) => `mixamorig${vrmName.charAt(0).toUpperCase()}${vrmName.slice(1)}`;

  const depthMap = new Map<string, number>();

  for (const spec of VRM_HUMANOID_BONES) {
    // Include core 25 body bones for clean demo
    if (spec.category === 'leftHand' || spec.category === 'rightHand') continue;
    const bone = new THREE.Bone();
    const name = mixamoName(spec.name);
    bone.name = name;
    bone.position.set(spec.restOffset[0], spec.restOffset[1], spec.restOffset[2]);

    const parentName = spec.parent ? mixamoName(spec.parent) : null;
    const parentObj = parentName ? nodeMap.get(parentName) ?? root : root;
    parentObj.add(bone);
    nodeMap.set(name, bone);

    const depth = parentName ? (depthMap.get(parentName) ?? 0) + 1 : 0;
    depthMap.set(name, depth);

    bones.push({
      name,
      parentName,
      depth,
      hasRotationTrack: true,
      hasPositionTrack: spec.name === 'hips',
    });
  }

  const fps = 30;
  const duration = preset === 'walk' ? 1.2 : preset === 'idle' ? 3.0 : 2.4;
  const frames = Math.round(duration * fps) + 1;
  const times = new Float32Array(frames);
  for (let i = 0; i < frames; i++) times[i] = (i / (frames - 1)) * duration;

  const tracks: THREE.KeyframeTrack[] = [];
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();

  const pushEulerTrack = (vrmBone: string, fn: (u: number) => [number, number, number]) => {
    const vals = new Float32Array(frames * 4);
    for (let i = 0; i < frames; i++) {
      const u = i / (frames - 1);
      const [x, y, z] = fn(u);
      euler.set(x, y, z, 'XYZ');
      quat.setFromEuler(euler);
      vals[i * 4 + 0] = quat.x;
      vals[i * 4 + 1] = quat.y;
      vals[i * 4 + 2] = quat.z;
      vals[i * 4 + 3] = quat.w;
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${mixamoName(vrmBone)}.quaternion`, times, vals));
  };

  const pushHipsPosTrack = (fn: (u: number) => [number, number, number]) => {
    const vals = new Float32Array(frames * 3);
    for (let i = 0; i < frames; i++) {
      const u = i / (frames - 1);
      const [x, y, z] = fn(u);
      vals[i * 3 + 0] = x;
      vals[i * 3 + 1] = 0.92 + y;
      vals[i * 3 + 2] = z;
    }
    tracks.push(new THREE.VectorKeyframeTrack(`${mixamoName('hips')}.position`, times, vals));
  };

  const expressions: ExpressionTrackData[] = [];
  const TAU = Math.PI * 2;

  if (preset === 'wave') {
    pushHipsPosTrack((u) => [Math.sin(u * TAU) * 0.02, Math.sin(u * TAU * 2) * 0.012, 0]);
    pushEulerTrack('hips', (u) => [0, Math.sin(u * TAU) * 0.08, Math.sin(u * TAU) * 0.03]);
    pushEulerTrack('spine', (u) => [0.03, Math.sin(u * TAU) * 0.06, -Math.sin(u * TAU) * 0.04]);
    pushEulerTrack('chest', (u) => [0.02, Math.sin(u * TAU) * 0.05, 0]);
    pushEulerTrack('head', (u) => [Math.sin(u * TAU * 2) * 0.05, -0.1 + Math.sin(u * TAU) * 0.1, Math.sin(u * TAU) * 0.08]);

    // Left arm relaxed at side (+X arm rotated down by -Z ~ -1.25 rad)
    pushEulerTrack('leftUpperArm', (u) => [0.05, 0.1, -1.22 + Math.sin(u * TAU) * 0.04]);
    pushEulerTrack('leftLowerArm', () => [0, 0.25, -0.15]);

    // Right arm raised waving (-X arm rotated up by -Z ~ -0.75 rad)
    pushEulerTrack('rightUpperArm', (u) => [-0.15, -0.25, -0.78 + Math.sin(u * TAU * 3) * 0.12]);
    pushEulerTrack('rightLowerArm', (u) => [0, -0.3, -1.25 + Math.sin(u * TAU * 3) * 0.42]);
    pushEulerTrack('rightHand', (u) => [0, 0, Math.sin(u * TAU * 3 + 0.5) * 0.22]);

    pushEulerTrack('leftUpperLeg', () => [0, 0, -0.04]);
    pushEulerTrack('rightUpperLeg', () => [0, 0, 0.04]);

    // Happy expression + blink
    const happyVals = new Float32Array(frames);
    const blinkVals = new Float32Array(frames);
    for (let i = 0; i < frames; i++) {
      const u = i / (frames - 1);
      happyVals[i] = 0.4 + 0.4 * Math.sin(u * Math.PI);
      blinkVals[i] = u > 0.45 && u < 0.55 ? Math.sin(((u - 0.45) / 0.1) * Math.PI) : 0;
    }
    expressions.push({ name: 'happy', preset: 'happy', times, values: happyVals });
    expressions.push({ name: 'blink', preset: 'blink', times, values: blinkVals });
  } else if (preset === 'walk') {
    pushHipsPosTrack((u) => [Math.sin(u * TAU) * 0.025, Math.abs(Math.sin(u * TAU)) * 0.04 - 0.02, 0]);
    pushEulerTrack('hips', (u) => [0.04, Math.sin(u * TAU) * 0.14, Math.cos(u * TAU) * 0.04]);
    pushEulerTrack('spine', (u) => [0.05, -Math.sin(u * TAU) * 0.12, -Math.cos(u * TAU) * 0.03]);
    pushEulerTrack('chest', (u) => [0.03, -Math.sin(u * TAU) * 0.1, 0]);
    pushEulerTrack('head', (u) => [-0.04, Math.sin(u * TAU) * 0.05, 0]);

    // Arms swinging opposite to legs
    pushEulerTrack('leftUpperArm', (u) => [0, Math.sin(u * TAU) * 0.48, -1.28]);
    pushEulerTrack('leftLowerArm', (u) => [0, Math.max(0.15, 0.35 + Math.sin(u * TAU) * 0.28), 0]);
    pushEulerTrack('rightUpperArm', (u) => [0, Math.sin(u * TAU) * 0.48, 1.28]);
    pushEulerTrack('rightLowerArm', (u) => [0, -Math.max(0.15, 0.35 - Math.sin(u * TAU) * 0.28), 0]);

    // Legs striding
    pushEulerTrack('leftUpperLeg', (u) => [Math.sin(u * TAU) * 0.52, 0, 0]);
    pushEulerTrack('leftLowerLeg', (u) => [Math.max(0, -Math.cos(u * TAU) * 0.72 + 0.18), 0, 0]);
    pushEulerTrack('leftFoot', (u) => [Math.cos(u * TAU) * 0.22, 0, 0]);

    pushEulerTrack('rightUpperLeg', (u) => [-Math.sin(u * TAU) * 0.52, 0, 0]);
    pushEulerTrack('rightLowerLeg', (u) => [Math.max(0, Math.cos(u * TAU) * 0.72 + 0.18), 0, 0]);
    pushEulerTrack('rightFoot', (u) => [-Math.cos(u * TAU) * 0.22, 0, 0]);
  } else {
    // Breathing idle
    pushHipsPosTrack((u) => [Math.sin(u * TAU) * 0.015, Math.sin(u * TAU) * 0.01, 0]);
    pushEulerTrack('spine', (u) => [Math.sin(u * TAU) * 0.035, 0, Math.sin(u * TAU) * 0.02]);
    pushEulerTrack('chest', (u) => [-Math.sin(u * TAU) * 0.04, 0, 0]);
    pushEulerTrack('head', (u) => [Math.sin(u * TAU) * 0.03, Math.sin(u * TAU * 0.5) * 0.08, 0]);
    pushEulerTrack('leftUpperArm', (u) => [0.06, 0.08, -1.24 + Math.sin(u * TAU) * 0.03]);
    pushEulerTrack('leftLowerArm', () => [0, 0.28, -0.06]);
    pushEulerTrack('rightUpperArm', (u) => [0.06, -0.08, 1.24 - Math.sin(u * TAU) * 0.03]);
    pushEulerTrack('rightLowerArm', () => [0, -0.28, 0.06]);
  }

  const labelMap = {
    wave: 'Ejemplo_Saludo.fbx',
    walk: 'Ejemplo_Caminata.bvh',
    idle: 'Ejemplo_Respiracion.glb',
  };

  const clip = new THREE.AnimationClip(`sample_${preset}`, duration, tracks);
  root.updateMatrixWorld(true);

  return {
    fileName: labelMap[preset],
    format: 'sample',
    root,
    nodeMap,
    bones,
    clips: [{ id: 'clip-0', name: `sample_${preset}`, duration, clip, expressions }],
    detectedRig: 'Mixamo (Demo)',
    suggestedUnitScale: 1.0,
    metadata: {
      tipo: 'Animación de prueba integrada',
      huesos: String(bones.length),
    },
  };
}
