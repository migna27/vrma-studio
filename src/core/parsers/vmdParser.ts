import * as THREE from 'three';
import type {
  ExpressionTrackData,
  LoadedAnimationAsset,
  SourceBoneInfo,
  VrmExpressionPresetName,
} from '../../types/vrma';

interface VmdBoneKeyframe {
  boneName: string;
  frame: number;
  position: [number, number, number];
  rotation: [number, number, number, number];
  /** Bezier control points (x1, y1, x2, y2) normalized 0..1 for X, Y, Z, R */
  interpX: [number, number, number, number];
  interpY: [number, number, number, number];
  interpZ: [number, number, number, number];
  interpR: [number, number, number, number];
}

interface VmdMorphKeyframe {
  morphName: string;
  frame: number;
  weight: number;
}

export interface ParsedVmd {
  header: string;
  modelName: string;
  boneKeyframes: VmdBoneKeyframe[];
  morphKeyframes: VmdMorphKeyframe[];
  maxFrame: number;
}

/** Standard MMD humanoid skeleton hierarchy in Japanese bone names (in right-handed glTF meters) */
interface MmdBoneDef {
  jp: string;
  parent: string | null;
  pos: [number, number, number];
}

const MMD_STANDARD_SKELETON: MmdBoneDef[] = [
  { jp: '全ての親', parent: null, pos: [0, 0, 0] },
  { jp: 'センター', parent: '全ての親', pos: [0, 0.92, 0] },
  { jp: 'グルーブ', parent: 'センター', pos: [0, 0, 0] },
  { jp: '腰', parent: 'グルーブ', pos: [0, 0, 0] },
  { jp: '下半身', parent: '腰', pos: [0, 0, 0] },
  { jp: '上半身', parent: '腰', pos: [0, 0.11, 0] },
  { jp: '上半身2', parent: '上半身', pos: [0, 0.14, 0] },
  { jp: '首', parent: '上半身2', pos: [0, 0.20, 0] },
  { jp: '頭', parent: '首', pos: [0, 0.09, 0] },
  { jp: '左目', parent: '頭', pos: [0.032, 0.075, 0.08] },
  { jp: '右目', parent: '頭', pos: [-0.032, 0.075, 0.08] },

  // Legs
  { jp: '左足', parent: '下半身', pos: [0.095, -0.04, 0] },
  { jp: '左ひざ', parent: '左足', pos: [0, -0.41, 0] },
  { jp: '左足首', parent: '左ひざ', pos: [0, -0.40, 0] },
  { jp: '左つま先', parent: '左足首', pos: [0, -0.05, 0.11] },

  { jp: '右足', parent: '下半身', pos: [-0.095, -0.04, 0] },
  { jp: '右ひざ', parent: '右足', pos: [0, -0.41, 0] },
  { jp: '右足首', parent: '右ひざ', pos: [0, -0.40, 0] },
  { jp: '右つま先', parent: '右足首', pos: [0, -0.05, 0.11] },

  // Arms
  { jp: '左肩', parent: '上半身2', pos: [0.055, 0.15, 0] },
  { jp: '左腕', parent: '左肩', pos: [0.11, 0, 0] },
  { jp: '左ひじ', parent: '左腕', pos: [0.25, 0, 0] },
  { jp: '左手首', parent: '左ひじ', pos: [0.23, 0, 0] },

  { jp: '右肩', parent: '上半身2', pos: [-0.055, 0.15, 0] },
  { jp: '右腕', parent: '右肩', pos: [-0.11, 0, 0] },
  { jp: '右ひじ', parent: '右腕', pos: [-0.25, 0, 0] },
  { jp: '右手首', parent: '右ひじ', pos: [-0.23, 0, 0] },

  // Left fingers
  { jp: '左親指０', parent: '左手首', pos: [0.025, -0.01, 0.025] },
  { jp: '左親指１', parent: '左親指０', pos: [0.022, 0, 0.018] },
  { jp: '左親指２', parent: '左親指１', pos: [0.018, 0, 0.014] },
  { jp: '左人指１', parent: '左手首', pos: [0.07, 0, 0.026] },
  { jp: '左人指２', parent: '左人指１', pos: [0.032, 0, 0] },
  { jp: '左人指３', parent: '左人指２', pos: [0.022, 0, 0] },
  { jp: '左中指１', parent: '左手首', pos: [0.074, 0, 0.008] },
  { jp: '左中指２', parent: '左中指１', pos: [0.035, 0, 0] },
  { jp: '左中指３', parent: '左中指２', pos: [0.024, 0, 0] },
  { jp: '左薬指１', parent: '左手首', pos: [0.07, 0, -0.01] },
  { jp: '左薬指２', parent: '左薬指１', pos: [0.032, 0, 0] },
  { jp: '左薬指３', parent: '左薬指２', pos: [0.022, 0, 0] },
  { jp: '左小指１', parent: '左手首', pos: [0.064, 0, -0.026] },
  { jp: '左小指２', parent: '左小指１', pos: [0.026, 0, 0] },
  { jp: '左小指３', parent: '左小指２', pos: [0.018, 0, 0] },

  // Right fingers
  { jp: '右親指０', parent: '右手首', pos: [-0.025, -0.01, 0.025] },
  { jp: '右親指１', parent: '右親指０', pos: [-0.022, 0, 0.018] },
  { jp: '右親指２', parent: '右親指１', pos: [-0.018, 0, 0.014] },
  { jp: '右人指１', parent: '右手首', pos: [-0.07, 0, 0.026] },
  { jp: '右人指２', parent: '右人指１', pos: [-0.032, 0, 0] },
  { jp: '右人指３', parent: '右人指２', pos: [-0.022, 0, 0] },
  { jp: '右中指１', parent: '右手首', pos: [-0.074, 0, 0.008] },
  { jp: '右中指２', parent: '右中指１', pos: [-0.035, 0, 0] },
  { jp: '右中指３', parent: '右中指２', pos: [-0.024, 0, 0] },
  { jp: '右薬指１', parent: '右手首', pos: [-0.07, 0, -0.01] },
  { jp: '右薬指２', parent: '右薬指１', pos: [-0.032, 0, 0] },
  { jp: '右薬指３', parent: '右薬指２', pos: [-0.022, 0, 0] },
  { jp: '右小指１', parent: '右手首', pos: [-0.064, 0, -0.026] },
  { jp: '右小指２', parent: '右小指１', pos: [-0.026, 0, 0] },
  { jp: '右小指３', parent: '右小指２', pos: [-0.018, 0, 0] },
];

