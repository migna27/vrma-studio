import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMAnimationLoaderPlugin, type VRMAnimation } from '@pixiv/three-vrm-animation';
import { createSampleAnimationAsset, loadAnimationBuffer } from '../parsers/animationLoader';
import { autoMapBones, evaluateMapping } from '../boneMapper';
import { exportToVrma } from '../vrmaExporter';
import type { ExportSettings, SourceBoneInfo, VrmAvatarProportions } from '../../types/vrma';

function parseGlbJson(glb: Uint8Array): Record<string, any> {
  const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
  expect(view.getUint32(0, true)).toBe(0x46546c67); // "glTF"
  expect(view.getUint32(4, true)).toBe(2);
  expect(view.getUint32(8, true)).toBe(glb.byteLength);

  const jsonLen = view.getUint32(12, true);
  expect(view.getUint32(16, true)).toBe(0x4e4f534a); // "JSON"
  const jsonBytes = glb.subarray(20, 20 + jsonLen);
  return JSON.parse(new TextDecoder('utf-8').decode(jsonBytes));
}

function makeDefaultSettings(duration: number, overrides: Partial<ExportSettings> = {}): ExportSettings {
  return {
    fps: 30,
    startTime: 0,
    endTime: duration,
    unitScale: 1.0,
    hipsHeightOffset: 0,
    lockHipsXZ: false,
    lockHipsY: false,
    rotateY180: false,
    makeLoopable: false,
    includeExpressions: true,
    includeFingers: true,
    clipName: 'test_clip',
    mmdArmAngleDeg: 35,
    mmdSolveLegIk: true,
    mmdRigPreset: 'tda',
    mmdLegScale: 1.0,
    mmdAutoGround: true,
    ...overrides,
  };
}

// Verified Shift-JIS byte encodings for Japanese MMD bone/morph names
const SJIS = {
  全ての親: new Uint8Array([0x91, 0x53, 0x82, 0xc4, 0x82, 0xcc, 0x90, 0x65]),
  センター: new Uint8Array([0x83, 0x5a, 0x83, 0x93, 0x83, 0x5e, 0x81, 0x5b]),
  グルーブ: new Uint8Array([0x83, 0x4f, 0x83, 0x8b, 0x81, 0x5b, 0x83, 0x75]),
  腰: new Uint8Array([0x8d, 0x98]),
  下半身: new Uint8Array([0x89, 0xba, 0x94, 0xbc, 0x90, 0x67]),
  上半身: new Uint8Array([0x8f, 0xe3, 0x94, 0xbc, 0x90, 0x67]),
  上半身２: new Uint8Array([0x8f, 0xe3, 0x94, 0xbc, 0x90, 0x67, 0x82, 0x51]),
  左腕: new Uint8Array([0x8d, 0xb6, 0x98, 0x72]),
  左腕捩: new Uint8Array([0x8d, 0xb6, 0x98, 0x72, 0x9d, 0x80]),
  左ひじ: new Uint8Array([0x8d, 0xb6, 0x82, 0xd0, 0x82, 0xb6]),
  右腕: new Uint8Array([0x89, 0x45, 0x98, 0x72]),
  左足ＩＫ: new Uint8Array([0x8d, 0xb6, 0x91, 0xab, 0x82, 0x68, 0x82, 0x6a]),
  右足ＩＫ: new Uint8Array([0x89, 0x45, 0x91, 0xab, 0x82, 0x68, 0x82, 0x6a]),
  左人指１: new Uint8Array([0x8d, 0xb6, 0x90, 0x6c, 0x8e, 0x77, 0x82, 0x50]),
  両目: new Uint8Array([0x97, 0xbc, 0x96, 0xda]),
  あ: new Uint8Array([0x82, 0xa0]),
  まばたき: new Uint8Array([0x82, 0xdc, 0x82, 0xce, 0x82, 0xbd, 0x82, 0xab]),
} as const;

interface SyntheticBoneFrame {
  name: Uint8Array;
  frame: number;
  pos?: [number, number, number];
  rot?: [number, number, number, number];
}

interface SyntheticMorphFrame {
  name: Uint8Array;
  frame: number;
  weight: number;
}

