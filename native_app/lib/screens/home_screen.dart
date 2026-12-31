import 'dart:async';
import 'dart:convert';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:url_launcher/url_launcher.dart';
import '../models.dart';
import '../services/api_service.dart';
import '../services/store_service.dart';
import '../theme.dart';
import '../widgets/airbluem_branding.dart';
import '../widgets/ott_logos.dart';
import '../widgets/poster_card.dart';
import '../tv/app_focus.dart';
import 'details_screen.dart';

class HomeScreen extends StatefulWidget {
  final StoreService store;
  final VoidCallback onOpenSearch;
  const HomeScreen({super.key, required this.store, required this.onOpenSearch});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  final _heroPageCtrl = PageController();
  Timer? _heroTimer;
  int _heroIdx = 0;

  bool _loading = true;
  bool _ottLoading = false;
  String _activeOtt = 'all';
  String _activeLang = 'all';
  String _stateLabel = '';
  List<MediaItem> _dailyTop10 = [];
  List<MediaItem> _stateTrending = [];
  List<FeedSection> _homeShelves = [];
  List<FeedSection> _skyHomeShelves = [];
  List<FeedSection>? _ottShelves;
  List<MediaItem>? _langItems;
  RegionInfo? _detected;
  bool _showRegionBanner = true;
  final Map<String, List<FeedSection>> _ottCache = {};

  @override
  void initState() {
    super.initState();
    _activeLang = widget.store.settings.preferredCatalogLang;
    _boot();
    _heroTimer = Timer.periodic(const Duration(seconds: 6), (_) {
      if (!mounted || !_heroPageCtrl.hasClients) return;
      final slides = _currentHeroSlides();
      if (slides.length <= 1) return;
      final next = (_heroIdx + 1) % slides.length;
      _heroPageCtrl.animateToPage(next, duration: const Duration(milliseconds: 450), curve: Curves.easeOutCubic);
    });
  }

  @override
  void dispose() {
    _heroTimer?.cancel();
    _heroPageCtrl.dispose();
    super.dispose();
  }

  List<MediaItem> _currentHeroSlides() {
    final firstOtt = (_ottShelves != null && _ottShelves!.isNotEmpty) ? _ottShelves!.first.items : null;
    final firstHome = _homeShelves.isNotEmpty ? _homeShelves.first.items : <MediaItem>[];
    final source = firstOtt ?? _langItems ?? (_dailyTop10.isNotEmpty ? _dailyTop10 : firstHome);
    return source.take(8).toList();
  }

  static const _kHomeSwr = 'airbluem_home_swr_v6';