const MMD_MORPH_TO_VRM_PRESET: Record<string, VrmExpressionPresetName> = {
  'あ': 'aa',
  'い': 'ih',
  'う': 'ou',
  'え': 'ee',
  'お': 'oh',
  'まばたき': 'blink',
  'ウィンク': 'blinkLeft',
  'ウィンク２': 'blinkLeft',
  'ウィンク右': 'blinkRight',
  'ｳｨﾝｸ２右': 'blinkRight',
  '笑い': 'happy',
  'にこり': 'happy',
  '怒り': 'angry',
  '困る': 'sad',
  '悲しみ': 'sad',
  'びっくり': 'surprised',
  '驚き': 'surprised',
  'じと目': 'relaxed',
  'なごみ': 'relaxed',
};

function decodeShiftJis(bytes: Uint8Array): string {
  let end = bytes.indexOf(0);
  if (end === -1) end = bytes.length;
  const slice = bytes.subarray(0, end);
  try {
    return new TextDecoder('shift-jis').decode(slice).trim();
  } catch {
    return new TextDecoder('utf-8', { fatal: false }).decode(slice).trim();
  }
}

/**
 * Evaluate VMD cubic Bezier easing curve at normalized x in [0, 1].
 */
function evalVmdBezier(x: number, x1: number, y1: number, x2: number, y2: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  // Newton-Raphson for t given B_x(t) = x
  let t = x;
  for (let i = 0; i < 6; i++) {
    const mt = 1 - t;
    const bx = 3 * mt * mt * t * x1 + 3 * mt * t * t * x2 + t * t * t;
    const dbx = 3 * mt * mt * x1 + 6 * mt * t * (x2 - x1) + 3 * t * t * (1 - x2);
    if (Math.abs(dbx) < 1e-6) break;
    t = Math.max(0, Math.min(1, t - (bx - x) / dbx));
  }
  const mt = 1 - t;
  return 3 * mt * mt * t * y1 + 3 * mt * t * t * y2 + t * t * t;
}

/**
 * Parse a binary Vocaloid Motion Data (.vmd) buffer.
 */
