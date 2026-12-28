import React from 'react';
import { Play, Pause, SkipBack, Repeat } from 'lucide-react';

interface TimelineBarProps {
  isPlaying: boolean;
  loop: boolean;
  speed: number;
  currentTime: number;
  duration: number;
  fps: number;
  onTogglePlay: () => void;
  onRestart: () => void;
  onToggleLoop: () => void;
  onChangeSpeed: (speed: number) => void;
  onSeek: (time: number) => void;
}

const SPEEDS = [0.25, 0.5, 1, 1.5, 2];

export const TimelineBar: React.FC<TimelineBarProps> = ({
  isPlaying,
  loop,
  speed,
  currentTime,
  duration,
  fps,
  onTogglePlay,
  onRestart,
  onToggleLoop,
  onChangeSpeed,
  onSeek,
}) => {
  const safeDuration = Math.max(duration, 0.001);
  const currentFrame = Math.round(currentTime * fps);
  const totalFrames = Math.max(1, Math.round(duration * fps));

  return (
    <div className="timeline-bar">
      <div className="timeline-controls">
        <button
          type="button"
          id="btn-restart"
          className="icon-btn"
          onClick={onRestart}
          title="Ir al inicio"
        >
          <SkipBack size={15} />
        </button>
        <button
          type="button"
          id="btn-play-pause"
          className="icon-btn play-btn"
          onClick={onTogglePlay}
          title={isPlaying ? 'Pausar (Espacio)' : 'Reproducir (Espacio)'}
        >
          {isPlaying ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <button
          type="button"
          id="btn-loop"
          className={`icon-btn ${loop ? 'active' : ''}`}
          onClick={onToggleLoop}
          title="Repetir reproducción"
        >
          <Repeat size={15} />
        </button>
      </div>

      <div className="timeline-scrubber-wrap">
        <input
          id="timeline-scrubber"
          type="range"
          min={0}
          max={safeDuration}
          step={0.005}
          value={Math.min(currentTime, safeDuration)}
          onChange={(e) => onSeek(Number(e.target.value))}
          className="timeline-slider"
          aria-label="Línea de tiempo de animación"
        />
      </div>

      <div className="timeline-meta">
        <span className="timecode mono">
          {currentTime.toFixed(2)}s / {duration.toFixed(2)}s
        </span>
        <span className="frame-counter mono">
          f{currentFrame}/{totalFrames}
        </span>
        <select
          id="playback-speed"
          aria-label="Velocidad de reproducción"
          className="speed-select mono"
          value={speed}
          onChange={(e) => onChangeSpeed(Number(e.target.value))}
        >
          {SPEEDS.map((s) => (
            <option key={s} value={s}>
              {s}x
            </option>
          ))}
        </select>
      </div>
    </div>
  );
};
