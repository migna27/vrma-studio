import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils, type VRM } from '@pixiv/three-vrm';
import {
  VRMAnimationLoaderPlugin,
  createVRMAnimationClip,
  type VRMAnimation,
} from '@pixiv/three-vrm-animation';
import { Eye, Bone, RotateCcw, Upload, User } from 'lucide-react';
import { createStudioMannequin, type StudioMannequin } from '../core/mannequin';
import type { VrmAvatarProportions } from '../types/vrma';

export interface Viewport3DProps {
  /** Compiled VRMA binary buffer to preview live via VRMAnimationLoaderPlugin */
  vrmaBuffer: Uint8Array<ArrayBuffer> | null;
  /** Optional user-loaded .vrm avatar binary */
  vrmAvatarData: { name: string; buffer: ArrayBuffer } | null;
  isPlaying: boolean;
  playbackSpeed: number;
  currentTime: number;
  duration: number;
  loopPlayback: boolean;
  onTimeUpdate: (time: number) => void;
  onDropFile: (file: File) => void;
  onRequestLoadVrm: () => void;
  onClearVrm: () => void;
  onVrmLoaded?: (info: {
    title: string;
    version: string;
    expressions: string[];
    proportions: VrmAvatarProportions;
  }) => void;
  onError?: (msg: string) => void;
}

