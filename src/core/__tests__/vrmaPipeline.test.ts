import { describe, it, expect } from 'vitest';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMAnimationLoaderPlugin, type VRMAnimation } from '@pixiv/three-vrm-animation';
import { createSampleAnimationAsset, loadAnimationBuffer } from '../parsers/animationLoader';
import { autoMapBones, evaluateMapping } from '../boneMapper';
import { exportToVrma } from '../vrmaExporter';
import type { ExportSettings, SourceBoneInfo } from '../../types/vrma';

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

function makeDefaultSettings(duration: number): ExportSettings {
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
  };
}

/** Construct a valid binary VMD 0002 buffer with ASCII/Shift-JIS bone & morph frames */
function buildSyntheticVmdBuffer(): ArrayBuffer {
  // Shift-JIS bytes for Japanese MMD names:
  // センター = 83 5A 83 93 83 5E 81 5B
  // 上半身 = 8F E3 94 BC 90 67
  // 右腕 = 89 45 98 72
  // あ = 82 A0
  // まばたき = 82 DC 82 CE 82 BD 82 AB
  const boneNames = [
    new Uint8Array([0x83, 0x5a, 0x83, 0x93, 0x83, 0x5e, 0x81, 0x5b]), // センター
    new Uint8Array([0x8f, 0xe3, 0x94, 0xbc, 0x90, 0x67]), // 上半身
    new Uint8Array([0x89, 0x45, 0x98, 0x72]), // 右腕
  ];
  const morphNames = [
    new Uint8Array([0x82, 0xa0]), // あ -> aa
    new Uint8Array([0x82, 0xdc, 0x82, 0xce, 0x82, 0xbd, 0x82, 0xab]), // まばたき -> blink
  ];

  const boneFrames = 6; // 2 frames per bone (frame 0 and frame 30)
  const morphFrames = 4; // 2 frames per morph
  const totalSize = 30 + 20 + 4 + boneFrames * 111 + 4 + morphFrames * 23;
  const buf = new ArrayBuffer(totalSize);
  const bytes = new Uint8Array(buf);
  const view = new DataView(buf);

  const headerStr = 'Vocaloid Motion Data 0002';
  for (let i = 0; i < headerStr.length; i++) bytes[i] = headerStr.charCodeAt(i);
  const modelStr = 'TestMMDModel';
  for (let i = 0; i < modelStr.length; i++) bytes[30 + i] = modelStr.charCodeAt(i);

  let offset = 50;
  view.setUint32(offset, boneFrames, true);
  offset += 4;

  for (let b = 0; b < boneNames.length; b++) {
    for (const frame of [0, 30]) {
      bytes.set(boneNames[b], offset);
      offset += 15;
      view.setUint32(offset, frame, true);
      offset += 4;
      // position
      view.setFloat32(offset, 0, true);
      view.setFloat32(offset + 4, b === 0 && frame === 30 ? 1.0 : 0, true);
      view.setFloat32(offset + 8, 0, true);
      offset += 12;
      // quaternion (slight rotation at frame 30)
      const angle = frame === 30 ? 0.5 : 0;
      view.setFloat32(offset, 0, true);
      view.setFloat32(offset + 4, 0, true);
      view.setFloat32(offset + 8, Math.sin(angle / 2), true);
      view.setFloat32(offset + 12, Math.cos(angle / 2), true);
      offset += 16;
      // Linear Bezier interpolation table (20,20 -> 107,107)
      for (let k = 0; k < 16; k++) {
        bytes[offset + k] = k < 8 ? 20 : 107;
      }
      offset += 64;
    }
  }

  view.setUint32(offset, morphFrames, true);
  offset += 4;
  for (let m = 0; m < morphNames.length; m++) {
    for (const [frame, weight] of [[0, 0], [30, 0.85]]) {
      bytes.set(morphNames[m], offset);
      offset += 15;
      view.setUint32(offset, frame, true);
      offset += 4;
      view.setFloat32(offset, weight, true);
      offset += 4;
    }
  }

  return buf;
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
    const settings = {
      ...makeDefaultSettings(clip.duration),
      fps: 30,
      makeLoopable: true,
    };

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
    const loader = new GLTFLoader();
    loader.register((parser) => new VRMAnimationLoaderPlugin(parser));
    const buf = result.glb.buffer.slice(result.glb.byteOffset, result.glb.byteOffset + result.glb.byteLength);
    const gltf = await new Promise<any>((resolve, reject) => loader.parse(buf, '', resolve, reject));

    const vrmAnims = gltf.userData.vrmAnimations as VRMAnimation[];
    expect(vrmAnims).toHaveLength(1);
    const vrma = vrmAnims[0];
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
    expect(asset.clips[0].expressions.length).toBe(2);

    const mapping = autoMapBones(asset.bones);
    expect(mapping.hips).toBeTruthy();
    expect(mapping.spine).toBe('上半身');
    expect(mapping.rightUpperArm).toBe('右腕');

    const result = exportToVrma(asset, asset.clips[0], mapping, makeDefaultSettings(asset.clips[0].duration));
    const json = parseGlbJson(result.glb);
    expect(json.extensions.VRMC_vrm_animation.expressions.preset.aa).toBeDefined();
    expect(json.extensions.VRMC_vrm_animation.expressions.preset.blink).toBeDefined();

    // Round-trip VMD->VRMA through VRMAnimationLoaderPlugin and verify non-identity rightUpperArm motion
    const loader = new GLTFLoader();
    loader.register((parser) => new VRMAnimationLoaderPlugin(parser));
    const buf = result.glb.buffer.slice(result.glb.byteOffset, result.glb.byteOffset + result.glb.byteLength);
    const gltf = await new Promise<any>((resolve, reject) => loader.parse(buf, '', resolve, reject));
    const vrma = gltf.userData.vrmAnimations[0] as VRMAnimation;
    const rArm = vrma.humanoidTracks.rotation.get('rightUpperArm')!;
    let maxDev = 0;
    for (let i = 0; i < rArm.values.length; i += 4) {
      maxDev = Math.max(maxDev, 1 - Math.abs(rArm.values[i + 3]));
    }
    expect(maxDev).toBeGreaterThan(0.02);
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

    const result = exportToVrma(asset, asset.clips[0], mapping, {
      ...makeDefaultSettings(asset.clips[0].duration),
      unitScale: asset.suggestedUnitScale,
      lockHipsXZ: true,
    });
    expect(result.glb.byteLength).toBeGreaterThan(500);
    const json = parseGlbJson(result.glb);
    expect(json.extensions.VRMC_vrm_animation.humanoid.humanBones.hips).toBeDefined();
    expect(json.extensions.VRMC_vrm_animation.humanoid.humanBones.head).toBeDefined();
  });
});
