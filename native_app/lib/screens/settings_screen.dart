import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';
import '../services/api_service.dart';
import '../services/store_service.dart';
import '../theme.dart';
import '../widgets/airbluem_branding.dart';

class SettingsScreen extends StatefulWidget {
  final StoreService store;
  const SettingsScreen({super.key, required this.store});

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  final _addonCtrl = TextEditingController();
  final _debridCtrl = TextEditingController();
  final _dohUrlCtrl = TextEditingController();
  final _serverUrlCtrl = TextEditingController();
  String _dohStatus = '';
  bool _testingDoh = false;
  bool _detectingRegion = false;
  String _repoTab = 'sky'; // sky | cs3 | nuvio
  ({int skyCount, int nuvioCount, int csCount, int addonCount, List<String> skyNames})? _liveRepoStats;

  @override
  void initState() {
    super.initState();
    _debridCtrl.text = widget.store.settings.debridApiKey;
    _dohUrlCtrl.text = widget.store.settings.dohCustomUrl;
    _serverUrlCtrl.text = widget.store.settings.serverUrl;
    _loadLiveRepoStats();
  }

  Future<void> _loadLiveRepoStats() async {
    final stats = await AirBluemApi.fetchInstalledRepos(widget.store.settings.serverUrl);
    if (mounted && stats != null) setState(() => _liveRepoStats = stats);
  }

