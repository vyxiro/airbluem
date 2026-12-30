import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Globe,
  Languages,
  Monitor,
  Play,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Subtitles,
  Tv,
  Zap,
} from 'lucide-react';
import { cloudstreamApi, dohApi } from '../api/client';
import { useApp } from '../context/AppContext';
import type { CloudStreamRepo, DohProvider, QualityProfile } from '../types';

const QUALITY_PROFILES: Array<{
  id: QualityProfile;
  title: string;
  desc: string;
  icon: typeof Tv;
}> = [
  {
    id: 'tv_hq',
    title: 'TV 1080p / 4K High Quality',
    desc: 'Prioritizes crisp 1080p/4K bitrate & high-quality FFmpeg preset (best for Smart TVs & high-end devices).',
    icon: Tv,
  },
  {
    id: 'auto',
    title: 'Auto (Balanced)',
    desc: 'Balances playback speed, universal H.264 compatibility, and Full HD quality.',
    icon: Sparkles,
  },
  {
    id: 'data_saver',
    title: 'Low-End TV / Data Saver',
    desc: 'Caps HLS & buffers for 1 GB RAM TV sticks, older boxes, and slower Wi-Fi (720p H.264 fast start).',
    icon: Zap,
  },
];

const AUDIO_LANGS = [
  'Original',
  'Malayalam',
  'Tamil',
  'Telugu',
  'Hindi',
  'Kannada',
  'English',
  'Japanese',
  'Korean',
  'Spanish',
];

const DOH_OPTIONS: Array<{ id: DohProvider; label: string }> = [
  { id: 'cloudflare', label: 'Cloudflare (1.1.1.1)' },
  { id: 'google', label: 'Google DNS' },
  { id: 'quad9', label: 'Quad9' },
  { id: 'adguard', label: 'AdGuard' },
  { id: 'custom', label: 'Custom DoH URL' },
];

