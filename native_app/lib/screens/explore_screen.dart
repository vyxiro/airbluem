import 'package:flutter/material.dart';
import '../models.dart';
import '../services/api_service.dart';
import '../services/store_service.dart';
import '../theme.dart';
import '../widgets/poster_card.dart';
import 'details_screen.dart';

class ExploreScreen extends StatefulWidget {
  final StoreService store;
  const ExploreScreen({super.key, required this.store});

  @override
  State<ExploreScreen> createState() => _ExploreScreenState();
}

class _ExploreScreenState extends State<ExploreScreen> {
  String _mode = 'cinema'; // cinema | malayalam | anime
  String _genre = '';
  int? _year;
  bool _loading = true;
  List<FeedSection> _sections = [];

  static const _cinemaGenres = [
    'Action', 'Adventure', 'Animation', 'Comedy', 'Crime',
    'Documentary', 'Drama', 'Fantasy', 'Horror', 'Mystery', 'Romance', 'Sci-Fi', 'Thriller',
  ];
  static const _animeGenres = [
    'Action', 'Adventure', 'Comedy', 'Drama', 'Fantasy', 'Horror', 'Mecha', 'Mystery', 'Romance', 'Sci-Fi', 'Slice of Life', 'Sports',
  ];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    final out = <FeedSection>[];
    if (_mode == 'malayalam') {
      final res = await Future.wait([
        AirBluemApi.fetchCatalog('https://tcl65.pythonanywhere.com/catalog/movie/ml_movies_latest.json', fallbackType: 'movie'),
        AirBluemApi.fetchCatalog('https://tcl65.pythonanywhere.com/catalog/movie/ml_movies_popular.json', fallbackType: 'movie'),
        AirBluemApi.fetchCatalog('https://tcl65.pythonanywhere.com/catalog/series/ml_series_latest.json', fallbackType: 'series'),
        AirBluemApi.fetchCatalog('https://indian-regional-catalog.vercel.app/catalog/movie/ta.json', fallbackType: 'movie'),
        AirBluemApi.fetchCatalog('https://indian-regional-catalog.vercel.app/catalog/movie/te.json', fallbackType: 'movie'),
      ]);
      if (res[0].isNotEmpty) out.add(FeedSection(title: 'Malayalam · New Releases', badge: 'NEW', items: res[0]));
      if (res[1].isNotEmpty) out.add(FeedSection(title: 'Malayalam · Fan Favorites', badge: 'TOP', items: res[1]));
      if (res[2].isNotEmpty) out.add(FeedSection(title: 'Malayalam · Web Series', badge: 'SERIES', items: res[2]));
      if (res[3].isNotEmpty) out.add(FeedSection(title: 'Tamil Cinema', badge: 'TA', items: res[3]));
      if (res[4].isNotEmpty) out.add(FeedSection(title: 'Telugu Cinema', badge: 'TE', items: res[4]));
    } else if (_mode == 'anime') {
      final res = await Future.wait([
        AirBluemApi.fetchAnilistAnime(genre: _genre.isEmpty ? null : _genre, year: _year, sort: 'TRENDING_DESC'),
        AirBluemApi.fetchAnilistAnime(genre: _genre.isEmpty ? null : _genre, year: _year, sort: 'POPULARITY_DESC'),
        AirBluemApi.fetchAnilistAnime(genre: _genre.isEmpty ? null : _genre, year: _year, sort: 'SCORE_DESC'),
      ]);
      if (res[0].isNotEmpty) out.add(FeedSection(title: 'Trending Anime', badge: 'HOT', items: res[0]));
      if (res[1].isNotEmpty) out.add(FeedSection(title: 'Most Popular Anime', badge: 'ANIME', items: res[1]));
      if (res[2].isNotEmpty) out.add(FeedSection(title: 'Top Rated Anime', badge: 'TOP', items: res[2]));
    } else {
      final gQuery = _genre.isNotEmpty ? '/genre=${Uri.encodeComponent(_genre)}' : '';
      final res = await Future.wait([
        AirBluemApi.fetchCatalog('https://v3-cinemeta.strem.io/catalog/movie/top$gQuery.json', fallbackType: 'movie'),
        AirBluemApi.fetchCatalog('https://v3-cinemeta.strem.io/catalog/movie/imdbRating$gQuery.json', fallbackType: 'movie'),
        AirBluemApi.fetchCatalog('https://v3-cinemeta.strem.io/catalog/series/top$gQuery.json', fallbackType: 'series'),
        AirBluemApi.fetchCatalog('https://2ecbbd610840-trakt.baby-beamup.club/catalog/trakt/trakt_trending_movies.json', fallbackType: 'movie'),
      ]);
      final filt = (List<MediaItem> l) => _year == null ? l : l.where((x) => x.year == _year).toList();
      if (filt(res[0]).isNotEmpty) out.add(FeedSection(title: _genre.isEmpty ? 'Popular Movies' : '$_genre Movies', badge: 'MOVIES', items: filt(res[0])));
      if (filt(res[1]).isNotEmpty) out.add(FeedSection(title: _genre.isEmpty ? 'Top Rated (IMDb)' : 'Top $_genre (IMDb)', badge: 'IMDb', items: filt(res[1])));
      if (filt(res[2]).isNotEmpty) out.add(FeedSection(title: _genre.isEmpty ? 'Popular Series' : '$_genre Series', badge: 'SERIES', items: filt(res[2])));
      if (filt(res[3]).isNotEmpty && _genre.isEmpty) out.add(FeedSection(title: 'Trending Today', badge: 'TODAY', items: filt(res[3])));
    }
    if (!mounted) return;
    setState(() {
      _sections = out;
      _loading = false;
    });
  }

  void _openDetails(MediaItem item) {
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => DetailsScreen(item: item, store: widget.store)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final genres = _mode == 'anime' ? _animeGenres : _cinemaGenres;
    return Scaffold(
      backgroundColor: AirBluemTheme.bg,
      body: SafeArea(
        child: CustomScrollView(
          physics: const BouncingScrollPhysics(),
          slivers: [
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 10),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('Discover', style: TextStyle(fontSize: 26, fontWeight: FontWeight.w900, color: Colors.white)),
                    const SizedBox(height: 12),
                    Wrap(
                      spacing: 8,
                      children: [
                        for (final m in [('cinema', 'Cinema'), ('malayalam', 'Malayalam & South'), ('anime', 'Anime')])
                          ChoiceChip(
                            label: Text(m.$2),
                            selected: _mode == m.$1,
                            selectedColor: AirBluemTheme.primary,
                            backgroundColor: AirBluemTheme.surface,
                            onSelected: (_) {
                              setState(() {
                                _mode = m.$1;
                                _genre = '';
                              });
                              _load();
                            },
                          ),
                      ],
                    ),
                    if (_mode != 'malayalam') ...[
                      const SizedBox(height: 10),
                      SizedBox(
                        height: 36,
                        child: ListView(
                          scrollDirection: Axis.horizontal,
                          physics: const BouncingScrollPhysics(),
                          children: [
                            Padding(
                              padding: const EdgeInsets.only(right: 6),
                              child: ChoiceChip(
                                label: const Text('All Genres', style: TextStyle(fontSize: 12)),
                                selected: _genre.isEmpty,
                                selectedColor: AirBluemTheme.secondary,
                                backgroundColor: AirBluemTheme.surface,
                                onSelected: (_) {
                                  setState(() => _genre = '');
                                  _load();
                                },
                              ),
                            ),
                            for (final g in genres)
                              Padding(
                                padding: const EdgeInsets.only(right: 6),
                                child: ChoiceChip(
                                  label: Text(g, style: const TextStyle(fontSize: 12)),
                                  selected: _genre == g,
                                  selectedColor: AirBluemTheme.secondary,
                                  backgroundColor: AirBluemTheme.surface,
                                  onSelected: (_) {
                                    setState(() => _genre = g);
                                    _load();
                                  },
                                ),
                              ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 8),
                      SizedBox(
                        height: 34,
                        child: ListView(
                          scrollDirection: Axis.horizontal,
                          children: [
                            for (final y in [null, 2026, 2025, 2024, 2023, 2022])
                              Padding(
                                padding: const EdgeInsets.only(right: 6),
                                child: ChoiceChip(
                                  label: Text(y == null ? 'All Years' : '$y', style: const TextStyle(fontSize: 11.5)),
                                  selected: _year == y,
                                  selectedColor: AirBluemTheme.primary,
                                  backgroundColor: AirBluemTheme.surface,
                                  onSelected: (_) {
                                    setState(() => _year = y);
                                    _load();
                                  },
                                ),
                              ),
                          ],
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
            if (_loading)
              const SliverToBoxAdapter(
                child: Padding(
                  padding: EdgeInsets.all(40),
                  child: Center(child: CircularProgressIndicator(color: AirBluemTheme.primary)),
                ),
              )
            else if (_sections.isEmpty)
              const SliverToBoxAdapter(
                child: Padding(
                  padding: EdgeInsets.all(40),
                  child: Center(child: Text('No titles found for this filter.', style: TextStyle(color: AirBluemTheme.textMuted))),
                ),
              )
            else
              for (final sec in _sections)
                SliverToBoxAdapter(
                  child: MediaShelf(
                    title: sec.title,
                    badge: sec.badge,
                    items: sec.items,
                    showTitle: widget.store.settings.titlePosition != 'hidden',
                    onSelect: _openDetails,
                    onViewAll: () => showViewAllGridModal(context, title: sec.title, items: sec.items, onSelect: _openDetails),
                  ),
                ),
            const SliverToBoxAdapter(child: SizedBox(height: 100)),
          ],
        ),
      ),
    );
  }
}