function buildVmdBuffer(
  boneKeys: SyntheticBoneFrame[],
  morphKeys: SyntheticMorphFrame[] = [],
): ArrayBuffer {
  const totalSize = 30 + 20 + 4 + boneKeys.length * 111 + 4 + morphKeys.length * 23;
  const buf = new ArrayBuffer(totalSize);
  const bytes = new Uint8Array(buf);
  const view = new DataView(buf);

  const headerStr = 'Vocaloid Motion Data 0002';
  for (let i = 0; i < headerStr.length; i++) bytes[i] = headerStr.charCodeAt(i);
  const modelStr = 'TestMMDModel';
  for (let i = 0; i < modelStr.length; i++) bytes[30 + i] = modelStr.charCodeAt(i);

  let offset = 50;
  view.setUint32(offset, boneKeys.length, true);
  offset += 4;

  for (const k of boneKeys) {
    bytes.set(k.name, offset);
    offset += 15;
    view.setUint32(offset, k.frame, true);
    offset += 4;
    const pos = k.pos ?? [0, 0, 0];
    view.setFloat32(offset, pos[0], true);
    view.setFloat32(offset + 4, pos[1], true);
    view.setFloat32(offset + 8, pos[2], true);
    offset += 12;
    const rot = k.rot ?? [0, 0, 0, 1];
    view.setFloat32(offset, rot[0], true);
    view.setFloat32(offset + 4, rot[1], true);
    view.setFloat32(offset + 8, rot[2], true);
    view.setFloat32(offset + 12, rot[3], true);
    offset += 16;
    // Linear Bezier interpolation table (20,20 -> 107,107)
    for (let i = 0; i < 16; i++) {
      bytes[offset + i] = i < 8 ? 20 : 107;
    }
    offset += 64;
  }

  view.setUint32(offset, morphKeys.length, true);
  offset += 4;
  for (const m of morphKeys) {
    bytes.set(m.name, offset);
    offset += 15;
    view.setUint32(offset, m.frame, true);
    offset += 4;
    view.setFloat32(offset, m.weight, true);
    offset += 4;
  }

  return buf;
}

/** Construct a valid binary VMD 0002 buffer with ASCII/Shift-JIS bone & morph frames */
function buildSyntheticVmdBuffer(): ArrayBuffer {
  const angle = 0.5;
  const boneKeys: SyntheticBoneFrame[] = [
    { name: SJIS.センター, frame: 0 },
    { name: SJIS.センター, frame: 30, pos: [0, 1.0, 0], rot: [0, 0, Math.sin(angle / 2), Math.cos(angle / 2)] },
    { name: SJIS.上半身, frame: 0 },
    { name: SJIS.上半身, frame: 30, rot: [0, 0, Math.sin(angle / 2), Math.cos(angle / 2)] },
    { name: SJIS.右腕, frame: 0 },
    { name: SJIS.右腕, frame: 30, rot: [0, 0, Math.sin(angle / 2), Math.cos(angle / 2)] },
  ];
  const morphKeys: SyntheticMorphFrame[] = [
    { name: SJIS.あ, frame: 0, weight: 0 },
    { name: SJIS.あ, frame: 30, weight: 0.85 },
    { name: SJIS.まばたき, frame: 0, weight: 0 },
    { name: SJIS.まばたき, frame: 30, weight: 0.85 },
  ];
  return buildVmdBuffer(boneKeys, morphKeys);
}

async function parseVrma(glb: Uint8Array<ArrayBuffer>): Promise<VRMAnimation> {
  const loader = new GLTFLoader();
  loader.register((parser) => new VRMAnimationLoaderPlugin(parser));
  const buf = glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength);
  const gltf = await new Promise<any>((resolve, reject) => loader.parse(buf, '', resolve, reject));
  return (gltf.userData.vrmAnimations as VRMAnimation[])[0];
}

function readLastQuat(track: THREE.QuaternionKeyframeTrack): THREE.Quaternion {
  const n = track.values.length;
  return new THREE.Quaternion(
    track.values[n - 4],
    track.values[n - 3],
    track.values[n - 2],
    track.values[n - 1],
  );
}

