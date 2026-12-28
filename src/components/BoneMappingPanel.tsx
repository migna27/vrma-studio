import React, { useMemo, useState } from 'react';
import { CheckCircle2, AlertTriangle, Sparkles, RotateCcw, Search } from 'lucide-react';
import { BONE_CATEGORIES, VRM_HUMANOID_BONES } from '../core/humanoidSchema';
import { evaluateMapping } from '../core/boneMapper';
import type { BoneCategory, BoneMapping, SourceBoneInfo, VrmHumanoidBoneName } from '../types/vrma';

interface BoneMappingPanelProps {
  sourceBones: SourceBoneInfo[];
  detectedRig: string;
  mapping: BoneMapping;
  onChangeBone: (vrmBone: VrmHumanoidBoneName, sourceBone: string | null) => void;
  onAutoMap: () => void;
  onClearMapping: () => void;
}

export const BoneMappingPanel: React.FC<BoneMappingPanelProps> = ({
  sourceBones,
  detectedRig,
  mapping,
  onChangeBone,
  onAutoMap,
  onClearMapping,
}) => {
  const [category, setCategory] = useState<'all' | 'required' | BoneCategory>('all');
  const [query, setQuery] = useState('');

  const stats = useMemo(() => evaluateMapping(mapping), [mapping]);

  const usedBones = useMemo(() => {
    const map = new Map<string, VrmHumanoidBoneName>();
    for (const [vrm, src] of Object.entries(mapping)) {
      if (src) map.set(src, vrm as VrmHumanoidBoneName);
    }
    return map;
  }, [mapping]);

  const filteredSpecs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return VRM_HUMANOID_BONES.filter((spec) => {
      if (category === 'required' && !spec.required) return false;
      if (category !== 'all' && category !== 'required' && spec.category !== category) return false;
      if (q) {
        const mapped = mapping[spec.name]?.toLowerCase() ?? '';
        return (
          spec.name.toLowerCase().includes(q) ||
          spec.label.toLowerCase().includes(q) ||
          mapped.includes(q)
        );
      }
      return true;
    });
  }, [category, query, mapping]);

  const sortedSourceBones = useMemo(() => {
    return [...sourceBones].sort((a, b) => {
      const animA = a.hasRotationTrack || a.hasPositionTrack ? 1 : 0;
      const animB = b.hasRotationTrack || b.hasPositionTrack ? 1 : 0;
      if (animA !== animB) return animB - animA;
      return a.name.localeCompare(b.name);
    });
  }, [sourceBones]);

  return (
    <div className="panel-stack">
      {/* Status Summary */}
      <div className="mapping-status-card">
        <div className="mapping-status-row">
          <div className="mapping-status-metric">
            {stats.missingRequired.length === 0 ? (
              <CheckCircle2 size={16} className="text-accent" />
            ) : (
              <AlertTriangle size={16} className="text-amber" />
            )}
            <div>
              <div className="metric-title">
                {stats.requiredMapped}/{stats.requiredTotal} huesos requeridos
              </div>
              <div className="metric-sub">
                {stats.totalMapped} de 55 mapeados · Rig: <strong>{detectedRig}</strong>
              </div>
            </div>
          </div>
          <div className="inline-actions">
            <button
              type="button"
              id="btn-auto-map"
              className="btn-ghost-sm"
              onClick={onAutoMap}
              title="Ejecutar mapeo automático"
            >
              <Sparkles size={13} />
              <span>Auto</span>
            </button>
            <button
              type="button"
              id="btn-clear-map"
              className="btn-ghost-sm"
              onClick={onClearMapping}
              title="Limpiar asignaciones"
            >
              <RotateCcw size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* Search & Category Filter */}
      <div className="search-field">
        <Search size={14} className="search-icon" />
        <input
          id="bone-search-input"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar hueso VRM o de origen..."
          className="text-input search-input"
        />
      </div>

      <div className="filter-pills">
        <button
          type="button"
          className={`pill-btn ${category === 'all' ? 'active' : ''}`}
          onClick={() => setCategory('all')}
        >
          Todos
        </button>
        <button
          type="button"
          className={`pill-btn ${category === 'required' ? 'active' : ''}`}
          onClick={() => setCategory('required')}
        >
          Requeridos
        </button>
        {BONE_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            className={`pill-btn ${category === cat.id ? 'active' : ''}`}
            onClick={() => setCategory(cat.id)}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Bone Rows */}
      <div className="bone-list">
        {filteredSpecs.map((spec) => {
          const currentValue = mapping[spec.name] ?? '';
          const isMapped = Boolean(currentValue);
          const isMissingReq = spec.required && !isMapped;

          return (
            <div
              key={spec.name}
              className={`bone-row ${isMapped ? 'mapped' : ''} ${isMissingReq ? 'missing-req' : ''}`}
            >
              <div className="bone-label-col">
                <span className="bone-name">
                  {spec.label}
                  {spec.required && <span className="req-dot" title="Hueso requerido por VRM 1.0">*</span>}
                </span>
                <span className="bone-id mono">{spec.name}</span>
              </div>
              <select
                aria-label={`Hueso de origen para ${spec.name}`}
                className="select-input bone-select"
                value={currentValue}
                onChange={(e) => onChangeBone(spec.name, e.target.value || null)}
              >
                <option value="">— Sin asignar —</option>
                {sortedSourceBones.map((sb) => {
                  const assignedTo = usedBones.get(sb.name);
                  const isUsedElsewhere = assignedTo && assignedTo !== spec.name;
                  const animTag = sb.hasRotationTrack || sb.hasPositionTrack ? '● ' : '○ ';
                  return (
                    <option key={sb.name} value={sb.name}>
                      {animTag}
                      {sb.name}
                      {isUsedElsewhere ? ` (${assignedTo})` : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          );
        })}
        {filteredSpecs.length === 0 && (
          <div className="empty-inline">No hay huesos que coincidan con "{query}".</div>
        )}
      </div>
    </div>
  );
};
