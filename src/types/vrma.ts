import type * as THREE from 'three';

export type VrmHumanoidBoneName =
  // Torso
  | 'hips'
  | 'spine'
  | 'chest'
  | 'upperChest'
  | 'neck'
  // Head
  | 'head'
  | 'leftEye'
  | 'rightEye'
  | 'jaw'
  // Legs
  | 'leftUpperLeg'
  | 'leftLowerLeg'
  | 'leftFoot'
  | 'leftToes'
  | 'rightUpperLeg'
  | 'rightLowerLeg'
  | 'rightFoot'
  | 'rightToes'
  // Arms
  | 'leftShoulder'
  | 'leftUpperArm'
  | 'leftLowerArm'
  | 'leftHand'
  | 'rightShoulder'
  | 'rightUpperArm'
  | 'rightLowerArm'
  | 'rightHand'
  // Left Hand Fingers
  | 'leftThumbMetacarpal'
  | 'leftThumbProximal'
  | 'leftThumbDistal'
  | 'leftIndexProximal'
  | 'leftIndexIntermediate'
  | 'leftIndexDistal'
  | 'leftMiddleProximal'
  | 'leftMiddleIntermediate'
  | 'leftMiddleDistal'
  | 'leftRingProximal'
  | 'leftRingIntermediate'
  | 'leftRingDistal'
  | 'leftLittleProximal'
  | 'leftLittleIntermediate'
  | 'leftLittleDistal'
  // Right Hand Fingers
  | 'rightThumbMetacarpal'
  | 'rightThumbProximal'
  | 'rightThumbDistal'
  | 'rightIndexProximal'
  | 'rightIndexIntermediate'
  | 'rightIndexDistal'
  | 'rightMiddleProximal'
  | 'rightMiddleIntermediate'
  | 'rightMiddleDistal'
  | 'rightRingProximal'
  | 'rightRingIntermediate'
  | 'rightRingDistal'
  | 'rightLittleProximal'
  | 'rightLittleIntermediate'
  | 'rightLittleDistal';

export type VrmExpressionPresetName =
  | 'happy'
  | 'angry'
  | 'sad'
  | 'relaxed'
  | 'surprised'
  | 'aa'
  | 'ih'
  | 'ou'
  | 'ee'
  | 'oh'
  | 'blink'
  | 'blinkLeft'
  | 'blinkRight'
  | 'neutral';

export type BoneCategory = 'torso' | 'head' | 'leftArm' | 'rightArm' | 'leftLeg' | 'rightLeg' | 'leftHand' | 'rightHand';

export interface HumanoidBoneSpec {
  name: VrmHumanoidBoneName;
  label: string;
  required: boolean;
  parent: VrmHumanoidBoneName | null;
  category: BoneCategory;
  /** Standard VRM T-Pose local translation (meters) relative to parent bone */
  restOffset: [number, number, number];
}

export type SourceFormat = 'fbx' | 'bvh' | 'glb' | 'gltf' | 'vmd' | 'vrma' | 'sample';

export interface SourceBoneInfo {
  name: string;
  parentName: string | null;
  depth: number;
  hasRotationTrack: boolean;
  hasPositionTrack: boolean;
}

export interface ExpressionTrackData {
  name: string;
  preset: VrmExpressionPresetName | null;
  times: Float32Array;
  values: Float32Array; // scalar weight in [0, 1]
}

export interface LoadedAnimationClip {
  id: string;
  name: string;
  duration: number;
  clip: THREE.AnimationClip;
  expressions: ExpressionTrackData[];
}

export interface LoadedAnimationAsset {
  fileName: string;
  format: SourceFormat;
  /** Root object containing the source skeleton hierarchy in rest pose */
  root: THREE.Object3D;
  /** Lookup map from bone/node name to Object3D inside `root` */
  nodeMap: Map<string, THREE.Object3D>;
  /** Ordered list of bones/nodes in the source skeleton */
  bones: SourceBoneInfo[];
  /** Animation clips contained in the source file */
  clips: LoadedAnimationClip[];
  /** Detected rig convention, e.g. "Mixamo", "MMD (VMD)", "VRM / VRMA", "Unreal", "BVH" */
  detectedRig: string;
  /** Default scale to convert source translation units into meters (e.g. 0.01 for cm FBX/BVH, 0.08 for MMD) */
  suggestedUnitScale: number;
  /** Optional metadata extracted from file */
  metadata?: Record<string, string>;
}

/** Map from VRM humanoid bone name -> source bone name (or null if unmapped) */
export type BoneMapping = Partial<Record<VrmHumanoidBoneName, string>>;

export interface ExportSettings {
  fps: number;
  startTime: number;
  endTime: number;
  unitScale: number;
  hipsHeightOffset: number;
  lockHipsXZ: boolean;
  lockHipsY: boolean;
  rotateY180: boolean;
  makeLoopable: boolean;
  includeExpressions: boolean;
  includeFingers: boolean;
  clipName: string;
}

export interface VrmaExportResult {
  glb: Uint8Array<ArrayBuffer>;
  duration: number;
  frameCount: number;
  mappedBonesCount: number;
  expressionCount: number;
  warnings: string[];
}

export interface ElectronFilePayload {
  name: string;
  path: string;
  data: ArrayBuffer;
}

export interface ElectronAPI {
  isElectron: boolean;
  platform: string;
  openAnimationFile: () => Promise<ElectronFilePayload | null>;
  openVrmFile: () => Promise<ElectronFilePayload | null>;
  saveVrmaFile: (
    defaultName: string,
    data: Uint8Array,
  ) => Promise<{ saved: boolean; filePath?: string; bytes?: number }>;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}
