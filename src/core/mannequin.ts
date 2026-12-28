import * as THREE from 'three';
import type { VRMAnimation } from '@pixiv/three-vrm-animation';
import { VRM_BONE_MAP, VRM_HUMANOID_BONES } from './humanoidSchema';
import type { VrmHumanoidBoneName } from '../types/vrma';

export interface StudioMannequin {
  root: THREE.Group;
  bones: Map<VrmHumanoidBoneName, THREE.Object3D>;
  meshGroup: THREE.Group;
  skeletonLines: THREE.LineSegments;
  jointSpheres: THREE.InstancedMesh;
  updateSkeletonOverlay: () => void;
  createClipFromVrmAnimation: (vrmAnimation: VRMAnimation) => THREE.AnimationClip;
  resetPose: () => void;
  dispose: () => void;
}

const LIMB_SEGMENTS: Array<{ from: VrmHumanoidBoneName; to: VrmHumanoidBoneName; radius: number }> = [
  { from: 'hips', to: 'spine', radius: 0.085 },
  { from: 'spine', to: 'chest', radius: 0.095 },
  { from: 'chest', to: 'upperChest', radius: 0.105 },
  { from: 'upperChest', to: 'neck', radius: 0.048 },
  { from: 'neck', to: 'head', radius: 0.042 },
  { from: 'leftShoulder', to: 'leftUpperArm', radius: 0.046 },
  { from: 'leftUpperArm', to: 'leftLowerArm', radius: 0.042 },
  { from: 'leftLowerArm', to: 'leftHand', radius: 0.034 },
  { from: 'rightShoulder', to: 'rightUpperArm', radius: 0.046 },
  { from: 'rightUpperArm', to: 'rightLowerArm', radius: 0.042 },
  { from: 'rightLowerArm', to: 'rightHand', radius: 0.034 },
  { from: 'hips', to: 'leftUpperLeg', radius: 0.062 },
  { from: 'leftUpperLeg', to: 'leftLowerLeg', radius: 0.058 },
  { from: 'leftLowerLeg', to: 'leftFoot', radius: 0.045 },
  { from: 'leftFoot', to: 'leftToes', radius: 0.034 },
  { from: 'hips', to: 'rightUpperLeg', radius: 0.062 },
  { from: 'rightUpperLeg', to: 'rightLowerLeg', radius: 0.058 },
  { from: 'rightLowerLeg', to: 'rightFoot', radius: 0.045 },
  { from: 'rightFoot', to: 'rightToes', radius: 0.034 },
];

/**
 * Builds a clean, studio-grade articulated VRM T-Pose mannequin (facing +Z)
 * that plays generated VRMAnimation tracks identically to a VRM 1.0 normalized rig.
 */
