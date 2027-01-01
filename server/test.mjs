import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import JSZip from 'jszip';
import {
  loadState,
  PREINSTALLED_ADDONS,
  PREINSTALLED_SKY_REPOS,
  PREINSTALLED_NUVIO_REPOS,
  CLOUDSTREAM_REPOS,
  ARCHIVED_REPO_REDIRECTS,
  deletePluginScript,
  ensureUserProfileId,
  loadUserProfile,
  updateUserProfile,
  PROFILES_DIR,
  isAllowedNuvioScraper,
} from './storage.mjs';
import { applyDohSettings, getDohStatus } from './dohResolver.mjs';
import { invokeSkyPlugin, resolveRepoUrl } from './skyJsEngine.mjs';
import { isAllowedPublicUrl, isProbableHtmlPageUrl, resolveMagicStreamUrl, srtToVtt, shiftVttTimestamps, getInlineM3u8 } from './proxy.mjs';
import { ensureMediaIds, rankStreamsList, detectStreamLanguages, scoreTitleMatch, shouldCacheSearchSections, getSkySearchPriorityScore, planSearchExtensions, interleaveEcosystemTasks, detectStreamEcosystem, sanitizeImdbId, shouldSkipStreamProvider } from './godSpeedEngine.mjs';
import { findFfmpegBins, inspectMediaStream } from './vlcEngine.mjs';
import { handlePosterProxy } from './posterProxy.mjs';

