import * as THREE from 'three';
import type {
  MmdRigPreset,
  ParsedVmd,
  VmdBoneKeyframe,
  VrmAvatarProportions,
} from '../../types/vrma';

/** Reference MMD model proportions in meters (VRM 1.0 Y-up, +Z forward) */
export const MMD_RIG_PRESETS: Record<Exclude<MmdRigPreset, 'vrm'>, VrmAvatarProportions> = {
  tda: {
    hipsHeight: 0.90,
    upperLegHeight: 0.86,
    thighLength: 0.40,
    shinLength: 0.38,
    ankleHeight: 0.08,
    legLength: 0.78,
    hipHalfWidth: 0.085,
    totalHeight: 1.62,
  },
  animasa: {
    hipsHeight: 0.82,
    upperLegHeight: 0.78,
    thighLength: 0.36,
    shinLength: 0.34,
    ankleHeight: 0.08,
    legLength: 0.70,
    hipHalfWidth: 0.080,
    totalHeight: 1.58,
  },
  tall: {
    hipsHeight: 1.00,
    upperLegHeight: 0.96,
    thighLength: 0.45,
    shinLength: 0.42,
    ankleHeight: 0.09,
    legLength: 0.87,
    hipHalfWidth: 0.095,
    totalHeight: 1.78,
  },
  chibi: {
    hipsHeight: 0.58,
    upperLegHeight: 0.55,
    thighLength: 0.25,
    shinLength: 0.24,
    ankleHeight: 0.06,
    legLength: 0.49,
    hipHalfWidth: 0.065,
    totalHeight: 1.20,
  },
};

export interface MmdBoneDef {
  jp: string;
  parent: string | null;
  pos: [number, number, number];
}

export function resolveMmdRigProportions(
  preset: MmdRigPreset,
  legScale: number,
  vrmProportions?: VrmAvatarProportions | null,
): VrmAvatarProportions {
  const base =
    preset === 'vrm' && vrmProportions && vrmProportions.legLength > 0.1
      ? vrmProportions
      : MMD_RIG_PRESETS[preset === 'vrm' ? 'tda' : preset];

  const s = Number.isFinite(legScale) ? Math.max(0.4, Math.min(2.0, legScale)) : 1.0;
  return {
    hipsHeight: base.hipsHeight * s,
    upperLegHeight: base.upperLegHeight * s,
    thighLength: base.thighLength * s,
    shinLength: base.shinLength * s,
    ankleHeight: base.ankleHeight * s,
    legLength: base.legLength * s,
    hipHalfWidth: base.hipHalfWidth * s,
    totalHeight: base.totalHeight,
  };
}

