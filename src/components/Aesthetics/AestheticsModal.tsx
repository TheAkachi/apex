import { useRef, type ChangeEvent } from 'react';
import { CloudRain, ImagePlus, Sparkles, Trash2 } from 'lucide-react';
import type { AccentPaletteId, AmbientEffectId, WallpaperId } from '../../types/models';
import { Modal } from '../ui/Modal';
import { Toggle } from '../ui/Toggle';

export interface PaletteOption {
  id: AccentPaletteId;
  label: string;
  color: string;
}

export const PALETTE_OPTIONS: PaletteOption[] = [
  { id: 'white', label: 'Branco', color: '#f9f9fb' },
  { id: 'violet', label: 'Violeta', color: '#a78bfa' },
  { id: 'orange', label: 'Laranja', color: '#e85002' },
  { id: 'blue', label: 'Azul', color: '#60a5fa' },
  { id: 'teal', label: 'Turquesa', color: '#2dd4bf' },
  { id: 'lime', label: 'Lima', color: '#a3e635' },
  { id: 'rose', label: 'Rosa', color: '#fb7185' },
  { id: 'amber', label: 'Âmbar', color: '#f2c879' },
];

interface AestheticsModalProps {
  open: boolean;
  onClose: () => void;
  accentPalette: AccentPaletteId;
  neonEnabled: boolean;
  wallpaper: WallpaperId;
  wallpaperDim: number;
  ambientEffect: AmbientEffectId;
  customWallpaperUrl: string | null;
  onChangePalette: (palette: AccentPaletteId) => void;
  onToggleNeon: (enabled: boolean) => void;
  onChangeWallpaper: (wallpaper: WallpaperId) => void;
  onChangeWallpaperDim: (dim: number) => void;
  onChangeAmbientEffect: (effect: AmbientEffectId) => void;
  onUploadCustomWallpaper: (dataUrl: string) => void;
  onClearCustomWallpaper: () => void;
}

export function AestheticsModal({
  open,
  onClose,
  accentPalette,
  neonEnabled,
  wallpaper,
  wallpaperDim,
  ambientEffect,
  customWallpaperUrl,
  onChangePalette,
  onToggleNeon,
  onChangeWallpaper,
  onChangeWallpaperDim,
  onChangeAmbientEffect,
  onUploadCustomWallpaper,
  onClearCustomWallpaper,
}: AestheticsModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUploadCustomWallpaper(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const isCustomActive = wallpaper === 'custom' && Boolean(customWallpaperUrl);

  return (
    <Modal open={open} onClose={onClose} title="Estética & Ambiente">
      <div className="aesthetics-panel">
        {/* 1. Paleta de Destaque + Neon */}
        <div className="field">
          <label>Destaque (Paleta de Cores)</label>
          <div className="palette-swatches" role="radiogroup" aria-label="Paleta de destaque">
            {PALETTE_OPTIONS.map((p) => {
              const active = accentPalette === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={`palette-swatch-btn ${active ? 'is-active' : ''}`}
                  onClick={() => onChangePalette(p.id)}
                  title={p.label}
                >
                  <span
                    className="palette-swatch-dot"
                    style={{
                      background: p.color,
                      boxShadow: active ? `0 0 12px ${p.color}` : 'none',
                    }}
                  />
                  <span className="palette-swatch-name">{p.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="save-category-row" style={{ padding: '4px 0' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Sparkles size={14} style={{ color: 'var(--accent)' }} />
            <span>Brilho Neon no anel e controles principais</span>
          </span>
          <Toggle
            checked={neonEnabled}
            onChange={onToggleNeon}
            ariaLabel="Ativar brilho neon"
          />
        </div>

        {/* 2. Papel de Fundo (apenas Preto Puro + Sua Foto) */}
        <div className="field">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label>Papel de fundo</label>
            <button
              type="button"
              className="mini-action accent"
              onClick={() => fileInputRef.current?.click()}
            >
              <ImagePlus size={12} />
              <span>Sua foto</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />
          </div>

          <div className="wallpaper-grid">
            <button
              type="button"
              className={`wallpaper-card ${!isCustomActive ? 'is-active' : ''}`}
              onClick={() => onChangeWallpaper('none')}
            >
              <span
                className="wallpaper-card-preview"
                style={{ background: 'linear-gradient(145deg, #040407 0%, #0d0d14 100%)' }}
              />
              <span className="wallpaper-card-label">Preto Puro</span>
            </button>

            {customWallpaperUrl && (
              <button
                type="button"
                className={`wallpaper-card ${isCustomActive ? 'is-active' : ''}`}
                onClick={() => onChangeWallpaper('custom')}
              >
                <span
                  className="wallpaper-card-preview"
                  style={{
                    backgroundImage: `url("${customWallpaperUrl}")`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                  }}
                />
                <span className="wallpaper-card-label">Sua Foto</span>
              </button>
            )}
          </div>

          {customWallpaperUrl && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
              <button
                type="button"
                className="mini-action"
                onClick={onClearCustomWallpaper}
                title="Remover sua foto personalizada"
              >
                <Trash2 size={12} />
                <span>Remover foto enviada</span>
              </button>
            </div>
          )}
        </div>

        {/* Contraste do fundo (exibido quando há foto personalizada) */}
        {isCustomActive && (
          <div className="field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label htmlFor="wp-dim-range">Contraste do fundo (escurecimento)</label>
              <span style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>
                {Math.round(wallpaperDim * 100)}%
              </span>
            </div>
            <input
              id="wp-dim-range"
              type="range"
              min={0.15}
              max={0.85}
              step={0.05}
              value={wallpaperDim}
              onChange={(e) => onChangeWallpaperDim(parseFloat(e.target.value))}
              style={{ width: '100%', accentColor: 'var(--accent)' }}
            />
          </div>
        )}

        {/* 3. Efeito Ambiente (apenas Chuva) */}
        <div className="field">
          <label>Efeito ambiente</label>
          <div className="category-chips" role="group" aria-label="Efeito de chuva no fundo">
            <button
              type="button"
              aria-pressed={ambientEffect === 'none'}
              className={`category-chip ${ambientEffect === 'none' ? 'is-active' : ''}`}
              onClick={() => onChangeAmbientEffect('none')}
            >
              Desligado
            </button>
            <button
              type="button"
              aria-pressed={ambientEffect === 'rain'}
              className={`category-chip ${ambientEffect === 'rain' ? 'is-active' : ''}`}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              onClick={() => onChangeAmbientEffect('rain')}
            >
              <CloudRain size={13} />
              <span>Chuva</span>
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