describe('Bone Auto-Mapper', () => {
  it('maps Mixamo, Unreal, and MMD conventions to VRM 1.0 required bones', () => {
    const unrealBones: SourceBoneInfo[] = [
      'pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head',
      'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l',
      'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r',
      'thigh_l', 'calf_l', 'foot_l', 'ball_l',
      'thigh_r', 'calf_r', 'foot_r', 'ball_r',
    ].map((name) => ({ name, parentName: null, depth: 0, hasRotationTrack: true, hasPositionTrack: name === 'pelvis' }));

    const mapped = autoMapBones(unrealBones);
    const stats = evaluateMapping(mapped);
    expect(stats.requiredMapped).toBe(15);
    expect(stats.missingRequired).toHaveLength(0);
    expect(mapped.hips).toBe('pelvis');
    expect(mapped.leftUpperArm).toBe('upperarm_l');
    expect(mapped.rightFoot).toBe('foot_r');
  });
});

describe('VRMA 1.0 Binary Exporter & Round-Trip Validation', () => {
  it('exports valid VRMC_vrm_animation 1.0 GLB and round-trips through @pixiv/three-vrm-animation', async () => {
    const asset = createSampleAnimationAsset('wave');
    const mapping = autoMapBones(asset.bones);
    const clip = asset.clips[0];
    const settings = makeDefaultSettings(clip.duration, {
      fps: 30,
      makeLoopable: true,
    });

    const result = exportToVrma(asset, clip, mapping, settings);
    expect(result.glb.byteLength).toBeGreaterThan(1000);
    expect(result.mappedBonesCount).toBeGreaterThanOrEqual(15);
    expect(result.expressionCount).toBe(2); // happy + blink

    // Check raw glTF JSON compliance
    const json = parseGlbJson(result.glb);
    expect(json.extensionsUsed).toContain('VRMC_vrm_animation');
    expect(json.extensions.VRMC_vrm_animation.specVersion).toBe('1.0');

    const humanBones = json.extensions.VRMC_vrm_animation.humanoid.humanBones;
    const hipsNodeIdx = humanBones.hips.node;
    expect(json.nodes[hipsNodeIdx].translation[1]).toBeGreaterThan(0.5);

    // Ensure NO scale channels exist and NO non-hips humanoid bone has translation
    const humanBoneNodeSet = new Set<number>(Object.values(humanBones).map((b: any) => b.node));
    for (const ch of json.animations[0].channels) {
      expect(ch.target.path).not.toBe('scale');
      if (humanBoneNodeSet.has(ch.target.node) && ch.target.path === 'translation') {
        expect(ch.target.node).toBe(hipsNodeIdx);
      }
    }

    // Round-trip through official @pixiv/three-vrm-animation VRMAnimationLoaderPlugin
    const vrma = await parseVrma(result.glb);
    expect(vrma.duration).toBeCloseTo(clip.duration, 2);
    expect(vrma.restHipsPosition.y).toBeGreaterThan(0.5);
    expect(vrma.humanoidTracks.rotation.has('rightUpperArm')).toBe(true);
    expect(vrma.humanoidTracks.translation.has('hips')).toBe(true);
    expect(vrma.expressionTracks.preset.has('happy')).toBe(true);
    expect(vrma.expressionTracks.preset.has('blink')).toBe(true);

    // Verify real non-identity rotation motion was sampled into the VRMA track
    const rArmTrack = vrma.humanoidTracks.rotation.get('rightUpperArm')!;
    let maxRotDeviation = 0;
    for (let i = 0; i < rArmTrack.values.length; i += 4) {
      maxRotDeviation = Math.max(maxRotDeviation, 1 - Math.abs(rArmTrack.values[i + 3]));
    }
    expect(maxRotDeviation).toBeGreaterThan(0.05);
  });

  it('parses binary VMD 0002 (Shift-JIS bones + expressions) and exports to VRMA 1.0', async () => {
    const vmdBuf = buildSyntheticVmdBuffer();
    const asset = await loadAnimationBuffer('dance.vmd', vmdBuf);
    expect(asset.format).toBe('vmd');
    expect(asset.detectedRig).toBe('MMD (VMD)');
    expect(asset.suggestedUnitScale).toBe(0.08);
    expect(asset.clips[0].expressions.length).toBe(2);

    const mapping = autoMapBones(asset.bones);
    expect(mapping.hips).toBe('下半身');
    expect(mapping.spine).toBe('上半身');
    expect(mapping.rightUpperArm).toBe('右腕');

    const result = exportToVrma(
      asset,
      asset.clips[0],
      mapping,
      makeDefaultSettings(asset.clips[0].duration, { unitScale: asset.suggestedUnitScale }),
    );
    const json = parseGlbJson(result.glb);
    expect(json.extensions.VRMC_vrm_animation.expressions.preset.aa).toBeDefined();
    expect(json.extensions.VRMC_vrm_animation.expressions.preset.blink).toBeDefined();

    // Round-trip VMD->VRMA through VRMAnimationLoaderPlugin and verify non-identity rightUpperArm motion
    const vrma = await parseVrma(result.glb);
    const rArm = vrma.humanoidTracks.rotation.get('rightUpperArm')!;
    let maxDev = 0;
    for (let i = 0; i < rArm.values.length; i += 4) {
      maxDev = Math.max(maxDev, 1 - Math.abs(rArm.values[i + 3]));
    }
    expect(maxDev).toBeGreaterThan(0.02);
  });

  it('solves MMD CCD-IK legs with backward knee bend and level ankle', async () => {
    const vmdBuf = buildVmdBuffer([
      { name: SJIS.センター, frame: 0, pos: [0, 0, 0] },
      { name: SJIS.センター, frame: 30, pos: [0, -2.0, 0] },
      { name: SJIS.左足ＩＫ, frame: 0, pos: [0, 0, 0] },
      { name: SJIS.左足ＩＫ, frame: 30, pos: [0, 0, 0] },
      { name: SJIS.右足ＩＫ, frame: 0, pos: [0, 0, 0] },
      { name: SJIS.右足ＩＫ, frame: 30, pos: [0, 0, 0] },
    ]);
    const asset = await loadAnimationBuffer('squat_ik.vmd', vmdBuf);
    expect(asset.vmdData?.detectedFeatures.hasLegIk).toBe(true);

    const mapping = autoMapBones(asset.bones);
    const result = exportToVrma(
      asset,
      asset.clips[0],
      mapping,
      makeDefaultSettings(asset.clips[0].duration, {
        unitScale: asset.suggestedUnitScale,
        mmdSolveLegIk: true,
        mmdAutoGround: false,
      }),
    );

    const vrma = await parseVrma(result.glb);
    expect(vrma.humanoidTracks.rotation.has('leftUpperLeg')).toBe(true);
    expect(vrma.humanoidTracks.rotation.has('leftLowerLeg')).toBe(true);
    expect(vrma.humanoidTracks.rotation.has('leftFoot')).toBe(true);

    const qThigh = readLastQuat(vrma.humanoidTracks.rotation.get('leftUpperLeg')!);
    const qKnee = readLastQuat(vrma.humanoidTracks.rotation.get('leftLowerLeg')!);
    const qAnkle = readLastQuat(vrma.humanoidTracks.rotation.get('leftFoot')!);

    const kneeEuler = new THREE.Euler().setFromQuaternion(qKnee, 'XYZ');
    expect(kneeEuler.x).toBeGreaterThan(0.1);
    expect(Math.abs(kneeEuler.y)).toBeLessThan(0.05);
    expect(Math.abs(kneeEuler.z)).toBeLessThan(0.05);

    const qFootWorld = qThigh.clone().multiply(qKnee).multiply(qAnkle);
    expect(1 - Math.abs(qFootWorld.w)).toBeLessThan(0.01);
  });

  it('conjugates MMD A-Pose to VRM T-Pose and preserves arm twist bones', async () => {
    const deg35 = (35 * Math.PI) / 180;
    const deg30 = (30 * Math.PI) / 180;

    // 1. Identity MMD arms drop by -35 deg around Z in VRM T-Pose
    const restBuf = buildVmdBuffer([
      { name: SJIS.センター, frame: 0 },
      { name: SJIS.センター, frame: 30 },
      { name: SJIS.左腕, frame: 0 },
      { name: SJIS.左腕, frame: 30 },
      { name: SJIS.左ひじ, frame: 0 },
      { name: SJIS.左ひじ, frame: 30 },
    ]);
    const restAsset = await loadAnimationBuffer('apose.vmd', restBuf);
    const restResult = exportToVrma(
      restAsset,
      restAsset.clips[0],
      autoMapBones(restAsset.bones),
      makeDefaultSettings(restAsset.clips[0].duration, {
        unitScale: restAsset.suggestedUnitScale,
        mmdArmAngleDeg: 35,
      }),
    );
    const restVrma = await parseVrma(restResult.glb);
    const restArmEuler = new THREE.Euler().setFromQuaternion(
      readLastQuat(restVrma.humanoidTracks.rotation.get('leftUpperArm')!),
      'XYZ',
    );
    expect(restArmEuler.z).toBeCloseTo(-deg35, 2);
    const restElbowQ = readLastQuat(restVrma.humanoidTracks.rotation.get('leftLowerArm')!);
    expect(1 - Math.abs(restElbowQ.w)).toBeLessThan(1e-4);

    // 2. Raising 左腕 by +35 deg returns leftUpperArm near identity; 左腕捩 (along A-pose shaft axis) adds pure X twist
    const armAxisX = Math.cos(-deg35);
    const armAxisY = Math.sin(-deg35);
    const sinHalfTwist = Math.sin(deg30 / 2);
    const raisedBuf = buildVmdBuffer([
      { name: SJIS.センター, frame: 0 },
      { name: SJIS.センター, frame: 30 },
      { name: SJIS.左腕, frame: 0, rot: [0, 0, Math.sin(deg35 / 2), Math.cos(deg35 / 2)] },
      { name: SJIS.左腕, frame: 30, rot: [0, 0, Math.sin(deg35 / 2), Math.cos(deg35 / 2)] },
      { name: SJIS.左腕捩, frame: 0 },
      {
        name: SJIS.左腕捩,
        frame: 30,
        // Stored in MMD coordinates (x, y negated relative to glTF) around the A-pose arm shaft axis
        rot: [-armAxisX * sinHalfTwist, -armAxisY * sinHalfTwist, 0, Math.cos(deg30 / 2)],
      },
    ]);
    const raisedAsset = await loadAnimationBuffer('tpose_twist.vmd', raisedBuf);
    expect(raisedAsset.vmdData?.detectedFeatures.hasTwistBones).toBe(true);
    const raisedResult = exportToVrma(
      raisedAsset,
      raisedAsset.clips[0],
      autoMapBones(raisedAsset.bones),
      makeDefaultSettings(raisedAsset.clips[0].duration, {
        unitScale: raisedAsset.suggestedUnitScale,
        mmdArmAngleDeg: 35,
      }),
    );
    const raisedVrma = await parseVrma(raisedResult.glb);
    const raisedArmEuler = new THREE.Euler().setFromQuaternion(
      readLastQuat(raisedVrma.humanoidTracks.rotation.get('leftUpperArm')!),
      'XYZ',
    );
    expect(Math.abs(raisedArmEuler.z)).toBeLessThan(0.01);
    expect(raisedArmEuler.x).toBeCloseTo(deg30, 2);
  });

  it('evaluates full MMD root/pelvis chain so hips gets グルーブ/下半身 and spine cancels 下半身', async () => {
    const pelvisTilt = 0.4;
    const vmdBuf = buildVmdBuffer([
      { name: SJIS.全ての親, frame: 0 },
      { name: SJIS.全ての親, frame: 30 },
      { name: SJIS.センター, frame: 0 },
      { name: SJIS.センター, frame: 30 },
      { name: SJIS.グルーブ, frame: 0, pos: [0, 0, 0] },
      { name: SJIS.グルーブ, frame: 30, pos: [0, 1.5, 0] },
      { name: SJIS.腰, frame: 0 },
      { name: SJIS.腰, frame: 30 },
      { name: SJIS.下半身, frame: 0 },
      { name: SJIS.下半身, frame: 30, rot: [0, 0, Math.sin(pelvisTilt / 2), Math.cos(pelvisTilt / 2)] },
      { name: SJIS.上半身, frame: 0 },
      { name: SJIS.上半身, frame: 30 },
    ]);
    const asset = await loadAnimationBuffer('pelvis_chain.vmd', vmdBuf);
    expect(asset.vmdData?.detectedFeatures.hasGroove).toBe(true);

    const mapping = autoMapBones(asset.bones);
    expect(mapping.hips).toBe('下半身');
    expect(mapping.spine).toBe('上半身');

    const result = exportToVrma(
      asset,
      asset.clips[0],
      mapping,
      makeDefaultSettings(asset.clips[0].duration, {
        unitScale: asset.suggestedUnitScale,
        mmdAutoGround: false,
      }),
    );
    const vrma = await parseVrma(result.glb);
    const hipsTrans = vrma.humanoidTracks.translation.get('hips')!;
    const dy = hipsTrans.values[hipsTrans.values.length - 2] - hipsTrans.values[1];
    expect(dy).toBeCloseTo(1.5 * 0.08, 3);

    const qHips = readLastQuat(vrma.humanoidTracks.rotation.get('hips')!);
    const qSpine = readLastQuat(vrma.humanoidTracks.rotation.get('spine')!);
    const hipsEuler = new THREE.Euler().setFromQuaternion(qHips, 'XYZ');
    expect(Math.abs(hipsEuler.z - pelvisTilt)).toBeLessThan(0.02);

    const qSpineWorld = qHips.clone().multiply(qSpine);
    expect(1 - Math.abs(qSpineWorld.w)).toBeLessThan(1e-3);
  });

  it('normalizes full-width MMD names via NFKC and exports 両目 strictly via VRMA lookAt', async () => {
    const yaw = 0.25;
    const vmdBuf = buildVmdBuffer([
      { name: SJIS.センター, frame: 0 },
      { name: SJIS.センター, frame: 30 },
      { name: SJIS.上半身２, frame: 0 },
      { name: SJIS.上半身２, frame: 30, rot: [0, Math.sin(0.2 / 2), 0, Math.cos(0.2 / 2)] },
      { name: SJIS.左足ＩＫ, frame: 0 },
      { name: SJIS.左足ＩＫ, frame: 30 },
      { name: SJIS.左人指１, frame: 0 },
      { name: SJIS.左人指１, frame: 30, rot: [0, 0, Math.sin(0.3 / 2), Math.cos(0.3 / 2)] },
      { name: SJIS.両目, frame: 0 },
      { name: SJIS.両目, frame: 30, rot: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] },
    ]);
    const asset = await loadAnimationBuffer('nfkc_eyes.vmd', vmdBuf);
    expect(asset.vmdData?.detectedFeatures.hasUpperBody2).toBe(true);
    expect(asset.vmdData?.detectedFeatures.hasEyes).toBe(true);

    const mapping = autoMapBones(asset.bones);
    expect(mapping.chest).toBe('上半身2');
    expect(mapping.leftIndexProximal).toBe('左人指1');

    const result = exportToVrma(
      asset,
      asset.clips[0],
      mapping,
      makeDefaultSettings(asset.clips[0].duration, { unitScale: asset.suggestedUnitScale }),
    );
    expect(result.hasLookAt).toBe(true);

    const json = parseGlbJson(result.glb);
    const humanBones = json.extensions.VRMC_vrm_animation.humanoid.humanBones;
    expect(humanBones.leftEye).toBeUndefined();
    expect(humanBones.rightEye).toBeUndefined();
    expect(json.extensions.VRMC_vrm_animation.lookAt).toBeDefined();
    expect(typeof json.extensions.VRMC_vrm_animation.lookAt.node).toBe('number');
    expect(json.extensions.VRMC_vrm_animation.lookAt.offsetFromHeadBone).toHaveLength(3);

    const vrma = await parseVrma(result.glb);
    expect(vrma.lookAtTrack).not.toBeNull();
    expect(vrma.humanoidTracks.rotation.has('chest')).toBe(true);
    expect(vrma.humanoidTracks.rotation.has('leftIndexProximal')).toBe(true);
    expect(vrma.humanoidTracks.rotation.has('leftEye')).toBe(false);
    expect(vrma.humanoidTracks.rotation.has('rightEye')).toBe(false);

    const qLook = readLastQuat(vrma.lookAtTrack!);
    expect(qLook.angleTo(new THREE.Quaternion())).toBeCloseTo(yaw, 2);
  });

  it('calibrates MMD rig to VRM avatar proportions and applies 5th-percentile auto-grounding', async () => {
    const floatY = 3.0; // 3.0 * 0.08 = 0.24 m above ground
    const vmdBuf = buildVmdBuffer([
      { name: SJIS.センター, frame: 0, pos: [0, floatY, 0] },
      { name: SJIS.センター, frame: 30, pos: [0, floatY, 0] },
      { name: SJIS.左足ＩＫ, frame: 0, pos: [0, floatY, 0] },
      { name: SJIS.左足ＩＫ, frame: 30, pos: [0, floatY, 0] },
      { name: SJIS.右足ＩＫ, frame: 0, pos: [0, floatY, 0] },
      { name: SJIS.右足ＩＫ, frame: 30, pos: [0, floatY, 0] },
    ]);
    const asset = await loadAnimationBuffer('short_vrm.vmd', vmdBuf);
    const mapping = autoMapBones(asset.bones);
    const shortVrm: VrmAvatarProportions = {
      hipsHeight: 0.62,
      upperLegHeight: 0.57,
      thighLength: 0.27,
      shinLength: 0.27,
      ankleHeight: 0.05,
      legLength: 0.54,
      hipHalfWidth: 0.07,
      totalHeight: 1.15,
    };

    const tdaRes = exportToVrma(
      asset,
      asset.clips[0],
      mapping,
      makeDefaultSettings(asset.clips[0].duration, {
        unitScale: asset.suggestedUnitScale,
        mmdRigPreset: 'tda',
        mmdAutoGround: false,
      }),
    );
    const vrmNoGround = exportToVrma(
      asset,
      asset.clips[0],
      mapping,
      makeDefaultSettings(asset.clips[0].duration, {
        unitScale: asset.suggestedUnitScale,
        mmdRigPreset: 'vrm',
        mmdAutoGround: false,
      }),
      shortVrm,
    );
    const vrmGrounded = exportToVrma(
      asset,
      asset.clips[0],
      mapping,
      makeDefaultSettings(asset.clips[0].duration, {
        unitScale: asset.suggestedUnitScale,
        mmdRigPreset: 'vrm',
        mmdAutoGround: true,
      }),
      shortVrm,
    );

    const tdaVrma = await parseVrma(tdaRes.glb);
    const rawVrma = await parseVrma(vrmNoGround.glb);
    const groundedVrma = await parseVrma(vrmGrounded.glb);

    expect(rawVrma.restHipsPosition.y).toBeCloseTo(0.62, 2);
    expect(rawVrma.restHipsPosition.y).toBeLessThan(tdaVrma.restHipsPosition.y);

    const rawY = rawVrma.humanoidTracks.translation.get('hips')!.values[1];
    const groundedY = groundedVrma.humanoidTracks.translation.get('hips')!.values[1];
    expect(rawY - groundedY).toBeGreaterThan(0.15);
  });

  it('parses BVH motion capture and exports trimmed VRMA 1.0 with lockHipsXZ', async () => {
    const bvhText = `HIERARCHY
ROOT Hips
{
  OFFSET 0.0 95.0 0.0
  CHANNELS 6 Xposition Yposition Zposition Zrotation Xrotation Yrotation
  JOINT Spine
  {
    OFFSET 0.0 15.0 0.0
    CHANNELS 3 Zrotation Xrotation Yrotation
    JOINT Head
    {
      OFFSET 0.0 45.0 0.0
      CHANNELS 3 Zrotation Xrotation Yrotation
      End Site
      {
        OFFSET 0.0 20.0 0.0
      }
    }
  }
}
MOTION
Frames: 4
Frame Time: 0.0333333
0 95 0 0 0 0 0 0 0 0 0 0
10 96 5 0 5 0 0 5 0 0 10 0
20 97 10 0 10 0 0 10 0 0 20 0
30 98 15 0 15 0 0 15 0 0 30 0
`;
    const buf = new TextEncoder().encode(bvhText).buffer;
    const asset = await loadAnimationBuffer('mocap.bvh', buf);
    expect(asset.format).toBe('bvh');
    expect(asset.suggestedUnitScale).toBe(0.01);

    const mapping = autoMapBones(asset.bones);
    expect(mapping.hips).toBe('Hips');
    expect(mapping.spine).toBe('Spine');
    expect(mapping.head).toBe('Head');

    const result = exportToVrma(
      asset,
      asset.clips[0],
      mapping,
      makeDefaultSettings(asset.clips[0].duration, {
        unitScale: asset.suggestedUnitScale,
        lockHipsXZ: true,
      }),
    );
    expect(result.glb.byteLength).toBeGreaterThan(500);
    const json = parseGlbJson(result.glb);
    expect(json.extensions.VRMC_vrm_animation.humanoid.humanBones.hips).toBeDefined();
    expect(json.extensions.VRMC_vrm_animation.humanoid.humanBones.head).toBeDefined();
  });
});
