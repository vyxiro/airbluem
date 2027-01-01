import 'dart:async';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import '../models.dart';
import '../services/api_service.dart';
import '../services/store_service.dart';
import '../theme.dart';
import '../tv/app_focus.dart';
import '../widgets/poster_card.dart';
import 'details_screen.dart';
import 'player_screen.dart';

class SearchScreen extends StatefulWidget {
  final StoreService store;
  const SearchScreen({super.key, required this.store});

  @override
  State<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends State<SearchScreen> {
  final _ctrl = TextEditingController();
  StreamSubscription<List<FeedSection>>? _searchSub;
  StreamSubscription<List<StreamSource>>? _topStreamSub;
  String _topMatchId = '';
  List<StreamSource> _topStreams = [];
  bool _topStreamsLoading = false;
  String _topStreamsPhase = '';
  bool _loading = false;
  int? _year;
  String _lang = '';
  String _providerFilter = 'all'; // all | imdb | castle | netmirror | anime
  String _searchMode = 'default'; // default | all
  int _searchedCount = 0;
  int _plannedTotal = 0;
  int _searchWave = 1;
  List<FeedSection> _sections = [];

  @override
  void dispose() {
    _topStreamSub?.cancel();
    _searchSub?.cancel();
    _ctrl.dispose();
    super.dispose();
  }

  void _ensureTopStreamRace(MediaItem? match) {
    final nextId = match?.id ?? '';
    if (nextId == _topMatchId) return;
    _topMatchId = nextId;
    _topStreamSub?.cancel();
    _topStreamSub = null;
    if (match == null) {
      if (_topStreams.isNotEmpty || _topStreamsLoading) {
        setState(() {
          _topStreams = [];
          _topStreamsLoading = false;
          _topStreamsPhase = '';
        });
      }
      return;
    }
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || _topMatchId != nextId) return;
      setState(() {
        _topStreams = [];
        _topStreamsLoading = true;
        _topStreamsPhase = 'Checking fast servers…';
      });
      _topStreamSub = AirBluemApi.streamRealServers(
        item: match,
        serverUrl: widget.store.settings.serverUrl,
        qualityProfile: widget.store.settings.qualityProfile,
        customAddons: widget.store.settings.customAddons,
        debridProvider: widget.store.settings.debridProvider,
        debridApiKey: widget.store.settings.debridApiKey,
        onPhase: (_, label) {
          if (mounted && _topMatchId == nextId && label.isNotEmpty) {
            setState(() => _topStreamsPhase = label);
          }
        },
      ).listen(
        (list) {
          if (!mounted || _topMatchId != nextId) return;
          setState(() => _topStreams = list);
        },
        onDone: () {
          if (mounted && _topMatchId == nextId) setState(() => _topStreamsLoading = false);
        },
        onError: (_) {
          if (mounted && _topMatchId == nextId) setState(() => _topStreamsLoading = false);
        },
      );
    });
  }

  void _playTopStream(MediaItem item, StreamSource preferred) {
    final ordered = [
      preferred,
      ..._topStreams.where((s) => s.url != preferred.url),
    ];
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => NativePlayerScreen(
          item: item,
          streams: ordered,
          initialStreamIdx: 0,
          store: widget.store,
        ),
      ),
    );
  }

  Future<void> _runSearch({String mode = 'default'}) async {
    final q = _ctrl.text.trim();
    if (q.isEmpty) return;
    if (q.startsWith('http://') || q.startsWith('https://')) {
      Navigator.of(context).push(
        MaterialPageRoute(
          builder: (_) => NativePlayerScreen(
            item: MediaItem(id: q, imdbId: '', title: 'Direct Stream'),
            streams: [StreamSource(url: q, source: 'Direct URL', quality: 'Original', provider: 'libmpv')],
            store: widget.store,
          ),
        ),
      );
      return;
    }
    await _searchSub?.cancel();
    if (!mounted) return;
    setState(() {
      _loading = true;
      _sections = [];
      _providerFilter = 'all';
      _searchMode = mode;
      _searchedCount = 0;
      _plannedTotal = 0;
      _searchWave = 1;
    });

    _searchSub = AirBluemApi.streamLiveSearch(
      query: q,
      serverUrl: widget.store.settings.serverUrl,
      year: _year,
      lang: _lang,
      mode: mode,
      onStats: (searched, total, _, wave) {
        if (!mounted) return;
        setState(() {
          _searchedCount = searched;
          _plannedTotal = total;
          _searchWave = wave;
        });
      },
    ).listen(
      (secs) {
        if (!mounted) return;
        setState(() => _sections = secs);
      },
      onDone: () {
        if (mounted) setState(() => _loading = false);
      },
      onError: (_) {
        if (mounted) setState(() => _loading = false);
      },
    );
  }

  void _openDetails(MediaItem m) {
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => DetailsScreen(item: m, store: widget.store)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final visibleSections = _sections.where((sec) {
      if (_providerFilter == 'all') return true;
      final t = sec.title.toLowerCase();
      if (_providerFilter == 'imdb') return t.contains('imdb') || t.contains('movies catalog') || t.contains('series catalog');
      if (_providerFilter == 'castle') return t.contains('castle');
      if (_providerFilter == 'netmirror') return t.contains('netmirror');
      if (_providerFilter == 'anime') return t.contains('anime') || t.contains('anilist');
      return true;
    }).toList();
    final topMatch = visibleSections.isNotEmpty && visibleSections.first.items.isNotEmpty ? visibleSections.first.items.first : null;
    if (!_loading) _ensureTopStreamRace(topMatch);
    final topPills = <StreamSource>[];
    final seenProv = <String>{};
    for (final s in _topStreams) {
      final k = s.provider.toLowerCase();
      if (seenProv.add(k)) {
        topPills.add(s);
        if (topPills.length >= 6) break;
      }
    }

    return Scaffold(
      backgroundColor: AirBluemTheme.bg,
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text('Search', style: TextStyle(fontSize: 26, fontWeight: FontWeight.w900, color: Colors.white)),
              const SizedBox(height: 12),
              TextField(
                controller: _ctrl,
                style: const TextStyle(color: Colors.white),
                textInputAction: TextInputAction.search,
                onSubmitted: (_) => _runSearch(),
                decoration: InputDecoration(
                  hintText: 'Search all providers (Castle TV, NetMirror, IMDb, Anime)…',
                  hintStyle: const TextStyle(color: AirBluemTheme.textSubtle, fontSize: 13),
                  prefixIcon: const Icon(Icons.search_rounded, color: AirBluemTheme.primary),
                  suffixIcon: IconButton(
                    icon: const Icon(Icons.arrow_forward_rounded, color: Colors.white),
                    onPressed: _runSearch,
                  ),
                  filled: true,
                  fillColor: AirBluemTheme.surface,
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(14),
                    borderSide: const BorderSide(color: AirBluemTheme.borderStrong),
                  ),
                ),
              ),
              const SizedBox(height: 10),
              SizedBox(
                height: 36,
                child: ListView(
                  scrollDirection: Axis.horizontal,
                  children: [
                    for (final y in [null, 2026, 2025, 2024, 2023])
                      Padding(
                        padding: const EdgeInsets.only(right: 6),
                        child: ChoiceChip(
                          label: Text(y == null ? 'All Years' : '$y', style: const TextStyle(fontSize: 12)),
                          selected: _year == y,
                          selectedColor: AirBluemTheme.primary,
                          backgroundColor: AirBluemTheme.surface,
                          onSelected: (_) {
                            setState(() => _year = y);
                            if (_ctrl.text.trim().isNotEmpty) _runSearch();
                          },
                        ),
                      ),
                    for (final l in [('ml', 'Malayalam'), ('ta', 'Tamil'), ('te', 'Telugu'), ('hi', 'Hindi'), ('en', 'English')])
                      Padding(
                        padding: const EdgeInsets.only(right: 6),
                        child: ChoiceChip(
                          label: Text(l.$2, style: const TextStyle(fontSize: 12)),
                          selected: _lang == l.$1,
                          selectedColor: AirBluemTheme.secondary,
                          backgroundColor: AirBluemTheme.surface,
                          onSelected: (_) {
                            setState(() => _lang = _lang == l.$1 ? '' : l.$1);
                            if (_ctrl.text.trim().isNotEmpty) _runSearch();
                          },
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 8),
              if (_sections.isNotEmpty)
                Container(
                  margin: const EdgeInsets.only(bottom: 8),
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  decoration: BoxDecoration(
                    color: AirBluemTheme.surface,
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: AirBluemTheme.border),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: Text(
                          _loading
                              ? 'Wave $_searchWave · $_searchedCount/$_plannedTotal checked · ${_sections.length} responded'
                              : '${_sections.length} responded${_plannedTotal > 0 ? ' of $_plannedTotal checked' : ''}',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 11, color: AirBluemTheme.textMuted),
                        ),
                      ),
                      if (_searchMode != 'all')
                        TextButton(
                          style: TextButton.styleFrom(
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                            minimumSize: Size.zero,
                            tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                          ),
                          onPressed: () => _runSearch(mode: 'all'),
                          child: const Text('Search All', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: AirBluemTheme.primary)),
                        ),
                    ],
                  ),
                ),
              if (_sections.isNotEmpty)
                SizedBox(
                  height: 32,
                  child: ListView(
                    scrollDirection: Axis.horizontal,
                    children: [
                      for (final pf in [
                        ('all', 'All Providers'),
                        ('imdb', 'IMDb'),
                        ('castle', 'Castle TV'),
                        ('netmirror', 'NetMirror'),
                        ('anime', 'Anime'),
                      ])
                        Padding(
                          padding: const EdgeInsets.only(right: 6),
                          child: ChoiceChip(
                            visualDensity: VisualDensity.compact,
                            label: Text(pf.$2, style: const TextStyle(fontSize: 11.5)),
                            selected: _providerFilter == pf.$1,
                            selectedColor: AirBluemTheme.primary.withValues(alpha: 0.85),
                            backgroundColor: AirBluemTheme.surface,
                            onSelected: (_) => setState(() => _providerFilter = pf.$1),
                          ),
                        ),
                    ],
                  ),
                ),
              if (_loading && _sections.isEmpty)
                const Expanded(
                  child: Center(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        CircularProgressIndicator(color: AirBluemTheme.primary),
                        SizedBox(height: 10),
                        Text('Searching IMDb, Castle TV, NetMirror & SkyStream…', style: TextStyle(color: AirBluemTheme.textMuted, fontSize: 12.5)),
                      ],
                    ),
                  ),
                )
              else if (_sections.isEmpty)
                const Expanded(
                  child: Center(
                    child: Text(
                      'Search across IMDb, Castle TV, NetMirror, HDHub4u, MoviesDrive & AniList',
                      textAlign: TextAlign.center,
                      style: TextStyle(color: AirBluemTheme.textMuted),
                    ),
                  ),
                )
              else
                Expanded(
                  child: ListView(
                    physics: const BouncingScrollPhysics(),
                    padding: const EdgeInsets.only(top: 12, bottom: 110),
                    children: [
                      if (_loading)
                        const Padding(
                          padding: EdgeInsets.only(bottom: 10),
                          child: LinearProgressIndicator(minHeight: 2, color: AirBluemTheme.primary, backgroundColor: AirBluemTheme.surface2),
                        ),
                      if (topMatch != null) ...[
                        Container(
                          margin: const EdgeInsets.only(bottom: 12),
                          decoration: AirBluemTheme.glassCard(radius: 16, borderColor: AirBluemTheme.primary.withValues(alpha: 0.45)),
                          padding: const EdgeInsets.all(12),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              GestureDetector(
                                onTap: () => _openDetails(topMatch),
                                child: Row(
                                  children: [
                                    ClipRRect(
                                      borderRadius: BorderRadius.circular(10),
                                      child: SizedBox(
                                        width: 68,
                                        height: 98,
                                        child: topMatch.posterUrl.isNotEmpty
                                            ? CachedNetworkImage(imageUrl: topMatch.posterUrl, fit: BoxFit.cover, memCacheWidth: 200, errorWidget: (_, __, ___) => ResilientPoster(item: topMatch))
                                            : ResilientPoster(item: topMatch),
                                      ),
                                    ),
                                    const SizedBox(width: 14),
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          const Text('TOP MATCH · FAST PLAY', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: AirBluemTheme.primary, letterSpacing: 0.6)),
                                          const SizedBox(height: 4),
                                          Text(topMatch.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w900, color: Colors.white)),
                                          const SizedBox(height: 4),
                                          Text(
                                            [
                                              topMatch.type.toUpperCase(),
                                              if (topMatch.year != null) '${topMatch.year}',
                                              if (topMatch.score != null) '★ ${topMatch.score!.toStringAsFixed(1)}',
                                            ].join(' · '),
                                            style: const TextStyle(fontSize: 12, color: AirBluemTheme.textMuted),
                                          ),
                                        ],
                                      ),
                                    ),
                                    IconButton(
                                      icon: const Icon(Icons.play_circle_fill_rounded, color: AirBluemTheme.primary, size: 38),
                                      onPressed: () => topPills.isNotEmpty ? _playTopStream(topMatch, topPills.first) : _openDetails(topMatch),
                                    ),
                                  ],
                                ),
                              ),
                              const SizedBox(height: 10),
                              Wrap(
                                spacing: 6,
                                runSpacing: 6,
                                children: [
                                  for (var i = 0; i < topPills.length; i++)
                                    AirBluemFocusable(
                                      borderRadius: BorderRadius.circular(99),
                                      onTap: () => _playTopStream(topMatch, topPills[i]),
                                      child: Container(
                                        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                                        decoration: BoxDecoration(
                                          borderRadius: BorderRadius.circular(99),
                                          color: Colors.white.withValues(alpha: 0.06),
                                          border: Border.all(
                                            color: i == 0
                                                ? AirBluemTheme.success.withValues(alpha: 0.65)
                                                : topPills[i].ecosystem == 'skystream'
                                                    ? const Color(0xFF38BDF8).withValues(alpha: 0.55)
                                                    : AirBluemTheme.borderStrong,
                                          ),
                                        ),
                                        child: Text(
                                          '${i == 0 ? '⚡ ' : ''}${topPills[i].provider}${topPills[i].ecosystem == 'skystream' ? ' SKY' : ''} · ${topPills[i].quality}${topPills[i].latencyMs != null ? ' · ${topPills[i].latencyMs}ms' : ''}',
                                          style: TextStyle(
                                            fontSize: 10.5,
                                            fontWeight: FontWeight.w700,
                                            color: i == 0 ? AirBluemTheme.success : Colors.white,
                                          ),
                                        ),
                                      ),
                                    ),
                                  if (_topStreamsLoading)
                                    Text(
                                      topPills.isNotEmpty ? 'Scanning backup repos…' : _topStreamsPhase,
                                      style: const TextStyle(fontSize: 10.5, color: AirBluemTheme.textMuted),
                                    )
                                  else if (topPills.isEmpty)
                                    const Text(
                                      'No direct HTTP server found — tap card to inspect',
                                      style: TextStyle(fontSize: 10.5, color: AirBluemTheme.textMuted),
                                    ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      ],
                      // Found-On Individual Provider Availability Summary
                      if (visibleSections.length > 1)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 10),
                          child: SingleChildScrollView(
                            scrollDirection: Axis.horizontal,
                            child: Row(
                              children: [
                                const Text('FOUND ON: ', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: AirBluemTheme.textMuted)),
                                for (final sec in visibleSections)
                                  Container(
                                    margin: const EdgeInsets.only(right: 6),
                                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                    decoration: BoxDecoration(
                                      borderRadius: BorderRadius.circular(99),
                                      color: Colors.white.withValues(alpha: 0.05),
                                      border: Border.all(color: AirBluemTheme.borderStrong),
                                    ),
                                    child: Text(
                                      '${sec.title} (${sec.items.length})',
                                      style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: Colors.white70),
                                    ),
                                  ),
                              ],
                            ),
                          ),
                        ),
                      // Live Multi-Provider Shelves (IMDb, Castle TV, NetMirror, HDHub4u, MoviesDrive, AniList, etc.)
                      if (visibleSections.isEmpty)
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 40),
                          child: Center(
                            child: Text(
                              'No results from ${_providerFilter.toUpperCase()} for this search — try All Providers.',
                              textAlign: TextAlign.center,
                              style: const TextStyle(color: AirBluemTheme.textMuted),
                            ),
                          ),
                        ),
                      for (final sec in visibleSections)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 18),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      sec.title,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(fontSize: 15.5, fontWeight: FontWeight.w800, color: Colors.white),
                                    ),
                                  ),
                                  if (sec.badge != null && sec.badge!.isNotEmpty)
                                    Container(
                                      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                                      decoration: BoxDecoration(
                                        color: AirBluemTheme.primary.withValues(alpha: 0.16),
                                        borderRadius: BorderRadius.circular(6),
                                        border: Border.all(color: AirBluemTheme.primary.withValues(alpha: 0.4)),
                                      ),
                                      child: Text(sec.badge!, style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: AirBluemTheme.primary)),
                                    ),
                                ],
                              ),
                              const SizedBox(height: 10),
                              SizedBox(
                                height: 215,
                                child: ListView.separated(
                                  scrollDirection: Axis.horizontal,
                                  physics: const BouncingScrollPhysics(),
                                  itemCount: sec.items.length,
                                  separatorBuilder: (_, __) => const SizedBox(width: 10),
                                  itemBuilder: (_, i) => PosterCard(
                                    item: sec.items[i],
                                    width: 118,
                                    onTap: () => _openDetails(sec.items[i]),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                    ],
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