async function run() {
  const state = await loadState();
  assert.ok(state.addons.length >= PREINSTALLED_ADDONS.length - 5, 'Pre-installed addons missing');
  assert.ok(state.addons.some((a) => a.id === 'com.linvo.cinemeta'), 'Cinemeta built-in addon missing');
  assert.ok(state.addons.some((a) => a.id === 'org.stremio.opensubtitlesv3'), 'OpenSubtitles v3 addon missing');
  assert.ok(!state.addons.some((a) => a.id === 'org.radios' || a.id === 'nl.leander.motorsport-hub'), 'Non-movie/TV addon still present');
  assert.ok(state.extensions.some((e) => e.packageName === 'dev.airbluem.showcase'), 'Showcase plugin missing');
  assert.ok(state.extensions.some((e) => e.packageName === 'dev.airbluem.archive'), 'Archive plugin missing');
  assert.ok(!state.extensions.some((e) => e.packageName === 'dev.airbluem.nasa' || e.packageName === 'dev.cinehole.nasa'), 'NASA plugin should be removed');
  assert.ok(state.extensions.length >= 65, 'All SkyStream extensions should be pre-installed');
  assert.ok(state.nuvioRepos.length >= 18 && state.nuvioPlugins.length >= 400, 'Expanded Nuvio repos & scrapers should be pre-installed');

  const demo = state.extensions.find((e) => e.packageName === 'dev.airbluem.showcase');

  const home = await invokeSkyPlugin(demo, 'getHome');
  assert.ok(home && Array.isArray(home.Trending) && home.Trending.length > 0, 'getHome should return Trending items');

  const searchRes = await invokeSkyPlugin(demo, 'search', ['Sintel']);
  assert.ok(Array.isArray(searchRes) && searchRes.some((i) => i.title === 'Sintel'), 'search should find Sintel');

  const detail = await invokeSkyPlugin(demo, 'load', ['airbluem://showcase/open-cinema-series']);
  assert.ok(detail && Array.isArray(detail.episodes) && detail.episodes.length === 3, 'load should return 3 episodes');

  const streams = await invokeSkyPlugin(demo, 'loadStreams', ['airbluem://showcase/sintel']);
  assert.ok(Array.isArray(streams) && streams.length === 2, 'loadStreams should return 2 streams for sintel');
  assert.ok(streams[0].url.startsWith('/api/proxy?url='), 'THEO HLS stream should be wrapped via /api/proxy');

  // Verify God-Speed ranking & ID resolution
  const ranked = rankStreamsList([
    { url: '/a', source: 'Slow', quality: '1080p', verified: true, latencyMs: 2400 },
    { url: '/b', source: 'Fast', quality: '1080p', verified: true, latencyMs: 120 },
  ]);
  assert.equal(ranked[0].source, 'Fast', 'rankStreamsList should rank low-latency verified stream first');
  const ids = await ensureMediaIds({ imdbId: 'tt1375666', title: 'Inception', type: 'movie' });
  assert.equal(ids.tmdbId, '27205', 'ensureMediaIds should resolve TMDB ID without API key');

  // Verify JSZip can build & parse .sky plugin archives cleanly
  const zip = new JSZip();
  zip.file('plugin.json', JSON.stringify({ packageName: 'test.zip.plugin', name: 'TestZip', version: 1 }));
  zip.file('plugin.js', 'globalThis.getHome = async (cb) => cb({ success: true, data: {} });');
  const buf = await zip.generateAsync({ type: 'nodebuffer' });
  const loadedZip = await JSZip.loadAsync(buf);
  assert.ok(loadedZip.file('plugin.json') && loadedZip.file('plugin.js'), '.sky zip structure check failed');

  // Verify shortcode 'universe' resolves MegaRepo + nested repos + plugins
  const uni = await resolveRepoUrl('universe');
  assert.ok(uni.repos.length >= 1 && uni.plugins.length >= 1, 'universe shortcode should resolve repos & plugins');

  assert.equal(isAllowedPublicUrl('https://example.com/a.m3u8'), true);
  assert.equal(isAllowedPublicUrl('http://127.0.0.1:8080/a'), false);
  assert.equal(isAllowedPublicUrl('http://192.168.1.1/a'), false);
  assert.equal(isAllowedPublicUrl('file:///etc/passwd'), false);

  const vtt = srtToVtt('1\r\n0:00:01,500 --> 0:00:04,000\r\nHello AirBluem\r\n');
  assert.ok(vtt.startsWith('WEBVTT') && vtt.includes('00:00:01.500 --> 00:00:04.000'), 'SRT->VTT conversion failed');
  const cleanedNotice = srtToVtt(
    '1\n00:00:00,500 --> 00:00:06,500\nRosettaSubs moved — reinstall from Community Addons\n\n2\n00:00:10,000 --> 00:00:12,500\nReal Cue\n',
  );
  assert.ok(!cleanedNotice.includes('RosettaSubs moved') && cleanedNotice.includes('Real Cue'), 'Legacy RosettaSubs warning cue should be stripped');
  const shifted = shiftVttTimestamps('WEBVTT\n\n00:00:02.000 --> 00:00:04.000\nEarly\n\n00:00:10.000 --> 00:00:12.500\nMain\n', -5);
  assert.ok(!shifted.includes('Early') && shifted.includes('00:00:05.000 --> 00:00:07.500'), 'VTT timestamp shifting failed');
  const rosetta = PREINSTALLED_ADDONS.find((a) => a.id === 'org.stremio.rosettasubs');
  assert.ok(rosetta && rosetta.manifestUrl.includes('rosettasubs.mwatney.com'), 'RosettaSubs must use rosettasubs.mwatney.com');
  assert.ok(PREINSTALLED_ADDONS.some((a) => a.id === 'community.trakt.tv'), 'Trakt Daily Trending addon missing');
  assert.ok(!PREINSTALLED_ADDONS.some((a) => a.id === 'community.PMW'), 'Empty PMW catalog should be removed');
  assert.equal(state.settings.regionMode || 'auto', 'auto', 'Default regionMode should be auto');
  const cssText = await fs.readFile('./src/styles/index.css', 'utf8');
  assert.ok(!/\.media-poster\s*\{[^}]*opacity\s*:\s*0\s*;/s.test(cssText), '.media-poster must never default to opacity: 0');
  assert.ok(CLOUDSTREAM_REPOS.length >= 12 && CLOUDSTREAM_REPOS.some((r) => r.id === 'cs-repos-db'), 'All 12 CloudStream repos + repos-db must be registered');
  assert.ok(PREINSTALLED_SKY_REPOS.some((u) => /Turkish-SkyStream/i.test(u)), 'Turkish-SkyStream repo missing');
  assert.ok(PREINSTALLED_NUVIO_REPOS.length >= 24 && PREINSTALLED_NUVIO_REPOS.some((r) => /mo7AmMeD64/i.test(r.url)), 'Mo7AmMeD64 Nuvio repo missing');
  assert.ok(CLOUDSTREAM_REPOS.some((r) => r.id === 'hexated-ml'), 'Hexated ML/TA CloudStream repo missing');
  assert.ok(!PREINSTALLED_NUVIO_REPOS.some((r) => /Ashishsri2018\/nuvio-plugin/i.test(r?.url || '')), 'Dead Eclipsia repo should be removed');

  const m3u8Url = resolveMagicStreamUrl(`magic_m3u8:${Buffer.from('#EXTM3U\n').toString('base64')}`);
  assert.ok(m3u8Url.startsWith('/api/inline-m3u8/'));
  assert.equal(getInlineM3u8(m3u8Url.split('/').pop()), '#EXTM3U\n');

  const proxyUrl = resolveMagicStreamUrl(
    `MAGIC_PROXY_v1${Buffer.from('https://cdn.example.com/v.m3u8').toString('base64')}`,
    { Referer: 'https://example.com' },
  );
  assert.ok(proxyUrl.startsWith('/api/proxy?url=https%3A%2F%2Fcdn.example.com%2Fv.m3u8&h='));

  // Verify VLC Engine (ffmpeg + ffprobe binaries & SSRF rejection)
  const bins = await findFfmpegBins();
  assert.ok(bins.ffmpeg && bins.ffprobe, 'ffmpeg & ffprobe binaries should be detected');
  await assert.rejects(() => inspectMediaStream('http://127.0.0.1:9999/test.mkv'), /Disallowed stream URL/);

  // Verify local WebAssembly binary (airbluem_core.wasm) compiles & validates cleanly
  const wasmBytes = await fs.readFile('./public/wasm/airbluem_core.wasm');
  assert.ok(WebAssembly.validate(wasmBytes), 'airbluem_core.wasm must pass WebAssembly.validate');
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  assert.equal(typeof instance.exports.fuzzyScore, 'function', 'fuzzyScore export missing in WASM');
  assert.equal(typeof instance.exports.scanTsPackets, 'function', 'scanTsPackets export missing in WASM');

  // Verify scoreTitleMatch regression guards (Aavesham Indian release tags, sequels, numeric titles)
  const aaveshamScore = scoreTitleMatch(
    'Aavesham (2024) UNCUT WEB-DL [Hindi (ORG-DD5.1) & Malayalam] 4K 1080p 720p & 480p Dual Audio [x264/10Bit-HEVC] HD',
    'Aavesham',
    null,
    2024,
  );
  assert.ok(aaveshamScore >= 90, `Aavesham release title must score >= 90, got ${aaveshamScore}`);
  const sequelScore = scoreTitleMatch('Pushpa 2 The Rule (2024) Hindi 1080p', 'Pushpa', 2024, 2024);
  assert.ok(sequelScore < 70, `Sequel mismatch Pushpa 2 vs Pushpa must score < 70, got ${sequelScore}`);
  const numericTitleScore = scoreTitleMatch('1917 (2019) BluRay 1080p x264', '1917', 2019, 2019);
  assert.ok(numericTitleScore >= 90, `Numeric title 1917 must score >= 90, got ${numericTitleScore}`);

  // Verify Dual-Audio & Multi-Language Stream Detection
  const dualLang = detectStreamLanguages({
    source: 'HDHub4u · Dual Audio [Hindi + English] 1080p',
    quality: '1080p',
    rawUrl: 'https://cdn.example.com/movie-hin-eng.mkv',
  });
  assert.equal(dualLang.isDualAudio, true, 'Should detect Dual Audio');
  assert.ok(dualLang.languages.includes('Hindi') && dualLang.languages.includes('English'), 'Should extract Hindi & English');

  // Verify subtitle notes, emoji 💬 subs & random URL words do NOT leak fake audio languages
  const subOnly = detectStreamLanguages({
    source: 'Fast Mirror 1080p',
    description: 'WEB-DL · Subtitles: English, French, Spanish, German · Mar 2024',
    rawUrl: 'https://cdn.example.com/ben-hur-french-sub-en.mkv',
  });
  assert.equal(subOnly.languages.length, 0, 'Subtitle notes & URL slugs must not produce fake audio languages');
  assert.equal(subOnly.isDualAudio, false, 'Single unlabelled stream must not claim Dual Audio');

  const movieNerdsHindi = detectStreamLanguages({
    source: 'MovieNerds 1080p • 🧩 CineVault • 🔊 hi • 💬 English/Spanish/Arabic/Portuguese • ✅ 907ms',
  });
  assert.deepEqual(movieNerdsHindi.languages, ['Hindi'], 'Only 🔊 hi must be extracted as audio, never 💬 subtitle languages');
  assert.equal(movieNerdsHindi.isDualAudio, false, 'Single-audio 🔊 hi stream must not claim Dual Audio');

  // Verify strict title + year matching rejects unrelated/older prefix collisions
  assert.ok(scoreTitleMatch('Spider-Man: Brand New Day', 'Spider-Man: Brand New Day', 2026, 2026) >= 100);
  assert.ok(scoreTitleMatch('Spider', 'Spider-Man: Brand New Day', 2017, 2026) < 55, 'Must reject Spider/Spyder 2017 for Spider-Man: Brand New Day 2026');
  assert.ok(scoreTitleMatch('Spider-Man', 'Spider-Man: Brand New Day', 2002, 2026) < 55, 'Must reject Spider-Man 2002 for Spider-Man: Brand New Day 2026');

  // Verify Poster Proxy SSRF block + SVG fallback status 200 (zero 404 console spam)
  let ssrfCode = 0;
  await handlePosterProxy(
    { query: { url: 'http://127.0.0.1:9999/secret.png' } },
    { status: (c) => { ssrfCode = c; return { json: () => {} }; }, setHeader: () => {}, send: () => {} },
  );
  assert.equal(ssrfCode, 400, 'Poster proxy must block private IP SSRF');

  let svgType = '';
  let svgBody = '';
  await handlePosterProxy(
    { query: { url: '', title: 'Inception', year: '2010' } },
    {
      status: () => ({ json: () => {} }),
      setHeader: (k, v) => { if (k.toLowerCase() === 'content-type') svgType = v; },
      send: (b) => { svgBody = String(b); },
    },
  );
  assert.ok(svgType.includes('image/svg+xml') && svgBody.includes('Inception'), 'Poster proxy should return SVG fallback card');

  // Verify cookie-based user isolation (history & bookmarks never leak between users)
  assert.equal(state.history.length, 0, 'Global shared state should not expose personal history');
  assert.equal(state.bookmarks.length, 0, 'Global shared state should not expose personal bookmarks');
  let cookieSet = '';
  const generatedUid = ensureUserProfileId({ headers: {} }, { setHeader: (k, v) => { if (k === 'Set-Cookie') cookieSet = v; } });
  assert.ok(cookieSet.includes(`airbluem_uid=${generatedUid}`), 'Should issue Set-Cookie for new visitors');
  await updateUserProfile('test_user_a', (p) => ({ ...p, history: [{ id: 'movie1', title: 'Inception' }] }));
  const profileB = await loadUserProfile('test_user_b');
  assert.equal(profileB.history.length, 0, 'Friend B must never see User A watch history');
  await fs.rm(`${PROFILES_DIR}/test_user_a.json`, { force: true });
  await fs.rm(`${PROFILES_DIR}/test_user_b.json`, { force: true });
  assert.equal(isAllowedNuvioScraper({ id: 'vidsrc', url: 'https://example.com/vidsrc.js' }), false, 'OOM-leaking vidsrc scraper must be quarantined');

  // Verify AirBluem v3 features: Malayalam catalogs, CloudStream .cs3 registry, DoH, TV quality profiles & path traversal guard
  assert.ok(state.addons.some((a) => a.id === 'org.malayalam.cinema.hub'), 'Malayalam Cinema Hub missing');
  assert.ok(state.addons.some((a) => a.id === 'com.stremio.indianStreamCatalog'), 'Indian Regional Catalog missing');
  assert.ok(state.addons.some((a) => a.id === 'in.rdata.indiastreams'), 'IndiaStreams missing');
  assert.ok(CLOUDSTREAM_REPOS.some((r) => r.id === 'phisherrepo'), 'Phisher Repo missing from CloudStream registry');
  assert.ok(CLOUDSTREAM_REPOS.some((r) => r.id === 'cncverse'), 'CNC Verse missing from CloudStream registry');
  assert.ok(CLOUDSTREAM_REPOS.some((r) => r.id === 'indflix'), 'Indflix Repo missing from CloudStream registry');
  assert.ok(ARCHIVED_REPO_REDIRECTS.some((a) => a.match.test('bwyw0Mcv')), 'Archived bwyw0Mcv redirect missing');
  await assert.rejects(() => deletePluginScript('..'), /Invalid extension packageName/, 'Path traversal delete must be rejected');

  applyDohSettings({ enabled: true, provider: 'cloudflare' });
  assert.equal(getDohStatus().status, 'active', 'DoH should report active when enabled');
  applyDohSettings({ enabled: false, provider: 'cloudflare' });
  assert.equal(getDohStatus().status, 'off', 'DoH should report off when disabled');

  const tvRanked = rankStreamsList(
    [
      { url: '/fast720', source: 'Fast 720p', quality: '720p', verified: true, latencyMs: 120, isHls: true },
      { url: '/hq4k', source: '4K Mirror', quality: '2160p', verified: true, latencyMs: 950, isHls: true },
    ],
    'tv_hq',
  );
  assert.equal(tvRanked[0].source, '4K Mirror', 'tv_hq profile should prefer 4K mirror over faster 720p');

  const saverRanked = rankStreamsList(
    [
      { url: '/fast720', source: 'Fast 720p', quality: '720p', verified: true, latencyMs: 120, isHls: true },
      { url: '/hq4k', source: '4K Mirror', quality: '2160p', verified: true, latencyMs: 950, isHls: true },
    ],
    'data_saver',
  );
  assert.equal(saverRanked[0].source, 'Fast 720p', 'data_saver profile should prefer fast 720p HLS for low-end TVs');

  const clarityRanked = rankStreamsList(
    [
      { url: '/cam480', source: '480p HDCAM', quality: '480p', verified: true, latencyMs: 120, isHls: true },
      { url: '/web480', source: '480p WEB-DL', quality: '480p', verified: true, latencyMs: 220, isHls: true },
      { url: '/blur360', source: '360p SD', quality: '360p', verified: true, latencyMs: 100, isHls: true },
    ],
    'data_saver',
  );
  assert.equal(clarityRanked[0].source, '480p WEB-DL', 'data_saver must rank crisp 480p WEB-DL above blurry HDCAM and 360p');

  const ogRanked = rankStreamsList(
    [
      { url: '/fake1080', source: '1080p YIFY 450MB', quality: '1080p', description: '450MB', verified: true, latencyMs: 110, isHls: true },
      { url: '/og1080', source: '1080p AMZN WEB-DL DDP5.1', quality: '1080p', description: '3.2GB', verified: true, latencyMs: 260, isHls: true },
      { url: '/cam1080', source: '1080p HDCAM', quality: '1080p', verified: true, latencyMs: 90, isHls: true },
    ],
    'auto',
  );
  assert.equal(ogRanked[0].source, '1080p AMZN WEB-DL DDP5.1', 'auto must rank true OG 1080p WEB-DL ahead of fake starved 450MB YIFY and HDCAM');

  const castleVsMovy = rankStreamsList(
    [
      { url: 'https://img1.hscow.com/hls_mps/abc/720/index_287.m3u8', source: 'Castle [OST] - 1080P', quality: '1080P', verified: true, latencyMs: 180, isHls: true },
      { url: 'https://moon.goldenkite.top/vdb/xyz/index-s2160p-v1-a1.m3u8', source: 'Movy Boise - 4K', quality: '4K', verified: true, latencyMs: 240, isHls: true },
      { url: 'https://moon.goldenkite.top/vd/xyz/index-s1080p-v1-a1.m3u8', source: 'Movy Miami - 1080p', quality: '1080p', verified: true, latencyMs: 250, isHls: true },
    ],
    'auto',
  );
  assert.equal(castleVsMovy[0].source, 'Movy Miami - 1080p', 'auto must pick crisp sweet-spot Movy 1080p (6.8Mbps) ahead of heavy 4K and blurry Castle 127KB/720p');
  assert.equal(castleVsMovy.find((s) => /Castle/.test(s.source))?.quality, '720p', 'Castle /720/ URL must be relabeled honestly to 720p');

  // Verify Castle TV & fast NetMirror outrank dead duplicate NetMirror and degraded results are not cached
  const fastNmScore = getSkySearchPriorityScore('com.netmirror.skystream', 0);
  const castleScore = getSkySearchPriorityScore('com.igris.repo.castletv', 2);
  const deadNmScore = getSkySearchPriorityScore('com.igris.repo.netmirror', 999);
  assert.ok(fastNmScore > deadNmScore && castleScore > deadNmScore, 'Dead duplicate com.igris.repo.netmirror must rank strictly below fast NetMirror & Castle TV');
  assert.equal(shouldCacheSearchSections([{ kind: 'extension', items: [1] }, { kind: 'extension', items: [2] }]), false, 'Must not cache degraded 2-extension result missing Tier-0 catalogs');
  assert.equal(shouldCacheSearchSections([{ kind: 'imdb', items: [1] }]), true, 'Should cache results containing Tier-0 IMDb catalog');
  assert.ok(PREINSTALLED_SKY_REPOS.length >= 7 && state.nuvioPlugins.length > 0, 'SkyStream repos (>=7) and Nuvio plugins (>0) must be populated');

  // Verify Wave 1 + Wave 2 planner expands far beyond old 16 cap, dedupes Wave 1 brands, and mode=all sweeps all eligible
  const defaultPlan = planSearchExtensions(state.extensions, { mode: 'default' });
  const allPlan = planSearchExtensions(state.extensions, { mode: 'all' });
  assert.ok(defaultPlan.wave1.length === 10 && defaultPlan.wave1.length + defaultPlan.wave2.length >= 30, 'Default search plan must cover >=30 SkyStream extensions (Wave 1=10 + Wave 2>=20)');
  assert.equal(new Set(defaultPlan.wave1.map((x) => x.brand)).size, defaultPlan.wave1.length, 'Wave 1 must show at most 1 shelf per brand');
  assert.ok(![...defaultPlan.wave1, ...defaultPlan.wave2].some((x) => x.ext.packageName === 'com.igris.repo.netmirror'), 'Dead duplicate com.igris.repo.netmirror must be excluded from search');
  assert.ok(allPlan.wave1.length + allPlan.wave2.length >= defaultPlan.wave1.length + defaultPlan.wave2.length, 'mode=all must cover at least as many extensions as default');

  // Verify balanced 1:1:1 Wave-1 ecosystem interleaving (no Nuvio-only dominance)
  const mixed = interleaveEcosystemTasks([
    { key: 'nuvio:a', priority: 1000 },
    { key: 'nuvio:b', priority: 900 },
    { key: 'nuvio:c', priority: 800 },
    { key: 'sky:netmirror', priority: 950 },
    { key: 'sky:castletv', priority: 850 },
    { key: 'stremio:mediafusion', priority: 700 },
  ]);
  assert.deepEqual(
    mixed.slice(0, 3).map((t) => detectStreamEcosystem(t.key)),
    ['skystream', 'nuvio', 'stremio'],
    'Wave 1 must interleave 1 SkyStream : 1 Nuvio : 1 Stremio',
  );

  // Verify HTML webpage URL rejection (ONE PIECE MoviesDrive bug) & IMDb ID sanitization (Cliff Booth #36408401 bug)
  assert.equal(isProbableHtmlPageUrl('https://new8.moviesdrive.cyou/one-piece-2026-season-2-hindi-dd5-1-english-netflix-series-480p-720p-1080p-web-dl-x264-esubs-complete-web-series/'), true, 'Must reject MoviesDrive HTML webpage URL');
  assert.equal(isProbableHtmlPageUrl('https://cdn.example.com/movie/index.m3u8?token=abc'), false, 'Must allow valid HLS stream URL');
  assert.equal(sanitizeImdbId('#36408401'), '', 'Must strip malformed non-tt IMDb ID');
  assert.equal(sanitizeImdbId('tt0903747'), 'tt0903747', 'Must preserve valid IMDb ID');

  // Verify v6.4.0 leaking provider & niche/torrent filtering
  assert.equal(shouldSkipStreamProvider({ key: 'stremio:pdc', name: 'Public Domain Cinema' }), true, 'Must skip Public Domain Cinema (with space)');
  assert.equal(shouldSkipStreamProvider({ key: 'sky:com.arranoust.torrentio', name: 'Torrentio', hasDebrid: false }), true, 'Must skip SkyStream Torrentio without Debrid');
  assert.equal(shouldSkipStreamProvider({ key: 'nuvio:torrentio', name: 'Torrentio', hasDebrid: false }), true, 'Must skip Nuvio Torrentio without Debrid');
  assert.equal(shouldSkipStreamProvider({ key: 'stremio:com.stremio.torrentio.addon', name: 'Torrentio', hasDebrid: true }), false, 'Must keep Torrentio when Debrid IS configured');
  assert.equal(shouldSkipStreamProvider({ key: 'sky:com.admin9526.dropdrive.dropdrive', name: 'DropDrive', isAnime: false }), true, 'Must skip DropDrive on general Hollywood titles');
  assert.equal(shouldSkipStreamProvider({ key: 'sky:com.arranoust.layarkaca', name: 'LayarKaca', isAnime: false }), true, 'Must skip LayarKaca on general Hollywood titles');
  assert.equal(shouldSkipStreamProvider({ key: 'sky:com.igris.repo.katdrama', name: 'Katdrama', isAnime: false, isAsianDrama: false }), true, 'Must skip KatDrama on non-Asian-drama titles');
  assert.equal(shouldSkipStreamProvider({ key: 'sky:com.igris.repo.anikage', name: 'Anikage', categories: ['Anime'], isAnime: false }), true, 'Must skip AniKage on non-anime titles');
  assert.equal(shouldSkipStreamProvider({ key: 'sky:com.igris.repo.anikage', name: 'Anikage', categories: ['Anime'], isAnime: true }), false, 'Must keep AniKage on anime titles');
  assert.equal(shouldSkipStreamProvider({ key: 'nuvio:movy', name: 'Movy' }), false, 'Must keep verified Movy provider');
  assert.equal(shouldSkipStreamProvider({ key: 'sky:dev.akash.stars.4khd', name: '4K HD' }), false, 'Must keep verified 4K HD SkyStream provider');

  console.log(
    `All AirBluem v3.9 tests passed! (ext: ${state.extensions.length}, nuvio: ${state.nuvioPlugins.length} across ${state.nuvioRepos.length} repos, addons: ${state.addons.length}, cs3Repos: ${CLOUDSTREAM_REPOS.length})`,
  );
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