export function SettingsPage() {
  const { state, updateSettings, notify } = useApp();
  const [csRepos, setCsRepos] = useState<CloudStreamRepo[]>(state?.cloudstreamRepos || []);
  const [csNote, setCsNote] = useState('');
  const [copiedId, setCopiedId] = useState<string>('');
  const [dohTestResult, setDohTestResult] = useState<string>('');
  const [testingDoh, setTestingDoh] = useState(false);

  const settings = state?.settings;

  useEffect(() => {
    void cloudstreamApi
      .listRepos()
      .then((res) => {
        setCsRepos(res.repos || []);
        setCsNote(res.note || '');
      })
      .catch(() => {});
  }, []);

  const copyText = async (id: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      notify('Copied', `${label} copied to clipboard`, 'success');
      window.setTimeout(() => setCopiedId(''), 1800);
    } catch {
      notify('Copy failed', text, 'info');
    }
  };

  const runDohTest = async () => {
    setTestingDoh(true);
    setDohTestResult('');
    try {
      const r = await dohApi.test('raw.githubusercontent.com');
      setDohTestResult(
        r.ok ? `Active · resolved ${r.hostname} → ${r.ip} (${r.latencyMs}ms)` : `Status: ${r.status} (enable DoH first)`,
      );
    } catch (err) {
      setDohTestResult(`Test failed: ${(err as Error).message}`);
    } finally {
      setTestingDoh(false);
    }
  };

  if (!settings) return null;

  const activeQuality = settings.qualityProfile || 'auto';
  const activeDohProvider = settings.dohProvider || 'cloudflare';

  const regionalAddons = (state?.addons || []).filter((a) =>
    /india|malayalam|tamil|telugu|regional/i.test(`${a.id} ${a.name} ${a.description || ''}`),
  );

  return (
    <div className="page-pad" style={{ maxWidth: 980 }}>
      <header className="top-bar">
        <div>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800 }}>Settings</h1>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
            Airlume Hybrid Edition · TV Quality, ISP Bypass (DoH), Regional & Native Repositories
          </div>
        </div>
      </header>

      {/* 1. Playback & TV Quality Profile */}
      <h2 className="settings-group-title">Playback & TV Quality</h2>
      <div className="settings-card" style={{ padding: 16 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10, marginBottom: 14 }}>
          {QUALITY_PROFILES.map(({ id, title, desc, icon: Icon }) => {
            const selected = activeQuality === id;
            return (
              <button
                key={id}
                type="button"
                className="tv-focusable"
                onClick={() => {
                  void updateSettings({ qualityProfile: id });
                  notify('Playback Profile Updated', title, 'success');
                }}
                style={{
                  textAlign: 'left',
                  padding: 14,
                  borderRadius: 14,
                  border: selected ? '2px solid var(--primary)' : '1px solid var(--border-strong)',
                  background: selected ? 'var(--primary-glow)' : 'var(--bg-elevated)',
                  color: 'var(--text)',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Icon size={18} style={{ color: selected ? 'var(--primary)' : 'var(--text-muted)' }} />
                  {selected && <Check size={16} style={{ color: 'var(--primary)' }} />}
                </div>
                <div style={{ fontWeight: 700, fontSize: 13.5 }}>{title}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.4 }}>{desc}</div>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Play size={16} style={{ color: 'var(--primary)' }} />
            <div>
              <div style={{ fontWeight: 600, fontSize: 14 }}>Auto-Play Next Episode</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Automatically continues to the next episode when playback ends</div>
            </div>
          </div>
          <button
            type="button"
            className={`pill-btn tv-focusable${settings.autoPlayNext ? ' primary' : ''}`}
            onClick={() => void updateSettings({ autoPlayNext: !settings.autoPlayNext })}
          >
            {settings.autoPlayNext ? 'On' : 'Off'}
          </button>
        </div>
      </div>

      {/* 2. Audio & Subtitles */}
      <h2 className="settings-group-title">Audio & Subtitles</h2>
      <div className="settings-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, fontWeight: 600, fontSize: 14 }}>
            <Languages size={16} style={{ color: 'var(--primary)' }} /> Default Audio Language
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {AUDIO_LANGS.map((lang) => (
              <button
                key={lang}
                type="button"
                className={`pill-btn tv-focusable${(settings.preferredAudioLang || 'Original') === lang ? ' primary' : ''}`}
                style={{ padding: '6px 12px', fontSize: 12.5 }}
                onClick={() => void updateSettings({ preferredAudioLang: lang })}
              >
                {lang}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
              <Subtitles size={15} /> Subtitle Size ({settings.subtitleFontSize || 20}px)
            </span>
            <input
              type="range"
              min={14}
              max={34}
              step={2}
              value={settings.subtitleFontSize || 20}
              onChange={(e) => void updateSettings({ subtitleFontSize: Number(e.target.value) })}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
            <span style={{ fontWeight: 600 }}>Background Opacity ({Math.round((settings.subtitleBgOpacity ?? 0.65) * 100)}%)</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.subtitleBgOpacity ?? 0.65}
              onChange={(e) => void updateSettings({ subtitleBgOpacity: Number(e.target.value) })}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
            <span style={{ fontWeight: 600 }}>Subtitle Text Color</span>
            <select
              className="input"
              value={settings.subtitleColor || '#FFFFFF'}
              onChange={(e) => void updateSettings({ subtitleColor: e.target.value })}
            >
              <option value="#FFFFFF">White</option>
              <option value="#FDE047">Yellow (High Contrast)</option>
              <option value="#93C5FD">Soft Blue</option>
              <option value="#86EFAC">Mint Green</option>
            </select>
          </label>
        </div>
      </div>

      {/* 3. Network & ISP Bypass (Cloudflare DoH) */}
      <h2 className="settings-group-title">Network & ISP Bypass (Jio / Airtel DoH)</h2>
      <div className="settings-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ShieldCheck size={18} style={{ color: settings.dohEnabled ? '#10b981' : 'var(--text-muted)' }} />
            <div>
              <div style={{ fontWeight: 700, fontSize: 14 }}>DNS-over-HTTPS (DoH)</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Helps bypass ISP domain blocks (Jio, Airtel, Wi-Fi) with automatic circuit-breaker fallback.
              </div>
            </div>
          </div>
          <button
            type="button"
            className={`pill-btn tv-focusable${settings.dohEnabled ? ' primary' : ''}`}
            onClick={() => void updateSettings({ dohEnabled: !settings.dohEnabled })}
          >
            {settings.dohEnabled ? 'Enabled' : 'Disabled'}
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <select
            className="input"
            style={{ maxWidth: 260 }}
            value={activeDohProvider}
            onChange={(e) => void updateSettings({ dohProvider: e.target.value as DohProvider })}
          >
            {DOH_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="pill-btn tv-focusable"
            disabled={testingDoh}
            onClick={() => void runDohTest()}
          >
            <Globe size={14} /> {testingDoh ? 'Testing...' : 'Test DoH'}
          </button>
          {dohTestResult && <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{dohTestResult}</span>}
        </div>

        {activeDohProvider === 'custom' && (
          <input
            className="input"
            placeholder="https://dns.example.com/dns-query"
            value={settings.dohCustomUrl || ''}
            onChange={(e) => void updateSettings({ dohCustomUrl: e.target.value })}
          />
        )}
      </div>

      {/* 4. Regional & Malayalam Catalogs + CloudStream (.cs3) Repositories */}
      <h2 className="settings-group-title">Malayalam & South Indian Repositories</h2>
      <div className="settings-card" style={{ padding: 16, marginBottom: 18 }}>
        <div
          style={{
            display: 'flex',
            gap: 10,
            padding: 12,
            borderRadius: 12,
            background: 'rgba(245, 158, 11, 0.12)',
            border: '1px solid rgba(245, 158, 11, 0.35)',
            fontSize: 12.5,
            marginBottom: 14,
            lineHeight: 1.45,
          }}
        >
          <AlertTriangle size={18} style={{ color: '#f59e0b', flexShrink: 0, marginTop: 1 }} />
          <div>
            <strong>Archived Repo Notice:</strong> The old <code>bwyw0Mcv</code> / LikDev Codeberg repo is archived. Use{' '}
            <strong>Phisher Repo</strong> (<code>phisherrepo</code>) and <strong>CNC Verse</strong> below.
          </div>
        </div>

        <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 12 }}>
          {csNote ||
            'CloudStream (.cs3) plugins execute natively inside the Airlume Android & Android TV APK. Web/iOS runs SkyStream JS, Nuvio JS, and Stremio addons.'}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {csRepos.map((repo) => (
            <div
              key={repo.id}
              style={{
                padding: 12,
                borderRadius: 12,
                border: '1px solid var(--border-strong)',
                background: 'var(--bg-elevated)',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 14 }}>{repo.name}</strong>
                  <span className="badge accent">Shortcode: {repo.shortcode}</span>
                  <span className="badge outline">APK / TV .cs3</span>
                </div>
                <button
                  type="button"
                  className="pill-btn tv-focusable"
                  style={{ padding: '5px 11px', fontSize: 12 }}
                  onClick={() => void copyText(repo.id, repo.url, repo.name)}
                >
                  {copiedId === repo.id ? <Check size={13} /> : <Copy size={13} />}
                  {copiedId === repo.id ? 'Copied' : 'Copy URL'}
                </button>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{repo.description}</div>
              <div style={{ fontSize: 11, color: 'var(--text-subtle)', wordBreak: 'break-all' }}>{repo.url}</div>
            </div>
          ))}
        </div>

        {regionalAddons.length > 0 && (
          <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 8 }}>
              Active Malayalam & Indian Regional Stremio Catalogs (Web + Mobile + TV)
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {regionalAddons.map((a) => (
                <span key={a.id} className="badge" style={{ padding: '5px 10px' }}>
                  {a.name}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 5. Hybrid App Editions (Phone / Low-End & High-End TV / Unsigned iOS) */}
      <h2 className="settings-group-title">Airlume Hybrid Releases (APK · TV APK · Unsigned IPA)</h2>
      <div className="settings-card" style={{ padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
        <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-elevated)', border: '1px solid var(--border-strong)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, marginBottom: 6 }}>
            <Tv size={17} style={{ color: 'var(--primary)' }} /> Android TV (Low-End & 4K)
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.45 }}>
            Flutter Leanback TV APK with native <strong>.cs3</strong> (Phisher/CNC Verse/MegaRepo), libVLC 4K HDR, DoH, plus lightweight Capacitor WebView fallback for 1 GB RAM TVs.
          </div>
        </div>
        <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-elevated)', border: '1px solid var(--border-strong)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, marginBottom: 6 }}>
            <Smartphone size={17} style={{ color: 'var(--secondary)' }} /> Android Phone APK
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.45 }}>
            Universal + split ABIs (<code>arm64-v8a</code>, <code>armeabi-v7a</code>) built automatically via GitHub Actions.
          </div>
        </div>
        <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-elevated)', border: '1px solid var(--border-strong)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, marginBottom: 6 }}>
            <Monitor size={17} style={{ color: 'var(--amber)' }} /> iOS Unsigned IPA
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.45 }}>
            Unsigned <code>Payload/Runner.app</code> IPA ready for AltStore, SideStore, or TrollStore (SkyStream JS, Nuvio, Stremio, DoH & libVLC).
          </div>
        </div>
      </div>

      {/* 6. Appearance & Display */}
      <h2 className="settings-group-title">Appearance</h2>
      <div className="settings-card" style={{ padding: 16, display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center', justifyContent: 'space-between' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13.5 }}>
          <span>Card Title Position</span>
          <select
            className="input"
            style={{ width: 150 }}
            value={settings.titlePosition || 'below'}
            onChange={(e) => void updateSettings({ titlePosition: e.target.value as 'below' | 'overlay' | 'hidden' })}
          >
            <option value="below">Below Poster</option>
            <option value="hidden">Hidden</option>
          </select>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13.5 }}>
          <span>Default Landing Page</span>
          <select
            className="input"
            style={{ width: 140 }}
            value={settings.defaultHomeScreen || '/home'}
            onChange={(e) => void updateSettings({ defaultHomeScreen: e.target.value as '/home' | '/explore' })}
          >
            <option value="/home">Home</option>
            <option value="/explore">Discover</option>
          </select>
        </label>
      </div>
    </div>
  );
}