export function buildMmdBoneDefs(props: VrmAvatarProportions): MmdBoneDef[] {
  const centerH = props.hipsHeight * 0.78;
  const upperScale = Math.max(0.5, Math.min(1.5, props.totalHeight / 1.62));
  const toeScale = Math.max(0.4, Math.min(1.8, props.legLength / 0.78));
  const hw = props.hipHalfWidth;

  return [
    // Root / Pelvis / Torso chain
    { jp: '全ての親', parent: null, pos: [0, 0, 0] },
    { jp: 'センター', parent: '全ての親', pos: [0, centerH, 0] },
    { jp: 'グルーブ', parent: 'センター', pos: [0, 0, 0] },
    { jp: '腰', parent: 'グルーブ', pos: [0, props.hipsHeight - centerH, 0] },
    { jp: '下半身', parent: '腰', pos: [0, 0, 0] },

    { jp: '上半身', parent: '腰', pos: [0, 0.11 * upperScale, 0] },
    { jp: '上半身2', parent: '上半身', pos: [0, 0.14 * upperScale, 0] },
    { jp: '上半身3', parent: '上半身2', pos: [0, 0.10 * upperScale, 0] },
    { jp: '首', parent: '上半身3', pos: [0, 0.10 * upperScale, 0] },
    { jp: '頭', parent: '首', pos: [0, 0.09 * upperScale, 0] },
    { jp: '両目', parent: '頭', pos: [0, 0.075 * upperScale, 0.08 * upperScale] },
    { jp: '左目', parent: '両目', pos: [0.032 * upperScale, 0, 0] },
    { jp: '右目', parent: '両目', pos: [-0.032 * upperScale, 0, 0] },

    // Left Leg
    { jp: '左足', parent: '下半身', pos: [hw, props.upperLegHeight - props.hipsHeight, 0] },
    { jp: '左ひざ', parent: '左足', pos: [0, -props.thighLength, 0] },
    { jp: '左足首', parent: '左ひざ', pos: [0, -props.shinLength, 0] },
    { jp: '左つま先', parent: '左足首', pos: [0, -props.ankleHeight * 0.75, 0.11 * toeScale] },
    { jp: '左足先EX', parent: '左足首', pos: [0, -props.ankleHeight * 0.75, 0.11 * toeScale] },

    // Right Leg
    { jp: '右足', parent: '下半身', pos: [-hw, props.upperLegHeight - props.hipsHeight, 0] },
    { jp: '右ひざ', parent: '右足', pos: [0, -props.thighLength, 0] },
    { jp: '右足首', parent: '右ひざ', pos: [0, -props.shinLength, 0] },
    { jp: '右つま先', parent: '右足首', pos: [0, -props.ankleHeight * 0.75, 0.11 * toeScale] },
    { jp: '右足先EX', parent: '右足首', pos: [0, -props.ankleHeight * 0.75, 0.11 * toeScale] },

    // Leg IK targets (children of 全ての親)
    { jp: '左足IK親', parent: '全ての親', pos: [hw, 0, 0] },
    { jp: '左足IK', parent: '左足IK親', pos: [0, props.ankleHeight, 0] },
    { jp: '左つま先IK', parent: '左足IK', pos: [0, -props.ankleHeight * 0.75, 0.11 * toeScale] },

    { jp: '右足IK親', parent: '全ての親', pos: [-hw, 0, 0] },
    { jp: '右足IK', parent: '右足IK親', pos: [0, props.ankleHeight, 0] },
    { jp: '右つま先IK', parent: '右足IK', pos: [0, -props.ankleHeight * 0.75, 0.11 * toeScale] },

    // Left Arm (with Shoulder P/C and Twist bones)
    { jp: '左肩P', parent: '上半身3', pos: [0.055 * upperScale, 0.05 * upperScale, 0] },
    { jp: '左肩', parent: '左肩P', pos: [0, 0, 0] },
    { jp: '左肩C', parent: '左肩', pos: [0.11 * upperScale, 0, 0] },
    { jp: '左腕', parent: '左肩C', pos: [0, 0, 0] },
    { jp: '左腕捩', parent: '左腕', pos: [0.125 * upperScale, 0, 0] },
    { jp: '左ひじ', parent: '左腕捩', pos: [0.125 * upperScale, 0, 0] },
    { jp: '左手捩', parent: '左ひじ', pos: [0.115 * upperScale, 0, 0] },
    { jp: '左手首', parent: '左手捩', pos: [0.115 * upperScale, 0, 0] },

    // Right Arm (with Shoulder P/C and Twist bones)
    { jp: '右肩P', parent: '上半身3', pos: [-0.055 * upperScale, 0.05 * upperScale, 0] },
    { jp: '右肩', parent: '右肩P', pos: [0, 0, 0] },
    { jp: '右肩C', parent: '右肩', pos: [-0.11 * upperScale, 0, 0] },
    { jp: '右腕', parent: '右肩C', pos: [0, 0, 0] },
    { jp: '右腕捩', parent: '右腕', pos: [-0.125 * upperScale, 0, 0] },
    { jp: '右ひじ', parent: '右腕捩', pos: [-0.125 * upperScale, 0, 0] },
    { jp: '右手捩', parent: '右ひじ', pos: [-0.115 * upperScale, 0, 0] },
    { jp: '右手首', parent: '右手捩', pos: [-0.115 * upperScale, 0, 0] },

    // Left fingers (NFKC normalized ASCII digits)
    { jp: '左親指0', parent: '左手首', pos: [0.025 * upperScale, -0.01 * upperScale, 0.025 * upperScale] },
    { jp: '左親指1', parent: '左親指0', pos: [0.022 * upperScale, 0, 0.018 * upperScale] },
    { jp: '左親指2', parent: '左親指1', pos: [0.018 * upperScale, 0, 0.014 * upperScale] },
    { jp: '左人指1', parent: '左手首', pos: [0.07 * upperScale, 0, 0.026 * upperScale] },
    { jp: '左人指2', parent: '左人指1', pos: [0.032 * upperScale, 0, 0] },
    { jp: '左人指3', parent: '左人指2', pos: [0.022 * upperScale, 0, 0] },
    { jp: '左中指1', parent: '左手首', pos: [0.074 * upperScale, 0, 0.008 * upperScale] },
    { jp: '左中指2', parent: '左中指1', pos: [0.035 * upperScale, 0, 0] },
    { jp: '左中指3', parent: '左中指2', pos: [0.024 * upperScale, 0, 0] },
    { jp: '左薬指1', parent: '左手首', pos: [0.07 * upperScale, 0, -0.01 * upperScale] },
    { jp: '左薬指2', parent: '左薬指1', pos: [0.032 * upperScale, 0, 0] },
    { jp: '左薬指3', parent: '左薬指2', pos: [0.022 * upperScale, 0, 0] },
    { jp: '左小指1', parent: '左手首', pos: [0.064 * upperScale, 0, -0.026 * upperScale] },
    { jp: '左小指2', parent: '左小指1', pos: [0.026 * upperScale, 0, 0] },
    { jp: '左小指3', parent: '左小指2', pos: [0.018 * upperScale, 0, 0] },

    // Right fingers (NFKC normalized ASCII digits)
    { jp: '右親指0', parent: '右手首', pos: [-0.025 * upperScale, -0.01 * upperScale, 0.025 * upperScale] },
    { jp: '右親指1', parent: '右親指0', pos: [-0.022 * upperScale, 0, 0.018 * upperScale] },
    { jp: '右親指2', parent: '右親指1', pos: [-0.018 * upperScale, 0, 0.014 * upperScale] },
    { jp: '右人指1', parent: '右手首', pos: [-0.07 * upperScale, 0, 0.026 * upperScale] },
    { jp: '右人指2', parent: '右人指1', pos: [-0.032 * upperScale, 0, 0] },
    { jp: '右人指3', parent: '右人指2', pos: [-0.022 * upperScale, 0, 0] },
    { jp: '右中指1', parent: '右手首', pos: [-0.074 * upperScale, 0, 0.008 * upperScale] },
    { jp: '右中指2', parent: '右中指1', pos: [-0.035 * upperScale, 0, 0] },
    { jp: '右中指3', parent: '右中指2', pos: [-0.024 * upperScale, 0, 0] },
    { jp: '右薬指1', parent: '右手首', pos: [-0.07 * upperScale, 0, -0.01 * upperScale] },
    { jp: '右薬指2', parent: '右薬指1', pos: [-0.032 * upperScale, 0, 0] },
    { jp: '右薬指3', parent: '右薬指2', pos: [-0.022 * upperScale, 0, 0] },
    { jp: '右小指1', parent: '右手首', pos: [-0.064 * upperScale, 0, -0.026 * upperScale] },
    { jp: '右小指2', parent: '右小指1', pos: [-0.026 * upperScale, 0, 0] },
    { jp: '右小指3', parent: '右小指2', pos: [-0.018 * upperScale, 0, 0] },
  ];
}