export const Viewport3D: React.FC<Viewport3DProps> = ({
  vrmaBuffer,
  vrmAvatarData,
  isPlaying,
  playbackSpeed,
  currentTime,
  duration,
  loopPlayback,
  onTimeUpdate,
  onDropFile,
  onRequestLoadVrm,
  onClearVrm,
  onVrmLoaded,
  onError,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [showSkeleton, setShowSkeleton] = useState<boolean>(true);
  const [showMesh, setShowMesh] = useState<boolean>(true);
  const [isDraggingOver, setIsDraggingOver] = useState<boolean>(false);
  const [activeExpressions, setActiveExpressions] = useState<Array<{ name: string; value: number }>>([]);

  // Mutable scene refs for 60fps animation loop without re-creating renderer
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const mannequinRef = useRef<StudioMannequin | null>(null);
  const vrmRef = useRef<VRM | null>(null);
  const vrmAnimRef = useRef<VRMAnimation | null>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionRef = useRef<THREE.AnimationAction | null>(null);

  // Playback state mirrors for RAF loop
  const isPlayingRef = useRef(isPlaying);
  const speedRef = useRef(playbackSpeed);
  const loopRef = useRef(loopPlayback);
  const durationRef = useRef(duration);
  const timeRef = useRef(currentTime);
  const onTimeUpdateRef = useRef(onTimeUpdate);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);
  useEffect(() => {
    speedRef.current = playbackSpeed;
  }, [playbackSpeed]);
  useEffect(() => {
    loopRef.current = loopPlayback;
  }, [loopPlayback]);
  useEffect(() => {
    durationRef.current = duration;
  }, [duration]);
  useEffect(() => {
    onTimeUpdateRef.current = onTimeUpdate;
  }, [onTimeUpdate]);

  // External timeline scrubbing sync
  useEffect(() => {
    if (Math.abs(timeRef.current - currentTime) > 0.002) {
      timeRef.current = currentTime;
      if (mixerRef.current) {
        mixerRef.current.setTime(currentTime);
        if (vrmRef.current) {
          vrmRef.current.update(0);
        } else {
          mannequinRef.current?.updateSkeletonOverlay();
        }
      }
    }
  }, [currentTime]);

  // Initialize Three.js WebGL scene once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f1217);
    scene.fog = new THREE.Fog(0x0f1217, 7, 18);
    sceneRef.current = scene;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.05, 60);
    camera.position.set(1.65, 1.38, 2.75);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.92, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.7;
    controls.maxDistance = 12;
    controls.maxPolarAngle = Math.PI * 0.52;
    controls.update();
    controlsRef.current = controls;

    // Three-point studio lighting
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.85);
    keyLight.position.set(2.8, 4.5, 3.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 14;
    const d = 2.6;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x5eead4, 0.65);
    rimLight.position.set(-2.5, 2.2, -3.0);
    scene.add(rimLight);

    // Subtle studio floor & calibration grid
    const floorGeo = new THREE.CircleGeometry(9, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x141820,
      roughness: 0.92,
      metalness: 0.05,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(10, 20, 0x2dd4bf, 0x242b36);
    grid.position.y = 0.002;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.32;
    scene.add(grid);

    // Forward (+Z) floor direction chevron so avatar facing is always obvious
    const arrowShape = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-0.18, 0.004, 0.72),
      new THREE.Vector3(0, 0.004, 0.95),
      new THREE.Vector3(0.18, 0.004, 0.72),
    ]);
    const arrowMat = new THREE.LineBasicMaterial({ color: 0x14b8a6, transparent: true, opacity: 0.7 });
    const arrow = new THREE.Line(arrowShape, arrowMat);
    scene.add(arrow);

    // Procedural Studio Mannequin
    const mannequin = createStudioMannequin();
    scene.add(mannequin.root);
    scene.add(mannequin.skeletonLines);
    scene.add(mannequin.jointSpheres);
    mannequinRef.current = mannequin;

    // Resize observer
    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 100);
      const h = Math.max(container.clientHeight, 100);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Animation loop
    let rafId = 0;
    let lastTs = performance.now();
    let uiSyncAccum = 0;

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const rawDt = Math.min((now - lastTs) / 1000, 0.1);
      lastTs = now;

      controls.update();

      const mixer = mixerRef.current;
      const dur = durationRef.current;

      if (mixer && dur > 0) {
        if (isPlayingRef.current) {
          let nextT = timeRef.current + rawDt * speedRef.current;
          if (nextT >= dur) {
            nextT = loopRef.current ? nextT % dur : dur;
          }
          timeRef.current = nextT;
          mixer.setTime(nextT);

          uiSyncAccum += rawDt;
          if (uiSyncAccum >= 0.032) {
            uiSyncAccum = 0;
            onTimeUpdateRef.current(nextT);

            // Sample live expression weights if a VRM is active
            if (vrmRef.current?.expressionManager) {
              const mgr = vrmRef.current.expressionManager;
              const active: Array<{ name: string; value: number }> = [];
              for (const expr of mgr.expressions) {
                const v = mgr.getValue(expr.expressionName) ?? 0;
                if (v > 0.02) active.push({ name: expr.expressionName, value: v });
              }
              setActiveExpressions(active.slice(0, 5));
            }
          }
        }

        if (vrmRef.current) {
          vrmRef.current.update(rawDt);
        } else {
          mannequin.updateSkeletonOverlay();
        }
      }

      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.dispose();
      mannequin.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      arrowShape.dispose();
      arrowMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Toggle mesh & skeleton visibility
  useEffect(() => {
    const mannequin = mannequinRef.current;
    const vrm = vrmRef.current;
    if (mannequin) {
      const usingMannequin = !vrm;
      mannequin.root.visible = usingMannequin && showMesh;
      mannequin.skeletonLines.visible = usingMannequin && showSkeleton;
      mannequin.jointSpheres.visible = usingMannequin && showSkeleton;
    }
    if (vrm) {
      vrm.scene.visible = showMesh;
    }
  }, [showMesh, showSkeleton, vrmAvatarData]);

  // Helper to bind current VRMAnimation to active rig (VRM avatar or Mannequin)
  const rebindAnimation = (vrmAnim: VRMAnimation | null) => {
    if (mixerRef.current) {
      mixerRef.current.stopAllAction();
      mixerRef.current = null;
      actionRef.current = null;
    }

    const vrm = vrmRef.current;
    const mannequin = mannequinRef.current;

    if (!vrmAnim) {
      if (vrm) {
        vrm.humanoid.resetNormalizedPose();
        vrm.update(0);
      } else if (mannequin) {
        mannequin.resetPose();
      }
      return;
    }

    if (vrm) {
      vrm.humanoid.resetNormalizedPose();
      const clip = createVRMAnimationClip(vrmAnim, vrm);
      const mixer = new THREE.AnimationMixer(vrm.scene);
      const action = mixer.clipAction(clip);
      action.play();
      const t = Math.min(timeRef.current, Math.max(vrmAnim.duration, 0));
      mixer.setTime(t);
      vrm.update(0);
      mixerRef.current = mixer;
      actionRef.current = action;
    } else if (mannequin) {
      mannequin.resetPose();
      const clip = mannequin.createClipFromVrmAnimation(vrmAnim);
      const mixer = new THREE.AnimationMixer(mannequin.root);
      const action = mixer.clipAction(clip);
      action.play();
      const t = Math.min(timeRef.current, Math.max(vrmAnim.duration, 0));
      mixer.setTime(t);
      mannequin.updateSkeletonOverlay();
      mixerRef.current = mixer;
      actionRef.current = action;
    }
  };

  // Load / swap user VRM avatar
  useEffect(() => {
    const scene = sceneRef.current;
    const mannequin = mannequinRef.current;
    if (!scene) return;

    // Clean up previous VRM
    if (vrmRef.current) {
      scene.remove(vrmRef.current.scene);
      VRMUtils.deepDispose(vrmRef.current.scene);
      vrmRef.current = null;
      setActiveExpressions([]);
    }

    if (!vrmAvatarData) {
      if (mannequin) {
        mannequin.root.visible = showMesh;
        mannequin.skeletonLines.visible = showSkeleton;
        mannequin.jointSpheres.visible = showSkeleton;
      }
      rebindAnimation(vrmAnimRef.current);
      return;
    }

    let cancelled = false;
    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser));

    loader.parse(
      vrmAvatarData.buffer.slice(0),
      '',
      (gltf) => {
        if (cancelled) return;
        const vrm = gltf.userData.vrm as VRM | undefined;
        if (!vrm) {
          onError?.('El archivo seleccionado no contiene un avatar VRM válido.');
          return;
        }
        VRMUtils.removeUnnecessaryVertices(gltf.scene);
        VRMUtils.combineSkeletons(gltf.scene);
        vrm.scene.traverse((obj) => {
          obj.frustumCulled = false;
          if ((obj as THREE.Mesh).isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });

        // VRM 0.x models face -Z; rotate 180° around Y so they face +Z like VRM 1.0
        if (vrm.meta.metaVersion === '0') {
          VRMUtils.rotateVRM0(vrm);
        }

        vrm.scene.updateMatrixWorld(true);
        const hipsNode = vrm.humanoid.getNormalizedBoneNode('hips');
        const lUpperLegNode = vrm.humanoid.getNormalizedBoneNode('leftUpperLeg');
        const lLowerLegNode = vrm.humanoid.getNormalizedBoneNode('leftLowerLeg');
        const lFootNode = vrm.humanoid.getNormalizedBoneNode('leftFoot');
        const headNode = vrm.humanoid.getNormalizedBoneNode('head');

        const hipsPos = new THREE.Vector3();
        const lUpperLegPos = new THREE.Vector3();
        const lLowerLegPos = new THREE.Vector3();
        const lFootPos = new THREE.Vector3();
        const headPos = new THREE.Vector3();

        if (hipsNode) hipsNode.getWorldPosition(hipsPos);
        if (lUpperLegNode) lUpperLegNode.getWorldPosition(lUpperLegPos);
        if (lLowerLegNode) lLowerLegNode.getWorldPosition(lLowerLegPos);
        if (lFootNode) lFootNode.getWorldPosition(lFootPos);
        if (headNode) headNode.getWorldPosition(headPos);

        const hipsHeight = hipsNode && hipsPos.y > 0.1 ? hipsPos.y : 0.9;
        const upperLegHeight = lUpperLegNode && lUpperLegPos.y > 0.05 ? lUpperLegPos.y : hipsHeight * 0.92;
        const thighLength =
          lUpperLegNode && lLowerLegNode ? Math.max(0.1, lUpperLegPos.distanceTo(lLowerLegPos)) : hipsHeight * 0.45;
        const shinLength =
          lLowerLegNode && lFootNode ? Math.max(0.1, lLowerLegPos.distanceTo(lFootPos)) : hipsHeight * 0.43;
        const ankleHeight = lFootNode ? Math.max(0.02, lFootPos.y) : 0.08;
        const proportions: VrmAvatarProportions = {
          hipsHeight,
          upperLegHeight,
          thighLength,
          shinLength,
          ankleHeight,
          legLength: thighLength + shinLength,
          hipHalfWidth: lUpperLegNode ? Math.max(0.04, Math.abs(lUpperLegPos.x - hipsPos.x)) : 0.085,
          totalHeight: headNode ? Math.max(0.5, headPos.y + 0.18) : hipsHeight / 0.54,
        };

        vrmRef.current = vrm;
        vrm.scene.visible = showMesh;
        scene.add(vrm.scene);

        if (mannequin) {
          mannequin.root.visible = false;
          mannequin.skeletonLines.visible = false;
          mannequin.jointSpheres.visible = false;
        }

        const exprList = vrm.expressionManager
          ? vrm.expressionManager.expressions.map((e) => e.expressionName)
          : [];
        const metaAny = vrm.meta as unknown as Record<string, unknown>;
        onVrmLoaded?.({
          title: String(metaAny.name || metaAny.title || vrmAvatarData.name),
          version: vrm.meta.metaVersion === '0' ? 'VRM 0.x' : 'VRM 1.0',
          expressions: exprList,
          proportions,
        });

        rebindAnimation(vrmAnimRef.current);
      },
      (err) => {
        if (!cancelled) {
          onError?.(`Error al cargar el avatar VRM: ${err instanceof Error ? err.message : String(err)}`);
        }
      },
    );

    return () => {
      cancelled = true;
    };
  }, [vrmAvatarData]);

  // Parse and play the generated VRMA binary live via VRMAnimationLoaderPlugin
  useEffect(() => {
    if (!vrmaBuffer) {
      vrmAnimRef.current = null;
      rebindAnimation(null);
      return;
    }

    let cancelled = false;
    const loader = new GLTFLoader();
    loader.register((parser) => new VRMAnimationLoaderPlugin(parser));

    const arrayBuf = vrmaBuffer.buffer.slice(
      vrmaBuffer.byteOffset,
      vrmaBuffer.byteOffset + vrmaBuffer.byteLength,
    );

    loader.parse(
      arrayBuf,
      '',
      (gltf) => {
        if (cancelled) return;
        const animations = gltf.userData.vrmAnimations as VRMAnimation[] | undefined;
        const vrmAnim = animations?.[0] ?? null;
        vrmAnimRef.current = vrmAnim;
        rebindAnimation(vrmAnim);
      },
      (err) => {
        if (!cancelled) {
          onError?.(`Error al validar vista previa VRMA: ${err instanceof Error ? err.message : String(err)}`);
        }
      },
    );

    return () => {
      cancelled = true;
    };
  }, [vrmaBuffer]);

  const setCameraPreset = (preset: 'front' | 'side' | 'iso') => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    ctrl.target.set(0, 0.92, 0);
    if (preset === 'front') cam.position.set(0, 1.15, 2.95);
    else if (preset === 'side') cam.position.set(2.95, 1.15, 0);
    else cam.position.set(1.65, 1.38, 2.75);
    ctrl.update();
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onDropFile(file);
  };

  return (
    <div
      className={`viewport-shell ${isDraggingOver ? 'dragging' : ''}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div ref={containerRef} className="viewport-canvas" id="viewport-3d-canvas" />

      {/* Top-left Avatar & Live VRMA Badge */}
      <div className="viewport-overlay-tl">
        <div className="viewport-chip">
          <User size={13} />
          <span>{vrmAvatarData ? vrmAvatarData.name : 'Maniquí VRM 1.0 (T-Pose)'}</span>
          {vrmAvatarData ? (
            <button
              type="button"
              className="chip-action"
              onClick={onClearVrm}
              title="Volver al maniquí integrado"
            >
              Quitar
            </button>
          ) : (
            <button
              type="button"
              className="chip-action"
              onClick={onRequestLoadVrm}
              title="Cargar un avatar .vrm para probar esta animación"
            >
              Cargar .vrm
            </button>
          )}
        </div>
        {vrmaBuffer && (
          <div className="viewport-chip status-live">
            <span className="status-dot" />
            <span>Vista previa VRMA 1.0 en vivo</span>
          </div>
        )}
      </div>

      {/* Top-right Camera & Display Controls */}
      <div className="viewport-overlay-tr">
        <div className="viewport-toolgroup">
          <button
            type="button"
            className={`vp-btn ${showMesh ? 'active' : ''}`}
            onClick={() => setShowMesh((v) => !v)}
            title="Mostrar/ocultar modelo"
          >
            <Eye size={14} />
          </button>
          {!vrmAvatarData && (
            <button
              type="button"
              className={`vp-btn ${showSkeleton ? 'active' : ''}`}
              onClick={() => setShowSkeleton((v) => !v)}
              title="Mostrar/ocultar esqueleto"
            >
              <Bone size={14} />
            </button>
          )}
        </div>
        <div className="viewport-toolgroup">
          <button type="button" className="vp-btn vp-text" onClick={() => setCameraPreset('front')}>
            Frontal
          </button>
          <button type="button" className="vp-btn vp-text" onClick={() => setCameraPreset('side')}>
            Lateral
          </button>
          <button
            type="button"
            className="vp-btn"
            onClick={() => setCameraPreset('iso')}
            title="Reiniciar cámara"
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </div>

      {/* Active Expressions Meter (when VRM avatar has facial expressions animating) */}
      {activeExpressions.length > 0 && (
        <div className="viewport-expressions">
          {activeExpressions.map((ex) => (
            <div key={ex.name} className="expr-pill">
              <span>{ex.name}</span>
              <span className="mono">{Math.round(ex.value * 100)}%</span>
            </div>
          ))}
        </div>
      )}

      {/* Drag-and-Drop Overlay */}
      {isDraggingOver && (
        <div className="viewport-drop-mask">
          <div className="drop-card">
            <Upload size={28} />
            <strong>Suelta tu archivo aquí</strong>
            <span>Soporta .fbx, .bvh, .glb, .gltf, .vmd o avatar .vrm</span>
          </div>
        </div>
      )}
    </div>
  );
};