  Future<void> _restoreSwrSnapshot() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_kHomeSwr);
      if (raw == null || raw.isEmpty) return;
      final j = jsonDecode(raw) as Map<String, dynamic>;
      final top = (j['top10'] as List? ?? []).whereType<Map<String, dynamic>>().map(MediaItem.fromJson).toList();
      final st = (j['state'] as List? ?? []).whereType<Map<String, dynamic>>().map(MediaItem.fromJson).toList();
      final shelves = (j['shelves'] as List? ?? [])
          .whereType<Map<String, dynamic>>()
          .map((s) => FeedSection(
                title: (s['title'] ?? '').toString(),
                badge: s['badge']?.toString(),
                items: (s['items'] as List? ?? []).whereType<Map<String, dynamic>>().map(MediaItem.fromJson).toList(),
              ))
          .where((s) => s.items.isNotEmpty)
          .toList();
      if (mounted && (top.isNotEmpty || shelves.isNotEmpty)) {
        setState(() {
          _dailyTop10 = top;
          _stateTrending = st;
          _homeShelves = shelves;
          _stateLabel = (j['stateLabel'] ?? '').toString();
          _loading = false;
        });
      }
    } catch (_) {}
  }

  Future<void> _saveSwrSnapshot() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(
        _kHomeSwr,
        jsonEncode({
          'stateLabel': _stateLabel,
          'top10': _dailyTop10.take(10).map((e) => e.toJson()).toList(),
          'state': _stateTrending.take(18).map((e) => e.toJson()).toList(),
          'shelves': _homeShelves
              .take(6)
              .map((s) => {'title': s.title, 'badge': s.badge, 'items': s.items.take(16).map((e) => e.toJson()).toList()})
              .toList(),
        }),
      );
    } catch (_) {}
  }

  void _prewarmLikelyPlays() {
    final base = widget.store.settings.serverUrl;
    if (widget.store.history.isNotEmpty) {
      AirBluemApi.prewarmStreams(item: widget.store.history.first.item, serverUrl: base);
    }
    final slides = _currentHeroSlides();
    if (slides.isNotEmpty) {
      AirBluemApi.prewarmStreams(item: slides.first, serverUrl: base);
    }
  }

  Future<void> _boot() async {
    // Render cached Home instantaneously (<50ms SWR), then silently refresh live!
    await _restoreSwrSnapshot();
    if (_dailyTop10.isEmpty && _homeShelves.isEmpty) {
      setState(() => _loading = true);
    }
    var regionCode = widget.store.settings.preferredRegion;
    var stateLang = widget.store.settings.preferredStateLang;

    if (widget.store.settings.regionMode == 'auto' || regionCode.isEmpty) {
      final info = await AirBluemApi.detectRegion();
      _detected = info;
      regionCode = info.countryCode;
      if (stateLang.isEmpty && info.suggestedLang != 'en') stateLang = info.suggestedLang;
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
      _homeShelves = dash.homeShelves;
      _stateLabel = AirBluemApi.stateLabels[stateLang] ?? '';
      _loading = false;
    });
    unawaited(_saveSwrSnapshot());
    _prewarmLikelyPlays();

    // Load live SkyStream Main shelves (Castle TV, NetMirror, HiCine) asynchronously so Home isn't catalog/Nuvio only!
    unawaited(AirBluemApi.fetchSkyHomeShelves(widget.store.settings.serverUrl).then((shelves) {
      if (mounted && shelves.isNotEmpty) setState(() => _skyHomeShelves = shelves);
    }));

    if (_activeLang != 'all' && _langItems == null) {
      final l = await AirBluemApi.fetchLanguageFeed(_activeLang);
      if (mounted) setState(() => _langItems = l);
    }
  }

  Future<void> _selectOtt(OttPlatform plat) async {
    HapticFeedback.selectionClick();
    setState(() {
      _activeOtt = plat.id;
      _activeLang = 'all';
      _langItems = null;
      _heroIdx = 0;
    });
    if (_heroPageCtrl.hasClients) _heroPageCtrl.jumpToPage(0);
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
      ('pa', 'Punjabi'),
      ('ja', 'Japanese (Anime)'),
      ('ko', 'Korean'),
      ('en', 'English'),
    ];
    showModalBottomSheet(
      context: context,
      backgroundColor: const Color(0xF508080E),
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
                await widget.store.updateSettings(widget.store.settings.copyWith(preferredCatalogLang: l.$1));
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
    final slides = _currentHeroSlides();
    final activePlat = AirBluemApi.ottPlatforms.firstWhere((p) => p.id == _activeOtt, orElse: () => AirBluemApi.ottPlatforms.first);
    final showTitles = widget.store.settings.titlePosition != 'hidden';

    return AnimatedBuilder(
      animation: widget.store,
      builder: (_, __) => Scaffold(
        backgroundColor: AirBluemTheme.bg,
        body: RefreshIndicator(
          color: AirBluemTheme.primary,
          backgroundColor: AirBluemTheme.surface,
          onRefresh: _boot,
          child: CustomScrollView(
            physics: const BouncingScrollPhysics(parent: AlwaysScrollableScrollPhysics()),
            slivers: [
              SliverToBoxAdapter(child: _buildHeroCarousel(slides)),
              SliverToBoxAdapter(child: _buildOttStrip()),
              if (_loading)
                const SliverToBoxAdapter(
                  child: Padding(
                    padding: EdgeInsets.all(40),
                    child: Center(child: CircularProgressIndicator(color: AirBluemTheme.primary)),
                  ),
                )
              else ...[
                if (_showRegionBanner && _detected != null && _detected!.suggestedLang != 'en' && _activeOtt == 'all' && _activeLang == 'all')
                  SliverToBoxAdapter(
                    child: Container(
                      margin: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                      padding: const EdgeInsets.fromLTRB(14, 8, 8, 8),
                      decoration: AirBluemTheme.glassCard(radius: 14, borderColor: AirBluemTheme.primary.withValues(alpha: 0.35)),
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
                          IconButton(
                            icon: const Icon(Icons.close_rounded, size: 16, color: AirBluemTheme.textSubtle),
                            onPressed: () => setState(() => _showRegionBanner = false),
                          ),
                        ],
                      ),
                    ),
                  ),
                if (widget.store.history.isNotEmpty && _activeOtt == 'all' && _activeLang == 'all')
                  SliverToBoxAdapter(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 16),
                          child: Row(
                            children: [
                              const Text('Continue Watching', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: Colors.white)),
                              const Spacer(),
                              TextButton(
                                onPressed: widget.store.clearHistory,
                                child: const Text('Clear All', style: TextStyle(fontSize: 12, color: AirBluemTheme.textMuted)),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 8),
                        SizedBox(
                          height: 104,
                          child: ListView.separated(
                            scrollDirection: Axis.horizontal,
                            physics: const BouncingScrollPhysics(),
                            padding: const EdgeInsets.symmetric(horizontal: 16),
                            itemCount: widget.store.history.take(12).length,
                            separatorBuilder: (_, __) => const SizedBox(width: 12),
                            itemBuilder: (_, i) {
                              final h = widget.store.history[i];
                              return ContinueWatchingCard(
                                entry: h,
                                onTap: () => _openDetails(h.item),
                                onRemove: () => widget.store.removeHistoryItem(h.item.id),
                              );
                            },
                          ),
                        ),
                        const SizedBox(height: 22),
                      ],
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
                  for (final skyShelf in _skyHomeShelves)
                    SliverToBoxAdapter(
                      child: MediaShelf(
                        title: skyShelf.title,
                        badge: skyShelf.badge ?? 'SKY',
                        items: skyShelf.items,
                        showTitle: showTitles,
                        onSelect: _openDetails,
                        onViewAll: () => showViewAllGridModal(context, title: skyShelf.title, items: skyShelf.items, onSelect: _openDetails),
                      ),
                    ),
                  if (_stateTrending.isNotEmpty)
                    SliverToBoxAdapter(
                      child: MediaShelf(
                        title: 'Trending in ${_stateLabel.isNotEmpty ? _stateLabel : 'Your State'}',
                        badge: 'STATE',
                        items: _stateTrending,
                        showTitle: showTitles,
                        onSelect: _openDetails,
                        onViewAll: () => showViewAllGridModal(context, title: 'Trending in $_stateLabel', items: _stateTrending, onSelect: _openDetails),
                      ),
                    ),
                  for (final shelf in _homeShelves)
                    SliverToBoxAdapter(
                      child: MediaShelf(
                        title: shelf.title,
                        badge: shelf.badge,
                        items: shelf.items,
                        showTitle: showTitles,
                        onSelect: _openDetails,
                        onViewAll: () => showViewAllGridModal(context, title: shelf.title, items: shelf.items, onSelect: _openDetails),
                      ),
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
                          border: Border.all(color: Color(activePlat.colorValue).withValues(alpha: 0.55)),
                          color: Color(activePlat.colorValue).withValues(alpha: 0.14),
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
                      child: MediaShelf(
                        title: shelf.title,
                        badge: shelf.badge,
                        items: shelf.items,
                        showTitle: showTitles,
                        onSelect: _openDetails,
                        onViewAll: () => showViewAllGridModal(context, title: shelf.title, items: shelf.items, onSelect: _openDetails),
                      ),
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
                        itemBuilder: (_, i) => PosterCard(item: _langItems![i], showTitle: showTitles, onTap: () => _openDetails(_langItems![i])),
                      ),
                    ),
                  ),
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(16, 18, 16, 110),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Expanded(
                          child: Text(
                            'AirBluem does not host or store any media files.',
                            style: TextStyle(fontSize: 11.5, color: AirBluemTheme.textSubtle),
                          ),
                        ),
                        TextButton(
                          onPressed: () => showDisclaimerDialog(context),
                          child: const Text('Disclaimer', style: TextStyle(fontSize: 11.5, color: AirBluemTheme.primary)),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildHeroCarousel(List<MediaItem> slides) {
    final active = slides.isNotEmpty ? slides[_heroIdx.clamp(0, slides.length - 1)] : null;
    final saved = active != null && widget.store.isBookmarked(active.id);

    return SizedBox(
      height: 390,
      child: Stack(
        fit: StackFit.expand,
        children: [
          if (slides.isNotEmpty)
            PageView.builder(
              controller: _heroPageCtrl,
              itemCount: slides.length,
              onPageChanged: (i) => setState(() => _heroIdx = i),
              itemBuilder: (_, i) {
                final s = slides[i];
                final bg = s.bannerUrl.isNotEmpty ? s.bannerUrl : s.posterUrl;
                return bg.isNotEmpty
                    ? CachedNetworkImage(
                        imageUrl: bg,
                        fit: BoxFit.cover,
                        errorWidget: (_, __, ___) => Container(color: AirBluemTheme.bgElevated),
                      )
                    : Container(color: AirBluemTheme.bgElevated);
              },
            )
          else
            Container(color: AirBluemTheme.bgElevated),
          IgnorePointer(
            child: Container(
              decoration: const BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [Color(0xAA000000), Color(0x18000000), Color(0xBB000000), Color(0xFF000000)],
                ),
              ),
            ),
          ),
          if (widget.store.settings.qualityProfile != 'data_saver')
            const Positioned.fill(child: SakuraPetalRain(count: 8, opacity: 0.35)),
          SafeArea(
            child: Align(
              alignment: Alignment.topCenter,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 10, 10, 0),
                child: Row(
                  children: [
                    const AirBluemWordmark(fontSize: 20),
                    const Spacer(),
                    AirBluemFocusable(
                      borderRadius: BorderRadius.circular(999),
                      sakuraGlow: true,
                      onTap: _openLanguagePicker,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 7),
                        decoration: BoxDecoration(
                          color: Colors.black.withValues(alpha: 0.58),
                          borderRadius: BorderRadius.circular(999),
                          border: Border.all(color: AirBluemTheme.borderStrong),
                        ),
                        child: Row(
                          children: [
                            const Icon(Icons.public_rounded, size: 15, color: Colors.white),
                            const SizedBox(width: 5),
                            Text(_activeLang == 'all' ? 'Lang' : _activeLang.toUpperCase(), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: Colors.white)),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(width: 6),
                    AirBluemFocusable(
                      circle: true,
                      sakuraGlow: true,
                      onTap: () => launchUrl(Uri.parse('https://github.com/vyxiro/airbluem'), mode: LaunchMode.externalApplication),
                      child: const Padding(
                        padding: EdgeInsets.all(8),
                        child: Icon(Icons.code_rounded, color: Colors.white, size: 22),
                      ),
                    ),
                    const SizedBox(width: 4),
                    AirBluemFocusable(
                      circle: true,
                      sakuraGlow: true,
                      onTap: widget.onOpenSearch,
                      child: const Padding(
                        padding: EdgeInsets.all(8),
                        child: Icon(Icons.search_rounded, color: Colors.white, size: 22),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
          if (active != null)
            Positioned(
              left: 18,
              right: 18,
              bottom: 16,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    active.title.toUpperCase(),
                    maxLines: 2,
                    textAlign: TextAlign.center,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 25, fontWeight: FontWeight.w900, color: Colors.white, letterSpacing: 0.4),
                  ),
                  const SizedBox(height: 6),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      if (active.year != null)
                        Text('${active.year}', style: const TextStyle(fontSize: 12.5, color: AirBluemTheme.textMuted, fontWeight: FontWeight.w600)),
                      if (active.score != null && active.score! > 0) ...[
                        const SizedBox(width: 10),
                        const Icon(Icons.star_rounded, size: 14, color: AirBluemTheme.amber),
                        const SizedBox(width: 2),
                        Text(active.score!.toStringAsFixed(1), style: const TextStyle(fontSize: 12.5, color: Colors.white, fontWeight: FontWeight.w700)),
                      ],
                    ],
                  ),
                  const SizedBox(height: 12),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      AirBluemFocusable(
                        borderRadius: BorderRadius.circular(999),
                        sakuraGlow: true,
                        onTap: () {
                          HapticFeedback.lightImpact();
                          _openDetails(active);
                        },
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 10),
                          decoration: BoxDecoration(
                            gradient: AirBluemTheme.brandGradient,
                            borderRadius: BorderRadius.circular(999),
                            boxShadow: AirBluemFocus.sakuraGlow(focused: false, active: true),
                          ),
                          child: const Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(Icons.play_arrow_rounded, color: Colors.white, size: 20),
                              SizedBox(width: 6),
                              Text('Play Now', style: TextStyle(fontWeight: FontWeight.w800, color: Colors.white)),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      AirBluemFocusable(
                        borderRadius: BorderRadius.circular(999),
                        sakuraGlow: true,
                        onTap: () async {
                          await widget.store.toggleBookmark(active);
                          setState(() {});
                        },
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                          decoration: BoxDecoration(
                            color: Colors.black.withValues(alpha: 0.55),
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(color: AirBluemTheme.borderStrong),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(saved ? Icons.check_rounded : Icons.add_rounded, size: 18, color: Colors.white),
                              const SizedBox(width: 5),
                              Text(saved ? 'Saved' : 'List', style: const TextStyle(fontWeight: FontWeight.w700, color: Colors.white)),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                  if (slides.length > 1) ...[
                    const SizedBox(height: 10),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        for (var i = 0; i < slides.length; i++)
                          AnimatedContainer(
                            duration: const Duration(milliseconds: 220),
                            margin: const EdgeInsets.symmetric(horizontal: 3),
                            width: i == _heroIdx ? 18 : 6,
                            height: 5,
                            decoration: BoxDecoration(
                              borderRadius: BorderRadius.circular(99),
                              color: i == _heroIdx ? AirBluemTheme.primary : Colors.white30,
                            ),
                          ),
                      ],
                    ),
                  ],
                ],
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildOttStrip() {
    return SizedBox(
      height: 62,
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
          return AirBluemFocusable(
            borderRadius: BorderRadius.circular(15),
            sakuraGlow: true,
            onTap: () => _selectOtt(p),
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 200),
              padding: const EdgeInsets.symmetric(horizontal: 16),
              alignment: Alignment.center,
              decoration: AirBluemTheme.glassCard(
                radius: 15,
                borderColor: active ? c : AirBluemTheme.borderStrong,
                active: active,
              ),
              child: OttBrandLogoWidget(id: p.id),
            ),
          );
        },
      ),
    );
  }
}