export const KNOWN_MMD_BONE_NAMES: ReadonlySet<string> = new Set([
  ...buildMmdBoneDefs(MMD_RIG_PRESETS.tda).map((d) => d.jp),
  '左足D',
  '左ひざD',
  '左足首D',
  '右足D',
  '右ひざD',
  '右足首D',
]);

export function buildMmdSkeleton(props: VrmAvatarProportions): {
  root: THREE.Group;
  nodeMap: Map<string, THREE.Object3D>;
  restPosMap: Map<string, THREE.Vector3>;
  defs: MmdBoneDef[];
} {
  const root = new THREE.Group();
  root.name = 'MMD_Root';
  const nodeMap = new Map<string, THREE.Object3D>();
  const restPosMap = new Map<string, THREE.Vector3>();
  const defs = buildMmdBoneDefs(props);

  for (const def of defs) {
    const bone = new THREE.Bone();
    bone.name = def.jp;
    bone.position.set(def.pos[0], def.pos[1], def.pos[2]);
    const parent = def.parent ? nodeMap.get(def.parent) ?? root : root;
    parent.add(bone);
    nodeMap.set(def.jp, bone);
    restPosMap.set(def.jp, new THREE.Vector3(def.pos[0], def.pos[1], def.pos[2]));
  }

  root.updateMatrixWorld(true);
  return { root, nodeMap, restPosMap, defs };
}