export function createStudioMannequin(): StudioMannequin {
  const root = new THREE.Group();
  root.name = 'StudioMannequin';

  const bones = new Map<VrmHumanoidBoneName, THREE.Object3D>();
  const meshGroup = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.45,
    metalness: 0.25,
  });
  const jointMat = new THREE.MeshStandardMaterial({
    color: 0x14b8a6,
    roughness: 0.35,
    metalness: 0.4,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x2dd4bf,
    emissive: 0x0d9488,
    emissiveIntensity: 0.5,
    roughness: 0.2,
    metalness: 0.6,
  });
  materials.push(bodyMat, jointMat, visorMat);

  // Create bone node hierarchy matching VRM 1.0 T-pose
  const bodySpecs = VRM_HUMANOID_BONES.filter(
    (s) => s.category !== 'leftHand' && s.category !== 'rightHand' && s.name !== 'leftEye' && s.name !== 'rightEye' && s.name !== 'jaw',
  );

  for (const spec of bodySpecs) {
    const node = new THREE.Object3D();
    node.name = `mannequin_${spec.name}`;
    node.position.set(spec.restOffset[0], spec.restOffset[1], spec.restOffset[2]);
    const parentNode = spec.parent ? bones.get(spec.parent) ?? root : root;
    parentNode.add(node);
    bones.set(spec.name, node);
  }

  // Attach stylized articulated mannequin capsules to each parent bone
  const upVec = new THREE.Vector3(0, 1, 0);
  const jointGeo = new THREE.SphereGeometry(0.036, 16, 12);
  geometries.push(jointGeo);

  for (const seg of LIMB_SEGMENTS) {
    const fromNode = bones.get(seg.from);
    const toNode = bones.get(seg.to);
    if (!fromNode || !toNode) continue;

    // Joint marker on parent
    const jMesh = new THREE.Mesh(jointGeo, jointMat);
    jMesh.scale.setScalar(seg.radius / 0.045);
    jMesh.castShadow = true;
    fromNode.add(jMesh);

    const offset = toNode.position.clone();
    const len = offset.length();
    if (len < 0.02) continue;

    const capLen = Math.max(0.01, len - seg.radius * 1.1);
    const capGeo = new THREE.CapsuleGeometry(seg.radius * 0.72, capLen, 6, 12);
    geometries.push(capGeo);
    const limbMesh = new THREE.Mesh(capGeo, bodyMat);
    limbMesh.position.copy(offset).multiplyScalar(0.5);
    limbMesh.quaternion.setFromUnitVectors(upVec, offset.clone().normalize());
    limbMesh.castShadow = true;
    limbMesh.receiveShadow = true;
    fromNode.add(limbMesh);
  }

  // Stylized head with forward-facing visor (+Z) so facing direction is unmistakable
  const headNode = bones.get('head');
  if (headNode) {
    const headGeo = new THREE.SphereGeometry(0.105, 24, 18);
    geometries.push(headGeo);
    const headMesh = new THREE.Mesh(headGeo, bodyMat);
    headMesh.position.set(0, 0.095, 0);
    headMesh.scale.set(0.92, 1.08, 0.98);
    headMesh.castShadow = true;
    headNode.add(headMesh);

    const visorGeo = new THREE.BoxGeometry(0.135, 0.036, 0.04);
    geometries.push(visorGeo);
    const visorMesh = new THREE.Mesh(visorGeo, visorMat);
    visorMesh.position.set(0, 0.105, 0.088);
    headNode.add(visorMesh);
  }

  // Stylized hands
  const handGeo = new THREE.BoxGeometry(0.09, 0.03, 0.065);
  geometries.push(handGeo);
  const leftHand = bones.get('leftHand');
  if (leftHand) {
    const m = new THREE.Mesh(handGeo, bodyMat);
    m.position.set(0.045, 0, 0);
    m.castShadow = true;
    leftHand.add(m);
  }
  const rightHand = bones.get('rightHand');
  if (rightHand) {
    const m = new THREE.Mesh(handGeo, bodyMat);
    m.position.set(-0.045, 0, 0);
    m.castShadow = true;
    rightHand.add(m);
  }

  // Skeleton wireframe overlay (always updated in world space)
  const linePositions = new Float32Array(LIMB_SEGMENTS.length * 2 * 3);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
  geometries.push(lineGeo);
  const lineMat = new THREE.LineBasicMaterial({
    color: 0x2dd4bf,
    depthTest: false,
    transparent: true,
    opacity: 0.9,
  });
  materials.push(lineMat);
  const skeletonLines = new THREE.LineSegments(lineGeo, lineMat);
  skeletonLines.renderOrder = 10;

  const sphereGeo = new THREE.SphereGeometry(0.022, 10, 8);
  geometries.push(sphereGeo);
  const sphereMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    depthTest: false,
  });
  materials.push(sphereMat);
  const jointSpheres = new THREE.InstancedMesh(sphereGeo, sphereMat, bodySpecs.length);
  jointSpheres.renderOrder = 11;

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const tmpMat = new THREE.Matrix4();

  const updateSkeletonOverlay = () => {
    root.updateMatrixWorld(true);
    const attr = lineGeo.getAttribute('position') as THREE.BufferAttribute;
    let idx = 0;
    for (const seg of LIMB_SEGMENTS) {
      const a = bones.get(seg.from);
      const b = bones.get(seg.to);
      if (a && b) {
        a.getWorldPosition(vA);
        b.getWorldPosition(vB);
        attr.setXYZ(idx++, vA.x, vA.y, vA.z);
        attr.setXYZ(idx++, vB.x, vB.y, vB.z);
      } else {
        attr.setXYZ(idx++, 0, 0, 0);
        attr.setXYZ(idx++, 0, 0, 0);
      }
    }
    attr.needsUpdate = true;

    let jIdx = 0;
    for (const spec of bodySpecs) {
      const node = bones.get(spec.name);
      if (node) {
        node.getWorldPosition(vA);
        tmpMat.makeTranslation(vA.x, vA.y, vA.z);
        jointSpheres.setMatrixAt(jIdx++, tmpMat);
      }
    }
    jointSpheres.instanceMatrix.needsUpdate = true;
  };

  const resetPose = () => {
    for (const spec of bodySpecs) {
      const node = bones.get(spec.name);
      if (node) {
        node.position.set(spec.restOffset[0], spec.restOffset[1], spec.restOffset[2]);
        node.quaternion.identity();
      }
    }
    updateSkeletonOverlay();
  };

  const createClipFromVrmAnimation = (vrmAnimation: VRMAnimation): THREE.AnimationClip => {
    const tracks: THREE.KeyframeTrack[] = [];

    for (const [boneName, origTrack] of vrmAnimation.humanoidTracks.rotation.entries()) {
      const node = bones.get(boneName as VrmHumanoidBoneName);
      if (!node) continue;
      const track = origTrack.clone();
      track.name = `${node.name}.quaternion`;
      tracks.push(track);
    }

    for (const [boneName, origTrack] of vrmAnimation.humanoidTracks.translation.entries()) {
      const node = bones.get(boneName as VrmHumanoidBoneName);
      if (!node) continue;
      const animY = vrmAnimation.restHipsPosition.y || 0.92;
      const targetY = VRM_BONE_MAP.hips.restOffset[1];
      const scale = targetY / animY;
      const track = origTrack.clone();
      track.values = track.values.map((v) => v * scale);
      track.name = `${node.name}.position`;
      tracks.push(track);
    }

    return new THREE.AnimationClip('MannequinPreview', vrmAnimation.duration, tracks);
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  updateSkeletonOverlay();

  return {
    root,
    bones,
    meshGroup,
    skeletonLines,
    jointSpheres,
    updateSkeletonOverlay,
    createClipFromVrmAnimation,
    resetPose,
    dispose,
  };
}
