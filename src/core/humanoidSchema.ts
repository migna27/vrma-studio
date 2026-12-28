import type { BoneCategory, HumanoidBoneSpec, VrmExpressionPresetName, VrmHumanoidBoneName } from '../types/vrma';

/**
 * Official VRM 1.0 / VRMC_vrm_animation 1.0 Humanoid Bone Specification (55 bones).
 * Rest offsets form a clean ~1.62m VRM T-Pose facing +Z (glTF right-handed Y-up):
 * - Left arm extends along +X
 * - Right arm extends along -X
 * - Up is +Y, Forward is +Z
 */
export const VRM_HUMANOID_BONES: readonly HumanoidBoneSpec[] = [
  // Torso
  { name: 'hips', label: 'Caderas (Hips)', required: true, parent: null, category: 'torso', restOffset: [0, 0.92, 0] },
  { name: 'spine', label: 'Columna (Spine)', required: true, parent: 'hips', category: 'torso', restOffset: [0, 0.11, 0] },
  { name: 'chest', label: 'Pecho (Chest)', required: false, parent: 'spine', category: 'torso', restOffset: [0, 0.14, 0] },
  { name: 'upperChest', label: 'Pecho Superior (UpperChest)', required: false, parent: 'chest', category: 'torso', restOffset: [0, 0.14, 0] },
  { name: 'neck', label: 'Cuello (Neck)', required: false, parent: 'upperChest', category: 'torso', restOffset: [0, 0.11, 0] },

  // Head
  { name: 'head', label: 'Cabeza (Head)', required: true, parent: 'neck', category: 'head', restOffset: [0, 0.09, 0] },
  { name: 'leftEye', label: 'Ojo Izq. (LeftEye)', required: false, parent: 'head', category: 'head', restOffset: [0.032, 0.075, 0.08] },
  { name: 'rightEye', label: 'Ojo Der. (RightEye)', required: false, parent: 'head', category: 'head', restOffset: [-0.032, 0.075, 0.08] },
  { name: 'jaw', label: 'Mandíbula (Jaw)', required: false, parent: 'head', category: 'head', restOffset: [0, 0.02, 0.05] },

  // Left Leg
  { name: 'leftUpperLeg', label: 'Muslo Izq. (LeftUpperLeg)', required: true, parent: 'hips', category: 'leftLeg', restOffset: [0.095, -0.04, 0] },
  { name: 'leftLowerLeg', label: 'Pierna Izq. (LeftLowerLeg)', required: true, parent: 'leftUpperLeg', category: 'leftLeg', restOffset: [0, -0.41, 0] },
  { name: 'leftFoot', label: 'Pie Izq. (LeftFoot)', required: true, parent: 'leftLowerLeg', category: 'leftLeg', restOffset: [0, -0.40, 0] },
  { name: 'leftToes', label: 'Dedos Pie Izq. (LeftToes)', required: false, parent: 'leftFoot', category: 'leftLeg', restOffset: [0, -0.05, 0.11] },

  // Right Leg
  { name: 'rightUpperLeg', label: 'Muslo Der. (RightUpperLeg)', required: true, parent: 'hips', category: 'rightLeg', restOffset: [-0.095, -0.04, 0] },
  { name: 'rightLowerLeg', label: 'Pierna Der. (RightLowerLeg)', required: true, parent: 'rightUpperLeg', category: 'rightLeg', restOffset: [0, -0.41, 0] },
  { name: 'rightFoot', label: 'Pie Der. (RightFoot)', required: true, parent: 'rightLowerLeg', category: 'rightLeg', restOffset: [0, -0.40, 0] },
  { name: 'rightToes', label: 'Dedos Pie Der. (RightToes)', required: false, parent: 'rightFoot', category: 'rightLeg', restOffset: [0, -0.05, 0.11] },

  // Left Arm (+X in VRM 1.0 glTF)
  { name: 'leftShoulder', label: 'Hombro Izq. (LeftShoulder)', required: false, parent: 'upperChest', category: 'leftArm', restOffset: [0.055, 0.07, 0] },
  { name: 'leftUpperArm', label: 'Brazo Izq. (LeftUpperArm)', required: true, parent: 'leftShoulder', category: 'leftArm', restOffset: [0.11, 0, 0] },
  { name: 'leftLowerArm', label: 'Antebrazo Izq. (LeftLowerArm)', required: true, parent: 'leftUpperArm', category: 'leftArm', restOffset: [0.25, 0, 0] },
  { name: 'leftHand', label: 'Mano Izq. (LeftHand)', required: true, parent: 'leftLowerArm', category: 'leftArm', restOffset: [0.23, 0, 0] },

  // Right Arm (-X in VRM 1.0 glTF)
  { name: 'rightShoulder', label: 'Hombro Der. (RightShoulder)', required: false, parent: 'upperChest', category: 'rightArm', restOffset: [-0.055, 0.07, 0] },
  { name: 'rightUpperArm', label: 'Brazo Der. (RightUpperArm)', required: true, parent: 'rightShoulder', category: 'rightArm', restOffset: [-0.11, 0, 0] },
  { name: 'rightLowerArm', label: 'Antebrazo Der. (RightLowerArm)', required: true, parent: 'rightUpperArm', category: 'rightArm', restOffset: [-0.25, 0, 0] },
  { name: 'rightHand', label: 'Mano Der. (RightHand)', required: true, parent: 'rightLowerArm', category: 'rightArm', restOffset: [-0.23, 0, 0] },

  // Left Hand Fingers
  { name: 'leftThumbMetacarpal', label: 'Pulgar Izq. 1', required: false, parent: 'leftHand', category: 'leftHand', restOffset: [0.025, -0.01, 0.025] },
  { name: 'leftThumbProximal', label: 'Pulgar Izq. 2', required: false, parent: 'leftThumbMetacarpal', category: 'leftHand', restOffset: [0.022, 0, 0.018] },
  { name: 'leftThumbDistal', label: 'Pulgar Izq. 3', required: false, parent: 'leftThumbProximal', category: 'leftHand', restOffset: [0.018, 0, 0.014] },
  { name: 'leftIndexProximal', label: 'Índice Izq. 1', required: false, parent: 'leftHand', category: 'leftHand', restOffset: [0.07, 0, 0.026] },
  { name: 'leftIndexIntermediate', label: 'Índice Izq. 2', required: false, parent: 'leftIndexProximal', category: 'leftHand', restOffset: [0.032, 0, 0] },
  { name: 'leftIndexDistal', label: 'Índice Izq. 3', required: false, parent: 'leftIndexIntermediate', category: 'leftHand', restOffset: [0.022, 0, 0] },
  { name: 'leftMiddleProximal', label: 'Medio Izq. 1', required: false, parent: 'leftHand', category: 'leftHand', restOffset: [0.074, 0, 0.008] },
  { name: 'leftMiddleIntermediate', label: 'Medio Izq. 2', required: false, parent: 'leftMiddleProximal', category: 'leftHand', restOffset: [0.035, 0, 0] },
  { name: 'leftMiddleDistal', label: 'Medio Izq. 3', required: false, parent: 'leftMiddleIntermediate', category: 'leftHand', restOffset: [0.024, 0, 0] },
  { name: 'leftRingProximal', label: 'Anular Izq. 1', required: false, parent: 'leftHand', category: 'leftHand', restOffset: [0.07, 0, -0.01] },
  { name: 'leftRingIntermediate', label: 'Anular Izq. 2', required: false, parent: 'leftRingProximal', category: 'leftHand', restOffset: [0.032, 0, 0] },
  { name: 'leftRingDistal', label: 'Anular Izq. 3', required: false, parent: 'leftRingIntermediate', category: 'leftHand', restOffset: [0.022, 0, 0] },
  { name: 'leftLittleProximal', label: 'Meñique Izq. 1', required: false, parent: 'leftHand', category: 'leftHand', restOffset: [0.064, 0, -0.026] },
  { name: 'leftLittleIntermediate', label: 'Meñique Izq. 2', required: false, parent: 'leftLittleProximal', category: 'leftHand', restOffset: [0.026, 0, 0] },
  { name: 'leftLittleDistal', label: 'Meñique Izq. 3', required: false, parent: 'leftLittleIntermediate', category: 'leftHand', restOffset: [0.018, 0, 0] },

  // Right Hand Fingers
  { name: 'rightThumbMetacarpal', label: 'Pulgar Der. 1', required: false, parent: 'rightHand', category: 'rightHand', restOffset: [-0.025, -0.01, 0.025] },
  { name: 'rightThumbProximal', label: 'Pulgar Der. 2', required: false, parent: 'rightThumbMetacarpal', category: 'rightHand', restOffset: [-0.022, 0, 0.018] },
  { name: 'rightThumbDistal', label: 'Pulgar Der. 3', required: false, parent: 'rightThumbProximal', category: 'rightHand', restOffset: [-0.018, 0, 0.014] },
  { name: 'rightIndexProximal', label: 'Índice Der. 1', required: false, parent: 'rightHand', category: 'rightHand', restOffset: [-0.07, 0, 0.026] },
  { name: 'rightIndexIntermediate', label: 'Índice Der. 2', required: false, parent: 'rightIndexProximal', category: 'rightHand', restOffset: [-0.032, 0, 0] },
  { name: 'rightIndexDistal', label: 'Índice Der. 3', required: false, parent: 'rightIndexIntermediate', category: 'rightHand', restOffset: [-0.022, 0, 0] },
  { name: 'rightMiddleProximal', label: 'Medio Der. 1', required: false, parent: 'rightHand', category: 'rightHand', restOffset: [-0.074, 0, 0.008] },
  { name: 'rightMiddleIntermediate', label: 'Medio Der. 2', required: false, parent: 'rightMiddleProximal', category: 'rightHand', restOffset: [-0.035, 0, 0] },
  { name: 'rightMiddleDistal', label: 'Medio Der. 3', required: false, parent: 'rightMiddleIntermediate', category: 'rightHand', restOffset: [-0.024, 0, 0] },
  { name: 'rightRingProximal', label: 'Anular Der. 1', required: false, parent: 'rightHand', category: 'rightHand', restOffset: [-0.07, 0, -0.01] },
  { name: 'rightRingIntermediate', label: 'Anular Der. 2', required: false, parent: 'rightRingProximal', category: 'rightHand', restOffset: [-0.032, 0, 0] },
  { name: 'rightRingDistal', label: 'Anular Der. 3', required: false, parent: 'rightRingIntermediate', category: 'rightHand', restOffset: [-0.022, 0, 0] },
  { name: 'rightLittleProximal', label: 'Meñique Der. 1', required: false, parent: 'rightHand', category: 'rightHand', restOffset: [-0.064, 0, -0.026] },
  { name: 'rightLittleIntermediate', label: 'Meñique Der. 2', required: false, parent: 'rightLittleProximal', category: 'rightHand', restOffset: [-0.026, 0, 0] },
  { name: 'rightLittleDistal', label: 'Meñique Der. 3', required: false, parent: 'rightLittleIntermediate', category: 'rightHand', restOffset: [-0.018, 0, 0] },
];

