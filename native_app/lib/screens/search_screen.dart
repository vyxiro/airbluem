import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import '../models.dart';
import '../services/api_service.dart';
import '../services/store_service.dart';
import '../theme.dart';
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
  bool _loading = false;
  int? _year;
  String _lang = '';
  List<MediaItem> _results = [];

  Future<void> _runSearch() async {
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
    setState(() => _loading = true);
    final res = await AirBluemApi.search(q, year: _year);
    if (!mounted) return;
    setState(() {
      _results = _lang.isEmpty ? res : [...res.where((x) => x.languageCode == _lang), ...res.where((x) => x.languageCode != _lang)];
      _loading = false;
    });
  }

  void _openDetails(MediaItem m) {
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => DetailsScreen(item: m, store: widget.store)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final topMatch = _results.isNotEmpty ? _results.first : null;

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
                  hintText: 'Search movies, series, anime or paste .m3u8/.mkv URL…',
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
                    for (final l in [('ml', 'Malayalam'), ('ta', 'Tamil'), ('hi', 'Hindi'), ('en', 'English')])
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
              const SizedBox(height: 12),
              Expanded(
                child: _loading
                    ? const Center(child: CircularProgressIndicator(color: AirBluemTheme.primary))
                    : _results.isEmpty
                        ? const Center(
                            child: Text(
                              'Find any movie/show or paste a direct .mkv/.m3u8/.mp4 URL to play in 4K HDR libmpv.',
                              textAlign: TextAlign.center,
                              style: TextStyle(color: AirBluemTheme.textMuted),
                            ),
                          )
                        : ListView(
                            physics: const BouncingScrollPhysics(),
                            padding: const EdgeInsets.only(bottom: 100),
                            children: [
                              if (topMatch != null)
                                Container(
                                  margin: const EdgeInsets.only(bottom: 18),
                                  decoration: AirBluemTheme.glassCard(radius: 18, borderColor: AirBluemTheme.primary.withValues(alpha: 0.4)),
                                  clipBehavior: Clip.antiAlias,
                                  child: Stack(
                                    children: [
                                      if (topMatch.bannerUrl.isNotEmpty)
                                        Positioned.fill(
                                          child: Opacity(
                                            opacity: 0.28,
                                            child: CachedNetworkImage(imageUrl: topMatch.bannerUrl, fit: BoxFit.cover, errorWidget: (_, __, ___) => const SizedBox.shrink()),
                                          ),
                                        ),
                                      Padding(
                                        padding: const EdgeInsets.all(14),
                                        child: Row(
                                          children: [
                                            SizedBox(width: 78, height: 116, child: ClipRRect(borderRadius: BorderRadius.circular(10), child: ResilientPoster(item: topMatch))),
                                            const SizedBox(width: 14),
                                            Expanded(
                                              child: Column(
                                                crossAxisAlignment: CrossAxisAlignment.start,
                                                children: [
                                                  Container(
                                                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                                                    decoration: BoxDecoration(
                                                      color: AirBluemTheme.primary.withValues(alpha: 0.2),
                                                      borderRadius: BorderRadius.circular(99),
                                                      border: Border.all(color: AirBluemTheme.primary.withValues(alpha: 0.5)),
                                                    ),
                                                    child: const Text('TOP MATCH · FAST PLAY', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: Color(0xFFFFB3CD))),
                                                  ),
                                                  const SizedBox(height: 6),
                                                  Text(topMatch.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: Colors.white)),
                                                  if (topMatch.year != null || topMatch.score != null)
                                                    Padding(
                                                      padding: const EdgeInsets.only(top: 4),
                                                      child: Text(
                                                        [if (topMatch.year != null) '${topMatch.year}', if (topMatch.score != null) '★ ${topMatch.score!.toStringAsFixed(1)}'].join(' · '),
                                                        style: const TextStyle(fontSize: 12, color: AirBluemTheme.textMuted),
                                                      ),
                                                    ),
                                                  const SizedBox(height: 10),
                                                  ElevatedButton.icon(
                                                    style: ElevatedButton.styleFrom(
                                                      backgroundColor: AirBluemTheme.primary,
                                                      foregroundColor: Colors.white,
                                                      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                                                      shape: const StadiumBorder(),
                                                    ),
                                                    onPressed: () => _openDetails(topMatch),
                                                    icon: const Icon(Icons.play_arrow_rounded, size: 18),
                                                    label: const Text('Open & Play', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12.5)),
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
                              GridView.builder(
                                shrinkWrap: true,
                                physics: const NeverScrollableScrollPhysics(),
                                gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
                                  maxCrossAxisExtent: 150,
                                  childAspectRatio: 0.56,
                                  crossAxisSpacing: 12,
                                  mainAxisSpacing: 14,
                                ),
                                itemCount: _results.length,
                                itemBuilder: (_, i) => PosterCard(
                                  item: _results[i],
                                  onTap: () => _openDetails(_results[i]),
                                  onQuickPlay: () => _openDetails(_results[i]),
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
