import * as THREE from 'three';
import { FINGER_BONES, REQUIRED_VRM_BONES, VRM_BONE_MAP, VRM_HUMANOID_BONES } from './humanoidSchema';
import type {
  BoneMapping,
  ExportSettings,
  LoadedAnimationAsset,
  LoadedAnimationClip,
  VrmaExportResult,
  VrmHumanoidBoneName,
} from '../types/vrma';

interface GltfBufferView {
  buffer: number;
  byteOffset: number;
  byteLength: number;
}

interface GltfAccessor {
  bufferView: number;
  componentType: number;
  count: number;
  type: 'SCALAR' | 'VEC3' | 'VEC4';
  min?: number[];
  max?: number[];
}

interface GltfNode {
  name: string;
  translation: [number, number, number];
  rotation: [number, number, number, number];
  children?: number[];
}

interface GltfChannel {
  sampler: number;
  target: {
    node: number;
    path: 'translation' | 'rotation';
  };
}

interface GltfSampler {
  input: number;
  interpolation: 'LINEAR';
  output: number;
}

class BinaryChunkBuilder {
  private chunks: Uint8Array[] = [];
  private byteLength = 0;
  public bufferViews: GltfBufferView[] = [];
  public accessors: GltfAccessor[] = [];

  appendFloatArray(
    data: Float32Array,
    type: 'SCALAR' | 'VEC3' | 'VEC4',
  ): number {
    // 4-byte align
    const pad = (4 - (this.byteLength % 4)) % 4;
    if (pad > 0) {
      this.chunks.push(new Uint8Array(pad));
      this.byteLength += pad;
    }

    const rawBytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    // Copy to ensure independent buffer slice
    const copy = new Uint8Array(rawBytes.byteLength);
    copy.set(rawBytes);

    const viewIndex = this.bufferViews.length;
    this.bufferViews.push({
      buffer: 0,
      byteOffset: this.byteLength,
      byteLength: copy.byteLength,
    });
    this.chunks.push(copy);
    this.byteLength += copy.byteLength;

    const comps = type === 'SCALAR' ? 1 : type === 'VEC3' ? 3 : 4;
    const count = data.length / comps;
    const min = new Array<number>(comps).fill(Infinity);
    const max = new Array<number>(comps).fill(-Infinity);

    for (let i = 0; i < count; i++) {
      for (let c = 0; c < comps; c++) {
        const v = data[i * comps + c];
        if (v < min[c]) min[c] = v;
        if (v > max[c]) max[c] = v;
      }
    }

    const accessorIndex = this.accessors.length;
    this.accessors.push({
      bufferView: viewIndex,
      componentType: 5126, // FLOAT
      count,
      type,
      min: count > 0 ? min : undefined,
      max: count > 0 ? max : undefined,
    });

    return accessorIndex;
  }

  finish(): Uint8Array {
    const pad = (4 - (this.byteLength % 4)) % 4;
    const total = this.byteLength + pad;
    const out = new Uint8Array(total);
    let offset = 0;
    for (const chunk of this.chunks) {
      out.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return out;
  }
}

/**
 * Assemble a glTF 2.0 Binary (.glb / .vrma) byte buffer.
 */
function packGlb(gltfJson: Record<string, unknown>, binBuffer: Uint8Array): Uint8Array<ArrayBuffer> {
  const jsonStr = JSON.stringify(gltfJson);
  const jsonBytesRaw = new TextEncoder().encode(jsonStr);
  const jsonPad = (4 - (jsonBytesRaw.byteLength % 4)) % 4;
  const jsonChunkLen = jsonBytesRaw.byteLength + jsonPad;

  const binPad = (4 - (binBuffer.byteLength % 4)) % 4;
  const binChunkLen = binBuffer.byteLength + binPad;

  const totalLength = 12 + 8 + jsonChunkLen + 8 + binChunkLen;
  const glb = new Uint8Array(new ArrayBuffer(totalLength));
  const view = new DataView(glb.buffer);

  // GLB Header
  view.setUint32(0, 0x46546c67, true); // "glTF"
  view.setUint32(4, 2, true); // version 2
  view.setUint32(8, totalLength, true);

  // Chunk 0: JSON
  let offset = 12;
  view.setUint32(offset, jsonChunkLen, true);
  view.setUint32(offset + 4, 0x4e4f534a, true); // "JSON"
  offset += 8;
  glb.set(jsonBytesRaw, offset);
  for (let i = 0; i < jsonPad; i++) {
    glb[offset + jsonBytesRaw.byteLength + i] = 0x20; // ASCII space padding per spec
  }
  offset += jsonChunkLen;

  // Chunk 1: BIN
  view.setUint32(offset, binChunkLen, true);
  view.setUint32(offset + 4, 0x004e4942, true); // "BIN\0"
  offset += 8;
  glb.set(binBuffer, offset);

  return glb;
}

/**
 * Sample a scalar expression track linearly at time `t`.
 */
function sampleExpressionAt(times: Float32Array, values: Float32Array, t: number): number {
  if (times.length === 0) return 0;
  if (t <= times[0] || times.length === 1) return Math.max(0, Math.min(1, values[0]));
  if (t >= times[times.length - 1]) return Math.max(0, Math.min(1, values[times.length - 1]));

  let lo = 0;
  let hi = times.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (times[mid] <= t) lo = mid;
    else hi = mid;
  }
  const dt = times[hi] - times[lo];
  const alpha = dt > 1e-6 ? (t - times[lo]) / dt : 0;
  const val = values[lo] + (values[hi] - values[lo]) * alpha;
  return Math.max(0, Math.min(1, val));
}

