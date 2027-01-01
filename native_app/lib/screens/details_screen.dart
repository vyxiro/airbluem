import 'dart:async';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';
import '../models.dart';
import '../services/api_service.dart';
import '../services/store_service.dart';
import '../theme.dart';
import '../tv/app_focus.dart';
import '../widgets/poster_card.dart';
import 'player_screen.dart';

class DetailsScreen extends StatefulWidget {
  final MediaItem item;
  final StoreService store;
  const DetailsScreen({super.key, required this.item, required this.store});

  @override
  State<DetailsScreen> createState() => _DetailsScreenState();
}

class _DetailsScreenState extends State<DetailsScreen> {
  late MediaItem _item;
  final ScrollController _scrollCtrl = ScrollController();
  double _topBarOpacity = 0.0;
  StreamSubscription<List<StreamSource>>? _streamSub;
  bool _loadingMeta = true;
  bool _loadingServers = true;
  bool _showServers = false;
  bool _showAllEpisodes = false;
  bool _episodesDesc = false;
  String? _loadingEpisodeId;
  String _audioFilter = 'all';
  List<StreamSource> _streams = [];
  List<Map<String, dynamic>> _providerStatuses = [];
  final Set<String> _checkedKeys = <String>{};
  String _streamPhaseLabel = 'Checking fast servers…';
  bool _showAllChips = false;
  List<MediaItem> _similar = [];
  int _selectedSeason = 1;
  EpisodeItem? _selectedEpisode;

  @override
  void initState() {
    super.initState();
    _item = widget.item;
    _scrollCtrl.addListener(_onScroll);
    // Start stream discovery IMMEDIATELY for movies — never wait behind Wikipedia summary/cast fetches!
    if (_item.type == 'movie') {
      _startStreamRace();
    }
    _hydrate();
  }

  void _onScroll() {
    final next = ((_scrollCtrl.offset - 80) / 140).clamp(0.0, 1.0);
    if ((next - _topBarOpacity).abs() > 0.04 && mounted) {
      setState(() => _topBarOpacity = next);
    }
  }

  @override
  void dispose() {
    _streamSub?.cancel();
    _scrollCtrl.removeListener(_onScroll);
    _scrollCtrl.dispose();
    super.dispose();
  }

  Future<void> _hydrate() async {
    final enriched = await AirBluemApi.enrichItemDetails(_item);
    if (!mounted) return;
    EpisodeItem? resumeEp;
    if (enriched.episodes.isNotEmpty) {
      final hist = widget.store.getHistory(enriched.id);
      if (hist?.episodeKey != null) {
        resumeEp = enriched.episodes
            .cast<EpisodeItem?>()
            .firstWhere((e) => '${enriched.id}:s${e!.season}:e${e.episode}' == hist!.episodeKey, orElse: () => null);
      }
      resumeEp ??= enriched.episodes.first;
    }
    setState(() {
      _item = enriched;
      if (resumeEp != null) {
        _selectedSeason = resumeEp.season;
        _selectedEpisode = resumeEp;
      }
      _loadingMeta = false;
    });
    _fetchSimilar(enriched);
    // Movies already started in initState(); series start as soon as target/last-watched episode is resolved
    if (_item.type != 'movie') {
      _startStreamRace(episode: _selectedEpisode);
    }
  }

  Future<void> _fetchSimilar(MediaItem target) async {
    final list = await AirBluemApi.fetchSimilar(target);
    if (mounted) setState(() => _similar = list);
  }

