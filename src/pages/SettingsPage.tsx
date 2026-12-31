import { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Globe,
  Languages,
  Play,
  ShieldCheck,
  Sparkles,
  Subtitles,
  Trash2,
  Tv,
  Zap,
} from 'lucide-react';
import { cloudstreamApi, dohApi, regionApi, REGION_OPTIONS, STATE_LANG_OPTIONS, type DetectedRegion } from '../api/client';
import { useApp } from '../context/AppContext';
import type { CloudStreamRepo, DebridProvider, DohProvider, QualityProfile } from '../types';

const QUALITY_PROFILES: Array<{
  id: QualityProfile;
  title: string;
  desc: string;
  icon: typeof Tv;
}> = [
  {
    id: 'tv_hq',
    title: 'TV HD / 4K',
    desc: 'Sharpest 1080p/4K picture for Smart TVs & fast Wi-Fi.',
    icon: Tv,
  },
  {
    id: 'auto',
    title: 'Auto (Fast)',
    desc: 'Best balance of instant start & HD quality.',
    icon: Sparkles,
  },
  {
    id: 'data_saver',
    title: 'Lite TV / Fast',
    desc: 'Zero lag for older TVs, 1 GB RAM sticks & slow Wi-Fi.',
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
  { id: 'custom', label: 'Custom URL' },
];

export function SettingsPage() {
  const { state, updateSettings, clearHistory, notify } = useApp();
  const [csRepos, setCsRepos] = useState<CloudStreamRepo[]>(state?.cloudstreamRepos || []);
  const [copiedId, setCopiedId] = useState('');
  const [dohTestResult, setDohTestResult] = useState('');
  const [testingDoh, setTestingDoh] = useState(false);
  const [showRepos, setShowRepos] = useState(false);
  const [debridKeyInput, setDebridKeyInput] = useState('');
  const [osKeyInput, setOsKeyInput] = useState('');
  const [subdlKeyInput, setSubdlKeyInput] = useState('');
  const [wyzieKeyInput, setWyzieKeyInput] = useState('');

  const settings = state?.settings;

  useEffect(() => {
    void cloudstreamApi
      .listRepos()
      .then((res) => setCsRepos(res.repos || []))
      .catch(() => {});
  }, []);

  const copyText = async (id: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      notify('Copied', `${label} link copied`, 'success');
      window.setTimeout(() => setCopiedId(''), 1800);
    } catch {
      notify('Copy failed', text, 'info');
    }
  };

  const [detectingRegion, setDetectingRegion] = useState(false);
  const [lastDetected, setLastDetected] = useState<DetectedRegion | null>(null);

  const runRegionDetect = async (applyAuto = true) => {
    setDetectingRegion(true);
    try {
      const info = await regionApi.detect(true);
      setLastDetected(info);
      if (applyAuto) {
        await updateSettings({
          regionMode: 'auto',
          preferredRegion: info.countryCode,
          detectedRegion: info.countryCode,
          detectedRegionName: info.countryName,
          detectedState: info.regionName,
        });
        notify(
          'Region Detected',
          `${info.regionName ? `${info.regionName}, ` : ''}${info.countryName} (${info.countryCode})`,
          'success',
        );
      }
    } catch (err) {
      notify('Region Error', (err as Error).message, 'error');
    } finally {
      setDetectingRegion(false);
    }
  };

  const runDohTest = async () => {
    setTestingDoh(true);
    setDohTestResult('');
    try {
      const r = await dohApi.test('raw.githubusercontent.com');
      setDohTestResult(
        r.ok ? `Working · ${r.latencyMs}ms` : r.status === 'off' ? 'Turn on first to test' : `Status: ${r.status}`,
      );
    } catch (err) {
      setDohTestResult(`Failed: ${(err as Error).message}`);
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
    <div className="page-pad" style={{ maxWidth: 880 }}>
      <header className="top-bar">
        <div>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800 }}>Settings</h1>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 3 }}>
            Simple controls for faster playback & sharper quality
          </div>
        </div>
      </header>

      {/* 1. Playback Mode */}
      <h2 className="settings-group-title">Playback Quality</h2>
      <div className="settings-card" style={{ padding: 16 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10, marginBottom: 14 }}>
          {QUALITY_PROFILES.map(({ id, title, desc, icon: Icon }) => {
            const selected = activeQuality === id;
            return (
              <button
                key={id}
                type="button"
                className="tv-focusable"
                onClick={() => {
                  void updateSettings({ qualityProfile: id });
                  notify('Quality Mode', title, 'success');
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
                <div style={{ fontWeight: 700, fontSize: 14 }}>{title}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.4 }}>{desc}</div>
              </button>
            );
          })}
        </div>

        <div className="settings-row" style={{ padding: '12px 0 0', borderBottom: 'none' }} onClick={() => void updateSettings({ autoPlayNext: !settings.autoPlayNext })}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Play size={16} style={{ color: 'var(--primary)' }} />
            <div>
              <div style={{ fontWeight: 600, fontSize: 14 }}>Auto-Play Next Episode</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Keep watching automatically when an episode finishes</div>
            </div>
          </div>
          <span className={`pill-btn${settings.autoPlayNext ? ' primary' : ''}`} style={{ padding: '5px 14px', fontSize: 12 }}>
            {settings.autoPlayNext ? 'On' : 'Off'}
          </span>
        </div>

        <div className="settings-row" style={{ padding: '12px 0 0', marginTop: 10, borderTop: '1px solid var(--border)', borderBottom: 'none' }} onClick={() => void updateSettings({ preferDirectPlay: !settings.preferDirectPlay })}>
          <div>
            <div style={{ fontWeight: 600, fontSize: 14 }}>Direct CDN Fast Play (TV 4K Boost)</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Connects directly to stream CDNs to avoid server bottlenecks (auto-falls back to proxy if blocked)</div>
          </div>
          <span className={`pill-btn${settings.preferDirectPlay ? ' primary' : ''}`} style={{ padding: '5px 14px', fontSize: 12 }}>
            {settings.preferDirectPlay ? 'On' : 'Off'}
          </span>
        </div>
      </div>

      {/* 2. Audio & Subtitles */}
      <h2 className="settings-group-title">Audio & Subtitles</h2>
      <div className="settings-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, fontWeight: 600, fontSize: 14 }}>
            <Languages size={16} style={{ color: 'var(--primary)' }} /> Preferred Audio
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

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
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
            <span style={{ fontWeight: 600 }}>Background ({Math.round((settings.subtitleBgOpacity ?? 0.65) * 100)}%)</span>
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
            <span style={{ fontWeight: 600 }}>Text Color</span>
            <select
              className="input"
              value={settings.subtitleColor || '#FFFFFF'}
              onChange={(e) => void updateSettings({ subtitleColor: e.target.value })}
            >
              <option value="#FFFFFF">White</option>
              <option value="#FDE047">Yellow</option>
              <option value="#93C5FD">Light Blue</option>
              <option value="#86EFAC">Mint</option>
            </select>
          </label>
        </div>
      </div>

      {/* 2b. Region & IP Auto-Detection */}
      <h2 className="settings-group-title">Region &amp; Recommendations</h2>
      <div className="settings-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Globe size={18} style={{ color: 'var(--primary)' }} />
            <div>
              <div style={{ fontWeight: 700, fontSize: 14 }}>Auto-Detect Region from IP</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {(settings.regionMode || 'auto') === 'auto'
                  ? 'Automatically tailors IMDb Daily Top & regional recommendations to your location.'
                  : 'Manual region selected — turn Auto back on anytime.'}
              </div>
            </div>
          </div>
          <button
            type="button"
            className={`pill-btn tv-focusable${(settings.regionMode || 'auto') === 'auto' ? ' primary' : ''}`}
            onClick={() => {
              if ((settings.regionMode || 'auto') === 'auto') {
                void updateSettings({ regionMode: 'manual' });
              } else {
                void runRegionDetect(true);
              }
            }}
          >
            {(settings.regionMode || 'auto') === 'auto' ? 'Auto' : 'Manual'}
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <select
            className="input"
            style={{ maxWidth: 230 }}
            value={settings.preferredRegion || settings.detectedRegion || 'GLOBAL'}
            onChange={(e) => {
              const code = e.target.value;
              const match = REGION_OPTIONS.find((r) => r.code === code);
              void updateSettings({
                regionMode: 'manual',
                preferredRegion: code,
              });
              notify('Region Updated', `Recommendations set to ${match?.name || code}`, 'success');
            }}
          >
            {REGION_OPTIONS.map((r) => (
              <option key={r.code} value={r.code}>
                {r.name} ({r.code})
              </option>
            ))}
          </select>
          <select
            className="input"
            style={{ maxWidth: 230 }}
            value={settings.preferredStateLang || ''}
            onChange={(e) => {
              const code = e.target.value;
              const match = STATE_LANG_OPTIONS.find((r) => r.code === code);
              void updateSettings({
                preferredStateLang: code,
              });
              notify('State Priority Updated', match?.name || 'Auto', 'success');
            }}
          >
            {STATE_LANG_OPTIONS.map((r) => (
              <option key={r.code || 'auto'} value={r.code}>
                {r.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="pill-btn tv-focusable"
            disabled={detectingRegion}
            onClick={() => void runRegionDetect(true)}
          >
            <Globe size={14} /> {detectingRegion ? 'Detecting...' : 'Detect My Region'}
          </button>
          {(settings.detectedRegion || lastDetected) && (
            <span className="badge" style={{ fontSize: 11.5 }}>
              Detected: {settings.detectedState || lastDetected?.regionName ? `${settings.detectedState || lastDetected?.regionName}, ` : ''}
              {settings.detectedRegionName || lastDetected?.countryName} ({settings.detectedRegion || lastDetected?.countryCode})
            </span>
          )}
        </div>

        {lastDetected?.suggestedLang && lastDetected.suggestedLang !== 'en' && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 8,
              padding: '8px 12px',
              borderRadius: 10,
              background: 'rgba(255,107,157,0.1)',
              border: '1px solid rgba(255,107,157,0.28)',
              fontSize: 12.5,
            }}
          >
            <span>
              Suggested language for {lastDetected.regionName || lastDetected.countryName}:{' '}
              <strong>{lastDetected.suggestedAudio}</strong>
            </span>
            <button
              type="button"
              className="pill-btn primary tv-focusable"
              style={{ padding: '4px 12px', fontSize: 11.5 }}
              onClick={() => {
                void updateSettings({
                  preferredCatalogLang: lastDetected.suggestedLang,
                  preferredAudioLang: lastDetected.suggestedAudio,
                  preferredSubtitleLang: lastDetected.suggestedSub,
                });
                notify('Language Applied', `${lastDetected.suggestedAudio} set as default`, 'success');
              }}
            >
              Apply {lastDetected.suggestedAudio}
            </button>
          </div>
        )}
      </div>

      {/* 3. Network & ISP Fix (Simple Toggle) */}
      <h2 className="settings-group-title">Network Fix (Jio / Airtel Blocks)</h2>
      <div className="settings-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ShieldCheck size={18} style={{ color: settings.dohEnabled ? '#10b981' : 'var(--text-muted)' }} />
            <div>
              <div style={{ fontWeight: 700, fontSize: 14 }}>Encrypted DNS (Cloudflare)</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Turn this on if some movies or sources won&apos;t load on your Wi-Fi or mobile network.
              </div>
            </div>
          </div>
          <button
            type="button"
            className={`pill-btn tv-focusable${settings.dohEnabled ? ' primary' : ''}`}
            onClick={() => void updateSettings({ dohEnabled: !settings.dohEnabled })}
          >
            {settings.dohEnabled ? 'On' : 'Off'}
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <select
            className="input"
            style={{ maxWidth: 230 }}
            value={activeDohProvider}
            onChange={(e) => void updateSettings({ dohProvider: e.target.value as DohProvider })}
          >
            {DOH_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
          <button type="button" className="pill-btn tv-focusable" disabled={testingDoh} onClick={() => void runDohTest()}>
            <Globe size={14} /> {testingDoh ? 'Checking...' : 'Test Connection'}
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

      {/* 4. Display & Privacy */}
      <h2 className="settings-group-title">Display & Privacy</h2>
      <div className="settings-card">
        <div className="settings-row" style={{ cursor: 'default' }}>
          <div>
            <div style={{ fontWeight: 600, fontSize: 14 }}>Crisp Picture Mode (480p &amp; TV)</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Subtle GPU contrast &amp; clarity boost for sharper low-bitrate streams
            </div>
          </div>
          <button
            type="button"
            className={`pill-btn tv-focusable${(settings.crispEnhancer ?? true) ? ' primary' : ''}`}
            onClick={() => void updateSettings({ crispEnhancer: !(settings.crispEnhancer ?? true) })}
          >
            {(settings.crispEnhancer ?? true) ? 'On' : 'Off'}
          </button>
        </div>

        <div className="settings-row" style={{ cursor: 'default' }}>
          <div>
            <div style={{ fontWeight: 600, fontSize: 14 }}>Poster Titles</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Show or hide movie titles under posters</div>
          </div>
          <select
            className="input"
            style={{ width: 130, padding: '7px 10px' }}
            value={settings.titlePosition || 'below'}
            onChange={(e) => void updateSettings({ titlePosition: e.target.value as 'below' | 'hidden' })}
          >
            <option value="below">Show</option>
            <option value="hidden">Hide</option>
          </select>
        </div>

        <button type="button" className="settings-row tv-focusable" onClick={() => void clearHistory()}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Trash2 size={16} style={{ color: 'var(--danger)' }} />
            <div>
              <div style={{ fontWeight: 600, fontSize: 14 }}>Clear Watch History</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Private to this browser only</div>
            </div>
          </div>
          <span className="badge">{state?.history.length || 0}</span>
        </button>
      </div>

      {/* 5. Collapsible Advanced / TV APK Repositories */}
      <div className="settings-card">
        <button
          type="button"
          className="settings-row tv-focusable"
          style={{ borderBottom: showRepos ? '1px solid var(--border)' : 'none' }}
          onClick={() => setShowRepos((v) => !v)}
        >
          <div>
            <div style={{ fontWeight: 700, fontSize: 14 }}>Malayalam & TV App Sources (Advanced)</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {regionalAddons.length} regional catalogs active · {csRepos.length} Android TV repo links
            </div>
          </div>
          {showRepos ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>

        {showRepos && (
          <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
            {/* Optional Debrid boost for direct 1080p/4K Torrentio streams */}
            <div
              style={{
                padding: 12,
                borderRadius: 12,
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-strong)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ fontWeight: 700, fontSize: 13 }}>
                Optional Debrid Boost (Real-Debrid / TorBox / AllDebrid)
                {settings.hasDebridKey && (
                  <span className="badge accent" style={{ marginLeft: 8 }}>
                    Saved
                  </span>
                )}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Stored privately in your browser profile to unlock instant direct 4K/1080p Torrentio HTTP streams.
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <select
                  className="input"
                  style={{ maxWidth: 160 }}
                  value={settings.debridProvider || 'none'}
                  onChange={(e) => void updateSettings({ debridProvider: e.target.value as DebridProvider })}
                >
                  <option value="none">None (Free HTTP)</option>
                  <option value="realdebrid">Real-Debrid</option>
                  <option value="torbox">TorBox</option>
                  <option value="alldebrid">AllDebrid</option>
                  <option value="premiumize">Premiumize</option>
                </select>
                <input
                  className="input"
                  type="password"
                  placeholder="Paste API key..."
                  style={{ flex: 1, minWidth: 180 }}
                  value={debridKeyInput}
                  onChange={(e) => setDebridKeyInput(e.target.value)}
                />
                <button
                  type="button"
                  className="pill-btn primary tv-focusable"
                  style={{ padding: '6px 14px', fontSize: 12 }}
                  onClick={() => {
                    void updateSettings({ debridApiKey: debridKeyInput.trim() });
                    setDebridKeyInput('');
                    notify('Debrid Updated', debridKeyInput.trim() ? 'API key saved privately' : 'Debrid key cleared', 'success');
                  }}
                >
                  Save
                </button>
              </div>
            </div>

            {/* Optional Subtitle API Keys (free OpenSubtitles v3, TheSubtitleDB, SubSync & RosettaSubs always run without keys!) */}
            <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-elevated)', border: '1px solid var(--border-strong)', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontWeight: 700, fontSize: 13.5 }}>Extra Subtitle API Keys (Optional)</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                Free no-key subtitles (OpenSubtitles v3, TheSubtitleDB, SubSync, RosettaSubs) are always active. Add keys below for extra matches.
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 8 }}>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    className="input"
                    type="password"
                    placeholder={settings.hasOpenSubtitlesKey ? 'OpenSubtitles key saved' : 'OpenSubtitles.com API key'}
                    value={osKeyInput}
                    onChange={(e) => setOsKeyInput(e.target.value)}
                    style={{ fontSize: 12 }}
                  />
                  <button
                    type="button"
                    className="pill-btn"
                    style={{ padding: '6px 11px', fontSize: 11.5 }}
                    onClick={() => {
                      void updateSettings({ openSubtitlesApiKey: osKeyInput.trim() });
                      setOsKeyInput('');
                      notify('Subtitle Key Saved', 'OpenSubtitles.com updated', 'success');
                    }}
                  >
                    Save
                  </button>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    className="input"
                    type="password"
                    placeholder={settings.hasSubdlKey ? 'SubDL key saved' : 'SubDL API key'}
                    value={subdlKeyInput}
                    onChange={(e) => setSubdlKeyInput(e.target.value)}
                    style={{ fontSize: 12 }}
                  />
                  <button
                    type="button"
                    className="pill-btn"
                    style={{ padding: '6px 11px', fontSize: 11.5 }}
                    onClick={() => {
                      void updateSettings({ subdlApiKey: subdlKeyInput.trim() });
                      setSubdlKeyInput('');
                      notify('Subtitle Key Saved', 'SubDL updated', 'success');
                    }}
                  >
                    Save
                  </button>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    className="input"
                    type="password"
                    placeholder={settings.hasWyzieKey ? 'Wyzie key saved' : 'Wyzie Subs API key'}
                    value={wyzieKeyInput}
                    onChange={(e) => setWyzieKeyInput(e.target.value)}
                    style={{ fontSize: 12 }}
                  />
                  <button
                    type="button"
                    className="pill-btn"
                    style={{ padding: '6px 11px', fontSize: 11.5 }}
                    onClick={() => {
                      void updateSettings({ wyzieApiKey: wyzieKeyInput.trim() });
                      setWyzieKeyInput('');
                      notify('Subtitle Key Saved', 'Wyzie updated', 'success');
                    }}
                  >
                    Save
                  </button>
                </div>
              </div>
            </div>

            {regionalAddons.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {regionalAddons.map((a) => (
                  <span key={a.id} className="badge">
                    {a.name}
                  </span>
                ))}
              </div>
            )}

            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Copy these into the AirBluem Android / TV APK (replaces archived <code>bwyw0Mcv</code>):
            </div>

            {csRepos.map((repo) => (
              <div
                key={repo.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '10px 12px',
                  borderRadius: 12,
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-strong)',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                    {repo.name}{' '}
                    <span className="badge accent" style={{ marginLeft: 4 }}>
                      {repo.shortcode}
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>{repo.languages.join(' · ')}</div>
                </div>
                <button
                  type="button"
                  className="pill-btn tv-focusable"
                  style={{ padding: '5px 11px', fontSize: 12 }}
                  onClick={() => void copyText(repo.id, repo.url, repo.name)}
                >
                  {copiedId === repo.id ? <Check size={13} /> : <Copy size={13} />}
                  {copiedId === repo.id ? 'Copied' : 'Copy'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
