import { REQUIRED_VRM_BONES, VRM_HUMANOID_BONES } from './humanoidSchema';
import type { BoneMapping, SourceBoneInfo, VrmHumanoidBoneName } from '../types/vrma';

/**
 * Pattern dictionary mapping each VRM 1.0 humanoid bone to known naming conventions:
 * VRM 1.0/0.x, Mixamo, Unreal Engine, Unity, Blender Rigify, 3ds Max Biped, BVH/CMU, MMD Japanese.
 */
const BONE_PATTERNS: Record<VrmHumanoidBoneName, RegExp[]> = {
  // Torso
  hips: [
    /^hips$/i,
    /^mixamorig:?hips$/i,
    /^pelvis$/i,
    /^j_bip_c_hips$/i,
    /^bip\d*_?pelvis$/i,
    /^root_?hips$/i,
    /^(hip|rootmotion|center)$/i,
    /^腰$/,
    /^センター$/,
    /^下半身$/,
  ],
  spine: [
    /^spine$/i,
    /^mixamorig:?spine$/i,
    /^spine_?0?1$/i,
    /^j_bip_c_spine$/i,
    /^bip\d*_?spine$/i,
    /^(def|org)[-_]?spine$/i,
    /^abdomen$/i,
    /^lowerback$/i,
    /^上半身$/,
  ],
  chest: [
    /^chest$/i,
    /^mixamorig:?spine1$/i,
    /^spine_?0?2$/i,
    /^spine\.001$/i,
    /^j_bip_c_chest$/i,
    /^bip\d*_?spine1$/i,
    /^torso$/i,
    /^ribcage$/i,
    /^上半身2$/,
  ],
  upperChest: [
    /^upperchest$/i,
    /^mixamorig:?spine2$/i,
    /^spine_?0?3$/i,
    /^spine\.002$/i,
    /^j_bip_c_upperchest$/i,
    /^bip\d*_?spine2$/i,
    /^chest_?upper$/i,
    /^upper_?chest$/i,
    /^上半身3$/,
  ],
  neck: [
    /^neck$/i,
    /^mixamorig:?neck$/i,
    /^neck_?0?1$/i,
    /^j_bip_c_neck$/i,
    /^bip\d*_?neck$/i,
    /^首$/,
  ],

  // Head
  head: [
    /^head$/i,
    /^mixamorig:?head$/i,
    /^j_bip_c_head$/i,
    /^bip\d*_?head$/i,
    /^頭$/,
  ],
  leftEye: [
    /^lefteye$/i,
    /^mixamorig:?lefteye$/i,
    /^eye_?l$/i,
    /^l_?eye$/i,
    /^eye\.l$/i,
    /^j_adj_l_faceeye$/i,
    /^左目$/,
  ],
  rightEye: [
    /^righteye$/i,
    /^mixamorig:?righteye$/i,
    /^eye_?r$/i,
    /^r_?eye$/i,
    /^eye\.r$/i,
    /^j_adj_r_faceeye$/i,
    /^右目$/,
  ],
  jaw: [
    /^jaw$/i,
    /^mixamorig:?jaw$/i,
    /^chin$/i,
    /^あご$/,
  ],

  // Left Leg
  leftUpperLeg: [
    /^leftupperleg$/i,
    /^mixamorig:?leftupleg$/i,
    /^thigh_?l$/i,
    /^l_?thigh$/i,
    /^thigh\.l$/i,
    /^left_?thigh$/i,
    /^left_?up_?leg$/i,
    /^j_bip_l_upperleg$/i,
    /^bip\d*_?l_?thigh$/i,
    /^lhipjoint$/i,
    /^左足$/,
  ],
  leftLowerLeg: [
    /^leftlowerleg$/i,
    /^mixamorig:?leftleg$/i,
    /^calf_?l$/i,
    /^shin_?l$/i,
    /^shin\.l$/i,
    /^l_?(calf|shin|knee)$/i,
    /^left_?(calf|shin|lower_?leg|leg)$/i,
    /^j_bip_l_lowerleg$/i,
    /^bip\d*_?l_?calf$/i,
    /^左ひざ$/,
  ],
  leftFoot: [
    /^leftfoot$/i,
    /^mixamorig:?leftfoot$/i,
    /^foot_?l$/i,
    /^foot\.l$/i,
    /^l_?foot$/i,
    /^left_?foot$/i,
    /^j_bip_l_foot$/i,
    /^bip\d*_?l_?foot$/i,
    /^左足首$/,
  ],
  leftToes: [
    /^lefttoes?$/i,
    /^mixamorig:?lefttoebase$/i,
    /^ball_?l$/i,
    /^toe_?l$/i,
    /^toe\.l$/i,
    /^l_?toe\d*$/i,
    /^left_?toe(_?base)?$/i,
    /^j_bip_l_toebase$/i,
    /^bip\d*_?l_?toe0$/i,
    /^左つま先$/,
  ],

  // Right Leg
  rightUpperLeg: [
    /^rightupperleg$/i,
    /^mixamorig:?rightupleg$/i,
    /^thigh_?r$/i,
    /^r_?thigh$/i,
    /^thigh\.r$/i,
    /^right_?thigh$/i,
    /^right_?up_?leg$/i,
    /^j_bip_r_upperleg$/i,
    /^bip\d*_?r_?thigh$/i,
    /^rhipjoint$/i,
    /^右足$/,
  ],
  rightLowerLeg: [
    /^rightlowerleg$/i,
    /^mixamorig:?rightleg$/i,
    /^calf_?r$/i,
    /^shin_?r$/i,
    /^shin\.r$/i,
    /^r_?(calf|shin|knee)$/i,
    /^right_?(calf|shin|lower_?leg|leg)$/i,
    /^j_bip_r_lowerleg$/i,
    /^bip\d*_?r_?calf$/i,
    /^右ひざ$/,
  ],
  rightFoot: [
    /^rightfoot$/i,
    /^mixamorig:?rightfoot$/i,
    /^foot_?r$/i,
    /^foot\.r$/i,
    /^r_?foot$/i,
    /^right_?foot$/i,
    /^j_bip_r_foot$/i,
    /^bip\d*_?r_?foot$/i,
    /^右足首$/,
  ],
  rightToes: [
    /^righttoes?$/i,
    /^mixamorig:?righttoebase$/i,
    /^ball_?r$/i,
    /^toe_?r$/i,
    /^toe\.r$/i,
    /^r_?toe\d*$/i,
    /^right_?toe(_?base)?$/i,
    /^j_bip_r_toebase$/i,
    /^bip\d*_?r_?toe0$/i,
    /^右つま先$/,
  ],

  // Left Arm
  leftShoulder: [
    /^leftshoulder$/i,
    /^mixamorig:?leftshoulder$/i,
    /^clavicle_?l$/i,
    /^shoulder_?l$/i,
    /^shoulder\.l$/i,
    /^l_?(clavicle|collar|shoulder)$/i,
    /^left_?(clavicle|collar|shoulder)$/i,
    /^j_bip_l_shoulder$/i,
    /^bip\d*_?l_?clavicle$/i,
    /^左肩$/,
  ],
  leftUpperArm: [
    /^leftupperarm$/i,
    /^mixamorig:?leftarm$/i,
    /^upperarm_?l$/i,
    /^upper_?arm\.l$/i,
    /^upper_?arm_?l$/i,
    /^l_?(upperarm|shldr|arm)$/i,
    /^left_?(upper_?arm|arm)$/i,
    /^j_bip_l_upperarm$/i,
    /^bip\d*_?l_?upperarm$/i,
    /^左腕$/,
  ],
  leftLowerArm: [
    /^leftlowerarm$/i,
    /^mixamorig:?leftforearm$/i,
    /^lowerarm_?l$/i,
    /^forearm_?l$/i,
    /^forearm\.l$/i,
    /^l_?(forearm|lowerarm|elbow)$/i,
    /^left_?(forearm|lower_?arm)$/i,
    /^j_bip_l_lowerarm$/i,
    /^bip\d*_?l_?forearm$/i,
    /^左ひじ$/,
  ],
  leftHand: [
    /^lefthand$/i,
    /^mixamorig:?lefthand$/i,
    /^hand_?l$/i,
    /^hand\.l$/i,
    /^l_?(hand|wrist)$/i,
    /^left_?(hand|wrist)$/i,
    /^j_bip_l_hand$/i,
    /^bip\d*_?l_?hand$/i,
    /^左手首$/,
  ],

  // Right Arm
  rightShoulder: [
    /^rightshoulder$/i,
    /^mixamorig:?rightshoulder$/i,
    /^clavicle_?r$/i,
    /^shoulder_?r$/i,
    /^shoulder\.r$/i,
    /^r_?(clavicle|collar|shoulder)$/i,
    /^right_?(clavicle|collar|shoulder)$/i,
    /^j_bip_r_shoulder$/i,
    /^bip\d*_?r_?clavicle$/i,
    /^右肩$/,
  ],
  rightUpperArm: [
    /^rightupperarm$/i,
    /^mixamorig:?rightarm$/i,
    /^upperarm_?r$/i,
    /^upper_?arm\.r$/i,
    /^upper_?arm_?r$/i,
    /^r_?(upperarm|shldr|arm)$/i,
    /^right_?(upper_?arm|arm)$/i,
    /^j_bip_r_upperarm$/i,
    /^bip\d*_?r_?upperarm$/i,
    /^右腕$/,
  ],
  rightLowerArm: [
    /^rightlowerarm$/i,
    /^mixamorig:?rightforearm$/i,
    /^lowerarm_?r$/i,
    /^forearm_?r$/i,
    /^forearm\.r$/i,
    /^r_?(forearm|lowerarm|elbow)$/i,
    /^right_?(forearm|lower_?arm)$/i,
    /^j_bip_r_lowerarm$/i,
    /^bip\d*_?r_?forearm$/i,
    /^右ひじ$/,
  ],
  rightHand: [
    /^righthand$/i,
    /^mixamorig:?righthand$/i,
    /^hand_?r$/i,
    /^hand\.r$/i,
    /^r_?(hand|wrist)$/i,
    /^right_?(hand|wrist)$/i,
    /^j_bip_r_hand$/i,
    /^bip\d*_?r_?hand$/i,
    /^右手首$/,
  ],

  // Left Fingers
  leftThumbMetacarpal: [/^leftthumbmetacarpal$/i, /^mixamorig:?lefthandthumb1$/i, /^thumb_?0?1_?l$/i, /^j_bip_l_thumb1$/i, /^左親指０$/],
  leftThumbProximal: [/^leftthumbproximal$/i, /^mixamorig:?lefthandthumb2$/i, /^thumb_?0?2_?l$/i, /^j_bip_l_thumb2$/i, /^左親指１$/],
  leftThumbDistal: [/^leftthumbdistal$/i, /^mixamorig:?lefthandthumb3$/i, /^thumb_?0?3_?l$/i, /^j_bip_l_thumb3$/i, /^左親指２$/],

  leftIndexProximal: [/^leftindexproximal$/i, /^mixamorig:?lefthandindex1$/i, /^index_?0?1_?l$/i, /^j_bip_l_index1$/i, /^左人指１$/],
  leftIndexIntermediate: [/^leftindexintermediate$/i, /^mixamorig:?lefthandindex2$/i, /^index_?0?2_?l$/i, /^j_bip_l_index2$/i, /^左人指２$/],
  leftIndexDistal: [/^leftindexdistal$/i, /^mixamorig:?lefthandindex3$/i, /^index_?0?3_?l$/i, /^j_bip_l_index3$/i, /^左人指３$/],

  leftMiddleProximal: [/^leftmiddleproximal$/i, /^mixamorig:?lefthandmiddle1$/i, /^middle_?0?1_?l$/i, /^j_bip_l_middle1$/i, /^左中指１$/],
  leftMiddleIntermediate: [/^leftmiddleintermediate$/i, /^mixamorig:?lefthandmiddle2$/i, /^middle_?0?2_?l$/i, /^j_bip_l_middle2$/i, /^左中指２$/],
  leftMiddleDistal: [/^leftmiddledistal$/i, /^mixamorig:?lefthandmiddle3$/i, /^middle_?0?3_?l$/i, /^j_bip_l_middle3$/i, /^左中指３$/],

  leftRingProximal: [/^leftringproximal$/i, /^mixamorig:?lefthandring1$/i, /^ring_?0?1_?l$/i, /^j_bip_l_ring1$/i, /^左薬指１$/],
  leftRingIntermediate: [/^leftringintermediate$/i, /^mixamorig:?lefthandring2$/i, /^ring_?0?2_?l$/i, /^j_bip_l_ring2$/i, /^左薬指２$/],
  leftRingDistal: [/^leftringdistal$/i, /^mixamorig:?lefthandring3$/i, /^ring_?0?3_?l$/i, /^j_bip_l_ring3$/i, /^左薬指３$/],

  leftLittleProximal: [/^leftlittleproximal$/i, /^mixamorig:?lefthandpinky1$/i, /^pinky_?0?1_?l$/i, /^j_bip_l_little1$/i, /^左小指１$/],
  leftLittleIntermediate: [/^leftlittleintermediate$/i, /^mixamorig:?lefthandpinky2$/i, /^pinky_?0?2_?l$/i, /^j_bip_l_little2$/i, /^左小指２$/],
  leftLittleDistal: [/^leftlittledistal$/i, /^mixamorig:?lefthandpinky3$/i, /^pinky_?0?3_?l$/i, /^j_bip_l_little3$/i, /^左小指３$/],

  // Right Fingers
  rightThumbMetacarpal: [/^rightthumbmetacarpal$/i, /^mixamorig:?righthandthumb1$/i, /^thumb_?0?1_?r$/i, /^j_bip_r_thumb1$/i, /^右親指０$/],
  rightThumbProximal: [/^rightthumbproximal$/i, /^mixamorig:?righthandthumb2$/i, /^thumb_?0?2_?r$/i, /^j_bip_r_thumb2$/i, /^右親指１$/],
  rightThumbDistal: [/^rightthumbdistal$/i, /^mixamorig:?righthandthumb3$/i, /^thumb_?0?3_?r$/i, /^j_bip_r_thumb3$/i, /^右親指２$/],

  rightIndexProximal: [/^rightindexproximal$/i, /^mixamorig:?righthandindex1$/i, /^index_?0?1_?r$/i, /^j_bip_r_index1$/i, /^右人指１$/],
  rightIndexIntermediate: [/^rightindexintermediate$/i, /^mixamorig:?righthandindex2$/i, /^index_?0?2_?r$/i, /^j_bip_r_index2$/i, /^右人指２$/],
  rightIndexDistal: [/^rightindexdistal$/i, /^mixamorig:?righthandindex3$/i, /^index_?0?3_?r$/i, /^j_bip_r_index3$/i, /^右人指３$/],

  rightMiddleProximal: [/^rightmiddleproximal$/i, /^mixamorig:?righthandmiddle1$/i, /^middle_?0?1_?r$/i, /^j_bip_r_middle1$/i, /^右中指１$/],
  rightMiddleIntermediate: [/^rightmiddleintermediate$/i, /^mixamorig:?righthandmiddle2$/i, /^middle_?0?2_?r$/i, /^j_bip_r_middle2$/i, /^右中指２$/],
  rightMiddleDistal: [/^rightmiddledistal$/i, /^mixamorig:?righthandmiddle3$/i, /^middle_?0?3_?r$/i, /^j_bip_r_middle3$/i, /^右中指３$/],

  rightRingProximal: [/^rightringproximal$/i, /^mixamorig:?righthandring1$/i, /^ring_?0?1_?r$/i, /^j_bip_r_ring1$/i, /^右薬指１$/],
  rightRingIntermediate: [/^rightringintermediate$/i, /^mixamorig:?righthandring2$/i, /^ring_?0?2_?r$/i, /^j_bip_r_ring2$/i, /^右薬指２$/],
  rightRingDistal: [/^rightringdistal$/i, /^mixamorig:?righthandring3$/i, /^ring_?0?3_?r$/i, /^j_bip_r_ring3$/i, /^右薬指３$/],

  rightLittleProximal: [/^rightlittleproximal$/i, /^mixamorig:?righthandpinky1$/i, /^pinky_?0?1_?r$/i, /^j_bip_r_little1$/i, /^右小指１$/],
  rightLittleIntermediate: [/^rightlittleintermediate$/i, /^mixamorig:?righthandpinky2$/i, /^pinky_?0?2_?r$/i, /^j_bip_r_little2$/i, /^右小指２$/],
  rightLittleDistal: [/^rightlittledistal$/i, /^mixamorig:?righthandpinky3$/i, /^pinky_?0?3_?r$/i, /^j_bip_r_little3$/i, /^右小指３$/],
};

