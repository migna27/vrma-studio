import React from 'react';
import { Scissors, Compass, Repeat, SlidersHorizontal } from 'lucide-react';
import type { ExportSettings, LoadedAnimationClip } from '../types/vrma';

interface ExportSettingsPanelProps {
  clips: LoadedAnimationClip[];
  activeClipId: string;
  onSelectClip: (clipId: string) => void;
  clipDuration: number;
  expressionCount: number;
  settings: ExportSettings;
  onUpdateSettings: (patch: Partial<ExportSettings>) => void;
}

export const ExportSettingsPanel: React.FC<ExportSettingsPanelProps> = ({
  clips,
  activeClipId,
  onSelectClip,
  clipDuration,
  expressionCount,
  settings,
  onUpdateSettings,
}) => {
  const safeDuration = Math.max(clipDuration, 0.05);
  const startFrame = Math.round(settings.startTime * settings.fps);
  const endFrame = Math.round(settings.endTime * settings.fps);
  const trimmedDuration = Math.max(0.033, settings.endTime - settings.startTime);

  return (
    <div className="panel-stack settings-scroll">
      {/* Clip & Naming */}
      <section className="settings-group">
        <div className="group-header">
          <SlidersHorizontal size={14} />
          <span>Clip y Muestreo</span>
        </div>

        {clips.length > 1 && (
          <div className="field-row">
            <label htmlFor="clip-selector">Clip de origen ({clips.length})</label>
            <select
              id="clip-selector"
              className="select-input"
              value={activeClipId}
              onChange={(e) => onSelectClip(e.target.value)}
            >
              {clips.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.duration.toFixed(2)}s)
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="field-row">
          <label htmlFor="clip-name-input">Nombre en VRMA</label>
          <input
            id="clip-name-input"
            type="text"
            className="text-input"
            value={settings.clipName}
            onChange={(e) => onUpdateSettings({ clipName: e.target.value })}
            placeholder="mi_animacion"
          />
        </div>

        <div className="field-row">
          <label htmlFor="fps-input">Frecuencia de muestreo (FPS)</label>
          <div className="preset-input-row">
            <div className="segmented-mini">
              {[24, 30, 60].map((fps) => (
                <button
                  key={fps}
                  type="button"
                  className={`seg-btn ${settings.fps === fps ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ fps })}
                >
                  {fps}
                </button>
              ))}
            </div>
            <input
              id="fps-input"
              type="number"
              min={10}
              max={120}
              step={1}
              className="number-input mono"
              value={settings.fps}
              onChange={(e) =>
                onUpdateSettings({ fps: Math.max(10, Math.min(120, Number(e.target.value) || 30)) })
              }
            />
          </div>
        </div>
      </section>

      {/* Trim Range */}
      <section className="settings-group">
        <div className="group-header">
          <Scissors size={14} />
          <span>Recorte de Rango</span>
          <button
            type="button"
            className="link-reset"
            onClick={() => onUpdateSettings({ startTime: 0, endTime: safeDuration })}
          >
            Rango completo
          </button>
        </div>

        <div className="dual-grid">
          <div className="field-row">
            <label htmlFor="trim-start">Inicio (s) · f{startFrame}</label>
            <input
              id="trim-start"
              type="number"
              min={0}
              max={Math.max(0, settings.endTime - 0.05)}
              step={0.05}
              className="number-input mono"
              value={Number(settings.startTime.toFixed(3))}
              onChange={(e) => {
                const v = Math.max(0, Math.min(Number(e.target.value) || 0, settings.endTime - 0.05));
                onUpdateSettings({ startTime: v });
              }}
            />
          </div>
          <div className="field-row">
            <label htmlFor="trim-end">Fin (s) · f{endFrame}</label>
            <input
              id="trim-end"
              type="number"
              min={Math.min(safeDuration, settings.startTime + 0.05)}
              max={safeDuration}
              step={0.05}
              className="number-input mono"
              value={Number(settings.endTime.toFixed(3))}
              onChange={(e) => {
                const v = Math.max(
                  settings.startTime + 0.05,
                  Math.min(Number(e.target.value) || safeDuration, safeDuration),
                );
                onUpdateSettings({ endTime: v });
              }}
            />
          </div>
        </div>
        <div className="range-caption mono">
          Duración exportada: {trimmedDuration.toFixed(2)}s ({Math.max(2, Math.round(trimmedDuration * settings.fps) + 1)} fotogramas)
        </div>
      </section>

      {/* Hips & Orientation */}
      <section className="settings-group">
        <div className="group-header">
          <Compass size={14} />
          <span>Caderas y Orientación</span>
        </div>

        <div className="field-row">
          <label htmlFor="unit-scale-input">Escala de posición (unidades → metros)</label>
          <div className="preset-input-row">
            <div className="segmented-mini">
              {[
                { label: '1.0 m', val: 1.0 },
                { label: '0.01 cm', val: 0.01 },
                { label: '0.08 MMD', val: 0.08 },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  className={`seg-btn ${Math.abs(settings.unitScale - p.val) < 1e-4 ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ unitScale: p.val })}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <input
              id="unit-scale-input"
              type="number"
              min={0.0001}
              max={10}
              step={0.01}
              className="number-input mono"
              value={settings.unitScale}
              onChange={(e) =>
                onUpdateSettings({ unitScale: Math.max(0.0001, Number(e.target.value) || 1) })
              }
            />
          </div>
        </div>

        <div className="field-row">
          <div className="label-split">
            <label htmlFor="hips-offset-slider">Ajuste vertical de cadera (Y)</label>
            <span className="mono value-badge">
              {settings.hipsHeightOffset >= 0 ? '+' : ''}
              {settings.hipsHeightOffset.toFixed(2)} m
            </span>
          </div>
          <input
            id="hips-offset-slider"
            type="range"
            min={-0.6}
            max={0.6}
            step={0.01}
            className="range-slider"
            value={settings.hipsHeightOffset}
            onChange={(e) => onUpdateSettings({ hipsHeightOffset: Number(e.target.value) })}
          />
        </div>

        <label className="toggle-row">
          <div>
            <span className="toggle-title">Fijar desplazamiento horizontal (In-place XZ)</span>
            <span className="toggle-desc">Mantiene al avatar centrado sobre el origen</span>
          </div>
          <input
            type="checkbox"
            checked={settings.lockHipsXZ}
            onChange={(e) => onUpdateSettings({ lockHipsXZ: e.target.checked })}
          />
        </label>

        <label className="toggle-row">
          <div>
            <span className="toggle-title">Fijar altura vertical de cadera (Y)</span>
            <span className="toggle-desc">Elimina rebotes o desplazamientos verticales</span>
          </div>
          <input
            type="checkbox"
            checked={settings.lockHipsY}
            onChange={(e) => onUpdateSettings({ lockHipsY: e.target.checked })}
          />
        </label>

        <label className="toggle-row">
          <div>
            <span className="toggle-title">Rotar orientación 180° en eje Y</span>
            <span className="toggle-desc">Corrige animaciones que miran hacia -Z</span>
          </div>
          <input
            type="checkbox"
            checked={settings.rotateY180}
            onChange={(e) => onUpdateSettings({ rotateY180: e.target.checked })}
          />
        </label>
      </section>

      {/* Loop & Channels */}
      <section className="settings-group">
        <div className="group-header">
          <Repeat size={14} />
          <span>Loop y Canales</span>
        </div>

        <label className="toggle-row">
          <div>
            <span className="toggle-title">Suavizar cierre en loop continuo</span>
            <span className="toggle-desc">Interpola los últimos fotogramas hacia el frame 0</span>
          </div>
          <input
            type="checkbox"
            checked={settings.makeLoopable}
            onChange={(e) => onUpdateSettings({ makeLoopable: e.target.checked })}
          />
        </label>

        <label className="toggle-row">
          <div>
            <span className="toggle-title">Incluir huesos de dedos (30 huesos)</span>
            <span className="toggle-desc">Desactívalo para archivos .vrma más livianos</span>
          </div>
          <input
            type="checkbox"
            checked={settings.includeFingers}
            onChange={(e) => onUpdateSettings({ includeFingers: e.target.checked })}
          />
        </label>

        <label className="toggle-row">
          <div>
            <span className="toggle-title">
              Exportar expresiones faciales ({expressionCount} detectadas)
            </span>
            <span className="toggle-desc">Convierte morphs VMD / VRMA a canales de expresión</span>
          </div>
          <input
            type="checkbox"
            checked={settings.includeExpressions}
            onChange={(e) => onUpdateSettings({ includeExpressions: e.target.checked })}
          />
        </label>
      </section>
    </div>
  );
};