export function parseVmdBinary(buffer: ArrayBuffer): ParsedVmd {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  if (bytes.byteLength < 54) {
    throw new Error('Archivo VMD inválido o truncado.');
  }

  const header = decodeShiftJis(bytes.subarray(0, 30));
  if (!header.startsWith('Vocaloid Motion Data')) {
    throw new Error(`Encabezado VMD no reconocido: "${header}"`);
  }

  const isVmd2 = header.includes('0002');
  const modelNameLength = isVmd2 ? 20 : 10;
  let offset = 30;
  const modelName = decodeShiftJis(bytes.subarray(offset, offset + modelNameLength));
  offset += modelNameLength;

  // Bone keyframes (111 bytes each)
  const boneCount = view.getUint32(offset, true);
  offset += 4;

  const boneKeyframes: VmdBoneKeyframe[] = [];
  let maxFrame = 0;

  for (let i = 0; i < boneCount && offset + 111 <= bytes.byteLength; i++) {
    const boneName = decodeShiftJis(bytes.subarray(offset, offset + 15));
    offset += 15;
    const frame = view.getUint32(offset, true);
    offset += 4;
    if (frame > maxFrame) maxFrame = frame;

    const px = view.getFloat32(offset, true);
    const py = view.getFloat32(offset + 4, true);
    const pz = view.getFloat32(offset + 8, true);
    offset += 12;

    const rx = view.getFloat32(offset, true);
    const ry = view.getFloat32(offset + 4, true);
    const rz = view.getFloat32(offset + 8, true);
    const rw = view.getFloat32(offset + 12, true);
    offset += 16;

    // 64 bytes interpolation table:
    // X: [0]=x1, [4]=y1, [8]=x2, [12]=y2
    // Y: [1]=x1, [5]=y1, [9]=x2, [13]=y2
    // Z: [2]=x1, [6]=y1, [10]=x2, [14]=y2
    // R: [3]=x1, [7]=y1, [11]=x2, [15]=y2
    const interpX: [number, number, number, number] = [
      bytes[offset + 0] / 127,
      bytes[offset + 4] / 127,
      bytes[offset + 8] / 127,
      bytes[offset + 12] / 127,
    ];
    const interpY: [number, number, number, number] = [
      bytes[offset + 1] / 127,
      bytes[offset + 5] / 127,
      bytes[offset + 9] / 127,
      bytes[offset + 13] / 127,
    ];
    const interpZ: [number, number, number, number] = [
      bytes[offset + 2] / 127,
      bytes[offset + 6] / 127,
      bytes[offset + 10] / 127,
      bytes[offset + 14] / 127,
    ];
    const interpR: [number, number, number, number] = [
      bytes[offset + 3] / 127,
      bytes[offset + 7] / 127,
      bytes[offset + 11] / 127,
      bytes[offset + 15] / 127,
    ];
    offset += 64;

    boneKeyframes.push({
      boneName,
      frame,
      position: [px, py, pz],
      rotation: [rx, ry, rz, rw],
      interpX,
      interpY,
      interpZ,
      interpR,
    });
  }

  // Morph / expression keyframes (23 bytes each)
  const morphKeyframes: VmdMorphKeyframe[] = [];
  if (offset + 4 <= bytes.byteLength) {
    const morphCount = view.getUint32(offset, true);
    offset += 4;
    for (let i = 0; i < morphCount && offset + 23 <= bytes.byteLength; i++) {
      const morphName = decodeShiftJis(bytes.subarray(offset, offset + 15));
      offset += 15;
      const frame = view.getUint32(offset, true);
      offset += 4;
      if (frame > maxFrame) maxFrame = frame;
      const weight = view.getFloat32(offset, true);
      offset += 4;
      morphKeyframes.push({ morphName, frame, weight });
    }
  }

  return { header, modelName, boneKeyframes, morphKeyframes, maxFrame };
}

/**
 * Convert MMD (left-handed, facing -Z) quaternion to glTF/VRM 1.0 (right-handed, facing +Z).
 * In MMD -> VRM 1.0: X -> -X, Y -> Y, Z -> Z (Wait: MMD is Left-Handed with +X = character's left, +Y = up, -Z = forward;
 * glTF/VRM 1.0 is Right-Handed with +X = character's left, +Y = up, +Z = forward -> mirroring Z axis!).
 * Mirroring Z: position (x, y, -z) and quaternion (-qx, -qy, qz, qw).
 */
function mmdPosToGltf(p: [number, number, number]): [number, number, number] {
  // MMD 1 unit ≈ 0.08 meters
  const MMD_SCALE = 0.08;
  return [p[0] * MMD_SCALE, p[1] * MMD_SCALE, -p[2] * MMD_SCALE];
}

