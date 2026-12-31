import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../models.dart';
import '../services/api_service.dart';
import '../services/store_service.dart';
import '../theme.dart';
import '../widgets/poster_card.dart';
import 'details_screen.dart';

class HomeScreen extends StatefulWidget {
  final StoreService store;
  final VoidCallback onOpenSearch;
  const HomeScreen({super.key, required this.store, required this.onOpenSearch});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  bool _loading = true;
  bool _ottLoading = false;
  String _activeOtt = 'all';
  String _activeLang = 'all';
  String _stateLabel = '';
  List<MediaItem> _dailyTop10 = [];
  List<MediaItem> _stateTrending = [];
  List<MediaItem> _regionalTrending = [];
  List<FeedSection> _homeShelves = [];
  List<FeedSection>? _ottShelves;
  List<MediaItem>? _langItems;
  RegionInfo? _detected;
  final Map<String, List<FeedSection>> _ottCache = {};

  @override
  void initState() {
    super.initState();
    _boot();
  }

  Future<void> _boot() async {
    setState(() => _loading = true);
    var regionCode = widget.store.settings.preferredRegion;
    var stateLang = widget.store.settings.preferredStateLang;

    if (widget.store.settings.regionMode == 'auto' || regionCode.isEmpty) {
      final info = await AirBluemApi.detectRegion();
      _detected = info;
      regionCode = info.countryCode;
      if (stateLang.isEmpty && info.suggestedLang != 'en') {
        stateLang = info.suggestedLang;
      }
      await widget.store.updateSettings(widget.store.settings.copyWith(
        detectedRegion: info.countryCode,
        detectedRegionName: info.countryName,
        detectedState: info.regionName,
        preferredRegion: widget.store.settings.preferredRegion.isEmpty ? info.countryCode : widget.store.settings.preferredRegion,
      ));
    }

    final dash = await AirBluemApi.fetchHomeDashboard(regionCode: regionCode, stateLang: stateLang);
    if (!mounted) return;
    setState(() {
      _dailyTop10 = dash.dailyTop10;
      _stateTrending = dash.stateTrending;
      _regionalTrending = dash.regionalTrending;
      _homeShelves = dash.homeShelves;
      _stateLabel = AirBluemApi.stateLabels[stateLang] ?? '';
      _loading = false;
    });
  }

  Future<void> _selectOtt(OttPlatform plat) async {
    setState(() {
      _activeOtt = plat.id;
      _activeLang = 'all';
      _langItems = null;
    });
    if (plat.id == 'all') {
      setState(() => _ottShelves = null);
      return;
    }
    final hit = _ottCache[plat.id];
    if (hit != null && hit.isNotEmpty) {
      setState(() {
        _ottShelves = hit;
        _ottLoading = false;
      });
      return;
    }
    setState(() {
      _ottLoading = true;
      _ottShelves = null;
    });
    final secs = await AirBluemApi.fetchOttRecommendations(plat);
    if (!mounted) return;
    if (secs.isNotEmpty) _ottCache[plat.id] = secs;
    setState(() {
      _ottShelves = secs;
      _ottLoading = false;
    });
  }