  Future<void> _startStreamRace({EpisodeItem? episode, bool forceRefresh = false, bool playOnFirst = false, String cascade = 'default'}) async {
    await _streamSub?.cancel();
    if (!mounted) return;
    final isAdditiveDeep = cascade == 'deep' && episode == null && _streams.isNotEmpty;
    setState(() {
      _loadingServers = true;
      if (playOnFirst) _loadingEpisodeId = episode?.id;
      if (!isAdditiveDeep && (episode != null || forceRefresh)) {
        _streams = [];
        _providerStatuses = [];
        _checkedKeys.clear();
        _showAllChips = false;
      }
      _streamPhaseLabel = isAdditiveDeep ? 'Scanning additional unchecked repos…' : 'Checking fast servers…';
    });

    var launched = false;
    final completer = Completer<void>();
    final directExtStreams = <StreamSource>[];
    if (isAdditiveDeep) {
      directExtStreams.addAll(_streams);
    }

    // For direct extension search hits (Castle TV / NetMirror), also resolve their own load()/loadStreams() in parallel!
    if (_item.sourceOrigin == 'extension' && _item.packageName != null && _item.extUrl != null && episode == null) {
      unawaited(() async {
        final extStreams = await AirBluemApi.fetchExtensionStreams(
          item: _item,
          serverUrl: widget.store.settings.serverUrl,
        );
        if (!mounted || extStreams.isEmpty) return;
        directExtStreams
          ..clear()
          ..addAll(extStreams);
        final extUrls = directExtStreams.map((s) => s.url).toSet();
        final merged = [
          ...directExtStreams,
          ..._streams.where((s) => !extUrls.contains(s.url)),
        ];
        setState(() => _streams = merged);
        if (playOnFirst && !launched && merged.isNotEmpty) {
          launched = true;
          setState(() => _loadingEpisodeId = null);
          _play(streamIdx: 0, episodeOverride: episode);
        }
      }());
    }

    _streamSub = AirBluemApi.streamRealServers(
      item: _item,
      episode: episode,
      serverUrl: widget.store.settings.serverUrl,
      qualityProfile: widget.store.settings.qualityProfile,
      customAddons: widget.store.settings.customAddons,
      debridProvider: widget.store.settings.debridProvider,
      debridApiKey: widget.store.settings.debridApiKey,
      forceRefresh: forceRefresh,
      cascade: cascade,
      excludeKeys: isAdditiveDeep ? _checkedKeys.toList() : const [],
      onPhase: (_, label) {
        if (mounted && label.isNotEmpty) setState(() => _streamPhaseLabel = label);
      },
      onProviderStatus: (statuses) {
        if (!mounted) return;
        for (final st in statuses) {
          final k = (st['key'] ?? '').toString();
          if (k.isNotEmpty && st['state'] != 'checking') _checkedKeys.add(k);
        }
        setState(() {
          if (!isAdditiveDeep || _providerStatuses.isEmpty) {
            _providerStatuses = statuses;
          } else {
            final map = <String, Map<String, dynamic>>{
              for (final p in _providerStatuses) '${p['ecosystem']}:${(p['name'] ?? '').toString().toLowerCase()}': p,
            };
            for (final st in statuses) {
              final bk = '${st['ecosystem']}:${(st['name'] ?? '').toString().toLowerCase()}';
              final old = map[bk];
              if (old == null || old['state'] != 'links' || st['state'] == 'links') {
                map[bk] = st;
              }
            }
            _providerStatuses = map.values.toList();
          }
        });
      },
    ).listen(
      (list) {
        if (!mounted) return;
        final extUrls = directExtStreams.map((s) => s.url).toSet();
        final merged = directExtStreams.isEmpty
            ? list
            : [...directExtStreams, ...list.where((s) => !extUrls.contains(s.url))];
        setState(() => _streams = merged);
        if (playOnFirst && !launched && merged.isNotEmpty) {
          launched = true;
          setState(() => _loadingEpisodeId = null);
          _play(streamIdx: 0, episodeOverride: episode);
        }
      },
      onDone: () {
        if (!mounted) return;
        setState(() {
          _loadingServers = false;
          _providerStatuses = _providerStatuses.map((st) => (st['state'] == 'checking' ? {...st, 'state': 'failed'} : st)).toList();
          if (_loadingEpisodeId == episode?.id) _loadingEpisodeId = null;
        });
        if (playOnFirst && !launched && _streams.isEmpty) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('No verified mirror responded for this episode yet — tap Retry.')),
          );
        }
        if (!completer.isCompleted) completer.complete();
      },
      onError: (_) {
        if (!mounted) return;
        setState(() {
          _loadingServers = false;
          _providerStatuses = _providerStatuses.map((st) => (st['state'] == 'checking' ? {...st, 'state': 'failed'} : st)).toList();
          if (_loadingEpisodeId == episode?.id) _loadingEpisodeId = null;
        });
        if (!completer.isCompleted) completer.complete();
      },
    );

    if (playOnFirst) await completer.future;
  }

  List<String> _availableLanguages() {
    final set = <String>{'all'};
    for (final s in _streams) {
      if (s.isDualAudio) set.add('Dual Audio');
      for (final l in s.languages) {
        if (l.isNotEmpty) set.add(l);
      }
    }
    return set.toList();
  }

  List<StreamSource> _filteredStreams() {
    if (_audioFilter == 'all') return _streams;
    return _streams.where((s) => _audioFilter == 'Dual Audio' ? s.isDualAudio : (s.languages.contains(_audioFilter) || s.isDualAudio)).toList();
  }

  void _play({int streamIdx = 0, EpisodeItem? episodeOverride}) {
    final list = _filteredStreams();
    if (list.isEmpty) {
      setState(() => _showServers = true);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('No verified real stream responded yet — try Retry or paste a direct URL in Search.')),
      );
      return;
    }
    HapticFeedback.lightImpact();
    final ep = episodeOverride ?? _selectedEpisode;
    final epKey = ep != null ? '${_item.id}:s${ep.season}:e${ep.episode}' : null;
    final hist = widget.store.getHistory(_item.id, episodeKey: epKey);
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => NativePlayerScreen(
          item: _item,
          streams: list,
          initialStreamIdx: streamIdx.clamp(0, list.length - 1),
          episode: ep,
          store: widget.store,
          startSec: hist?.positionSec ?? 0,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final saved = widget.store.isBookmarked(_item.id);
    final hist = widget.store.getHistory(_item.id);
    final seasons = _item.episodes.map((e) => e.season).toSet().toList()..sort();
    final seasonEps = _item.episodes.where((e) => e.season == _selectedSeason).toList();
    final langs = _availableLanguages();
    final filtered = _filteredStreams();

    return Scaffold(
      backgroundColor: AirBluemTheme.bg,
      body: Stack(
        children: [
          CustomScrollView(
            controller: _scrollCtrl,
            physics: const BouncingScrollPhysics(),
            slivers: [
              SliverToBoxAdapter(
                child: SizedBox(
                  height: 360,
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      if (_item.bannerUrl.isNotEmpty)
                        CachedNetworkImage(
                          imageUrl: _item.bannerUrl,
                          fit: BoxFit.cover,
                          errorWidget: (_, __, ___) => ResilientPoster(item: _item),
                        )
                      else
                        ResilientPoster(item: _item),
                      Container(
                        decoration: const BoxDecoration(
                          gradient: LinearGradient(
                            begin: Alignment.topCenter,
                            end: Alignment.bottomCenter,
                            colors: [Color(0x99000000), Color(0x33000000), Color(0xFF000000)],
                          ),
                        ),
                      ),
                      Positioned(
                        left: 16,
                        right: 16,
                        bottom: 12,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(_item.title.toUpperCase(), style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w900, color: Colors.white)),
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 8,
                          runSpacing: 6,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            _chip(_item.type.toUpperCase()),
                            if (_item.year != null) _chip('${_item.year}'),
                            if (_item.score != null) _chip('★ ${_item.score!.toStringAsFixed(1)}', color: AirBluemTheme.amber),
                            if (_item.runtime != null) _chip(_item.runtime!),
                            if (_item.languageName != null) _chip(_item.languageName!, color: AirBluemTheme.primary),
                            if (_item.country != null) _chip(_item.country!),
                            if (_loadingMeta) const SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2, color: AirBluemTheme.primary)),
                          ],
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (_item.description != null && _item.description!.trim().isNotEmpty) ...[
                    Text(_item.description!, style: const TextStyle(fontSize: 14, height: 1.5, color: Color(0xE0FFFFFF))),
                    const SizedBox(height: 10),
                  ],
                  if (_item.genres.isNotEmpty) ...[
                    Text(_item.genres.join('  •  '), style: const TextStyle(fontSize: 12.5, color: AirBluemTheme.textMuted, fontWeight: FontWeight.w600)),
                    const SizedBox(height: 16),
                  ],
                  Wrap(
                    spacing: 10,
                    runSpacing: 10,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      AirBluemFocusable(
                        borderRadius: BorderRadius.circular(999),
                        autofocus: true,
                        sakuraGlow: true,
                        onTap: () => _play(),
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 12),
                          decoration: BoxDecoration(
                            gradient: AirBluemTheme.brandGradient,
                            borderRadius: BorderRadius.circular(999),
                            boxShadow: AirBluemFocus.sakuraGlow(focused: false, active: true),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Icon(Icons.play_arrow_rounded, color: Colors.white, size: 20),
                              const SizedBox(width: 6),
                              Text(
                                hist != null && hist.positionSec > 10 ? 'Resume Now' : 'Play Now',
                                style: const TextStyle(fontWeight: FontWeight.w800, color: Colors.white),
                              ),
                            ],
                          ),
                        ),
                      ),
                      AirBluemFocusable(
                        borderRadius: BorderRadius.circular(999),
                        sakuraGlow: true,
                        onTap: () => setState(() => _showServers = !_showServers),
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                          decoration: BoxDecoration(
                            color: AirBluemTheme.surface,
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(color: _showServers ? AirBluemTheme.primary : AirBluemTheme.borderStrong),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              if (_loadingServers)
                                const SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2, color: AirBluemTheme.primary))
                              else
                                const Icon(Icons.dns_rounded, size: 16, color: Colors.white),
                              const SizedBox(width: 7),
                              Text(
                                _showServers ? 'Hide Servers' : 'Servers (${filtered.length})',
                                style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 13),
                              ),
                            ],
                          ),
                        ),
                      ),
                      Flexible(
                        child: Text(
                          _loadingServers
                              ? (filtered.isNotEmpty ? '${filtered.length} ready · $_streamPhaseLabel' : _streamPhaseLabel)
                              : filtered.isNotEmpty
                                  ? '${filtered.length} verified · ${filtered.first.quality}${filtered.first.latencyMs != null ? ' · ${filtered.first.latencyMs}ms' : ''}'
                                  : 'No direct HTTP server found after deep scan',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 12, color: AirBluemTheme.textMuted),
                        ),
                      ),
                    ],
                  ),
                  if (langs.length > 1) ...[
                    const SizedBox(height: 12),
                    Wrap(
                      spacing: 6,
                      children: [
                        for (final l in langs)
                          ChoiceChip(
                            label: Text(l == 'all' ? 'All Audio' : l, style: const TextStyle(fontSize: 11.5)),
                            selected: _audioFilter == l,
                            selectedColor: AirBluemTheme.secondary,
                            backgroundColor: AirBluemTheme.surface,
                            onSelected: (_) => setState(() => _audioFilter = l),
                          ),
                      ],
                    ),
                  ],
                  if (_showServers) ...[
                    const SizedBox(height: 14),
                    if (_providerStatuses.isNotEmpty || _streams.isNotEmpty) ...[
                      Builder(builder: (_) {
                        final realCounts = <String, int>{};
                        final realNames = <String, String>{};
                        for (final s in _streams) {
                          final norm = s.provider.trim().toLowerCase();
                          realCounts[norm] = (realCounts[norm] ?? 0) + 1;
                          realNames[norm] = s.provider.trim();
                        }
                        final merged = _providerStatuses.map((st) {
                          final norm = (st['name'] ?? '').toString().trim().toLowerCase();
                          if (realCounts.containsKey(norm)) {
                            return {...st, 'state': 'links', 'count': realCounts[norm]};
                          }
                          if (!_loadingServers && st['state'] == 'checking') {
                            return {...st, 'state': 'failed'};
                          }
                          return st;
                        }).toList();
                        for (final entry in realCounts.entries) {
                          if (!merged.any((st) => (st['name'] ?? '').toString().trim().toLowerCase() == entry.key)) {
                            merged.insert(0, {'name': realNames[entry.key], 'state': 'links', 'count': entry.value});
                          }
                        }
                        final liveChips = merged.where((st) => st['state'] == 'links' || (_loadingServers && st['state'] == 'checking')).toList();
                        final extraCount = merged.length - liveChips.length;
                        final visibleChips = _showAllChips ? merged : liveChips.take(6).toList();
                        return Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: [
                            for (final st in visibleChips)
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                decoration: BoxDecoration(
                                  borderRadius: BorderRadius.circular(99),
                                  color: Colors.white.withValues(alpha: 0.05),
                                  border: Border.all(
                                    color: st['state'] == 'links'
                                        ? AirBluemTheme.success.withValues(alpha: 0.6)
                                        : st['state'] == 'checking'
                                            ? AirBluemTheme.primary.withValues(alpha: 0.5)
                                            : AirBluemTheme.border,
                                  ),
                                ),
                                child: Text(
                                  '${st['state'] == 'links' ? '✓' : st['state'] == 'checking' ? '⏳' : st['state'] == 'empty' ? '○' : '✕'} ${st['name']}${(st['count'] is num && (st['count'] as num) > 0) ? ' (${st['count']})' : ''}',
                                  style: TextStyle(
                                    fontSize: 10,
                                    fontWeight: FontWeight.w700,
                                    color: st['state'] == 'links'
                                        ? AirBluemTheme.success
                                        : st['state'] == 'checking'
                                            ? AirBluemTheme.primary
                                            : AirBluemTheme.textMuted,
                                  ),
                                ),
                              ),
                            if (extraCount > 0)
                              GestureDetector(
                                onTap: () => setState(() => _showAllChips = !_showAllChips),
                                child: Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                  decoration: BoxDecoration(
                                    borderRadius: BorderRadius.circular(99),
                                    color: Colors.white.withValues(alpha: 0.07),
                                    border: Border.all(color: AirBluemTheme.borderStrong),
                                  ),
                                  child: Text(
                                    _showAllChips ? 'Show less' : '+$extraCount checked',
                                    style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: Colors.white70),
                                  ),
                                ),
                              ),
                          ],
                        );
                      }),
                      const SizedBox(height: 10),
                    ],
                    Row(
                      children: [
                        if (!_loadingServers)
                          AirBluemFocusable(
                            borderRadius: BorderRadius.circular(999),
                            sakuraGlow: true,
                            onTap: () => _startStreamRace(episode: _selectedEpisode, forceRefresh: true, cascade: 'deep'),
                            child: Container(
                              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
                              decoration: BoxDecoration(
                                color: AirBluemTheme.surface,
                                borderRadius: BorderRadius.circular(999),
                                border: Border.all(color: AirBluemTheme.primary.withValues(alpha: 0.55)),
                              ),
                              child: const Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Icon(Icons.travel_explore_rounded, size: 15, color: AirBluemTheme.primary),
                                  SizedBox(width: 6),
                                  Text('Scan Deeper', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: Colors.white)),
                                ],
                              ),
                            ),
                          ),
                        if (!_loadingServers) ...[
                          const SizedBox(width: 10),
                          const Expanded(
                            child: Text(
                              'Direct HTTP servers · Torrentio/MediaFusion/Comet need Debrid',
                              maxLines: 2,
                              style: TextStyle(fontSize: 10, color: AirBluemTheme.textMuted),
                            ),
                          ),
                        ],
                      ],
                    ),
                    const SizedBox(height: 10),
                    for (var i = 0; i < filtered.length; i++)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: AirBluemFocusable(
                          borderRadius: BorderRadius.circular(12),
                          onTap: () => _play(streamIdx: i),
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                            decoration: AirBluemTheme.glassCard(radius: 12, borderColor: i == 0 ? AirBluemTheme.primary : AirBluemTheme.border),
                            child: Row(
                              children: [
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Row(
                                        children: [
                                          Flexible(
                                            child: Text(
                                              '${filtered[i].quality} · ${filtered[i].provider}',
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                              style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 13.5),
                                            ),
                                          ),
                                          const SizedBox(width: 6),
                                          Container(
                                            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                            decoration: BoxDecoration(
                                              borderRadius: BorderRadius.circular(5),
                                              border: Border.all(
                                                color: filtered[i].ecosystem == 'skystream'
                                                    ? const Color(0xFF38BDF8)
                                                    : filtered[i].ecosystem == 'stremio'
                                                        ? const Color(0xFFA78BFA)
                                                        : AirBluemTheme.primary,
                                              ),
                                            ),
                                            child: Text(
                                              filtered[i].ecosystemLabel,
                                              style: TextStyle(
                                                fontSize: 9,
                                                fontWeight: FontWeight.w800,
                                                color: filtered[i].ecosystem == 'skystream'
                                                    ? const Color(0xFF7DD3FC)
                                                    : filtered[i].ecosystem == 'stremio'
                                                        ? const Color(0xFFC4B5FD)
                                                        : AirBluemTheme.primary,
                                              ),
                                            ),
                                          ),
                                        ],
                                      ),
                                      const SizedBox(height: 3),
                                      Text(
                                        [
                                          if (filtered[i].latencyMs != null) '${filtered[i].latencyMs}ms',
                                          if (filtered[i].isDualAudio) 'Dual Audio',
                                          if (filtered[i].languages.isNotEmpty) filtered[i].languages.join('/'),
                                          if (filtered[i].prefersProxy) 'Proxy Shield',
                                        ].join(' · '),
                                        style: const TextStyle(color: AirBluemTheme.success, fontSize: 11.5),
                                      ),
                                    ],
                                  ),
                                ),
                                const Icon(Icons.play_circle_fill_rounded, color: AirBluemTheme.primary, size: 28),
                              ],
                            ),
                          ),
                        ),
                      ),
                  ],
                  if (_item.cast.isNotEmpty) ...[
                    const SizedBox(height: 24),
                    const Text('Cast', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: Colors.white)),
                    const SizedBox(height: 12),
                    SizedBox(
                      height: 112,
                      child: ListView.separated(
                        scrollDirection: Axis.horizontal,
                        physics: const BouncingScrollPhysics(),
                        itemCount: _item.cast.length,
                        separatorBuilder: (_, __) => const SizedBox(width: 14),
                        itemBuilder: (_, i) {
                          final c = _item.cast[i];
                          return SizedBox(
                            width: 78,
                            child: Column(
                              children: [
                                ClipOval(
                                  child: SizedBox(
                                    width: 68,
                                    height: 68,
                                    child: (c.image != null && c.image!.isNotEmpty)
                                        ? CachedNetworkImage(
                                            imageUrl: c.image!,
                                            fit: BoxFit.cover,
                                            errorWidget: (_, __, ___) => _avatarFallback(c.name),
                                          )
                                        : _avatarFallback(c.name),
                                  ),
                                ),
                                const SizedBox(height: 6),
                                Text(c.name, maxLines: 2, textAlign: TextAlign.center, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: AirBluemTheme.textMuted)),
                              ],
                            ),
                          );
                        },
                      ),
                    ),
                  ],
                  if (_item.trailers.isNotEmpty) ...[
                    const SizedBox(height: 20),
                    const Text('Trailers & Clips', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: Colors.white)),
                    const SizedBox(height: 10),
                    SizedBox(
                      height: 132,
                      child: ListView.separated(
                        scrollDirection: Axis.horizontal,
                        physics: const BouncingScrollPhysics(),
                        itemCount: _item.trailers.length,
                        separatorBuilder: (_, __) => const SizedBox(width: 12),
                        itemBuilder: (_, i) {
                          final tr = _item.trailers[i];
                          return GestureDetector(
                            onTap: () => launchUrl(Uri.parse(tr.url), mode: LaunchMode.externalApplication),
                            child: Container(
                              width: 186,
                              decoration: AirBluemTheme.glassCard(radius: 12),
                              clipBehavior: Clip.antiAlias,
                              child: Stack(
                                fit: StackFit.expand,
                                children: [
                                  if (tr.youtubeId != null)
                                    CachedNetworkImage(
                                      imageUrl: 'https://img.youtube.com/vi/${tr.youtubeId}/hqdefault.jpg',
                                      fit: BoxFit.cover,
                                      errorWidget: (_, __, ___) => Container(color: AirBluemTheme.surface2),
                                    ),
                                  Container(color: Colors.black.withValues(alpha: 0.32)),
                                  const Center(child: CircleAvatar(radius: 20, backgroundColor: Colors.black54, child: Icon(Icons.play_arrow_rounded, color: Colors.white, size: 28))),
                                  Positioned(
                                    left: 8,
                                    bottom: 8,
                                    right: 8,
                                    child: Text(tr.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: Colors.white)),
                                  ),
                                ],
                              ),
                            ),
                          );
                        },
                      ),
                    ),
                  ],
                  if (seasons.isNotEmpty) ...[
                    const SizedBox(height: 22),
                    // Horizontal Season Selector Pills (matching reference screenshot!)
                    SizedBox(
                      height: 38,
                      child: ListView.separated(
                        scrollDirection: Axis.horizontal,
                        physics: const BouncingScrollPhysics(),
                        itemCount: seasons.length,
                        separatorBuilder: (_, __) => const SizedBox(width: 8),
                        itemBuilder: (_, i) {
                          final sn = seasons[i];
                          final active = sn == _selectedSeason;
                          return GestureDetector(
                            onTap: () {
                              HapticFeedback.selectionClick();
                              setState(() {
                                _selectedSeason = sn;
                                _showAllEpisodes = false;
                              });
                            },
                            child: AnimatedContainer(
                              duration: const Duration(milliseconds: 180),
                              padding: const EdgeInsets.symmetric(horizontal: 14),
                              decoration: BoxDecoration(
                                color: active ? const Color(0xFF282B36) : const Color(0xFF101116),
                                borderRadius: BorderRadius.circular(10),
                                border: Border.all(
                                  color: active ? AirBluemTheme.borderStrong : AirBluemTheme.border,
                                ),
                              ),
                              alignment: Alignment.center,
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  if (active) ...[
                                    const Icon(Icons.check_rounded, size: 15, color: Colors.white),
                                    const SizedBox(width: 5),
                                  ],
                                  Text(
                                    'Season $sn',
                                    style: TextStyle(
                                      fontSize: 13,
                                      fontWeight: active ? FontWeight.w800 : FontWeight.w600,
                                      color: active ? Colors.white : AirBluemTheme.textMuted,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          );
                        },
                      ),
                    ),
                    const SizedBox(height: 16),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Text('Episodes', style: TextStyle(fontSize: 21, fontWeight: FontWeight.w900, color: Colors.white)),
                        InkWell(
                          borderRadius: BorderRadius.circular(10),
                          onTap: () {
                            HapticFeedback.selectionClick();
                            setState(() => _episodesDesc = !_episodesDesc);
                          },
                          child: Container(
                            padding: const EdgeInsets.all(8),
                            decoration: BoxDecoration(
                              color: const Color(0xFF14151B),
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(color: AirBluemTheme.border),
                            ),
                            child: Icon(
                              Icons.swap_vert_rounded,
                              size: 18,
                              color: _episodesDesc ? AirBluemTheme.primary : Colors.white,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    ...(() {
                      final ordered = _episodesDesc ? seasonEps.reversed.toList() : seasonEps;
                      final visible = _showAllEpisodes ? ordered : ordered.take(30).toList();
                      final lastShowHist = widget.store.getHistory(_item.id);
                      return visible.map((ep) {
                        final epKey = '${_item.id}:s${ep.season}:e${ep.episode}';
                        final epHist = widget.store.getHistory(_item.id, episodeKey: epKey);
                        final isLastWatched = lastShowHist?.episodeKey == epKey;
                        final progress = (epHist != null && epHist.durationSec > 10)
                            ? (epHist.positionSec / epHist.durationSec).clamp(0.0, 1.0)
                            : 0.0;
                        final thumbUrl = (ep.posterUrl != null && ep.posterUrl!.isNotEmpty)
                            ? ep.posterUrl!
                            : (_item.imdbId.startsWith('tt')
                                ? 'https://images.metahub.space/background/medium/${_item.imdbId}/img'
                                : (_item.bannerUrl.isNotEmpty ? _item.bannerUrl : _item.posterUrl));
                        final isLoadingThis = _loadingEpisodeId == ep.id;
                        final isUpcoming = ep.isUpcoming;

                        return Padding(
                          padding: const EdgeInsets.only(bottom: 12),
                          child: AirBluemFocusable(
                            borderRadius: BorderRadius.circular(16),
                            onTap: () {
                              setState(() => _selectedEpisode = ep);
                              _startStreamRace(episode: ep, forceRefresh: false, playOnFirst: true);
                            },
                            child: Container(
                              padding: const EdgeInsets.all(10),
                              decoration: BoxDecoration(
                                color: const Color(0xFF101116),
                                borderRadius: BorderRadius.circular(16),
                                border: Border.all(
                                  color: isLastWatched
                                      ? AirBluemTheme.primary.withValues(alpha: 0.65)
                                      : AirBluemTheme.border,
                                ),
                              ),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.center,
                              children: [
                                // Crisp 16:9 Episode Preview Thumbnail
                                ClipRRect(
                                  borderRadius: BorderRadius.circular(10),
                                  child: SizedBox(
                                    width: 138,
                                    height: 82,
                                    child: Stack(
                                      fit: StackFit.expand,
                                      children: [
                                        if (thumbUrl.isNotEmpty)
                                          CachedNetworkImage(
                                            imageUrl: thumbUrl,
                                            fit: BoxFit.cover,
                                            placeholder: (_, __) => Container(color: const Color(0xFF181A22)),
                                            errorWidget: (_, __, ___) => Container(
                                              color: const Color(0xFF181A22),
                                              child: const Icon(Icons.movie_outlined, color: Colors.white24, size: 28),
                                            ),
                                          )
                                        else
                                          Container(color: const Color(0xFF181A22)),
                                        Container(color: Colors.black.withValues(alpha: 0.28)),
                                        if (isLastWatched || isUpcoming)
                                          Positioned(
                                            top: 6,
                                            left: 6,
                                            child: Container(
                                              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                              decoration: BoxDecoration(
                                                color: isUpcoming
                                                    ? AirBluemTheme.secondary.withValues(alpha: 0.88)
                                                    : Colors.black.withValues(alpha: 0.72),
                                                borderRadius: BorderRadius.circular(5),
                                                border: Border.all(color: Colors.white24),
                                              ),
                                              child: Text(
                                                isUpcoming ? 'UPCOMING' : 'LAST WATCHED',
                                                style: const TextStyle(fontSize: 8.5, fontWeight: FontWeight.w800, color: Colors.white, letterSpacing: 0.4),
                                              ),
                                            ),
                                          ),
                                        Center(
                                          child: Container(
                                            width: 34,
                                            height: 34,
                                            decoration: BoxDecoration(
                                              color: Colors.black.withValues(alpha: 0.58),
                                              shape: BoxShape.circle,
                                              border: Border.all(color: Colors.white24),
                                            ),
                                            child: isLoadingThis
                                                ? const Padding(
                                                    padding: EdgeInsets.all(8),
                                                    child: CircularProgressIndicator(strokeWidth: 2, color: AirBluemTheme.primary),
                                                  )
                                                : const Icon(Icons.play_arrow_rounded, color: Colors.white, size: 20),
                                          ),
                                        ),
                                        if (progress > 0.02)
                                          Positioned(
                                            left: 0,
                                            right: 0,
                                            bottom: 0,
                                            child: LinearProgressIndicator(
                                              value: progress,
                                              minHeight: 3,
                                              backgroundColor: Colors.white24,
                                              valueColor: const AlwaysStoppedAnimation<Color>(AirBluemTheme.primary),
                                            ),
                                          ),
                                      ],
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 14),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      Text(
                                        '${ep.episode}. ${ep.name.isNotEmpty ? ep.name : 'E${ep.episode}'}',
                                        maxLines: 2,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w800, color: Colors.white, height: 1.2),
                                      ),
                                      if (ep.description != null && ep.description!.trim().isNotEmpty) ...[
                                        const SizedBox(height: 5),
                                        Text(
                                          ep.description!.trim(),
                                          maxLines: 2,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(fontSize: 11.5, color: AirBluemTheme.textMuted, height: 1.3),
                                        ),
                                      ],
                                      if (epHist != null && epHist.durationSec > 10) ...[
                                        const SizedBox(height: 4),
                                        Text(
                                          '${((epHist.durationSec - epHist.positionSec) / 60).ceil()}m left',
                                          style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: AirBluemTheme.primary),
                                        ),
                                      ] else if (ep.runtime != null && ep.runtime!.isNotEmpty) ...[
                                        const SizedBox(height: 4),
                                        Text(ep.runtime!, style: const TextStyle(fontSize: 10.5, color: AirBluemTheme.textSubtle)),
                                      ],
                                    ],
                                  ),
                                ),
                                ],
                              ),
                            ),
                          ),
                        );
                      }).toList();
                    })(),
                    if (seasonEps.length > 30)
                      Padding(
                        padding: const EdgeInsets.only(top: 6),
                        child: OutlinedButton(
                          style: OutlinedButton.styleFrom(
                            side: const BorderSide(color: AirBluemTheme.borderStrong),
                            shape: const StadiumBorder(),
                          ),
                          onPressed: () => setState(() => _showAllEpisodes = !_showAllEpisodes),
                          child: Text(
                            _showAllEpisodes ? 'Show fewer episodes' : 'Show all ${seasonEps.length} episodes',
                            style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700),
                          ),
                        ),
                      ),
                  ],
                  if (_item.director != null || _item.writer != null || _item.imdbId.isNotEmpty) ...[
                    const SizedBox(height: 18),
                    Container(
                      padding: const EdgeInsets.all(14),
                      decoration: AirBluemTheme.glassCard(radius: 14),
                      child: Wrap(
                        spacing: 22,
                        runSpacing: 10,
                        children: [
                          if (_item.director != null) _metaKV('Director', _item.director!),
                          if (_item.writer != null) _metaKV('Screenplay', _item.writer!),
                          if (_item.languageName != null) _metaKV('Language', _item.languageName!),
                          if (_item.country != null) _metaKV('Country', _item.country!),
                          if (_item.imdbId.isNotEmpty) _metaKV('IMDb ID', _item.imdbId),
                        ],
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
          if (_similar.isNotEmpty)
            SliverToBoxAdapter(
              child: MediaShelf(
                title: 'More Like This',
                badge: _item.languageName ?? 'IMDb',
                items: _similar,
                showTitle: widget.store.settings.titlePosition != 'hidden',
                onSelect: (m) => Navigator.of(context).pushReplacement(
                  MaterialPageRoute(builder: (_) => DetailsScreen(item: m, store: widget.store)),
                ),
              ),
            ),
          const SliverToBoxAdapter(child: SizedBox(height: 60)),
        ],
      ),
          // Pinned translucent top bar so scrolled trailers & episodes never bleed behind the iPhone clock / Dynamic Island
          Positioned(
            top: 0,
            left: 0,
            right: 0,
            child: Container(
              decoration: BoxDecoration(
                color: Colors.black.withValues(alpha: _topBarOpacity * 0.92),
                border: _topBarOpacity > 0.75
                    ? const Border(bottom: BorderSide(color: AirBluemTheme.border))
                    : null,
              ),
              child: SafeArea(
                bottom: false,
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      DecoratedBox(
                        decoration: BoxDecoration(
                          color: Colors.black.withValues(alpha: 0.45 * (1 - _topBarOpacity * 0.6)),
                          shape: BoxShape.circle,
                        ),
                        child: IconButton(
                          onPressed: () => Navigator.pop(context),
                          icon: const Icon(Icons.arrow_back_rounded, color: Colors.white),
                        ),
                      ),
                      if (_topBarOpacity > 0.7)
                        Expanded(
                          child: Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 10),
                            child: Text(
                              _item.title,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              textAlign: TextAlign.center,
                              style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: Colors.white),
                            ),
                          ),
                        )
                      else
                        const Spacer(),
                      DecoratedBox(
                        decoration: BoxDecoration(
                          color: Colors.black.withValues(alpha: 0.45 * (1 - _topBarOpacity * 0.6)),
                          shape: BoxShape.circle,
                        ),
                        child: IconButton(
                          onPressed: () async {
                            await widget.store.toggleBookmark(_item);
                            setState(() {});
                          },
                          icon: Icon(
                            saved ? Icons.bookmark_rounded : Icons.bookmark_border_rounded,
                            color: saved ? AirBluemTheme.primary : Colors.white,
                          ),
                        ),
                      ),
                      if (!_loadingServers) ...[
                        const SizedBox(width: 10),
                        const Expanded(
                          child: Text(
                            'Direct HTTP servers · Torrentio/MediaFusion/Comet need Debrid',
                            maxLines: 2,
                            style: TextStyle(fontSize: 10, color: AirBluemTheme.textMuted),
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _avatarFallback(String name) => Container(
        color: AirBluemTheme.surface2,
        alignment: Alignment.center,
        child: Text(name.isNotEmpty ? name[0] : '?', style: const TextStyle(fontWeight: FontWeight.w800, color: Colors.white, fontSize: 20)),
      );

  Widget _chip(String label, {Color? color}) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(7),
          border: Border.all(color: (color ?? Colors.white).withValues(alpha: 0.35)),
          color: (color ?? Colors.white).withValues(alpha: 0.1),
        ),
        child: Text(label, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: color ?? Colors.white)),
      );

  Widget _metaKV(String k, String v) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(k.toUpperCase(), style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: AirBluemTheme.textSubtle)),
          const SizedBox(height: 2),
          Text(v, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Colors.white)),
        ],
      );
}
