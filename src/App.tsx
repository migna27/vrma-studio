import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FolderOpen,
  Download,
  Bone,
  SlidersHorizontal,
  FileCode2,
  User,
  CheckCircle2,
  AlertCircle,
  Box,
} from 'lucide-react';
import {
  createSampleAnimationAsset,
  loadAnimationBuffer,
} from './core/parsers/animationLoader';
import { autoMapBones, evaluateMapping } from './core/boneMapper';
import { exportToVrma } from './core/vrmaExporter';
import { Viewport3D } from './components/Viewport3D';
import { TimelineBar } from './components/TimelineBar';
import { BoneMappingPanel } from './components/BoneMappingPanel';
import { ExportSettingsPanel } from './components/ExportSettingsPanel';
import { InspectorSummaryPanel } from './components/InspectorSummaryPanel';
import type {
  BoneMapping,
  ExportSettings,
  LoadedAnimationAsset,
  VrmAvatarProportions,
  VrmaExportResult,
  VrmHumanoidBoneName,
} from './types/vrma';

type InspectorTab = 'bones' | 'settings' | 'inspect';

interface ToastState {
  type: 'success' | 'error';
  message: string;
}

function buildDefaultSettings(asset: LoadedAnimationAsset, clipIndex = 0): ExportSettings {
  const clip = asset.clips[clipIndex] ?? asset.clips[0];
  const duration = Math.max(clip?.duration ?? 1, 0.05);
  return {
    fps: 30,
    startTime: 0,
    endTime: duration,
    unitScale: asset.suggestedUnitScale,
    hipsHeightOffset: 0,
    lockHipsXZ: false,
    lockHipsY: false,
    rotateY180: false,
    makeLoopable: false,
    includeExpressions: true,
    includeFingers: true,
    clipName: clip?.name || asset.fileName.replace(/\.[^.]+$/, ''),
    mmdArmAngleDeg: 35,
    mmdSolveLegIk: true,
    mmdRigPreset: 'tda',
    mmdLegScale: 1.0,
    mmdAutoGround: true,
  };
}