  void _openLanguagePicker() {
    const langs = [
      ('all', 'All Languages'),
      ('ml', 'Malayalam'),
      ('ta', 'Tamil'),
      ('te', 'Telugu'),
      ('hi', 'Hindi'),
      ('kn', 'Kannada'),
      ('bn', 'Bengali'),
      ('mr', 'Marathi'),
      ('ja', 'Japanese (Anime)'),
      ('en', 'English'),
    ];
    showModalBottomSheet(
      context: context,
      backgroundColor: const Color(0xF208080E),
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (ctx) => ListView(
        shrinkWrap: true,
        padding: const EdgeInsets.all(16),
        children: [
          const Padding(
            padding: EdgeInsets.only(bottom: 10),
            child: Text('Browse by Language', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: Colors.white)),
          ),
          for (final l in langs)
            ListTile(
              title: Text(l.$2, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600)),
              trailing: _activeLang == l.$1 ? const Icon(Icons.check_rounded, color: AirBluemTheme.primary) : null,
              onTap: () async {
                Navigator.pop(ctx);
                if (l.$1 == 'all') {
                  setState(() {
                    _activeLang = 'all';
                    _langItems = null;
                  });
                  return;
                }
                setState(() {
                  _activeLang = l.$1;
                  _activeOtt = 'all';
                  _ottShelves = null;
                  _ottLoading = true;
                });
                final list = await AirBluemApi.fetchLanguageFeed(l.$1);
                if (!mounted) return;
                setState(() {
                  _langItems = list;
                  _ottLoading = false;
                });
              },
            ),
        ],
      ),
    );
  }

  void _openDetails(MediaItem item) {
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => DetailsScreen(item: item, store: widget.store)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final firstOttItems = (_ottShelves != null && _ottShelves!.isNotEmpty) ? _ottShelves!.first.items : null;
    final firstHomeItems = _homeShelves.isNotEmpty ? _homeShelves.first.items : <MediaItem>[];
    final heroSource = firstOttItems ?? _langItems ?? (_dailyTop10.isNotEmpty ? _dailyTop10 : firstHomeItems);
    final hero = heroSource.isNotEmpty ? heroSource.first : null;
    final activePlat = AirBluemApi.ottPlatforms.firstWhere((p) => p.id == _activeOtt, orElse: () => AirBluemApi.ottPlatforms.first);

    return Scaffold(
      backgroundColor: AirBluemTheme.bg,
      body: RefreshIndicator(
        color: AirBluemTheme.primary,
        backgroundColor: AirBluemTheme.surface,
        onRefresh: _boot,
        child: CustomScrollView(
          physics: const BouncingScrollPhysics(parent: AlwaysScrollableScrollPhysics()),
          slivers: [
            SliverToBoxAdapter(
              child: _buildHero(hero),
            ),
            SliverToBoxAdapter(child: _buildOttStrip()),
            if (_loading)
              const SliverToBoxAdapter(
                child: Padding(
                  padding: EdgeInsets.all(40),
                  child: Center(child: CircularProgressIndicator(color: AirBluemTheme.primary)),
                ),
              )
            else ...[
              if (_detected != null && _detected!.suggestedLang != 'en' && _activeOtt == 'all' && _activeLang == 'all')
                SliverToBoxAdapter(
                  child: Container(
                    margin: const EdgeInsets.fromLTRB(16, 0, 16, 18),
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                    decoration: AirBluemTheme.glassCard(radius: 14, borderColor: AirBluemTheme.primary.withOpacity(0.35)),
                    child: Row(
                      children: [
                        const Icon(Icons.location_on_rounded, size: 16, color: AirBluemTheme.primary),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            'Detected ${_detected!.regionName.isNotEmpty ? '${_detected!.regionName}, ' : ''}${_detected!.countryName} · ${_detected!.suggestedAudio} prioritized',
                            style: const TextStyle(fontSize: 12, color: AirBluemTheme.textMuted, fontWeight: FontWeight.w600),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              if (widget.store.history.isNotEmpty && _activeOtt == 'all' && _activeLang == 'all')
                SliverToBoxAdapter(
                  child: MediaShelf(
                    title: 'Continue Watching',
                    badge: 'RESUME',
                    items: widget.store.history.map((e) => e.item).toList(),
                    onSelect: _openDetails,
                  ),
                ),
              if (_ottLoading)
                const SliverToBoxAdapter(
                  child: Padding(
                    padding: EdgeInsets.all(24),
                    child: Center(child: CircularProgressIndicator(color: AirBluemTheme.primary)),
                  ),
                ),
              if (_activeOtt == 'all' && _activeLang == 'all') ...[
                if (_dailyTop10.isNotEmpty)
                  SliverToBoxAdapter(
                    child: TopTenShelf(title: 'IMDb Daily Top 10', items: _dailyTop10, onSelect: _openDetails),
                  ),
                if (_stateTrending.isNotEmpty)
                  SliverToBoxAdapter(
                    child: MediaShelf(
                      title: 'Trending in ${_stateLabel.isNotEmpty ? _stateLabel : 'Your State'}',
                      badge: 'STATE',
                      items: _stateTrending,
                      onSelect: _openDetails,
                    ),
                  ),
                for (final shelf in _homeShelves)
                  SliverToBoxAdapter(
                    child: MediaShelf(title: shelf.title, badge: shelf.badge, items: shelf.items, onSelect: _openDetails),
                  ),
              ],
              if (_activeOtt != 'all' && _ottShelves != null && _ottShelves!.isNotEmpty) ...[
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: Color(activePlat.colorValue).withOpacity(0.55)),
                        color: Color(activePlat.colorValue).withOpacity(0.14),
                      ),
                      child: Text(
                        '${activePlat.label.toUpperCase()} RECOMMENDATIONS · IMDb-RANKED',
                        style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: Colors.white, letterSpacing: 0.6),
                      ),
                    ),
                  ),
                ),
                SliverToBoxAdapter(
                  child: TopTenShelf(
                    title: 'Top 10 Today on ${activePlat.label}',
                    items: _ottShelves!.expand((s) => s.items).toList(),
                    onSelect: _openDetails,
                  ),
                ),
                for (final shelf in _ottShelves!)
                  SliverToBoxAdapter(
                    child: MediaShelf(title: shelf.title, badge: shelf.badge, items: shelf.items, onSelect: _openDetails),
                  ),
              ],
              if (_activeLang != 'all' && _langItems != null)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                    child: GridView.builder(
                      shrinkWrap: true,
                      physics: const NeverScrollableScrollPhysics(),
                      gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
                        maxCrossAxisExtent: 150,
                        childAspectRatio: 0.56,
                        crossAxisSpacing: 12,
                        mainAxisSpacing: 14,
                      ),
                      itemCount: _langItems!.length,
                      itemBuilder: (_, i) => PosterCard(item: _langItems![i], onTap: () => _openDetails(_langItems![i])),
                    ),
                  ),
                ),
              const SliverToBoxAdapter(child: SizedBox(height: 100)),
            ],
          ],
        ),
      ),
    );
  }

  Widget _buildHero(MediaItem? hero) {
    final bg = hero?.bannerUrl.isNotEmpty == true ? hero!.bannerUrl : (hero?.posterUrl ?? '');
    return SizedBox(
      height: 360,
      child: Stack(
        fit: StackFit.expand,
        children: [
          if (bg.isNotEmpty)
            CachedNetworkImage(
              imageUrl: bg,
              fit: BoxFit.cover,
              errorWidget: (_, __, ___) => Container(color: AirBluemTheme.bgElevated),
            )
          else
            Container(color: AirBluemTheme.bgElevated),
          Container(
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [Color(0x99000000), Color(0x11000000), Color(0xBB000000), Color(0xFF000000)],
              ),
            ),
          ),
          SafeArea(
            child: Align(
              alignment: Alignment.topCenter,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
                child: Row(
                  children: [
                    RichText(
                      text: const TextSpan(
                        style: TextStyle(fontSize: 22, fontWeight: FontWeight.w900, letterSpacing: -0.5),
                        children: [
                          TextSpan(text: 'Air', style: TextStyle(color: Colors.white)),
                          TextSpan(text: 'Bluem', style: TextStyle(color: AirBluemTheme.primary)),
                        ],
                      ),
                    ),
                    const Spacer(),
                    InkWell(
                      onTap: _openLanguagePicker,
                      borderRadius: BorderRadius.circular(999),
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 7),
                        decoration: BoxDecoration(
                          color: Colors.black.withOpacity(0.55),
                          borderRadius: BorderRadius.circular(999),
                          border: Border.all(color: AirBluemTheme.borderStrong),
                        ),
                        child: Row(
                          children: [
                            const Icon(Icons.public_rounded, size: 15, color: Colors.white),
                            const SizedBox(width: 5),
                            Text(
                              _activeLang == 'all' ? 'Lang' : _activeLang.toUpperCase(),
                              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: Colors.white),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    IconButton(
                      onPressed: () => launchUrl(Uri.parse('https://github.com/vyxiro/airbluem'), mode: LaunchMode.externalApplication),
                      icon: const Icon(Icons.code_rounded, color: Colors.white),
                      tooltip: 'GitHub',
                    ),
                    IconButton(
                      onPressed: widget.onOpenSearch,
                      icon: const Icon(Icons.search_rounded, color: Colors.white),
                    ),
                  ],
                ),
              ),
            ),
          ),
          if (hero != null)
            Positioned(
              left: 18,
              right: 18,
              bottom: 18,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.center,
                children: [
                  Text(
                    hero.title.toUpperCase(),
                    maxLines: 2,
                    textAlign: TextAlign.center,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w900, color: Colors.white, letterSpacing: 0.4),
                  ),
                  const SizedBox(height: 8),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      if (hero.year != null)
                        Text('${hero.year}', style: const TextStyle(fontSize: 12.5, color: AirBluemTheme.textMuted, fontWeight: FontWeight.w600)),
                      if (hero.score != null && hero.score! > 0) ...[
                        const SizedBox(width: 10),
                        const Icon(Icons.star_rounded, size: 14, color: AirBluemTheme.amber),
                        const SizedBox(width: 2),
                        Text(hero.score!.toStringAsFixed(1), style: const TextStyle(fontSize: 12.5, color: Colors.white, fontWeight: FontWeight.w700)),
                      ],
                    ],
                  ),
                  const SizedBox(height: 12),
                  ElevatedButton.icon(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AirBluemTheme.primary,
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 11),
                      shape: const StadiumBorder(),
                    ),
                    onPressed: () => _openDetails(hero),
                    icon: const Icon(Icons.play_arrow_rounded),
                    label: const Text('Play Now', style: TextStyle(fontWeight: FontWeight.w800)),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildOttStrip() {
    return SizedBox(
      height: 60,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        physics: const BouncingScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 14),
        itemCount: AirBluemApi.ottPlatforms.length,
        separatorBuilder: (_, __) => const SizedBox(width: 10),
        itemBuilder: (_, i) {
          final p = AirBluemApi.ottPlatforms[i];
          final active = _activeOtt == p.id;
          final c = Color(p.colorValue);
          return GestureDetector(
            onTap: () => _selectOtt(p),
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 200),
              padding: const EdgeInsets.symmetric(horizontal: 16),
              alignment: Alignment.center,
              decoration: AirBluemTheme.glassCard(
                radius: 14,
                borderColor: active ? c : AirBluemTheme.borderStrong,
                active: active,
              ),
              child: Text(
                p.label,
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w900,
                  color: active ? Colors.white : c,
                  letterSpacing: 0.2,
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}