  @override
  void dispose() {
    _addonCtrl.dispose();
    _debridCtrl.dispose();
    _dohUrlCtrl.dispose();
    _serverUrlCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: widget.store,
      builder: (_, __) {
        final s = widget.store.settings;
        return Scaffold(
          backgroundColor: AirBluemTheme.bg,
          appBar: AppBar(title: const Text('Settings', style: TextStyle(fontWeight: FontWeight.w900))),
          body: ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 110),
            physics: const BouncingScrollPhysics(),
            children: [
              _section('1. Playback Quality & Orientation (libmpv 4K HDR)'),
              _card(Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Wrap(
                    spacing: 8,
                    children: [
                      for (final q in [('tv_hq', 'TV 4K HDR'), ('auto', 'Auto (Fast)'), ('data_saver', 'Lite TV')])
                        ChoiceChip(
                          label: Text(q.$2),
                          selected: s.qualityProfile == q.$1,
                          selectedColor: AirBluemTheme.primary,
                          backgroundColor: AirBluemTheme.surface2,
                          onSelected: (_) => widget.store.updateSettings(s.copyWith(qualityProfile: q.$1)),
                        ),
                    ],
                  ),
                  const Divider(color: AirBluemTheme.border, height: 22),
                  const Text('Default Player Orientation', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: Colors.white)),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    children: [
                      for (final o in [('auto', 'Auto'), ('portrait', 'Portrait'), ('landscape', 'Landscape')])
                        ChoiceChip(
                          label: Text(o.$2),
                          selected: s.defaultOrientation == o.$1,
                          selectedColor: AirBluemTheme.secondary,
                          backgroundColor: AirBluemTheme.surface2,
                          onSelected: (_) => widget.store.updateSettings(s.copyWith(defaultOrientation: o.$1)),
                        ),
                    ],
                  ),
                  const Divider(color: AirBluemTheme.border, height: 22),
                  const Text('Default Playback Speed', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: Colors.white)),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 6,
                    children: [
                      for (final spd in [0.75, 1.0, 1.25, 1.5, 2.0])
                        ChoiceChip(
                          label: Text('${spd}x', style: const TextStyle(fontSize: 11.5)),
                          selected: (s.defaultPlaybackSpeed - spd).abs() < 0.01,
                          selectedColor: AirBluemTheme.primary,
                          backgroundColor: AirBluemTheme.surface2,
                          onSelected: (_) => widget.store.updateSettings(s.copyWith(defaultPlaybackSpeed: spd)),
                        ),
                    ],
                  ),
                ],
              )),

              _section('2. Audio & Subtitles'),
              _card(Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('Preferred Audio Language', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: Colors.white)),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      for (final lang in ['Original', 'Malayalam', 'Tamil', 'Telugu', 'Hindi', 'English', 'Japanese', 'Korean'])
                        ChoiceChip(
                          label: Text(lang, style: const TextStyle(fontSize: 11.5)),
                          selected: s.preferredAudioLang == lang,
                          selectedColor: AirBluemTheme.primary,
                          backgroundColor: AirBluemTheme.surface2,
                          onSelected: (_) => widget.store.updateSettings(s.copyWith(preferredAudioLang: lang)),
                        ),
                    ],
                  ),
                  const Divider(color: AirBluemTheme.border, height: 22),
                  DropdownButtonFormField<String>(
                    initialValue: const ['en', 'ml', 'ta', 'te', 'hi', 'kn', 'ja', 'ko'].contains(s.preferredSubLang) ? s.preferredSubLang : 'en',
                    dropdownColor: AirBluemTheme.surface,
                    decoration: const InputDecoration(labelText: 'Preferred Subtitle Language', isDense: true, border: OutlineInputBorder()),
                    items: const [
                      DropdownMenuItem(value: 'en', child: Text('English')),
                      DropdownMenuItem(value: 'ml', child: Text('Malayalam')),
                      DropdownMenuItem(value: 'ta', child: Text('Tamil')),
                      DropdownMenuItem(value: 'te', child: Text('Telugu')),
                      DropdownMenuItem(value: 'hi', child: Text('Hindi')),
                      DropdownMenuItem(value: 'kn', child: Text('Kannada')),
                      DropdownMenuItem(value: 'ja', child: Text('Japanese')),
                      DropdownMenuItem(value: 'ko', child: Text('Korean')),
                    ],
                    onChanged: (v) => widget.store.updateSettings(s.copyWith(preferredSubLang: v ?? 'en')),
                  ),
                  const SizedBox(height: 12),
                  const Text('Subtitle Color', style: TextStyle(fontSize: 12.5, color: AirBluemTheme.textMuted)),
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 8,
                    children: [
                      for (final col in [('#FFFFFF', 'White'), ('#FDE047', 'Yellow'), ('#7DD3FC', 'Cyan')])
                        ChoiceChip(
                          label: Text(col.$2, style: const TextStyle(fontSize: 11.5)),
                          selected: s.subColor.toUpperCase() == col.$1,
                          selectedColor: AirBluemTheme.secondary,
                          backgroundColor: AirBluemTheme.surface2,
                          onSelected: (_) => widget.store.updateSettings(s.copyWith(subColor: col.$1)),
                        ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Text('Subtitle Size (${s.subFontSize.round()}px)', style: const TextStyle(fontSize: 12.5, color: AirBluemTheme.textMuted)),
                  Slider(
                    min: 14,
                    max: 34,
                    divisions: 10,
                    activeColor: AirBluemTheme.primary,
                    value: s.subFontSize.clamp(14, 34),
                    onChanged: (v) => widget.store.updateSettings(s.copyWith(subFontSize: v)),
                  ),
                  Text('Subtitle Background (${(s.subBgOpacity * 100).round()}%)', style: const TextStyle(fontSize: 12.5, color: AirBluemTheme.textMuted)),
                  Slider(
                    min: 0,
                    max: 1,
                    divisions: 10,
                    activeColor: AirBluemTheme.secondary,
                    value: s.subBgOpacity.clamp(0, 1),
                    onChanged: (v) => widget.store.updateSettings(s.copyWith(subBgOpacity: v)),
                  ),
                ],
              )),

              _section('3. Region & State Priority'),
              _card(Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    activeThumbColor: AirBluemTheme.primary,
                    title: const Text('Auto-detect region from IP', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700)),
                    subtitle: Text(
                      s.detectedRegion.isNotEmpty
                          ? 'Detected: ${s.detectedState.isNotEmpty ? '${s.detectedState}, ' : ''}${s.detectedRegionName} (${s.detectedRegion})'
                          : 'Tap Detect to refresh',
                      style: const TextStyle(fontSize: 12, color: AirBluemTheme.textMuted),
                    ),
                    value: s.regionMode == 'auto',
                    onChanged: (v) => widget.store.updateSettings(s.copyWith(regionMode: v ? 'auto' : 'manual')),
                  ),
                  Align(
                    alignment: Alignment.centerLeft,
                    child: OutlinedButton.icon(
                      onPressed: _detectingRegion
                          ? null
                          : () async {
                              setState(() => _detectingRegion = true);
                              final info = await AirBluemApi.detectRegion();
                              await widget.store.updateSettings(s.copyWith(
                                detectedRegion: info.countryCode,
                                detectedRegionName: info.countryName,
                                detectedState: info.regionName,
                              ));
                              if (mounted) setState(() => _detectingRegion = false);
                            },
                      icon: _detectingRegion
                          ? const SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2, color: AirBluemTheme.primary))
                          : const Icon(Icons.my_location_rounded, size: 16),
                      label: Text(_detectingRegion ? 'Detecting…' : 'Detect Region Now'),
                    ),
                  ),
                  const SizedBox(height: 10),
                  DropdownButtonFormField<String>(
                    initialValue: const ['', 'ml', 'ta', 'te', 'hi', 'kn', 'bn', 'mr', 'ja'].contains(s.preferredStateLang) ? s.preferredStateLang : '',
                    dropdownColor: AirBluemTheme.surface,
                    decoration: const InputDecoration(labelText: 'State / Regional Priority', border: OutlineInputBorder()),
                    items: const [
                      DropdownMenuItem(value: '', child: Text('Auto (From IP State)')),
                      DropdownMenuItem(value: 'ml', child: Text('Kerala · Malayalam')),
                      DropdownMenuItem(value: 'ta', child: Text('Tamil Nadu · Tamil')),
                      DropdownMenuItem(value: 'te', child: Text('Telangana/AP · Telugu')),
                      DropdownMenuItem(value: 'kn', child: Text('Karnataka · Kannada')),
                      DropdownMenuItem(value: 'hi', child: Text('All India · Hindi')),
                      DropdownMenuItem(value: 'bn', child: Text('West Bengal · Bengali')),
                      DropdownMenuItem(value: 'mr', child: Text('Maharashtra · Marathi')),
                      DropdownMenuItem(value: 'ja', child: Text('Japan · Anime')),
                    ],
                    onChanged: (v) => widget.store.updateSettings(s.copyWith(preferredStateLang: v ?? '')),
                  ),
                ],
              )),

              _section('4. Network Fix (Encrypted DNS)'),
              _card(Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    activeThumbColor: AirBluemTheme.primary,
                    title: const Text('Encrypted DNS (Cloudflare / Quad9)', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700)),
                    subtitle: const Text('Helps bypass ISP blocks on Jio / Airtel Wi-Fi', style: TextStyle(fontSize: 12, color: AirBluemTheme.textMuted)),
                    value: s.dohEnabled,
                    onChanged: (v) => widget.store.updateSettings(s.copyWith(dohEnabled: v)),
                  ),
                  Row(
                    children: [
                      Expanded(
                        child: DropdownButtonFormField<String>(
                          initialValue: const ['cloudflare', 'google', 'quad9', 'adguard', 'custom'].contains(s.dohProvider) ? s.dohProvider : 'cloudflare',
                          dropdownColor: AirBluemTheme.surface,
                          decoration: const InputDecoration(isDense: true, border: OutlineInputBorder()),
                          items: const [
                            DropdownMenuItem(value: 'cloudflare', child: Text('Cloudflare DoH')),
                            DropdownMenuItem(value: 'google', child: Text('Google DoH')),
                            DropdownMenuItem(value: 'quad9', child: Text('Quad9 DoH')),
                            DropdownMenuItem(value: 'adguard', child: Text('AdGuard DoH')),
                            DropdownMenuItem(value: 'custom', child: Text('Custom DoH')),
                          ],
                          onChanged: (v) => widget.store.updateSettings(s.copyWith(dohProvider: v ?? 'cloudflare')),
                        ),
                      ),
                      const SizedBox(width: 8),
                      OutlinedButton(
                        onPressed: _testingDoh
                            ? null
                            : () async {
                                setState(() {
                                  _testingDoh = true;
                                  _dohStatus = 'Checking…';
                                });
                                final ok = await AirBluemApi.testDohConnection(s.dohProvider, s.dohCustomUrl);
                                if (mounted) {
                                  setState(() {
                                    _testingDoh = false;
                                    _dohStatus = ok ? 'Reachable ✓' : 'Blocked / Timeout';
                                  });
                                }
                              },
                        child: Text(_testingDoh ? '…' : 'Test'),
                      ),
                    ],
                  ),
                  if (_dohStatus.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.only(top: 6),
                      child: Text(_dohStatus, style: const TextStyle(fontSize: 12, color: AirBluemTheme.textMuted)),
                    ),
                  if (s.dohProvider == 'custom') ...[
                    const SizedBox(height: 10),
                    TextField(
                      controller: _dohUrlCtrl,
                      style: const TextStyle(color: Colors.white, fontSize: 12.5),
                      decoration: const InputDecoration(hintText: 'https://dns.example.com/dns-query', isDense: true, border: OutlineInputBorder()),
                      onChanged: (v) => widget.store.updateSettings(s.copyWith(dohCustomUrl: v.trim())),
                    ),
                  ],
                ],
              )),

              _section('5. Display & Privacy'),
              _card(Column(
                children: [
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    activeThumbColor: AirBluemTheme.primary,
                    title: const Text('Crisp Picture Mode (libmpv)', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w600)),
                    subtitle: const Text('Subtle contrast & saturation boost for sharp 480p/720p/1080p', style: TextStyle(fontSize: 12, color: AirBluemTheme.textMuted)),
                    value: s.crispEnhancer,
                    onChanged: (v) => widget.store.updateSettings(s.copyWith(crispEnhancer: v)),
                  ),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    activeThumbColor: AirBluemTheme.primary,
                    title: const Text('Show Titles Under Posters', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w600)),
                    value: s.titlePosition != 'hidden',
                    onChanged: (v) => widget.store.updateSettings(s.copyWith(titlePosition: v ? 'below' : 'hidden')),
                  ),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    activeThumbColor: AirBluemTheme.primary,
                    title: const Text('Auto-Play Next Episode', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w600)),
                    value: s.autoPlayNext,
                    onChanged: (v) => widget.store.updateSettings(s.copyWith(autoPlayNext: v)),
                  ),
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.delete_outline_rounded, color: AirBluemTheme.danger),
                    title: const Text('Clear Watch History', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w600)),
                    trailing: Text('${widget.store.history.length}', style: const TextStyle(color: AirBluemTheme.textMuted)),
                    onTap: widget.store.clearHistory,
                  ),
                ],
              )),

              _section('6. Advanced · Debrid, .cs3 Repos & Custom Addons'),
              _card(Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('Optional Debrid Boost', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: Colors.white)),
                  const SizedBox(height: 8),
                  DropdownButtonFormField<String>(
                    initialValue: const ['none', 'realdebrid', 'torbox', 'alldebrid', 'premiumize'].contains(s.debridProvider) ? s.debridProvider : 'none',
                    dropdownColor: AirBluemTheme.surface,
                    decoration: const InputDecoration(isDense: true, border: OutlineInputBorder()),
                    items: const [
                      DropdownMenuItem(value: 'none', child: Text('None (Free HTTP)')),
                      DropdownMenuItem(value: 'realdebrid', child: Text('Real-Debrid')),
                      DropdownMenuItem(value: 'torbox', child: Text('TorBox')),
                      DropdownMenuItem(value: 'alldebrid', child: Text('AllDebrid')),
                      DropdownMenuItem(value: 'premiumize', child: Text('Premiumize')),
                    ],
                    onChanged: (v) => widget.store.updateSettings(s.copyWith(debridProvider: v ?? 'none')),
                  ),
                  if (s.debridProvider != 'none') ...[
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        Expanded(
                          child: TextField(
                            controller: _debridCtrl,
                            obscureText: true,
                            style: const TextStyle(color: Colors.white, fontSize: 13),
                            decoration: const InputDecoration(hintText: 'Debrid API Key', border: OutlineInputBorder(), isDense: true),
                            onSubmitted: (v) => widget.store.updateSettings(s.copyWith(debridApiKey: v.trim())),
                          ),
                        ),
                        const SizedBox(width: 8),
                        ElevatedButton(
                          style: ElevatedButton.styleFrom(backgroundColor: AirBluemTheme.primary),
                          onPressed: () {
                            widget.store.updateSettings(s.copyWith(debridApiKey: _debridCtrl.text.trim()));
                            ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Debrid key saved')));
                          },
                          child: const Text('Save', style: TextStyle(color: Colors.white)),
                        ),
                      ],
                    ),
                  ],
                  const Divider(color: AirBluemTheme.border, height: 22),
                  const Text('Backend Server URL', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: Colors.white)),
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _serverUrlCtrl,
                          style: const TextStyle(color: Colors.white, fontSize: 12.5),
                          decoration: const InputDecoration(hintText: 'https://cinehole.onrender.com', border: OutlineInputBorder(), isDense: true),
                        ),
                      ),
                      const SizedBox(width: 8),
                      TextButton(
                        onPressed: () {
                          final v = _serverUrlCtrl.text.trim();
                          if (v.startsWith('http')) {
                            widget.store.updateSettings(s.copyWith(serverUrl: v));
                            ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Server URL saved')));
                          }
                        },
                        child: const Text('Save'),
                      ),
                      IconButton(
                        tooltip: 'Reset Default',
                        onPressed: () {
                          const def = 'https://cinehole.onrender.com';
                          _serverUrlCtrl.text = def;
                          widget.store.updateSettings(s.copyWith(serverUrl: def));
                        },
                        icon: const Icon(Icons.restore_rounded, size: 18, color: AirBluemTheme.textMuted),
                      ),
                    ],
                  ),
                  const Divider(color: AirBluemTheme.border, height: 22),
                  const Text('Extensions & Repositories Directory', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800, color: Colors.white)),
                  const SizedBox(height: 4),
                  Text(
                    _liveRepoStats != null
                        ? 'Live: ${_liveRepoStats!.skyCount} SkyStream · ${_liveRepoStats!.nuvioCount} Nuvio · ${_liveRepoStats!.csCount} CloudStream · ${_liveRepoStats!.addonCount} Stremio'
                        : 'All verified SkyStream, CloudStream & Nuvio JSON feeds (tap copy icon)',
                    style: const TextStyle(fontSize: 11.5, color: AirBluemTheme.success),
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      ChoiceChip(
                        label: Text('SkyStream (${AirBluemApi.skyRepos.length})', style: const TextStyle(fontSize: 11.5)),
                        selected: _repoTab == 'sky',
                        selectedColor: AirBluemTheme.primary,
                        backgroundColor: AirBluemTheme.surface2,
                        onSelected: (_) => setState(() => _repoTab = 'sky'),
                      ),
                      ChoiceChip(
                        label: Text('CloudStream (${AirBluemApi.cs3Repos.length})', style: const TextStyle(fontSize: 11.5)),
                        selected: _repoTab == 'cs3',
                        selectedColor: AirBluemTheme.primary,
                        backgroundColor: AirBluemTheme.surface2,
                        onSelected: (_) => setState(() => _repoTab = 'cs3'),
                      ),
                      ChoiceChip(
                        label: Text('Nuvio (${AirBluemApi.nuvioRepos.length})', style: const TextStyle(fontSize: 11.5)),
                        selected: _repoTab == 'nuvio',
                        selectedColor: AirBluemTheme.primary,
                        backgroundColor: AirBluemTheme.surface2,
                        onSelected: (_) => setState(() => _repoTab = 'nuvio'),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  if (_repoTab == 'sky' && _liveRepoStats != null && _liveRepoStats!.skyNames.isNotEmpty) ...[
                    const Text('Active SkyStream Providers (Live)', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: AirBluemTheme.secondary)),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 5,
                      runSpacing: 5,
                      children: [
                        for (final name in _liveRepoStats!.skyNames.take(28))
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                            decoration: BoxDecoration(
                              color: AirBluemTheme.surface2,
                              borderRadius: BorderRadius.circular(6),
                              border: Border.all(color: AirBluemTheme.border),
                            ),
                            child: Text(name, style: const TextStyle(fontSize: 10.5, color: Colors.white70)),
                          ),
                      ],
                    ),
                    const SizedBox(height: 10),
                  ],
                  if (_repoTab == 'cs3')
                    const Padding(
                      padding: EdgeInsets.only(bottom: 6),
                      child: Text(
                        'Note: .cs3 repos use CloudStream Android/Kotlin DEX bytecode — copy URLs below for CloudStream/Android DEX clients. SkyStream (.sky) & Nuvio (.js) run live across all platforms.',
                        style: TextStyle(fontSize: 11, color: AirBluemTheme.textSubtle),
                      ),
                    ),
                  for (final r in _repoTab == 'sky'
                      ? AirBluemApi.skyRepos
                      : _repoTab == 'nuvio'
                          ? AirBluemApi.nuvioRepos
                          : AirBluemApi.cs3Repos)
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text(r.name, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 13)),
                      subtitle: Text('${r.shortcode} · ${r.languages.join(', ')}', style: const TextStyle(fontSize: 11.5, color: AirBluemTheme.textMuted)),
                      trailing: IconButton(
                        icon: const Icon(Icons.copy_rounded, size: 18, color: AirBluemTheme.secondary),
                        onPressed: () {
                          Clipboard.setData(ClipboardData(text: r.url));
                          ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Copied ${r.name} URL')));
                        },
                      ),
                    ),
                  const Divider(color: AirBluemTheme.border, height: 22),
                  const Text('Custom Stremio Addons', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: Colors.white)),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _addonCtrl,
                          style: const TextStyle(color: Colors.white, fontSize: 13),
                          decoration: const InputDecoration(hintText: 'https://addon.example.com/manifest.json', hintStyle: TextStyle(color: AirBluemTheme.textSubtle, fontSize: 12)),
                        ),
                      ),
                      IconButton(
                        icon: const Icon(Icons.add_circle_rounded, color: AirBluemTheme.primary),
                        onPressed: () {
                          final u = _addonCtrl.text.trim();
                          if (u.startsWith('http')) {
                            widget.store.updateSettings(s.copyWith(customAddons: [...s.customAddons, u]));
                            _addonCtrl.clear();
                          }
                        },
                      ),
                    ],
                  ),
                  for (final u in s.customAddons)
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text(u, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: AirBluemTheme.textMuted)),
                      trailing: IconButton(
                        icon: const Icon(Icons.delete_outline_rounded, size: 18, color: AirBluemTheme.danger),
                        onPressed: () => widget.store.updateSettings(s.copyWith(customAddons: s.customAddons.where((x) => x != u).toList())),
                      ),
                    ),
                ],
              )),

              _section('About AirBluem Native v6.1.1'),
              _card(Column(
                children: [
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.code_rounded, color: AirBluemTheme.primary),
                    title: const Text('GitHub Repository & Releases', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w600)),
                    onTap: () => launchUrl(Uri.parse('https://github.com/vyxiro/airbluem'), mode: LaunchMode.externalApplication),
                  ),
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.public_rounded, color: AirBluemTheme.secondary),
                    title: const Text('Web App (cinehole.onrender.com)', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w600)),
                    onTap: () => launchUrl(Uri.parse('https://cinehole.onrender.com/home'), mode: LaunchMode.externalApplication),
                  ),
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.gavel_rounded, color: AirBluemTheme.textMuted),
                    title: const Text('Disclaimer', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w600)),
                    onTap: () => showDisclaimerDialog(context),
                  ),
                ],
              )),
            ],
          ),
        );
      },
    );
  }

  Widget _section(String title) => Padding(
        padding: const EdgeInsets.fromLTRB(4, 14, 4, 8),
        child: Text(title, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700, color: AirBluemTheme.textMuted)),
      );

  Widget _card(Widget child) => Container(
        padding: const EdgeInsets.all(14),
        decoration: AirBluemTheme.glassCard(radius: 16),
        child: child,
      );
}
