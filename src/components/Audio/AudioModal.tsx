import { useState, type FormEvent } from 'react';
import {
  CloudRain,
  Disc3,
  ExternalLink,
  Flame,
  Headphones,
  Music,
  Pause,
  Play,
  Plus,
  Radio,
  Trash2,
  Volume2,
  Waves,
  Wind,
  X,
} from 'lucide-react';
import { AMBIENT_SOUND_OPTIONS } from '../../services/brownNoise';
import type { AmbientSoundId, CustomAudioLink } from '../../types/models';
import { uid } from '../../utils/date';
import { Modal } from '../ui/Modal';
import { Toggle } from '../ui/Toggle';

interface AudioModalProps {
  open: boolean;
  onClose: () => void;
  playing: boolean;
  selectedSound: AmbientSoundId;
  volume: number;
  rainLayerOn: boolean;
  rainLayerVolume: number;
  customLinks: CustomAudioLink[];
  activeCustomLink: CustomAudioLink | null;
  onTogglePlay: () => void;
  onSelectSound: (sound: AmbientSoundId) => void;
  onVolumeChange: (volume: number) => void;
  onToggleRainLayer: (next: boolean) => void;
  onRainLayerVolumeChange: (volume: number) => void;
  onAddCustomLink: (link: CustomAudioLink) => void;
  onRemoveCustomLink: (id: string) => void;
  onSelectCustomLink: (link: CustomAudioLink | null) => void;
}

export function parseEmbedUrl(url: string): {
  kind: 'youtube' | 'spotify' | 'audio';
  embedUrl: string;
  defaultTitle: string;
} | null {
  const trimmed = url.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

    // YouTube watch / live / embed / playlist / youtu.be
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      const v = parsed.searchParams.get('v');
      const list = parsed.searchParams.get('list');
      if (v) {
        return {
          kind: 'youtube',
          embedUrl: `https://www.youtube.com/embed/${v}?autoplay=1`,
          defaultTitle: 'YouTube · Estação de Foco',
        };
      }
      if (list) {
        return {
          kind: 'youtube',
          embedUrl: `https://www.youtube.com/embed/videoseries?list=${list}&autoplay=1`,
          defaultTitle: 'YouTube · Playlist',
        };
      }
      const parts = parsed.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'live' || parts[0] === 'embed' || parts[0] === 'shorts') && parts[1]) {
        return {
          kind: 'youtube',
          embedUrl: `https://www.youtube.com/embed/${parts[1]}?autoplay=1`,
          defaultTitle: 'YouTube Live',
        };
      }
    }

    if (host === 'youtu.be') {
      const id = parsed.pathname.slice(1).split('/')[0];
      if (id) {
        return {
          kind: 'youtube',
          embedUrl: `https://www.youtube.com/embed/${id}?autoplay=1`,
          defaultTitle: 'YouTube · Faixa',
        };
      }
    }

    // Spotify track / playlist / album / episode
    if (host === 'open.spotify.com') {
      const cleanPath = parsed.pathname.replace(/^\/intl-[a-z]{2}\//i, '/');
      const parts = cleanPath.split('/').filter(Boolean);
      if (parts.length >= 2) {
        const [type, id] = parts;
        return {
          kind: 'spotify',
          embedUrl: `https://open.spotify.com/embed/${type}/${id}?utm_source=generator&theme=0`,
          defaultTitle: `Spotify · ${type === 'playlist' ? 'Playlist' : type === 'album' ? 'Álbum' : 'Faixa'}`,
        };
      }
    }

    return {
      kind: 'audio',
      embedUrl: parsed.toString(),
      defaultTitle: parsed.hostname,
    };
  } catch {
    return null;
  }
}

function getSoundIcon(id: AmbientSoundId) {
  switch (id) {
    case 'lofi-beats':
      return <Disc3 size={17} />;
    case 'synthwave':
      return <Radio size={17} />;
    case 'rain':
      return <CloudRain size={17} />;
    case 'fire':
      return <Flame size={17} />;
    case 'ocean':
      return <Waves size={17} />;
    case 'pink':
      return <Wind size={17} />;
    default:
      return <Headphones size={17} />;
  }
}

