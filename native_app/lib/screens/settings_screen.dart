import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';
import '../services/api_service.dart';
import '../services/store_service.dart';
import '../theme.dart';

class SettingsScreen extends StatefulWidget {
  final StoreService store;
  const SettingsScreen({super.key, required this.store});

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  final _addonCtrl = TextEditingController();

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
              _section('Region & State Priority'),
              _card(Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    activeColor: AirBluemTheme.primary,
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
                  const SizedBox(height: 8),
                  DropdownButtonFormField<String>(
                    value: ['','ml','ta','te','hi','kn','bn','mr','ja'].contains(s.preferredStateLang) ? s.preferredStateLang : '',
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
              _section('Playback Quality (libmpv 4K HDR)'),
              _card(Wrap(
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
              )),
              _section('CloudStream (.cs3) Repositories'),
              _card(Column(
                children: [
                  for (final r in AirBluemApi.cs3Repos)
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text(r.name, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 13.5)),
                      subtitle: Text('${r.shortcode} · ${r.languages.join(', ')}', style: const TextStyle(fontSize: 11.5, color: AirBluemTheme.textMuted)),
                      trailing: IconButton(
                        icon: const Icon(Icons.copy_rounded, size: 18, color: AirBluemTheme.secondary),
                        onPressed: () {
                          Clipboard.setData(ClipboardData(text: r.url));
                          ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Copied ${r.name} URL')));
                        },
                      ),
                    ),
                ],
              )),
              _section('Custom Stremio Stream Addons'),
              _card(Column(
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _addonCtrl,
                          style: const TextStyle(color: Colors.white, fontSize: 13),
                          decoration: const InputDecoration(
                            hintText: 'https://addon.example.com/manifest.json',
                            hintStyle: TextStyle(color: AirBluemTheme.textSubtle, fontSize: 12),
                          ),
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
              _section('About AirBluem Native v5.0'),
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