/**
 * Snapshot local transforms of every node in `root` so we can cleanly restore rest pose after sampling.
 */
function snapshotTransforms(root: THREE.Object3D): Map<THREE.Object3D, { p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3 }> {
  const map = new Map<THREE.Object3D, { p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3 }>();
  root.traverse((obj) => {
    map.set(obj, {
      p: obj.position.clone(),
      q: obj.quaternion.clone(),
      s: obj.scale.clone(),
    });
  });
  return map;
}

function restoreTransforms(
  snapshot: Map<THREE.Object3D, { p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3 }>,
  root: THREE.Object3D,
): void {
  for (const [obj, tr] of snapshot.entries()) {
    obj.position.copy(tr.p);
    obj.quaternion.copy(tr.q);
    obj.scale.copy(tr.s);
  }
  root.updateMatrixWorld(true);
}

/**
 * Export a loaded animation clip + humanoid bone mapping into a spec-compliant
 * VRMC_vrm_animation 1.0 (.vrma) binary file.
 */
export function exportToVrma(
  asset: LoadedAnimationAsset,
  clipData: LoadedAnimationClip,
  mapping: BoneMapping,
  settings: ExportSettings,
): VrmaExportResult {
  const warnings: string[] = [];

  if (!mapping.hips || !asset.nodeMap.has(mapping.hips)) {
    throw new Error('Debes mapear al menos el hueso "hips" (Caderas) antes de exportar a VRMA.');
  }

  for (const req of REQUIRED_VRM_BONES) {
    if (!mapping[req]) {
      warnings.push(`Hueso requerido sin mapear: ${req}`);
    }
  }

  // Filter active mapped humanoid bones
  const mappedBones: VrmHumanoidBoneName[] = [];
  for (const spec of VRM_HUMANOID_BONES) {
    if (!settings.includeFingers && FINGER_BONES.has(spec.name)) continue;
    const srcName = mapping[spec.name];
    if (srcName && asset.nodeMap.has(srcName)) {
      mappedBones.push(spec.name);
    }
  }

  // Ensure every mapped bone's parent chain up to hips is included in the exported hierarchy
  const exportedBoneSet = new Set<VrmHumanoidBoneName>(mappedBones);
  for (const b of mappedBones) {
    let curr = VRM_BONE_MAP[b].parent;
    while (curr) {
      exportedBoneSet.add(curr);
      curr = VRM_BONE_MAP[curr].parent;
    }
  }
  const exportedBones: VrmHumanoidBoneName[] = VRM_HUMANOID_BONES
    .map((s) => s.name)
    .filter((name) => exportedBoneSet.has(name));

  // Preserve original rest pose
  const restSnapshot = snapshotTransforms(asset.root);
  asset.root.updateMatrixWorld(true);

  // Measure rest world rotations and rest hips world position
  const restWorldRot = new Map<VrmHumanoidBoneName, THREE.Quaternion>();
  const restWorldRotInv = new Map<VrmHumanoidBoneName, THREE.Quaternion>();
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3();

  for (const boneName of mappedBones) {
    const srcObj = asset.nodeMap.get(mapping[boneName]!)!;
    srcObj.matrixWorld.decompose(tmpPos, tmpQuat, tmpScale);
    const q = tmpQuat.clone().normalize();
    restWorldRot.set(boneName, q);
    restWorldRotInv.set(boneName, q.clone().invert());
  }

  const hipsSrcObj = asset.nodeMap.get(mapping.hips)!;
  const restHipsWorldPos = new THREE.Vector3();
  hipsSrcObj.getWorldPosition(restHipsWorldPos);

  // Determine a valid positive rest hips Y height in meters (> 0.001 per VRMA 1.0 spec)
  let restHipsY = restHipsWorldPos.y * settings.unitScale;
  if (!Number.isFinite(restHipsY) || restHipsY < 0.25 || restHipsY > 2.5) {
    restHipsY = 0.92;
  }
  const rigHeightRatio = restHipsY / 0.92;

  // Compute time window & sampling grid
  const rawDuration = Math.max(clipData.duration, 1 / Math.max(settings.fps, 1));
  const startTime = Math.max(0, Math.min(settings.startTime, rawDuration));
  const endTime = Math.max(startTime + 1 / Math.max(settings.fps, 1), Math.min(settings.endTime, rawDuration));
  const trimmedDuration = Math.max(endTime - startTime, 0.0333);
  const fps = Math.max(10, Math.min(120, Math.round(settings.fps)));
  const frameCount = Math.max(2, Math.round(trimmedDuration * fps) + 1);

  const times = new Float32Array(frameCount);
  for (let i = 0; i < frameCount; i++) {
    times[i] = (i / (frameCount - 1)) * trimmedDuration;
  }

  // Allocate sampled arrays
  const hipsTransData = new Float32Array(frameCount * 3);
  const boneRotData = new Map<VrmHumanoidBoneName, Float32Array>();
  for (const boneName of mappedBones) {
    boneRotData.set(boneName, new Float32Array(frameCount * 4));
  }

  // Find nearest mapped humanoid ancestor for each mapped bone
  const mappedParent = new Map<VrmHumanoidBoneName, VrmHumanoidBoneName | null>();
  for (const boneName of mappedBones) {
    let curr = VRM_BONE_MAP[boneName].parent;
    while (curr && !boneRotData.has(curr)) {
      curr = VRM_BONE_MAP[curr].parent;
    }
    mappedParent.set(boneName, curr ?? null);
  }

  // Sample animation via Three.js AnimationMixer
  const mixer = new THREE.AnimationMixer(asset.root);
  const action = mixer.clipAction(clipData.clip);
  action.play();

  const animWorldDelta = new Map<VrmHumanoidBoneName, THREE.Quaternion>();
  const qAnim = new THREE.Quaternion();
  const qLocal = new THREE.Quaternion();
  const qPrev = new THREE.Quaternion();
  const qInvParent = new THREE.Quaternion();
  const pAnim = new THREE.Vector3();

  try {
    for (let f = 0; f < frameCount; f++) {
      const sampleT = Math.min(startTime + times[f], rawDuration);
      mixer.setTime(sampleT);
      asset.root.updateMatrixWorld(true);

      // 1. Compute world delta rotation for every mapped bone
      for (const boneName of mappedBones) {
        const srcObj = asset.nodeMap.get(mapping[boneName]!)!;
        srcObj.matrixWorld.decompose(tmpPos, qAnim, tmpScale);
        qAnim.normalize();

        // ΔW(b) = R_anim(b) * R_rest(b)^(-1)
        const deltaW = qAnim.clone().multiply(restWorldRotInv.get(boneName)!).normalize();

        // Optional 180-degree Y-axis flip: rotY(pi) * q * rotY(pi)^(-1) = (-x, y, -z, w)
        if (settings.rotateY180) {
          deltaW.set(-deltaW.x, deltaW.y, -deltaW.z, deltaW.w);
        }

        animWorldDelta.set(boneName, deltaW);
      }

      // 2. Convert world deltas to normalized parent-relative local rotations:
      //    q_norm(b) = ΔW(parent)^(-1) * ΔW(b)
      for (const boneName of mappedBones) {
        const deltaW = animWorldDelta.get(boneName)!;
        const parentName = mappedParent.get(boneName);
        if (parentName && animWorldDelta.has(parentName)) {
          qInvParent.copy(animWorldDelta.get(parentName)!).invert();
          qLocal.copy(qInvParent).multiply(deltaW).normalize();
        } else {
          qLocal.copy(deltaW).normalize();
        }

        const arr = boneRotData.get(boneName)!;
        // Maintain quaternion hemisphere continuity for clean slerp playback
        if (f > 0) {
          qPrev.set(arr[(f - 1) * 4], arr[(f - 1) * 4 + 1], arr[(f - 1) * 4 + 2], arr[(f - 1) * 4 + 3]);
          if (qPrev.dot(qLocal) < 0) {
            qLocal.set(-qLocal.x, -qLocal.y, -qLocal.z, -qLocal.w);
          }
        }

        arr[f * 4 + 0] = qLocal.x;
        arr[f * 4 + 1] = qLocal.y;
        arr[f * 4 + 2] = qLocal.z;
        arr[f * 4 + 3] = qLocal.w;
      }

      // 3. Hips absolute position in VRM T-pose meters
      hipsSrcObj.getWorldPosition(pAnim);
      let dx = (pAnim.x - restHipsWorldPos.x) * settings.unitScale;
      let dy = (pAnim.y - restHipsWorldPos.y) * settings.unitScale;
      let dz = (pAnim.z - restHipsWorldPos.z) * settings.unitScale;

      if (settings.rotateY180) {
        dx = -dx;
        dz = -dz;
      }
      if (settings.lockHipsXZ) {
        dx = 0;
        dz = 0;
      }
      if (settings.lockHipsY) {
        dy = 0;
      }

      hipsTransData[f * 3 + 0] = dx;
      hipsTransData[f * 3 + 1] = restHipsY + dy + settings.hipsHeightOffset;
      hipsTransData[f * 3 + 2] = dz;
    }
  } finally {
    mixer.stopAllAction();
    restoreTransforms(restSnapshot, asset.root);
  }

  // Optional seamless loop blending on the final ~15% of frames
  if (settings.makeLoopable && frameCount >= 6) {
    const blendFrames = Math.min(Math.max(3, Math.floor(frameCount * 0.15)), 12);
    const startBlendIdx = frameCount - blendFrames;
    const qStart = new THREE.Quaternion();
    const qCurr = new THREE.Quaternion();
    const qOut = new THREE.Quaternion();

    for (const arr of boneRotData.values()) {
      qStart.set(arr[0], arr[1], arr[2], arr[3]);
      for (let i = 0; i < blendFrames; i++) {
        const idx = startBlendIdx + i;
        const alpha = (i + 1) / blendFrames;
        // Smoothstep easing
        const s = alpha * alpha * (3 - 2 * alpha);
        qCurr.set(arr[idx * 4], arr[idx * 4 + 1], arr[idx * 4 + 2], arr[idx * 4 + 3]);
        if (qCurr.dot(qStart) < 0) qStart.set(-qStart.x, -qStart.y, -qStart.z, -qStart.w);
        qOut.slerpQuaternions(qCurr, qStart, s).normalize();
        arr[idx * 4 + 0] = qOut.x;
        arr[idx * 4 + 1] = qOut.y;
        arr[idx * 4 + 2] = qOut.z;
        arr[idx * 4 + 3] = qOut.w;
      }
    }

    // Blend hips translation too
    const hx0 = hipsTransData[0];
    const hy0 = hipsTransData[1];
    const hz0 = hipsTransData[2];
    for (let i = 0; i < blendFrames; i++) {
      const idx = startBlendIdx + i;
      const alpha = (i + 1) / blendFrames;
      const s = alpha * alpha * (3 - 2 * alpha);
      hipsTransData[idx * 3 + 0] += (hx0 - hipsTransData[idx * 3 + 0]) * s;
      hipsTransData[idx * 3 + 1] += (hy0 - hipsTransData[idx * 3 + 1]) * s;
      hipsTransData[idx * 3 + 2] += (hz0 - hipsTransData[idx * 3 + 2]) * s;
    }
  }

  // Build glTF 2.0 nodes + VRMC_vrm_animation extension
  const nodes: GltfNode[] = [];
  const boneNodeIndex = new Map<VrmHumanoidBoneName, number>();

  for (const boneName of exportedBones) {
    const spec = VRM_BONE_MAP[boneName];
    const idx = nodes.length;
    boneNodeIndex.set(boneName, idx);

    const translation: [number, number, number] =
      boneName === 'hips'
        ? [0, restHipsY, 0]
        : [
            spec.restOffset[0] * rigHeightRatio,
            spec.restOffset[1] * rigHeightRatio,
            spec.restOffset[2] * rigHeightRatio,
          ];

    nodes.push({
      name: boneName,
      translation,
      rotation: [0, 0, 0, 1],
    });
  }

  // Wire parent -> children links
  for (const boneName of exportedBones) {
    const parentName = VRM_BONE_MAP[boneName].parent;
    if (parentName && boneNodeIndex.has(parentName)) {
      const parentNode = nodes[boneNodeIndex.get(parentName)!];
      if (!parentNode.children) parentNode.children = [];
      parentNode.children.push(boneNodeIndex.get(boneName)!);
    }
  }

  const rootSceneNodes: number[] = [boneNodeIndex.get('hips')!];

  // Build VRMC_vrm_animation.humanoid.humanBones
  const humanBonesExt: Record<string, { node: number }> = {};
  for (const boneName of exportedBones) {
    humanBonesExt[boneName] = { node: boneNodeIndex.get(boneName)! };
  }

  // Build binary accessors & animation channels
  const bin = new BinaryChunkBuilder();
  const timeAccessor = bin.appendFloatArray(times, 'SCALAR');

  const channels: GltfChannel[] = [];
  const samplers: GltfSampler[] = [];

  // Hips translation channel (only humanoid bone permitted to have translation in VRMA 1.0)
  const hipsTransAccessor = bin.appendFloatArray(hipsTransData, 'VEC3');
  samplers.push({ input: timeAccessor, interpolation: 'LINEAR', output: hipsTransAccessor });
  channels.push({
    sampler: samplers.length - 1,
    target: { node: boneNodeIndex.get('hips')!, path: 'translation' },
  });

  // Rotation channels for every mapped humanoid bone
  for (const boneName of mappedBones) {
    const rotArr = boneRotData.get(boneName)!;
    const rotAccessor = bin.appendFloatArray(rotArr, 'VEC4');
    samplers.push({ input: timeAccessor, interpolation: 'LINEAR', output: rotAccessor });
    channels.push({
      sampler: samplers.length - 1,
      target: { node: boneNodeIndex.get(boneName)!, path: 'rotation' },
    });
  }

  // Optional facial expression nodes & channels (VRMA 1.0: X component of translation = weight in [0, 1])
  const presetExprExt: Record<string, { node: number }> = {};
  const customExprExt: Record<string, { node: number }> = {};
  let expressionCount = 0;

  if (settings.includeExpressions && clipData.expressions.length > 0) {
    const seenPreset = new Set<string>();
    const seenCustom = new Set<string>();

    for (const expr of clipData.expressions) {
      const isPreset = expr.preset !== null;
      const key = isPreset ? expr.preset! : expr.name;
      if (isPreset && seenPreset.has(key)) continue;
      if (!isPreset && seenCustom.has(key)) continue;

      const nodeIdx = nodes.length;
      nodes.push({
        name: `expr_${key}`,
        translation: [0, 0, 0],
        rotation: [0, 0, 0, 1],
      });
      rootSceneNodes.push(nodeIdx);

      const vec3 = new Float32Array(frameCount * 3);
      for (let f = 0; f < frameCount; f++) {
        const sampleT = Math.min(startTime + times[f], rawDuration);
        vec3[f * 3 + 0] = sampleExpressionAt(expr.times, expr.values, sampleT);
        vec3[f * 3 + 1] = 0;
        vec3[f * 3 + 2] = 0;
      }

      const exprAccessor = bin.appendFloatArray(vec3, 'VEC3');
      samplers.push({ input: timeAccessor, interpolation: 'LINEAR', output: exprAccessor });
      channels.push({
        sampler: samplers.length - 1,
        target: { node: nodeIdx, path: 'translation' },
      });

      if (isPreset) {
        presetExprExt[key] = { node: nodeIdx };
        seenPreset.add(key);
      } else {
        customExprExt[key] = { node: nodeIdx };
        seenCustom.add(key);
      }
      expressionCount++;
    }
  }

  const binBytes = bin.finish();

  const vrmaExtension: Record<string, unknown> = {
    specVersion: '1.0',
    humanoid: {
      humanBones: humanBonesExt,
    },
  };

  if (expressionCount > 0) {
    const expressionsObj: Record<string, unknown> = {};
    if (Object.keys(presetExprExt).length > 0) expressionsObj.preset = presetExprExt;
    if (Object.keys(customExprExt).length > 0) expressionsObj.custom = customExprExt;
    vrmaExtension.expressions = expressionsObj;
  }

  const gltfJson: Record<string, unknown> = {
    asset: {
      version: '2.0',
      generator: 'VRMA Studio 1.0',
    },
    extensionsUsed: ['VRMC_vrm_animation'],
    extensions: {
      VRMC_vrm_animation: vrmaExtension,
    },
    scene: 0,
    scenes: [
      {
        name: 'VRMA_Scene',
        nodes: rootSceneNodes,
      },
    ],
    nodes,
    animations: [
      {
        name: settings.clipName || clipData.name || 'VRMA_Animation',
        channels,
        samplers,
      },
    ],
    buffers: [
      {
        byteLength: binBytes.byteLength,
      },
    ],
    bufferViews: bin.bufferViews,
    accessors: bin.accessors,
  };

  const glb = packGlb(gltfJson, binBytes);

  return {
    glb,
    duration: trimmedDuration,
    frameCount,
    mappedBonesCount: mappedBones.length,
    expressionCount,
    warnings,
  };
}
