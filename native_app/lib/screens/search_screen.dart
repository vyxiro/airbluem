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
  List<MediaItem> _results = [];

  Future<void> _runSearch() async {
    final q = _ctrl.text.trim();
    if (q.isEmpty) return;
    // Allow pasting ANY direct stream URL (.m3u8 / .mp4 / .mkv) directly into libmpv!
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
      _results = res;
      _loading = false;
    });
  }

  @override
  Widget build(BuildContext context) {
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
              Wrap(
                spacing: 8,
                children: [
                  for (final y in [null, 2026, 2025, 2024, 2023])
                    ChoiceChip(
                      label: Text(y == null ? 'All Years' : '$y'),
                      selected: _year == y,
                      selectedColor: AirBluemTheme.primary,
                      backgroundColor: AirBluemTheme.surface,
                      onSelected: (_) {
                        setState(() => _year = y);
                        if (_ctrl.text.trim().isNotEmpty) _runSearch();
                      },
                    ),
                ],
              ),
              const SizedBox(height: 14),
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
                        : GridView.builder(
                            physics: const BouncingScrollPhysics(),
                            padding: const EdgeInsets.only(bottom: 100),
                            gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
                              maxCrossAxisExtent: 150,
                              childAspectRatio: 0.56,
                              crossAxisSpacing: 12,
                              mainAxisSpacing: 14,
                            ),
                            itemCount: _results.length,
                            itemBuilder: (_, i) => PosterCard(
                              item: _results[i],
                              onTap: () => Navigator.of(context).push(
                                MaterialPageRoute(builder: (_) => DetailsScreen(item: _results[i], store: widget.store)),
                              ),
                            ),
                          ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
