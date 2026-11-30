import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Bell,
  Check,
  Cloud,
  Download,
  ExternalLink,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { CloudSyncConfig, CloudSyncStatus } from '../../services/cloudSync';
import type { NotificationStatus } from '../../services/notifications';
import type { ApexSettings } from '../../types/models';
import { Modal } from '../ui/Modal';
import { Toggle } from '../ui/Toggle';

/**
 * Modal de Configurações Gerais, Sincronização na Nuvem (PC & Celular),
 * Instalação PWA, Notificações, Backup JSON e Modo Demonstração.
 */
interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: ApexSettings;
  notificationStatus: NotificationStatus;
  hasRealBackup: boolean;
  cloudConfig: CloudSyncConfig;
  cloudStatus: CloudSyncStatus;
  cloudError: string;
  canInstallPwa: boolean;
  isStandalonePwa: boolean;
  onUpdateSettings: (partial: Partial<ApexSettings>) => void;
  onConnectAndSyncCloud: (token: string) => void;
  onSyncCloudNow: () => void;
  onDisconnectCloud: () => void;
  onInstallPwa: () => void;
  onRequestNotifications: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onLoadDemoData: () => void;
  onExitDemoData: () => void;
}

export function SettingsModal({
  open,
  onClose,
  settings,
  notificationStatus,
  hasRealBackup,
  cloudConfig,
  cloudStatus,
  cloudError,
  canInstallPwa,
  isStandalonePwa,
  onUpdateSettings,
  onConnectAndSyncCloud,
  onSyncCloudNow,
  onDisconnectCloud,
  onInstallPwa,
  onRequestNotifications,
  onExportBackup,
  onImportBackup,
  onLoadDemoData,
  onExitDemoData,
}: SettingsModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [tokenDraft, setTokenDraft] = useState(cloudConfig.githubToken);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportBackup(file);
      e.target.value = '';
    }
  };

  const handleCloudSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = tokenDraft.trim();
    if (!cleaned) return;
    onConnectAndSyncCloud(cleaned);
  };

  const notifLabel =
    notificationStatus === 'granted'
      ? 'Ativadas no navegador'
      : notificationStatus === 'denied'
        ? 'Bloqueadas nas permissões do navegador'
        : notificationStatus === 'unsupported'
          ? 'Não suportadas neste navegador'
          : 'Aguardando permissão';

  return (
    <Modal open={open} onClose={onClose} title="Configurações, Nuvem & App">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* 1. Sincronização na Nuvem (PC <-> Celular) */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            padding: 14,
            borderRadius: 16,
            background: 'rgb(255 255 255 / 4%)',
            border: '1px solid var(--border-strong)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <Cloud size={17} style={{ color: 'var(--accent)' }} />
              <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>
                Sincronização na Nuvem (PC & Celular)
              </span>
            </div>
            <span
              style={{
                fontSize: '0.72rem',
                fontWeight: 600,
                padding: '2px 8px',
                borderRadius: 999,
                background: cloudConfig.enabled ? 'var(--accent-soft)' : 'rgb(255 255 255 / 6%)',
                color: cloudConfig.enabled ? 'var(--accent-bright)' : 'var(--muted)',
              }}
            >
              {cloudStatus === 'syncing'
                ? 'Sincronizando...'
                : cloudConfig.enabled
                  ? 'Conectado'
                  : 'Desconectado'}
            </span>
          </div>

          <p style={{ margin: 0, fontSize: '0.77rem', color: 'var(--muted)', lineHeight: 1.45 }}>
            Sincroniza sessões, pendências e configurações automaticamente em um{' '}
            <strong>Gist privado</strong> da sua conta GitHub. Basta colar o mesmo token no PC e no
            celular.
          </p>

          {!cloudConfig.enabled ? (
            <form
              onSubmit={handleCloudSubmit}
              style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
            >
              <input
                type="password"
                className="input"
                value={tokenDraft}
                onChange={(e) => setTokenDraft(e.target.value)}
                placeholder="Cole seu GitHub Token (ghp_...)"
                aria-label="Token do GitHub com permissão gist"
              />
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <a
                  href="https://github.com/settings/tokens/new?scopes=gist&description=Apex+Cloud+Sync"
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    fontSize: '0.75rem',
                    color: 'var(--accent)',
                    textDecoration: 'none',
                  }}
                >
                  <span>Gerar token com 1 clique no GitHub</span>
                  <ExternalLink size={12} />
                </a>

                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ padding: '7px 14px', fontSize: '0.82rem' }}
                  disabled={!tokenDraft.trim() || cloudStatus === 'syncing'}
                >
                  <Cloud size={14} />
                  <span>
                    {cloudStatus === 'syncing' ? 'Conectando...' : 'Conectar & Sincronizar'}
                  </span>
                </button>
              </div>
            </form>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
                {cloudConfig.lastSyncedAt
                  ? `Última sincronização: ${new Date(cloudConfig.lastSyncedAt).toLocaleTimeString(
                      'pt-BR',
                      { hour: '2-digit', minute: '2-digit', second: '2-digit' }
                    )}`
                  : 'Sincronização automática ativa'}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ padding: '7px 14px', fontSize: '0.82rem' }}
                  onClick={onSyncCloudNow}
                  disabled={cloudStatus === 'syncing'}
                >
                  <RefreshCw size={14} />
                  <span>
                    {cloudStatus === 'syncing' ? 'Sincronizando...' : 'Sincronizar agora'}
                  </span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ padding: '7px 14px', fontSize: '0.82rem' }}
                  onClick={() => {
                    setTokenDraft('');
                    onDisconnectCloud();
                  }}
                >
                  Desconectar deste aparelho
                </button>
              </div>
            </div>
          )}

          {cloudError && (
            <span style={{ fontSize: '0.76rem', color: 'var(--danger)' }}>{cloudError}</span>
          )}
        </div>

        {/* 2. Instalação do Aplicativo no PC e Celular (PWA) */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            padding: 14,
            borderRadius: 16,
            background: 'rgb(255 255 255 / 3%)',
            border: '1px solid var(--border)',
          }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Smartphone size={16} style={{ color: 'var(--accent)' }} />
            <span style={{ fontSize: '0.88rem', fontWeight: 600 }}>
              Instalar no PC e no Celular
            </span>
          </div>

          {isStandalonePwa ? (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: '0.79rem',
                color: 'var(--accent-bright)',
              }}
            >
              <Check size={14} />
              <span>O Apex já está instalado e rodando como aplicativo neste aparelho.</span>
            </div>
          ) : (
            <>
              {canInstallPwa && (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ alignSelf: 'flex-start', padding: '8px 15px', fontSize: '0.83rem' }}
                  onClick={onInstallPwa}
                >
                  <Download size={15} />
                  <span>Instalar aplicativo agora</span>
                </button>
              )}
              <div
                style={{
                  fontSize: '0.76rem',
                  color: 'var(--muted)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 3,
                  lineHeight: 1.4,
                }}
              >
                <span>
                  <strong style={{ color: 'var(--text)' }}>No PC (Chrome / Edge):</strong> clique no
                  ícone de instalação na barra de endereço (canto direito).
                </span>
                <span>
                  <strong style={{ color: 'var(--text)' }}>No Android (Chrome):</strong> toque no
                  menu <strong>⋮</strong> → <strong>Instalar aplicativo</strong>.
                </span>
                <span>
                  <strong style={{ color: 'var(--text)' }}>No iPhone / iPad (Safari):</strong> toque
                  em <strong>Compartilhar</strong> → <strong>Adicionar à Tela de Início</strong>.
                </span>
              </div>
            </>
          )}
        </div>

        {/* 3. Preferências de Foco e Agenda */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div>
            <div style={{ fontSize: '0.9rem', fontWeight: 500 }}>Meta diária de foco (min)</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
              Objetivo diário exibido abaixo do cronômetro e no relatório.
            </div>
          </div>
          <input
            type="number"
            className="input"
            min={15}
            max={720}
            step={15}
            value={settings.dailyGoalMinutes ?? 120}
            onChange={(e) => {
              const val = Math.max(15, Math.min(720, parseInt(e.target.value, 10) || 120));
              onUpdateSettings({ dailyGoalMinutes: val });
            }}
            style={{ width: 92, textAlign: 'center' }}
            aria-label="Meta diária de foco em minutos"
          />
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div>
            <div style={{ fontSize: '0.9rem', fontWeight: 500 }}>
              Iniciar descanso automaticamente
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
              Começa o cronômetro de descanso assim que a atividade termina.
            </div>
          </div>
          <Toggle
            checked={settings.autoStartBreak}
            onChange={(next) => onUpdateSettings({ autoStartBreak: next })}
            ariaLabel="Iniciar descanso automaticamente"
          />
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div>
            <div style={{ fontSize: '0.9rem', fontWeight: 500 }}>
              Concluir pendências automaticamente
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
              Marca a pendência como resolvida assim que o horário de término passa.
            </div>
          </div>
          <Toggle
            checked={settings.autoCompleteExpiredEvents}
            onChange={(next) => onUpdateSettings({ autoCompleteExpiredEvents: next })}
            ariaLabel="Concluir pendências automaticamente após o horário"
          />
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div>
            <div style={{ fontSize: '0.9rem', fontWeight: 500 }}>Alertas sonoros</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
              Toca um aviso suave ao fim do timer e nos lembretes do calendário.
            </div>
          </div>
          <Toggle
            checked={settings.soundEnabled}
            onChange={(next) => onUpdateSettings({ soundEnabled: next })}
            ariaLabel="Ativar ou desativar alertas sonoros"
          />
        </div>

        <div
          style={{
            paddingTop: 12,
            borderTop: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div>
            <div style={{ fontSize: '0.9rem', fontWeight: 500 }}>Notificações do sistema</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>{notifLabel}</div>
          </div>
          {notificationStatus === 'default' && (
            <button type="button" className="btn btn-secondary" onClick={onRequestNotifications}>
              <Bell size={15} />
              <span>Ativar</span>
            </button>
          )}
        </div>

        <div
          style={{
            paddingTop: 12,
            borderTop: '1px solid var(--border)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--muted)' }}>
            Atalhos globais de teclado
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: '6px 12px',
              fontSize: '0.77rem',
              color: 'var(--muted)',
            }}
          >
            <span>
              <strong style={{ color: 'var(--text)' }}>Espaço</strong> · Iniciar / Pausar
            </span>
            <span>
              <strong style={{ color: 'var(--text)' }}>B</strong> · Modo Blitz (10m)
            </span>
            <span>
              <strong style={{ color: 'var(--text)' }}>T</strong> · Abrir Tarefas
            </span>
            <span>
              <strong style={{ color: 'var(--text)' }}>N</strong> · Abrir Notas
            </span>
            <span>
              <strong style={{ color: 'var(--text)' }}>M</strong> · Abrir Música
            </span>
            <span>
              <strong style={{ color: 'var(--text)' }}>F</strong> · Timer Flutuante
            </span>
            <span>
              <strong style={{ color: 'var(--text)' }}>E</strong> · Abrir Estética
            </span>
            <span>
              <strong style={{ color: 'var(--text)' }}>Esc</strong> · Fechar painéis
            </span>
          </div>
        </div>

        <div
          style={{
            paddingTop: 12,
            borderTop: '1px solid var(--border)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--muted)' }}>
            Backup local (JSON)
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary" onClick={onExportBackup}>
              <Download size={15} />
              <span>Exportar backup</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={15} />
              <span>Importar backup</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />
          </div>
        </div>

        <div
          style={{
            paddingTop: 12,
            borderTop: '1px solid var(--border)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div>
            <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--muted)' }}>
              Modo demonstração (Portfólio)
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--muted-soft)', marginTop: 2 }}>
              Preenche gráficos e agenda com dados fictícios para visualização rápida. Seus dados
              reais ficam salvos para restaurar depois.
            </div>
          </div>

          {settings.demoModeActive ? (
            <button type="button" className="btn btn-danger" onClick={onExitDemoData}>
              <RotateCcw size={15} />
              <span>
                {hasRealBackup ? 'Sair do modo demo e restaurar meus dados' : 'Limpar dados demo'}
              </span>
            </button>
          ) : (
            <button type="button" className="btn btn-secondary" onClick={onLoadDemoData}>
              <Sparkles size={15} />
              <span>Carregar dados de demonstração</span>
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