function mmdQuatToGltf(q: [number, number, number, number]): THREE.Quaternion {
  const len = Math.hypot(q[0], q[1], q[2], q[3]);
  if (len < 1e-6) return new THREE.Quaternion();
  return new THREE.Quaternion(-q[0] / len, -q[1] / len, q[2] / len, q[3] / len).normalize();
}

/**
 * Load a VMD buffer into a standard LoadedAnimationAsset with reconstructed MMD skeleton
 * and 30fps Bezier-evaluated bone & expression tracks.
 */
export function loadVmdAsAsset(fileName: string, buffer: ArrayBuffer): LoadedAnimationAsset {
  const parsed = parseVmdBinary(buffer);
  const fps = 30;
  const totalFrames = Math.max(parsed.maxFrame, 1);
  const duration = totalFrames / fps;

  // Build standard MMD skeleton
  const root = new THREE.Group();
  root.name = 'MMD_Root';
  const nodeMap = new Map<string, THREE.Object3D>();
  const boneMeta = new Map<string, { parentName: string | null; depth: number; hasRot: boolean; hasPos: boolean }>();

  const knownDefs = new Map(MMD_STANDARD_SKELETON.map((d) => [d.jp, d]));

  // Add standard MMD bones
  for (const def of MMD_STANDARD_SKELETON) {
    const bone = new THREE.Bone();
    bone.name = def.jp;
    bone.position.set(def.pos[0], def.pos[1], def.pos[2]);
    const parent = def.parent ? nodeMap.get(def.parent) ?? root : root;
    parent.add(bone);
    nodeMap.set(def.jp, bone);
    const parentDepth = def.parent && boneMeta.has(def.parent) ? boneMeta.get(def.parent)!.depth : -1;
    boneMeta.set(def.jp, {
      parentName: def.parent,
      depth: parentDepth + 1,
      hasRot: false,
      hasPos: false,
    });
  }

  // Group bone keyframes by boneName
  const byBone = new Map<string, VmdBoneKeyframe[]>();
  for (const kf of parsed.boneKeyframes) {
    let list = byBone.get(kf.boneName);
    if (!list) {
      list = [];
      byBone.set(kf.boneName, list);
    }
    list.push(kf);
  }

  // Ensure any extra bones present in VMD exist as nodes
  for (const boneName of byBone.keys()) {
    if (!nodeMap.has(boneName)) {
      const extra = new THREE.Bone();
      extra.name = boneName;
      root.add(extra);
      nodeMap.set(boneName, extra);
      boneMeta.set(boneName, { parentName: null, depth: 0, hasRot: false, hasPos: false });
    }
  }

  const tracks: THREE.KeyframeTrack[] = [];

  for (const [boneName, keyframes] of byBone.entries()) {
    keyframes.sort((a, b) => a.frame - b.frame);
    // Deduplicate same frame (keep last)
    const dedup: VmdBoneKeyframe[] = [];
    for (const kf of keyframes) {
      if (dedup.length > 0 && dedup[dedup.length - 1].frame === kf.frame) {
        dedup[dedup.length - 1] = kf;
      } else {
        dedup.push(kf);
      }
    }

    const meta = boneMeta.get(boneName)!;
    const def = knownDefs.get(boneName);
    const restPos = def ? def.pos : [0, 0, 0];

    // Sample at 30fps using VMD Bezier curves for smooth accurate playback
    const sampleCount = Math.min(totalFrames + 1, 6000);
    const times = new Float32Array(sampleCount);
    const rotValues = new Float32Array(sampleCount * 4);
    const posValues = new Float32Array(sampleCount * 3);

    let hasNonZeroPos = false;
    let hasNonIdentityRot = false;
    let segIdx = 0;

    const qA = new THREE.Quaternion();
    const qB = new THREE.Quaternion();
    const qOut = new THREE.Quaternion();

    for (let f = 0; f < sampleCount; f++) {
      const framePos = sampleCount === totalFrames + 1 ? f : (f / (sampleCount - 1)) * totalFrames;
      times[f] = framePos / fps;

      while (segIdx + 1 < dedup.length && dedup[segIdx + 1].frame <= framePos) {
        segIdx++;
      }

      const k0 = dedup[segIdx];
      const k1 = segIdx + 1 < dedup.length ? dedup[segIdx + 1] : k0;

      if (k0 === k1 || framePos <= k0.frame) {
        const p = mmdPosToGltf(k0.position);
        const q = mmdQuatToGltf(k0.rotation);
        posValues[f * 3 + 0] = restPos[0] + p[0];
        posValues[f * 3 + 1] = restPos[1] + p[1];
        posValues[f * 3 + 2] = restPos[2] + p[2];
        rotValues[f * 4 + 0] = q.x;
        rotValues[f * 4 + 1] = q.y;
        rotValues[f * 4 + 2] = q.z;
        rotValues[f * 4 + 3] = q.w;
        if (Math.abs(p[0]) + Math.abs(p[1]) + Math.abs(p[2]) > 1e-4) hasNonZeroPos = true;
        if (Math.abs(q.w) < 0.9999) hasNonIdentityRot = true;
      } else {
        const u = (framePos - k0.frame) / (k1.frame - k0.frame);
        const tx = evalVmdBezier(u, ...k1.interpX);
        const ty = evalVmdBezier(u, ...k1.interpY);
        const tz = evalVmdBezier(u, ...k1.interpZ);
        const tr = evalVmdBezier(u, ...k1.interpR);

        const p0 = mmdPosToGltf(k0.position);
        const p1 = mmdPosToGltf(k1.position);
        const px = p0[0] + (p1[0] - p0[0]) * tx;
        const py = p0[1] + (p1[1] - p0[1]) * ty;
        const pz = p0[2] + (p1[2] - p0[2]) * tz;

        posValues[f * 3 + 0] = restPos[0] + px;
        posValues[f * 3 + 1] = restPos[1] + py;
        posValues[f * 3 + 2] = restPos[2] + pz;

        qA.copy(mmdQuatToGltf(k0.rotation));
        qB.copy(mmdQuatToGltf(k1.rotation));
        qOut.slerpQuaternions(qA, qB, tr);

        rotValues[f * 4 + 0] = qOut.x;
        rotValues[f * 4 + 1] = qOut.y;
        rotValues[f * 4 + 2] = qOut.z;
        rotValues[f * 4 + 3] = qOut.w;

        if (Math.abs(px) + Math.abs(py) + Math.abs(pz) > 1e-4) hasNonZeroPos = true;
        if (Math.abs(qOut.w) < 0.9999) hasNonIdentityRot = true;
      }
    }

    if (hasNonIdentityRot || dedup.length > 0) {
      tracks.push(new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, rotValues));
      meta.hasRot = true;
    }
    if (hasNonZeroPos) {
      tracks.push(new THREE.VectorKeyframeTrack(`${boneName}.position`, times, posValues));
      meta.hasPos = true;
    }
  }

  // Group morph keyframes -> ExpressionTrackData
  const byMorph = new Map<string, VmdMorphKeyframe[]>();
  for (const mkf of parsed.morphKeyframes) {
    let list = byMorph.get(mkf.morphName);
    if (!list) {
      list = [];
      byMorph.set(mkf.morphName, list);
    }
    list.push(mkf);
  }

  const expressions: ExpressionTrackData[] = [];
  for (const [morphName, list] of byMorph.entries()) {
    list.sort((a, b) => a.frame - b.frame);
    const times = new Float32Array(list.length);
    const values = new Float32Array(list.length);
    for (let i = 0; i < list.length; i++) {
      times[i] = list[i].frame / fps;
      values[i] = Math.max(0, Math.min(1, list[i].weight));
    }
    expressions.push({
      name: morphName,
      preset: MMD_MORPH_TO_VRM_PRESET[morphName] ?? null,
      times,
      values,
    });
  }

  const clipName = fileName.replace(/\.vmd$/i, '');
  const clip = new THREE.AnimationClip(clipName, duration, tracks);

  const bones: SourceBoneInfo[] = Array.from(boneMeta.entries()).map(([name, info]) => ({
    name,
    parentName: info.parentName,
    depth: info.depth,
    hasRotationTrack: info.hasRot,
    hasPositionTrack: info.hasPos,
  }));

  root.updateMatrixWorld(true);

  return {
    fileName,
    format: 'vmd',
    root,
    nodeMap,
    bones,
    clips: [{ id: 'clip-0', name: clipName, duration, clip, expressions }],
    detectedRig: 'MMD (VMD)',
    suggestedUnitScale: 1.0, // Already converted to meters
    metadata: {
      modelo: parsed.modelName || 'Desconocido',
      fotogramas: String(totalFrames),
      expresiones: String(expressions.length),
    },
  };
}
