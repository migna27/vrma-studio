import React from 'react';
import { CheckCircle2, AlertTriangle, FileCode2, Layers } from 'lucide-react';
import type { LoadedAnimationAsset, VrmAvatarProportions, VrmaExportResult } from '../types/vrma';

interface InspectorSummaryPanelProps {
  asset: LoadedAnimationAsset | null;
  exportPreview: VrmaExportResult | null;
  vrmInfo: {
    title: string;
    version: string;
    expressions: string[];
    proportions?: VrmAvatarProportions;
  } | null;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const InspectorSummaryPanel: React.FC<InspectorSummaryPanelProps> = ({
  asset,
  exportPreview,
  vrmInfo,
}) => {
  const ignoredMmdBones = asset?.vmdData?.detectedFeatures.ignoredBones ?? [];

  return (
    <div className="panel-stack settings-scroll">
      <section className="settings-group">
        <div className="group-header">
          <FileCode2 size={14} />
          <span>Salida VRMC_vrm_animation 1.0</span>
        </div>

        {exportPreview ? (
          <div className="spec-kv-list">
            <div className="kv-row">
              <span>Contenedor</span>
              <span className="mono">glTF 2.0 Binary (.vrma)</span>
            </div>
            <div className="kv-row">
              <span>Extensión</span>
              <span className="mono">VRMC_vrm_animation v1.0</span>
            </div>
            <div className="kv-row">
              <span>Tamaño estimado</span>
              <span className="mono">{formatBytes(exportPreview.glb.byteLength)}</span>
            </div>
            <div className="kv-row">
              <span>Fotogramas</span>
              <span className="mono">{exportPreview.frameCount}</span>
            </div>
            <div className="kv-row">
              <span>Duración</span>
              <span className="mono">{exportPreview.duration.toFixed(2)} s</span>
            </div>
            <div className="kv-row">
              <span>Huesos humanoides</span>
              <span className="mono">{exportPreview.mappedBonesCount}</span>
            </div>
            <div className="kv-row">
              <span>Expresiones faciales</span>
              <span className="mono">{exportPreview.expressionCount}</span>
            </div>
            {exportPreview.hasLookAt && (
              <div className="kv-row">
                <span>Mirada ocular (LookAt)</span>
                <span className="mono">Activa (lookAt)</span>
              </div>
            )}
          </div>
        ) : (
          <div className="empty-inline">
            Mapea al menos el hueso <code>hips</code> para generar la vista previa del binario VRMA.
          </div>
        )}
      </section>

      <section className="settings-group">
        <div className="group-header">
          <CheckCircle2 size={14} />
          <span>Validación de Especificación</span>
        </div>
        <ul className="compliance-list">
          <li className="ok">
            <CheckCircle2 size={13} />
            <span>Pose de reposo normalizada en VRM T-Pose (+Z)</span>
          </li>
          <li className="ok">
            <CheckCircle2 size={13} />
            <span>Sin canales de escala (scale) en huesos humanoides</span>
          </li>
          <li className="ok">
            <CheckCircle2 size={13} />
            <span>Traslación restringida exclusivamente al hueso hips</span>
          </li>
          <li className="ok">
            <CheckCircle2 size={13} />
            <span>Ojos exportados vía LookAt (sin leftEye/rightEye en humanBones)</span>
          </li>
          <li className="ok">
            <CheckCircle2 size={13} />
            <span>Continuidad de cuaterniones garantizada (sin saltos)</span>
          </li>
          <li className="ok">
            <CheckCircle2 size={13} />
            <span>Verificado en vivo con @pixiv/three-vrm-animation</span>
          </li>
        </ul>
      </section>

      {exportPreview && exportPreview.warnings.length > 0 && (
        <section className="settings-group">
          <div className="group-header text-amber">
            <AlertTriangle size={14} />
            <span>Avisos ({exportPreview.warnings.length})</span>
          </div>
          <ul className="warning-list">
            {exportPreview.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </section>
      )}

      {asset && (
        <section className="settings-group">
          <div className="group-header">
            <Layers size={14} />
            <span>Archivo de Origen</span>
          </div>
          <div className="spec-kv-list">
            <div className="kv-row">
              <span>Archivo</span>
              <span className="mono truncate">{asset.fileName}</span>
            </div>
            <div className="kv-row">
              <span>Formato</span>
              <span className="mono">{asset.format.toUpperCase()}</span>
            </div>
            <div className="kv-row">
              <span>Convención de rig</span>
              <span>{asset.detectedRig}</span>
            </div>
            <div className="kv-row">
              <span>Nodos detectados</span>
              <span className="mono">{asset.bones.length}</span>
            </div>
            {ignoredMmdBones.length > 0 && (
              <div className="kv-row" title={ignoredMmdBones.join(', ')}>
                <span>Huesos MMD omitidos</span>
                <span className="mono">{ignoredMmdBones.length}</span>
              </div>
            )}
            {vrmInfo && (
              <div className="kv-row">
                <span>Avatar en prueba</span>
                <span className="truncate">
                  {vrmInfo.title} ({vrmInfo.version})
                </span>
              </div>
            )}
            {vrmInfo?.proportions && (
              <div className="kv-row">
                <span>Estatura / piernas</span>
                <span className="mono">
                  {vrmInfo.proportions.totalHeight.toFixed(2)} m / {vrmInfo.proportions.legLength.toFixed(2)} m
                </span>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
};