export const App: React.FC = () => {
  const [asset, setAsset] = useState<LoadedAnimationAsset>(() => createSampleAnimationAsset('wave'));
  const [activeClipId, setActiveClipId] = useState<string>('clip-0');
  const [mapping, setMapping] = useState<BoneMapping>(() => autoMapBones(createSampleAnimationAsset('wave').bones));
  const [settings, setSettings] = useState<ExportSettings>(() =>
    buildDefaultSettings(createSampleAnimationAsset('wave')),
  );

  const [activeTab, setActiveTab] = useState<InspectorTab>('bones');
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [loopPlayback, setLoopPlayback] = useState<boolean>(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [currentTime, setCurrentTime] = useState<number>(0);

  const [vrmAvatarData, setVrmAvatarData] = useState<{ name: string; buffer: ArrayBuffer } | null>(null);
  const [vrmInfo, setVrmInfo] = useState<{
    title: string;
    version: string;
    expressions: string[];
    proportions: VrmAvatarProportions;
  } | null>(null);

  const [exportPreview, setExportPreview] = useState<VrmaExportResult | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [samplePreset, setSamplePreset] = useState<'wave' | 'walk' | 'idle'>('wave');

  const animFileInputRef = useRef<HTMLInputElement | null>(null);
  const vrmFileInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  const activeClip = useMemo(() => {
    return asset.clips.find((c) => c.id === activeClipId) ?? asset.clips[0];
  }, [asset, activeClipId]);

  const mappingStats = useMemo(() => evaluateMapping(mapping), [mapping]);

  // Apply a newly loaded animation asset cleanly
  const applyLoadedAsset = useCallback(
    (loaded: LoadedAnimationAsset) => {
      const auto = autoMapBones(loaded.bones);
      setAsset(loaded);
      setActiveClipId(loaded.clips[0]?.id ?? 'clip-0');
      setMapping(auto);
      setSettings(buildDefaultSettings(loaded, 0));
      setCurrentTime(0);
      setIsPlaying(true);

      const st = evaluateMapping(auto);
      showToast(
        'success',
        `Cargado ${loaded.fileName} (${loaded.detectedRig}) · ${st.totalMapped} huesos mapeados`,
      );
    },
    [showToast],
  );

  // Live VRMA 1.0 compilation whenever mapping, settings, or active clip changes (debounced 90ms)
  useEffect(() => {
    if (!activeClip || !mappingStats.isValidForExport) {
      setExportPreview(null);
      return;
    }

    const timer = window.setTimeout(() => {
      try {
        const result = exportToVrma(asset, activeClip, mapping, settings, vrmInfo?.proportions ?? null);
        setExportPreview(result);
      } catch (err) {
        setExportPreview(null);
        showToast('error', err instanceof Error ? err.message : String(err));
      }
    }, 90);

    return () => window.clearTimeout(timer);
  }, [asset, activeClip, mapping, settings, vrmInfo?.proportions, mappingStats.isValidForExport, showToast]);

  // Spacebar play/pause shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Open Animation (Electron native dialog or browser input)
  const handleOpenAnimation = async () => {
    if (window.electronAPI?.openAnimationFile) {
      try {
        const payload = await window.electronAPI.openAnimationFile();
        if (!payload) return;
        const loaded = await loadAnimationBuffer(payload.name, payload.data);
        applyLoadedAsset(loaded);
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : String(err));
      }
      return;
    }
    animFileInputRef.current?.click();
  };

  // Open VRM Avatar (Electron native dialog or browser input)
  const handleOpenVrm = async () => {
    if (window.electronAPI?.openVrmFile) {
      try {
        const payload = await window.electronAPI.openVrmFile();
        if (!payload) return;
        setVrmAvatarData({ name: payload.name, buffer: payload.data });
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : String(err));
      }
      return;
    }
    vrmFileInputRef.current?.click();
  };

  const handleBrowserFileSelected = async (file: File) => {
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
      const buffer = await file.arrayBuffer();
      if (ext === 'vrm') {
        setVrmAvatarData({ name: file.name, buffer });
        showToast('success', `Avatar cargado: ${file.name}`);
      } else {
        const loaded = await loadAnimationBuffer(file.name, buffer);
        applyLoadedAsset(loaded);
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : String(err));
    }
  };

  // Export VRMA binary (Electron native save dialog or browser download)
  const handleExportVrma = async () => {
    if (!activeClip) return;
    try {
      const result =
        exportPreview ?? exportToVrma(asset, activeClip, mapping, settings, vrmInfo?.proportions ?? null);
      const safeBase = (settings.clipName || 'animation').replace(/[^\w.-]+/g, '_');
      const defaultFileName = safeBase.endsWith('.vrma') ? safeBase : `${safeBase}.vrma`;

      if (window.electronAPI?.saveVrmaFile) {
        const res = await window.electronAPI.saveVrmaFile(defaultFileName, result.glb);
        if (res.saved) {
          showToast(
            'success',
            `Exportado: ${res.filePath} (${(result.glb.byteLength / 1024).toFixed(1)} KB)`,
          );
        }
        return;
      }

      // Browser download fallback
      const blob = new Blob([result.glb], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = defaultFileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(
        'success',
        `Descargado ${defaultFileName} (${(result.glb.byteLength / 1024).toFixed(1)} KB)`,
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : String(err));
    }
  };

  const handleSelectSample = (preset: 'wave' | 'walk' | 'idle') => {
    setSamplePreset(preset);
    const sample = createSampleAnimationAsset(preset);
    applyLoadedAsset(sample);
  };

  const handleSelectClip = (clipId: string) => {
    setActiveClipId(clipId);
    const idx = asset.clips.findIndex((c) => c.id === clipId);
    if (idx >= 0) {
      const clip = asset.clips[idx];
      setSettings((prev) => ({
        ...prev,
        startTime: 0,
        endTime: Math.max(clip.duration, 0.05),
        clipName: clip.name,
      }));
      setCurrentTime(0);
    }
  };

  const handleChangeBone = (vrmBone: VrmHumanoidBoneName, sourceBone: string | null) => {
    setMapping((prev) => {
      const next: BoneMapping = { ...prev };
      if (!sourceBone) {
        delete next[vrmBone];
        return next;
      }
      // Keep 1-to-1 uniqueness by clearing previous slot if reassigned
      for (const [k, v] of Object.entries(next)) {
        if (v === sourceBone) delete next[k as VrmHumanoidBoneName];
      }
      next[vrmBone] = sourceBone;
      return next;
    });
  };

  const previewDuration = exportPreview?.duration ?? activeClip?.duration ?? 1;

  return (
    <div className="app-shell">
      {/* Hidden browser file inputs for non-Electron fallback */}
      <input
        ref={animFileInputRef}
        type="file"
        accept=".fbx,.bvh,.glb,.gltf,.vmd,.vrma"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleBrowserFileSelected(f);
          e.target.value = '';
        }}
      />
      <input
        ref={vrmFileInputRef}
        type="file"
        accept=".vrm,.glb"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleBrowserFileSelected(f);
          e.target.value = '';
        }}
      />

      {/* Top Command Bar */}
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand-mark">
            <div className="brand-icon">
              <Box size={16} strokeWidth={2.3} />
            </div>
            <h1 className="brand-title">VRMA Studio</h1>
          </div>

          <div className="brand-divider" />

          <div className="file-context">
            <div className="file-pill" title={asset.fileName}>
              <span className="format-tag">{asset.format}</span>
              <span className="truncate">{asset.fileName}</span>
            </div>
          </div>
        </div>

        <div className="topbar-actions">
          <select
            id="sample-preset-select"
            aria-label="Cargar animación de ejemplo"
            className="sample-select"
            value={samplePreset}
            onChange={(e) => handleSelectSample(e.target.value as 'wave' | 'walk' | 'idle')}
          >
            <option value="wave">Ejemplo: Saludo</option>
            <option value="walk">Ejemplo: Caminata</option>
            <option value="idle">Ejemplo: Respiración</option>
          </select>

          <button
            type="button"
            id="btn-open-animation"
            className="btn btn-secondary"
            onClick={handleOpenAnimation}
          >
            <FolderOpen size={15} />
            <span>Abrir animación</span>
          </button>

          <button
            type="button"
            id="btn-load-vrm"
            className="btn btn-secondary"
            onClick={handleOpenVrm}
          >
            <User size={15} />
            <span>Avatar .vrm</span>
          </button>

          <button
            type="button"
            id="btn-export-vrma"
            className="btn btn-primary"
            disabled={!mappingStats.isValidForExport}
            onClick={handleExportVrma}
          >
            <Download size={15} />
            <span>Exportar .vrma</span>
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <main className="workspace-body">
        <section className="stage-column">
          <Viewport3D
            vrmaBuffer={exportPreview?.glb ?? null}
            vrmAvatarData={vrmAvatarData}
            isPlaying={isPlaying}
            playbackSpeed={playbackSpeed}
            currentTime={currentTime}
            duration={previewDuration}
            loopPlayback={loopPlayback}
            onTimeUpdate={setCurrentTime}
            onDropFile={handleBrowserFileSelected}
            onRequestLoadVrm={handleOpenVrm}
            onClearVrm={() => {
              setVrmAvatarData(null);
              setVrmInfo(null);
              setSettings((prev) =>
                prev.mmdRigPreset === 'vrm' ? { ...prev, mmdRigPreset: 'tda' } : prev,
              );
            }}
            onVrmLoaded={(info) => {
              setVrmInfo(info);
              showToast('success', `Avatar ${info.title} (${info.version}) listo para previsualización`);
            }}
            onError={(msg) => showToast('error', msg)}
          />

          <TimelineBar
            isPlaying={isPlaying}
            loop={loopPlayback}
            speed={playbackSpeed}
            currentTime={currentTime}
            duration={previewDuration}
            fps={settings.fps}
            onTogglePlay={() => setIsPlaying((p) => !p)}
            onRestart={() => setCurrentTime(0)}
            onToggleLoop={() => setLoopPlayback((l) => !l)}
            onChangeSpeed={setPlaybackSpeed}
            onSeek={(t) => {
              setIsPlaying(false);
              setCurrentTime(t);
            }}
          />
        </section>

        {/* Right Inspector Sidebar */}
        <aside className="inspector-column">
          <nav className="inspector-tabs" aria-label="Secciones del inspector">
            <button
              type="button"
              id="tab-bones"
              className={`tab-btn ${activeTab === 'bones' ? 'active' : ''}`}
              onClick={() => setActiveTab('bones')}
            >
              <Bone size={14} />
              <span>Huesos</span>
            </button>
            <button
              type="button"
              id="tab-settings"
              className={`tab-btn ${activeTab === 'settings' ? 'active' : ''}`}
              onClick={() => setActiveTab('settings')}
            >
              <SlidersHorizontal size={14} />
              <span>Ajustes</span>
            </button>
            <button
              type="button"
              id="tab-inspect"
              className={`tab-btn ${activeTab === 'inspect' ? 'active' : ''}`}
              onClick={() => setActiveTab('inspect')}
            >
              <FileCode2 size={14} />
              <span>VRMA</span>
            </button>
          </nav>

          <div className="inspector-body">
            {activeTab === 'bones' && (
              <BoneMappingPanel
                sourceBones={asset.bones}
                detectedRig={asset.detectedRig}
                mapping={mapping}
                onChangeBone={handleChangeBone}
                onAutoMap={() => {
                  setMapping(autoMapBones(asset.bones));
                  showToast('success', 'Mapeo automático aplicado');
                }}
                onClearMapping={() => setMapping({})}
              />
            )}

            {activeTab === 'settings' && activeClip && (
              <ExportSettingsPanel
                clips={asset.clips}
                activeClipId={activeClip.id}
                onSelectClip={handleSelectClip}
                clipDuration={activeClip.duration}
                expressionCount={activeClip.expressions.length}
                settings={settings}
                onUpdateSettings={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
                isVmd={asset.format === 'vmd'}
                vmdFeatures={asset.vmdData?.detectedFeatures}
                vrmProportions={vrmInfo?.proportions ?? null}
              />
            )}

            {activeTab === 'inspect' && (
              <InspectorSummaryPanel
                asset={asset}
                exportPreview={exportPreview}
                vrmInfo={vrmInfo}
              />
            )}
          </div>
        </aside>
      </main>

      {toast && (
        <div className={`toast-banner ${toast.type}`} role="status">
          {toast.type === 'success' ? <CheckCircle2 size={15} className="text-accent" /> : <AlertCircle size={15} />}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
};