export const VRM_BONE_MAP: Record<VrmHumanoidBoneName, HumanoidBoneSpec> = Object.fromEntries(
  VRM_HUMANOID_BONES.map((spec) => [spec.name, spec]),
) as Record<VrmHumanoidBoneName, HumanoidBoneSpec>;

export const REQUIRED_VRM_BONES: readonly VrmHumanoidBoneName[] = VRM_HUMANOID_BONES
  .filter((b) => b.required)
  .map((b) => b.name);

export const FINGER_BONES: ReadonlySet<VrmHumanoidBoneName> = new Set(
  VRM_HUMANOID_BONES
    .filter((b) => b.category === 'leftHand' || b.category === 'rightHand')
    .map((b) => b.name),
);

export const BONE_CATEGORIES: { id: BoneCategory; label: string }[] = [
  { id: 'torso', label: 'Torso' },
  { id: 'head', label: 'Cabeza' },
  { id: 'leftArm', label: 'Brazo Izq.' },
  { id: 'rightArm', label: 'Brazo Der.' },
  { id: 'leftLeg', label: 'Pierna Izq.' },
  { id: 'rightLeg', label: 'Pierna Der.' },
  { id: 'leftHand', label: 'Dedos Izq.' },
  { id: 'rightHand', label: 'Dedos Der.' },
];

export const VRM_EXPRESSION_PRESETS: readonly VrmExpressionPresetName[] = [
  'happy',
  'angry',
  'sad',
  'relaxed',
  'surprised',
  'aa',
  'ih',
  'ou',
  'ee',
  'oh',
  'blink',
  'blinkLeft',
  'blinkRight',
  'neutral',
];
