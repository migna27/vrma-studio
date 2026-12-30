import * as THREE from 'three';
import type {
  ExpressionTrackData,
  LoadedAnimationAsset,
  ParsedVmd,
  SourceBoneInfo,
  VmdBoneKeyframe,
  VmdDetectedFeatures,
  VmdMorphKeyframe,
  VrmExpressionPresetName,
} from '../../types/vrma';
import {
  KNOWN_MMD_BONE_NAMES,
  MMD_RIG_PRESETS,
  buildMmdSkeleton,
} from './vmdSolver';

export { MMD_RIG_PRESETS } from './vmdSolver';
export type { ParsedVmd } from '../../types/vrma';

/**
 * Normalize MMD bone/morph names using Unicode NFKC (converts full-width ASCII/digits/Katakana
 * such as 上半身２, 左足ＩＫ, 左人指１, ｸﾞﾙｰﾌﾞ into consistent forms) and canonical finger aliases.
 */
export function normalizeMmdName(raw: string): string {
  const nfkc = raw.trim().normalize('NFKC');
  return nfkc
    .replace(/^左人差し指([123])$/, '左人指$1')
    .replace(/^右人差し指([123])$/, '右人指$1');
}

const MMD_MORPH_TO_VRM_PRESET: Record<string, VrmExpressionPresetName> = {
  'あ': 'aa',
  'い': 'ih',
  'う': 'ou',
  'え': 'ee',
  'お': 'oh',
  'まばたき': 'blink',
  'ウィンク': 'blinkLeft',
  'ウィンク2': 'blinkLeft',
  'ウィンク右': 'blinkRight',
  'ウィンク2右': 'blinkRight',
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
 * Parse a binary Vocaloid Motion Data (.vmd) buffer preserving raw MMD units
 * and NFKC-normalized bone/morph names for direct solver evaluation.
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
  const presentBoneNames = new Set<string>();
  let maxFrame = 0;

  for (let i = 0; i < boneCount && offset + 111 <= bytes.byteLength; i++) {
    const rawBoneName = decodeShiftJis(bytes.subarray(offset, offset + 15));
    const boneName = normalizeMmdName(rawBoneName);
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

    if (boneName) {
      presentBoneNames.add(boneName);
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
  }

  // Morph / expression keyframes (23 bytes each)
  const morphKeyframes: VmdMorphKeyframe[] = [];
  if (offset + 4 <= bytes.byteLength) {
    const morphCount = view.getUint32(offset, true);
    offset += 4;
    for (let i = 0; i < morphCount && offset + 23 <= bytes.byteLength; i++) {
      const rawMorphName = decodeShiftJis(bytes.subarray(offset, offset + 15));
      const morphName = normalizeMmdName(rawMorphName);
      offset += 15;
      const frame = view.getUint32(offset, true);
      offset += 4;
      if (frame > maxFrame) maxFrame = frame;
      const weight = view.getFloat32(offset, true);
      offset += 4;
      if (morphName) {
        morphKeyframes.push({ morphName, frame, weight });
      }
    }
  }

  const ignoredBones = Array.from(presentBoneNames).filter(
    (name) => !KNOWN_MMD_BONE_NAMES.has(name),
  );

  const detectedFeatures: VmdDetectedFeatures = {
    hasLegIk:
      presentBoneNames.has('左足IK') ||
      presentBoneNames.has('右足IK') ||
      presentBoneNames.has('左足IK親') ||
      presentBoneNames.has('右足IK親'),
    hasGroove: presentBoneNames.has('グルーブ'),
    hasTwistBones:
      presentBoneNames.has('左腕捩') ||
      presentBoneNames.has('右腕捩') ||
      presentBoneNames.has('左手捩') ||
      presentBoneNames.has('右手捩'),
    hasShoulderP: presentBoneNames.has('左肩P') || presentBoneNames.has('右肩P'),
    hasUpperBody2: presentBoneNames.has('上半身2'),
    hasEyes:
      presentBoneNames.has('両目') ||
      presentBoneNames.has('左目') ||
      presentBoneNames.has('右目'),
    ignoredBones,
  };

  return { header, modelName, boneKeyframes, morphKeyframes, maxFrame, detectedFeatures };
}

/**
 * Load a VMD buffer into a LoadedAnimationAsset backed by the full MMD hierarchy
 * and raw `vmdData` evaluated directly by `VmdRigEvaluator` during VRMA export.
 */
export function loadVmdAsAsset(fileName: string, buffer: ArrayBuffer): LoadedAnimationAsset {
  const parsed = parseVmdBinary(buffer);
  const fps = 30;
  const totalFrames = Math.max(parsed.maxFrame, 1);
  const duration = totalFrames / fps;

  const { root, nodeMap, defs } = buildMmdSkeleton(MMD_RIG_PRESETS.tda);
  const boneMeta = new Map<
    string,
    { parentName: string | null; depth: number; hasRot: boolean; hasPos: boolean }
  >();

  for (const def of defs) {
    const parentDepth =
      def.parent && boneMeta.has(def.parent) ? boneMeta.get(def.parent)!.depth : -1;
    boneMeta.set(def.jp, {
      parentName: def.parent,
      depth: parentDepth + 1,
      hasRot: false,
      hasPos: false,
    });
  }

  // Mark tracks & add any extra unknown VMD bones to root so they show up in the inspector
  for (const kf of parsed.boneKeyframes) {
    if (!nodeMap.has(kf.boneName)) {
      const extra = new THREE.Bone();
      extra.name = kf.boneName;
      root.add(extra);
      nodeMap.set(kf.boneName, extra);
      boneMeta.set(kf.boneName, { parentName: null, depth: 0, hasRot: false, hasPos: false });
    }
    const meta = boneMeta.get(kf.boneName)!;
    meta.hasRot = true;
    if (Math.abs(kf.position[0]) + Math.abs(kf.position[1]) + Math.abs(kf.position[2]) > 1e-4) {
      meta.hasPos = true;
    }
  }

  // Mark synthesized targets as animated so bone auto-mapping prioritizes them cleanly
  if (
    parsed.detectedFeatures.hasLegIk ||
    boneMeta.get('センター')?.hasPos ||
    boneMeta.get('グルーブ')?.hasPos
  ) {
    const lowerMeta = boneMeta.get('下半身');
    if (lowerMeta) {
      lowerMeta.hasPos = true;
      lowerMeta.hasRot = true;
    }
  }
  if (parsed.detectedFeatures.hasLegIk) {
    for (const b of ['左足', '左ひざ', '左足首', '右足', '右ひざ', '右足首']) {
      const m = boneMeta.get(b);
      if (m) m.hasRot = true;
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
  const clip = new THREE.AnimationClip(clipName, duration, []);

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
    suggestedUnitScale: 0.08,
    vmdData: parsed,
    metadata: {
      modelo: parsed.modelName || 'Desconocido',
      fotogramas: String(totalFrames),
      legIK: parsed.detectedFeatures.hasLegIk ? 'Sí' : 'No',
      expresiones: String(expressions.length),
    },
  };
}
