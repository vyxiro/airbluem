import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import '../models.dart';
import '../services/api_service.dart';
import '../services/store_service.dart';
import '../theme.dart';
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
  bool _loadingMeta = true;
  bool _loadingServers = true;
  bool _showServers = false;
  List<StreamSource> _streams = [];
  List<MediaItem> _similar = [];
  int _selectedSeason = 1;
  EpisodeItem? _selectedEpisode;

  @override
  void initState() {
    super.initState();
    _item = widget.item;
    _hydrate();
  }

  Future<void> _hydrate() async {
    final enriched = await AirBluemApi.enrichItemDetails(_item);
    if (!mounted) return;
    setState(() {
      _item = enriched;
      if (enriched.episodes.isNotEmpty) {
        _selectedSeason = enriched.episodes.first.season;
        _selectedEpisode = enriched.episodes.first;
      }
      _loadingMeta = false;
    });
    // Kick off similar movies & real streams concurrently!
    _fetchSimilar(enriched);
    _fetchStreams(episode: _selectedEpisode);
  }

  Future<void> _fetchSimilar(MediaItem target) async {
    final list = await AirBluemApi.fetchSimilar(target);
    if (mounted) setState(() => _similar = list);
  }

  Future<void> _fetchStreams({EpisodeItem? episode}) async {
    setState(() => _loadingServers = true);
    final list = await AirBluemApi.fetchRealStreams(
      item: _item,
      episode: episode,
      serverUrl: widget.store.settings.serverUrl,
      qualityProfile: widget.store.settings.qualityProfile,
      customAddons: widget.store.settings.customAddons,
    );
    if (!mounted) return;
    setState(() {
      _streams = list;
      _loadingServers = false;
    });
  }

  void _play({int streamIdx = 0}) {
    if (_streams.isEmpty) {
      setState(() => _showServers = true);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('No verified real stream responded yet — try Retry or paste a direct URL in Search.')),
      );
      return;
    }
    final hist = widget.store.getHistory(_item.id);
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => NativePlayerScreen(
          item: _item,
          streams: _streams,
          initialStreamIdx: streamIdx,
          episode: _selectedEpisode,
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

    return Scaffold(
      backgroundColor: AirBluemTheme.bg,
      body: CustomScrollView(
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
                  SafeArea(
                    child: Align(
                      alignment: Alignment.topCenter,
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            IconButton(
                              onPressed: () => Navigator.pop(context),
                              icon: const Icon(Icons.arrow_back_rounded, color: Colors.white),
                            ),
                            IconButton(
                              onPressed: () async {
                                await widget.store.toggleBookmark(_item);
                                setState(() {});
                              },
                              icon: Icon(
                                saved ? Icons.bookmark_rounded : Icons.bookmark_border_rounded,
                                color: saved ? AirBluemTheme.primary : Colors.white,
                              ),
                            ),
                          ],
                        ),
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
                    Text(
                      _item.description!,
                      style: const TextStyle(fontSize: 14, height: 1.5, color: Color(0xE0FFFFFF)),
                    ),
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
                      ElevatedButton.icon(
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AirBluemTheme.primary,
                          foregroundColor: Colors.white,
                          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 12),
                          shape: const StadiumBorder(),
                        ),
                        onPressed: () => _play(),
                        icon: const Icon(Icons.play_arrow_rounded),
                        label: Text(
                          hist != null && hist.positionSec > 10 ? 'Resume Now' : 'Play Now',
                          style: const TextStyle(fontWeight: FontWeight.w800),
                        ),
                      ),
                      OutlinedButton.icon(
                        style: OutlinedButton.styleFrom(
                          side: const BorderSide(color: AirBluemTheme.borderStrong),
                          foregroundColor: Colors.white,
                          shape: const StadiumBorder(),
                        ),
                        onPressed: () => setState(() => _showServers = !_showServers),
                        icon: _loadingServers
                            ? const SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2, color: AirBluemTheme.primary))
                            : const Icon(Icons.dns_rounded, size: 16),
                        label: Text(_showServers ? 'Hide Servers' : 'Servers (${_streams.length})'),
                      ),
                      Text(
                        _loadingServers
                            ? 'Checking real servers…'
                            : _streams.isNotEmpty
                                ? '${_streams.length} verified · ${_streams.first.quality}${_streams.first.latencyMs != null ? ' · ${_streams.first.latencyMs}ms' : ''}'
                                : 'No verified server yet',
                        style: const TextStyle(fontSize: 12, color: AirBluemTheme.textMuted),
                      ),
                    ],
                  ),
                  if (_showServers) ...[
                    const SizedBox(height: 14),
                    if (_streams.isEmpty && !_loadingServers)
                      OutlinedButton.icon(
                        onPressed: () => _fetchStreams(episode: _selectedEpisode),
                        icon: const Icon(Icons.refresh_rounded),
                        label: const Text('Retry Real Server Scan'),
                      ),
                    for (var i = 0; i < _streams.length; i++)
                      Container(
                        margin: const EdgeInsets.only(bottom: 8),
                        decoration: AirBluemTheme.glassCard(radius: 12, borderColor: i == 0 ? AirBluemTheme.primary : AirBluemTheme.border),
                        child: ListTile(
                          title: Text('${_streams[i].quality} · ${_streams[i].provider}', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 13.5)),
                          subtitle: Text(
                            [
                              if (_streams[i].latencyMs != null) '${_streams[i].latencyMs}ms',
                              if (_streams[i].isDualAudio) 'Dual Audio',
                              if (_streams[i].languages.isNotEmpty) _streams[i].languages.join('/'),
                            ].join(' · '),
                            style: const TextStyle(color: AirBluemTheme.success, fontSize: 11.5),
                          ),
                          trailing: const Icon(Icons.play_circle_fill_rounded, color: AirBluemTheme.primary, size: 28),
                          onTap: () => _play(streamIdx: i),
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
                                CircleAvatar(
                                  radius: 34,
                                  backgroundColor: AirBluemTheme.surface2,
                                  backgroundImage: (c.image != null && c.image!.isNotEmpty) ? CachedNetworkImageProvider(c.image!) : null,
                                  child: (c.image == null || c.image!.isEmpty)
                                      ? Text(c.name.isNotEmpty ? c.name[0] : '?', style: const TextStyle(fontWeight: FontWeight.w800, color: Colors.white, fontSize: 20))
                                      : null,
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
                  if (seasons.isNotEmpty) ...[
                    const SizedBox(height: 20),
                    Row(
                      children: [
                        const Text('Episodes', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: Colors.white)),
                        const SizedBox(width: 12),
                        DropdownButton<int>(
                          value: _selectedSeason,
                          dropdownColor: AirBluemTheme.surface,
                          items: seasons.map((s) => DropdownMenuItem(value: s, child: Text('Season $s'))).toList(),
                          onChanged: (v) {
                            if (v != null) setState(() => _selectedSeason = v);
                          },
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    for (final ep in seasonEps.take(30))
                      ListTile(
                        contentPadding: const EdgeInsets.symmetric(horizontal: 6),
                        title: Text('E${ep.episode} · ${ep.name}', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600, fontSize: 13.5)),
                        subtitle: ep.description != null ? Text(ep.description!, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5, color: AirBluemTheme.textSubtle)) : null,
                        trailing: const Icon(Icons.play_arrow_rounded, color: AirBluemTheme.primary),
                        onTap: () async {
                          setState(() => _selectedEpisode = ep);
                          await _fetchStreams(episode: ep);
                          if (mounted) _play();
                        },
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
                onSelect: (m) => Navigator.of(context).pushReplacement(
                  MaterialPageRoute(builder: (_) => DetailsScreen(item: m, store: widget.store)),
                ),
              ),
            ),
          const SliverToBoxAdapter(child: SizedBox(height: 60)),
        ],
      ),
    );
  }

  Widget _chip(String label, {Color? color}) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(7),
          border: Border.all(color: (color ?? Colors.white).withOpacity(0.35)),
          color: (color ?? Colors.white).withOpacity(0.1),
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