function stripCommonPrefixes(name: string): string {
  return name
    .replace(/^(armature|skeleton|root|character|rig|valvebiped)[/:|._-]/i, '')
    .replace(/^mixamorig\d*:?/i, 'mixamorig:')
    .replace(/\s+/g, '_')
    .trim();
}

/**
 * Automatically maps source skeleton bone names to VRM 1.0 humanoid bone slots.
 */
export function autoMapBones(sourceBones: SourceBoneInfo[]): BoneMapping {
  const mapping: BoneMapping = {};
  const usedSourceBones = new Set<string>();

  // Prefer bones that actually have animation tracks when resolving ties
  const rankedSourceBones = [...sourceBones].sort((a, b) => {
    const scoreA = (a.hasRotationTrack ? 2 : 0) + (a.hasPositionTrack ? 1 : 0);
    const scoreB = (b.hasRotationTrack ? 2 : 0) + (b.hasPositionTrack ? 1 : 0);
    return scoreB - scoreA;
  });

  for (const spec of VRM_HUMANOID_BONES) {
    const patterns = BONE_PATTERNS[spec.name];
    let bestMatch: string | null = null;
    let bestPriority = Infinity;

    for (const src of rankedSourceBones) {
      if (usedSourceBones.has(src.name)) continue;
      const raw = src.name.trim();
      const cleaned = stripCommonPrefixes(raw);
      // Also test the leaf name after any namespace/colon (e.g. "Character1:Hips" or "mixamorigLeftUpperArm" -> "LeftUpperArm")
      const afterColon = raw.includes(':') ? raw.split(':').pop()!.trim() : raw;
      const cleanedLeaf = cleaned.includes(':') ? cleaned.split(':').pop()!.trim() : cleaned;

      for (let pIdx = 0; pIdx < patterns.length; pIdx++) {
        const rx = patterns[pIdx];
        if (rx.test(raw) || rx.test(cleaned) || rx.test(afterColon) || rx.test(cleanedLeaf)) {
          if (pIdx < bestPriority) {
            bestPriority = pIdx;
            bestMatch = src.name;
          }
          break;
        }
      }
    }

    if (bestMatch) {
      mapping[spec.name] = bestMatch;
      usedSourceBones.add(bestMatch);
    }
  }

  // Fallback for MMD: if `hips` mapped to センター (which often only has position) vs 腰/下半身, prefer whichever exists & has tracks
  if (mapping.hips === '腰') {
    const hasTracks = sourceBones.find((b) => b.name === '腰' && (b.hasRotationTrack || b.hasPositionTrack));
    const centerHasTracks = sourceBones.find((b) => b.name === 'センター' && (b.hasRotationTrack || b.hasPositionTrack));
    if (!hasTracks && centerHasTracks) {
      mapping.hips = 'センター';
    }
  }

  return mapping;
}

export interface MappingStats {
  totalMapped: number;
  requiredMapped: number;
  requiredTotal: number;
  missingRequired: VrmHumanoidBoneName[];
  isValidForExport: boolean;
}

export function evaluateMapping(mapping: BoneMapping): MappingStats {
  const mappedEntries = Object.entries(mapping).filter(([, src]) => Boolean(src));
  const missingRequired = REQUIRED_VRM_BONES.filter((bone) => !mapping[bone]);
  const requiredMapped = REQUIRED_VRM_BONES.length - missingRequired.length;

  return {
    totalMapped: mappedEntries.length,
    requiredMapped,
    requiredTotal: REQUIRED_VRM_BONES.length,
    missingRequired,
    isValidForExport: Boolean(mapping.hips) && mappedEntries.length > 0,
  };
}