/**
 * Evaluate VMD cubic Bezier easing curve at normalized x in [0, 1].
 */
export function evalVmdBezier(x: number, x1: number, y1: number, x2: number, y2: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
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
 * Convert MMD (left-handed, +X left, +Y up, -Z forward) to glTF/VRM 1.0 (right-handed, +X left, +Y up, +Z forward).
 * Mirrors Z axis: pos = (x, y, -z) * unitScale; quat = (-qx, -qy, qz, qw).
 */
export function mmdPosToGltf(p: [number, number, number], unitScale: number): THREE.Vector3 {
  return new THREE.Vector3(p[0] * unitScale, p[1] * unitScale, -p[2] * unitScale);
}

export function mmdQuatToGltf(q: [number, number, number, number]): THREE.Quaternion {
  const len = Math.hypot(q[0], q[1], q[2], q[3]);
  if (len < 1e-6) return new THREE.Quaternion();
  return new THREE.Quaternion(-q[0] / len, -q[1] / len, q[2] / len, q[3] / len).normalize();
}

const LEFT_CHILD_BONES = [
  '左手首',
  '左親指0', '左親指1', '左親指2',
  '左人指1', '左人指2', '左人指3',
  '左中指1', '左中指2', '左中指3',
  '左薬指1', '左薬指2', '左薬指3',
  '左小指1', '左小指2', '左小指3',
] as const;

const RIGHT_CHILD_BONES = [
  '右手首',
  '右親指0', '右親指1', '右親指2',
  '右人指1', '右人指2', '右人指3',
  '右中指1', '右中指2', '右中指3',
  '右薬指1', '右薬指2', '右薬指3',
  '右小指1', '右小指2', '右小指3',
] as const;

const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const IDENTITY_QUAT = new THREE.Quaternion();
const MIN_KNEE_X = 0.0087; // ~0.5 deg
const MAX_KNEE_X = Math.PI * 0.97; // ~174.6 deg

export interface VmdEvaluatorOptions {
  unitScale: number;
  armAngleDeg: number;
  solveLegIk: boolean;
  proportions: VrmAvatarProportions;
}

export interface VmdFootSample {
  leftFootY: number;
  rightFootY: number;
  restAnkleY: number;
}

interface SampledTransform {
  pos: THREE.Vector3;
  rot: THREE.Quaternion;
}

/**
 * Evaluates raw ParsedVmd bone tracks directly onto an MMD skeleton hierarchy with:
 * - Bezier curve interpolation & shortest-arc slerp (no 6,000 frame cap)
 * - Semi-standard bone handling (Shoulder P/C cancel, Arm/Hand twist composition, D-bone overlays)
 * - MMD A-Pose -> VRM 1.0 T-Pose conjugation on arms, forearms, hands, and fingers
 * - CCD-IK Leg & Toe solver with anatomical knee hinge limits
 */
export class VmdRigEvaluator {
  private readonly unitScale: number;
  private readonly proportions: VrmAvatarProportions;
  private readonly nodeMap: Map<string, THREE.Object3D>;
  private readonly root: THREE.Object3D;
  private readonly restPosMap = new Map<string, THREE.Vector3>();
  private readonly tracks = new Map<string, VmdBoneKeyframe[]>();
  private readonly cursors = new Map<string, number>();

  private readonly qAL: THREE.Quaternion;
  private readonly qALInv: THREE.Quaternion;
  private readonly qAR: THREE.Quaternion;
  private readonly qARInv: THREE.Quaternion;

  private readonly useLeftIk: boolean;
  private readonly useRightIk: boolean;

  // Scratch objects to minimize per-frame GC
  private readonly tmpV1 = new THREE.Vector3();
  private readonly tmpV2 = new THREE.Vector3();
  private readonly tmpV3 = new THREE.Vector3();
  private readonly tmpCross = new THREE.Vector3();
  private readonly tmpQ1 = new THREE.Quaternion();
  private readonly tmpQ2 = new THREE.Quaternion();
  private readonly tmpQ3 = new THREE.Quaternion();
  private readonly tmpMat = new THREE.Matrix4();
  private readonly tmpEuler = new THREE.Euler();

  constructor(
    parsed: ParsedVmd,
    nodeMap: Map<string, THREE.Object3D>,
    root: THREE.Object3D,
    options: VmdEvaluatorOptions,
  ) {
    this.unitScale = options.unitScale;
    this.proportions = options.proportions;
    this.nodeMap = nodeMap;
    this.root = root;

    // Update calibrated rest positions on the existing hierarchy
    const defs = buildMmdBoneDefs(options.proportions);
    for (const def of defs) {
      const node = nodeMap.get(def.jp);
      if (node) {
        node.position.set(def.pos[0], def.pos[1], def.pos[2]);
        node.quaternion.identity();
      }
      this.restPosMap.set(def.jp, new THREE.Vector3(def.pos[0], def.pos[1], def.pos[2]));
    }
    for (const [name, node] of nodeMap.entries()) {
      if (!this.restPosMap.has(name)) {
        this.restPosMap.set(name, node.position.clone());
      }
    }
    root.updateMatrixWorld(true);

    // Pre-sort and deduplicate keyframes per bone
    const grouped = new Map<string, VmdBoneKeyframe[]>();
    for (const kf of parsed.boneKeyframes) {
      let list = grouped.get(kf.boneName);
      if (!list) {
        list = [];
        grouped.set(kf.boneName, list);
      }
      list.push(kf);
    }

    for (const [boneName, list] of grouped.entries()) {
      list.sort((a, b) => a.frame - b.frame);
      const dedup: VmdBoneKeyframe[] = [];
      for (const kf of list) {
        if (dedup.length > 0 && dedup[dedup.length - 1].frame === kf.frame) {
          dedup[dedup.length - 1] = kf;
        } else {
          dedup.push(kf);
        }
      }
      this.tracks.set(boneName, dedup);
      this.cursors.set(boneName, 0);
    }

    const alpha = THREE.MathUtils.degToRad(Math.max(0, Math.min(60, options.armAngleDeg)));
    this.qAL = new THREE.Quaternion().setFromAxisAngle(AXIS_Z, -alpha);
    this.qALInv = this.qAL.clone().invert();
    this.qAR = new THREE.Quaternion().setFromAxisAngle(AXIS_Z, alpha);
    this.qARInv = this.qAR.clone().invert();

    this.useLeftIk =
      options.solveLegIk &&
      (this.tracks.has('左足IK') || this.tracks.has('左足IK親') || !this.tracks.has('左ひざ'));
    this.useRightIk =
      options.solveLegIk &&
      (this.tracks.has('右足IK') || this.tracks.has('右足IK親') || !this.tracks.has('右ひざ'));
  }

  private sampleTrack(boneName: string, framePos: number): SampledTransform {
    const dedup = this.tracks.get(boneName);
    if (!dedup || dedup.length === 0) {
      return {
        pos: new THREE.Vector3(0, 0, 0),
        rot: new THREE.Quaternion(),
      };
    }

    if (framePos <= dedup[0].frame || dedup.length === 1) {
      return {
        pos: mmdPosToGltf(dedup[0].position, this.unitScale),
        rot: mmdQuatToGltf(dedup[0].rotation),
      };
    }

    const lastIdx = dedup.length - 1;
    if (framePos >= dedup[lastIdx].frame) {
      return {
        pos: mmdPosToGltf(dedup[lastIdx].position, this.unitScale),
        rot: mmdQuatToGltf(dedup[lastIdx].rotation),
      };
    }

    let segIdx = this.cursors.get(boneName) ?? 0;
    if (segIdx >= lastIdx || dedup[segIdx].frame > framePos) {
      segIdx = 0;
    }
    while (segIdx + 1 < dedup.length && dedup[segIdx + 1].frame <= framePos) {
      segIdx++;
    }
    this.cursors.set(boneName, segIdx);

    const k0 = dedup[segIdx];
    const k1 = dedup[Math.min(segIdx + 1, lastIdx)];
    if (k0 === k1 || k1.frame <= k0.frame) {
      return {
        pos: mmdPosToGltf(k0.position, this.unitScale),
        rot: mmdQuatToGltf(k0.rotation),
      };
    }

    const u = (framePos - k0.frame) / (k1.frame - k0.frame);
    const tx = evalVmdBezier(u, ...k1.interpX);
    const ty = evalVmdBezier(u, ...k1.interpY);
    const tz = evalVmdBezier(u, ...k1.interpZ);
    const tr = evalVmdBezier(u, ...k1.interpR);

    const p0 = mmdPosToGltf(k0.position, this.unitScale);
    const p1 = mmdPosToGltf(k1.position, this.unitScale);
    const pos = new THREE.Vector3(
      p0.x + (p1.x - p0.x) * tx,
      p0.y + (p1.y - p0.y) * ty,
      p0.z + (p1.z - p0.z) * tz,
    );

    const qA = mmdQuatToGltf(k0.rotation);
    const qB = mmdQuatToGltf(k1.rotation);
    // Shortest-arc slerp
    if (qA.dot(qB) < 0) {
      qB.set(-qB.x, -qB.y, -qB.z, -qB.w);
    }
    const rot = new THREE.Quaternion().slerpQuaternions(qA, qB, tr).normalize();

    return { pos, rot };
  }

  private hasNonZeroPosTrack(boneName: string): boolean {
    const list = this.tracks.get(boneName);
    if (!list) return false;
    for (const kf of list) {
      if (Math.abs(kf.position[0]) + Math.abs(kf.position[1]) + Math.abs(kf.position[2]) > 1e-4) {
        return true;
      }
    }
    return false;
  }

  private setBoneTransform(name: string, posDelta: THREE.Vector3, rot: THREE.Quaternion): void {
    const node = this.nodeMap.get(name);
    if (!node) return;
    const rest = this.restPosMap.get(name);
    if (rest) {
      node.position.copy(rest).add(posDelta);
    }
    node.quaternion.copy(rot);
  }

  private solveLegCcdIk(side: '左' | '右', qFkAnkle: THREE.Quaternion): void {
    const thighBone = this.nodeMap.get(`${side}足`);
    const kneeBone = this.nodeMap.get(`${side}ひざ`);
    const ankleBone = this.nodeMap.get(`${side}足首`);
    const toeBone = this.nodeMap.get(`${side}つま先`);
    const footIkBone = this.nodeMap.get(`${side}足IK`);
    const toeIkBone = this.nodeMap.get(`${side}つま先IK`);

    if (!thighBone || !kneeBone || !ankleBone || !footIkBone) return;

    footIkBone.getWorldPosition(this.tmpV2); // targetPos
    thighBone.getWorldPosition(this.tmpV1); // hipPos

    const maxReach = this.proportions.thighLength + this.proportions.shinLength;
    const distToTarget = this.tmpV1.distanceTo(this.tmpV2);

    // Collinearity guard: slightly pre-bend knee backward (+X in VRM 1.0) so straight squats don't stall
    this.tmpEuler.setFromQuaternion(kneeBone.quaternion, 'XYZ');
    if (distToTarget < maxReach * 0.999 && Math.abs(this.tmpEuler.x) < 0.02) {
      kneeBone.quaternion.setFromAxisAngle(AXIS_X, 0.05);
      kneeBone.updateMatrixWorld(true);
    }

    const links = [kneeBone, thighBone];
    const targetPos = this.tmpV2.clone();
    const effPos = this.tmpV3;
    const effLocal = new THREE.Vector3();
    const tgtLocal = new THREE.Vector3();

    for (let iter = 0; iter < 40; iter++) {
      ankleBone.getWorldPosition(effPos);
      if (effPos.distanceToSquared(targetPos) < 1e-7) break;

      for (const link of links) {
        ankleBone.getWorldPosition(effPos);
        if (effPos.distanceToSquared(targetPos) < 1e-7) break;

        this.tmpMat.copy(link.matrixWorld).invert();
        effLocal.copy(effPos).applyMatrix4(this.tmpMat);
        tgtLocal.copy(targetPos).applyMatrix4(this.tmpMat);

        if (effLocal.lengthSq() < 1e-10 || tgtLocal.lengthSq() < 1e-10) continue;
        effLocal.normalize();
        tgtLocal.normalize();

        const dot = THREE.MathUtils.clamp(effLocal.dot(tgtLocal), -1, 1);
        let angle = Math.acos(dot);
        if (angle < 1e-5) continue;
        if (angle > 1.0) angle = 1.0;

        this.tmpCross.crossVectors(effLocal, tgtLocal);
        if (this.tmpCross.lengthSq() < 1e-10) continue;
        this.tmpCross.normalize();

        this.tmpQ1.setFromAxisAngle(this.tmpCross, angle);
        link.quaternion.multiply(this.tmpQ1).normalize();

        if (link === kneeBone) {
          // Enforce anatomical VRM 1.0 hinge constraint: backward bend around +X only
          this.tmpEuler.setFromQuaternion(link.quaternion, 'XYZ');
          const clampedX = THREE.MathUtils.clamp(this.tmpEuler.x, MIN_KNEE_X, MAX_KNEE_X);
          link.quaternion.setFromAxisAngle(AXIS_X, clampedX);
        }

        link.updateMatrixWorld(true);
      }
    }

    // Align ankle orientation with Foot IK target (+ any FK ankle offset)
    footIkBone.getWorldQuaternion(this.tmpQ1); // qIkWorld
    kneeBone.getWorldQuaternion(this.tmpQ2); // qKneeWorld
    this.tmpQ3.copy(this.tmpQ2).invert().multiply(this.tmpQ1).multiply(qFkAnkle).normalize();
    ankleBone.quaternion.copy(this.tmpQ3);
    ankleBone.updateMatrixWorld(true);

    // Optional Toe IK (1-link CCD on ankle) when つま先IK has actual translation data
    if (toeBone && toeIkBone && this.hasNonZeroPosTrack(`${side}つま先IK`)) {
      toeIkBone.getWorldPosition(targetPos);
      for (let iter = 0; iter < 4; iter++) {
        toeBone.getWorldPosition(effPos);
        if (effPos.distanceToSquared(targetPos) < 1e-7) break;

        this.tmpMat.copy(ankleBone.matrixWorld).invert();
        effLocal.copy(effPos).applyMatrix4(this.tmpMat);
        tgtLocal.copy(targetPos).applyMatrix4(this.tmpMat);
        if (effLocal.lengthSq() < 1e-10 || tgtLocal.lengthSq() < 1e-10) break;
        effLocal.normalize();
        tgtLocal.normalize();

        const dot = THREE.MathUtils.clamp(effLocal.dot(tgtLocal), -1, 1);
        const angle = Math.min(Math.acos(dot), 0.5);
        if (angle < 1e-5) break;

        this.tmpCross.crossVectors(effLocal, tgtLocal);
        if (this.tmpCross.lengthSq() < 1e-10) break;
        this.tmpCross.normalize();

        this.tmpQ1.setFromAxisAngle(this.tmpCross, angle);
        ankleBone.quaternion.multiply(this.tmpQ1).normalize();
        ankleBone.updateMatrixWorld(true);
      }
    }
  }

  public evaluateAtTime(seconds: number): VmdFootSample {
    const framePos = Math.max(0, seconds * 30);

    // 1. Reset every bone to calibrated rest pose & identity rotation
    for (const [name, node] of this.nodeMap.entries()) {
      const rest = this.restPosMap.get(name);
      if (rest) node.position.copy(rest);
      node.quaternion.identity();
    }

    // 2. Sample all tracks present in VMD
    const sampled = new Map<string, SampledTransform>();
    for (const boneName of this.tracks.keys()) {
      sampled.set(boneName, this.sampleTrack(boneName, framePos));
    }

    const getRot = (name: string): THREE.Quaternion => sampled.get(name)?.rot ?? IDENTITY_QUAT;
    const zeroPos = new THREE.Vector3(0, 0, 0);
    const getPos = (name: string): THREE.Vector3 => sampled.get(name)?.pos ?? zeroPos;

    // 3. Apply root, torso, head, eyes, and IK target tracks directly
    const directBones = [
      '全ての親', 'センター', 'グルーブ', '腰', '下半身',
      '上半身', '上半身2', '上半身3', '首', '頭',
      '両目', '左目', '右目',
      '左足IK親', '左足IK', '左つま先IK',
      '右足IK親', '右足IK', '右つま先IK',
      '左肩P', '左肩', '右肩P', '右肩',
    ];
    for (const name of directBones) {
      const tr = sampled.get(name);
      if (tr) {
        this.setBoneTransform(name, tr.pos, tr.rot);
      }
    }

    // 4. Shoulder C cancel grant against Shoulder P
    const qLeftShoulderC = getRot('左肩C').clone().multiply(getRot('左肩P').clone().invert()).normalize();
    this.setBoneTransform('左肩C', getPos('左肩C'), qLeftShoulderC);
    const qRightShoulderC = getRot('右肩C').clone().multiply(getRot('右肩P').clone().invert()).normalize();
    this.setBoneTransform('右肩C', getPos('右肩C'), qRightShoulderC);

    // 5. Arms: A-Pose -> T-Pose + Twist bone composition
    // Left upper arm: qArm = q(左腕) * q(左腕捩) -> qArm * qA_L
    const qLeftArm = getRot('左腕').clone().multiply(getRot('左腕捩')).multiply(this.qAL).normalize();
    this.setBoneTransform('左腕', zeroPos, qLeftArm);
    this.setBoneTransform('左腕捩', zeroPos, IDENTITY_QUAT);

    // Left forearm: qElbow = q(左ひじ) * q(左手捩) -> qA_L^-1 * qElbow * qA_L
    const qLeftElbow = this.qALInv
      .clone()
      .multiply(getRot('左ひじ').clone().multiply(getRot('左手捩')))
      .multiply(this.qAL)
      .normalize();
    this.setBoneTransform('左ひじ', zeroPos, qLeftElbow);
    this.setBoneTransform('左手捩', zeroPos, IDENTITY_QUAT);

    // Left hand & fingers: similarity conjugation qA_L^-1 * q * qA_L
    for (const name of LEFT_CHILD_BONES) {
      const q = this.qALInv.clone().multiply(getRot(name)).multiply(this.qAL).normalize();
      this.setBoneTransform(name, zeroPos, q);
    }

    // Right upper arm: mirror
    const qRightArm = getRot('右腕').clone().multiply(getRot('右腕捩')).multiply(this.qAR).normalize();
    this.setBoneTransform('右腕', zeroPos, qRightArm);
    this.setBoneTransform('右腕捩', zeroPos, IDENTITY_QUAT);

    const qRightElbow = this.qARInv
      .clone()
      .multiply(getRot('右ひじ').clone().multiply(getRot('右手捩')))
      .multiply(this.qAR)
      .normalize();
    this.setBoneTransform('右ひじ', zeroPos, qRightElbow);
    this.setBoneTransform('右手捩', zeroPos, IDENTITY_QUAT);

    for (const name of RIGHT_CHILD_BONES) {
      const q = this.qARInv.clone().multiply(getRot(name)).multiply(this.qAR).normalize();
      this.setBoneTransform(name, zeroPos, q);
    }

    // 6. Legs FK base + save FK ankles for IK alignment
    const qFkLeftAnkle = getRot('左足首').clone();
    const qFkRightAnkle = getRot('右足首').clone();
    const fkLegBones = [
      '左足', '左ひざ', '左足首', '左つま先', '左足先EX',
      '右足', '右ひざ', '右足首', '右つま先', '右足先EX',
    ];
    for (const name of fkLegBones) {
      const tr = sampled.get(name);
      if (tr) this.setBoneTransform(name, zeroPos, tr.rot);
    }

    this.root.updateMatrixWorld(true);

    // 7. Solve CCD-IK on legs if active
    if (this.useLeftIk) {
      this.solveLegCcdIk('左', qFkLeftAnkle);
    }
    if (this.useRightIk) {
      this.solveLegCcdIk('右', qFkRightAnkle);
    }

    // 8. Overlay D-bones (足D / ひざD / 足首D) if present in VMD
    const dBonePairs: Array<[string, string]> = [
      ['左足D', '左足'],
      ['左ひざD', '左ひざ'],
      ['左足首D', '左足首'],
      ['右足D', '右足'],
      ['右ひざD', '右ひざ'],
      ['右足首D', '右足首'],
    ];
    for (const [dName, targetName] of dBonePairs) {
      const dTrack = sampled.get(dName);
      const targetNode = this.nodeMap.get(targetName);
      if (dTrack && targetNode) {
        targetNode.quaternion.multiply(dTrack.rot).normalize();
      }
    }

    this.root.updateMatrixWorld(true);

    // Return foot heights for optional auto-grounding
    let leftFootY = this.proportions.ankleHeight;
    let rightFootY = this.proportions.ankleHeight;
    const leftAnkle = this.nodeMap.get('左足首');
    const rightAnkle = this.nodeMap.get('右足首');
    if (leftAnkle) {
      leftAnkle.getWorldPosition(this.tmpV1);
      leftFootY = this.tmpV1.y;
    }
    if (rightAnkle) {
      rightAnkle.getWorldPosition(this.tmpV1);
      rightFootY = this.tmpV1.y;
    }

    return {
      leftFootY,
      rightFootY,
      restAnkleY: this.proportions.ankleHeight,
    };
  }
}