export function AudioModal({
  open,
  onClose,
  playing,
  selectedSound,
  volume,
  rainLayerOn,
  rainLayerVolume,
  customLinks,
  activeCustomLink,
  onTogglePlay,
  onSelectSound,
  onVolumeChange,
  onToggleRainLayer,
  onRainLayerVolumeChange,
  onAddCustomLink,
  onRemoveCustomLink,
  onSelectCustomLink,
}: AudioModalProps) {
  const [linkUrlDraft, setLinkUrlDraft] = useState('');
  const [linkTitleDraft, setLinkTitleDraft] = useState('');
  const [linkError, setLinkError] = useState('');

  const handleAddLink = (e: FormEvent) => {
    e.preventDefault();
    const info = parseEmbedUrl(linkUrlDraft);
    if (!info) {
      setLinkError('Cole um link válido do YouTube ou do Spotify.');
      return;
    }

    const nextLink: CustomAudioLink = {
      id: uid('aud'),
      title: linkTitleDraft.trim() || info.defaultTitle,
      url: linkUrlDraft.trim(),
      kind: info.kind,
    };

    onAddCustomLink(nextLink);
    onSelectCustomLink(nextLink);
    setLinkUrlDraft('');
    setLinkTitleDraft('');
    setLinkError('');
  };

  return (
    <Modal open={open} onClose={onClose} title="Áudio & Música de Foco">
      <div className="audio-studio">
        {/* Controle mestre do som ambiente atual */}
        <div className="audio-master-bar">
          <div className="audio-master-info">
            <span className="audio-master-badge">{playing ? 'Tocando agora' : 'Pausado'}</span>
            <strong className="audio-master-title">
              {AMBIENT_SOUND_OPTIONS.find((s) => s.id === selectedSound)?.title ?? 'Som ambiente'}
            </strong>
          </div>

          <div className="audio-master-controls">
            <div className="audio-vol-wrap">
              <Volume2 size={15} style={{ color: 'var(--muted)' }} />
              <input
                type="range"
                min={0.02}
                max={1}
                step={0.01}
                value={volume}
                onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
                aria-label="Volume do áudio ambiente"
                style={{ width: 96, accentColor: 'var(--accent)' }}
              />
              <span className="audio-vol-pct">{Math.round(volume * 100)}%</span>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '8px 16px' }}
              onClick={onTogglePlay}
            >
              {playing ? <Pause size={15} /> : <Play size={15} />}
              <span>{playing ? 'Pausar' : 'Tocar'}</span>
            </button>
          </div>
        </div>

        {/* Mixagem Dupla: Camada extra de Chuva Suave que toca junto com Lofi / YouTube / Spotify */}
        <div className="audio-master-bar" style={{ padding: '10px 14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <CloudRain size={16} style={{ color: 'var(--accent)' }} />
            <div>
              <div style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                Mixar camada extra de Chuva Suave
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>
                Toca simultaneamente com Lofi, Synthwave ou seu link do YouTube/Spotify
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {rainLayerOn && (
              <div className="audio-vol-wrap">
                <input
                  type="range"
                  min={0.05}
                  max={1}
                  step={0.05}
                  value={rainLayerVolume}
                  onChange={(e) => onRainLayerVolumeChange(parseFloat(e.target.value))}
                  aria-label="Volume da camada extra de chuva"
                  style={{ width: 78, accentColor: 'var(--accent)' }}
                />
                <span className="audio-vol-pct">{Math.round(rainLayerVolume * 100)}%</span>
              </div>
            )}
            <Toggle
              checked={rainLayerOn}
              onChange={onToggleRainLayer}
              ariaLabel="Ativar camada extra de chuva para mixagem dupla"
            />
          </div>
        </div>

        {/* Lista de estações e sons nativos (Web Audio 100% offline) */}
        <div className="field">
          <label>Estações e sons ambientes (offline)</label>
          <div className="audio-stations-grid">
            {AMBIENT_SOUND_OPTIONS.map((item) => {
              const isSelected = selectedSound === item.id;
              const isActivePlaying = isSelected && playing;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`audio-station-card ${isSelected ? 'is-selected' : ''} ${
                    isActivePlaying ? 'is-playing' : ''
                  }`}
                  onClick={() => {
                    if (isSelected) {
                      onTogglePlay();
                    } else {
                      onSelectSound(item.id);
                    }
                  }}
                >
                  <span className="audio-station-icon">{getSoundIcon(item.id)}</span>
                  <span className="audio-station-body">
                    <span className="audio-station-name">{item.title}</span>
                    <span className="audio-station-sub">{item.subtitle}</span>
                  </span>
                  <span className="audio-station-state">
                    {isActivePlaying ? <Pause size={14} /> : <Play size={14} />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Seus links (YouTube / Spotify) igual ao pomodorotimer.online */}
        <div className="field" style={{ marginTop: 4 }}>
          <label>Seus links (YouTube ou Spotify)</label>
          <form className="audio-link-form" onSubmit={handleAddLink}>
            <input
              type="text"
              className="input"
              value={linkTitleDraft}
              onChange={(e) => setLinkTitleDraft(e.target.value)}
              placeholder="Nome opcional (ex: Lofi Girl)"
              maxLength={40}
              style={{ flex: '0 1 155px' }}
            />
            <input
              type="text"
              className="input"
              value={linkUrlDraft}
              onChange={(e) => {
                setLinkUrlDraft(e.target.value);
                if (linkError) setLinkError('');
              }}
              placeholder="Cole um link do YouTube ou do Spotify..."
              style={{ flex: 1 }}
            />
            <button type="submit" className="btn btn-secondary" title="Adicionar link">
              <Plus size={16} />
              <span>Adicionar</span>
            </button>
          </form>
          {linkError && (
            <span style={{ fontSize: '0.76rem', color: 'var(--danger)' }}>{linkError}</span>
          )}

          {customLinks.length > 0 && (
            <div className="audio-custom-list">
              {customLinks.map((item) => {
                const isActive = activeCustomLink?.id === item.id;
                return (
                  <div
                    key={item.id}
                    className={`audio-custom-row ${isActive ? 'is-active' : ''}`}
                  >
                    <div className="audio-custom-left">
                      <Music size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                      <div style={{ minWidth: 0 }}>
                        <div className="audio-custom-title">{item.title}</div>
                        <div className="audio-custom-kind">
                          {item.kind === 'youtube'
                            ? 'YouTube Player'
                            : item.kind === 'spotify'
                              ? 'Spotify Embed'
                              : 'Link externo'}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <button
                        type="button"
                        className={`mini-action ${isActive ? 'accent' : ''}`}
                        onClick={() => onSelectCustomLink(isActive ? null : item)}
                      >
                        {isActive ? <X size={12} /> : <Play size={12} />}
                        <span>{isActive ? 'Fechar player' : 'Abrir player'}</span>
                      </button>
                      <button
                        type="button"
                        className="mini-action"
                        onClick={() => onRemoveCustomLink(item.id)}
                        title="Remover link"
                        aria-label="Remover link"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

interface FloatingEmbedPlayerProps {
  link: CustomAudioLink | null;
  onClose: () => void;
}

export function FloatingEmbedPlayer({ link, onClose }: FloatingEmbedPlayerProps) {
  const [minimized, setMinimized] = useState(false);
  if (!link) return null;

  const parsed = parseEmbedUrl(link.url);
  if (!parsed) return null;

  return (
    <aside
      className={`floating-embed-player ${minimized ? 'is-minimized' : ''}`}
      aria-label="Player de música externo"
    >
      <div className="floating-embed-head">
        <span className="floating-embed-title">
          <Music size={13} style={{ color: 'var(--accent)' }} />
          <span>{link.title}</span>
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button
            type="button"
            className="btn-ghost"
            style={{ padding: '2px 6px', fontSize: '0.72rem' }}
            onClick={() => setMinimized((m) => !m)}
          >
            {minimized ? 'Expandir' : 'Minimizar'}
          </button>
          <a
            href={link.url}
            target="_blank"
            rel="noreferrer"
            className="btn-ghost"
            style={{ padding: 4 }}
            title="Abrir em nova aba"
          >
            <ExternalLink size={13} />
          </a>
          <button
            type="button"
            className="btn-ghost"
            style={{ padding: 4 }}
            onClick={onClose}
            aria-label="Fechar player"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="floating-embed-body" style={{ display: minimized ? 'none' : 'block' }}>
        {parsed.kind === 'youtube' || parsed.kind === 'spotify' ? (
          <iframe
            src={parsed.embedUrl}
            title={link.title}
            width="100%"
            height={parsed.kind === 'spotify' ? '152' : '170'}
            frameBorder="0"
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            loading="lazy"
            style={{ borderRadius: 12, display: 'block' }}
          />
        ) : (
          <audio src={parsed.embedUrl} controls autoPlay style={{ width: '100%' }} />
        )}
      </div>
    </aside>
  );
}
