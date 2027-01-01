import 'dart:async';
import 'dart:convert';
import 'package:http/http.dart' as http;
import '../models.dart';

class AirBluemApi {
  static const _cinemeta = 'https://v3-cinemeta.strem.io';
  static const _trakt = 'https://2ecbbd610840-trakt.baby-beamup.club';
  static const _sc = 'https://7a82163c306e-stremio-netflix-catalog-addon.baby-beamup.club';
  static const _rt = 'https://7a82163c306e-rottentomatoes.baby-beamup.club';
  static const _india = 'https://indiastreams.rdata.in';
  static const _mlHub = 'https://tcl65.pythonanywhere.com';
  static const _inReg = 'https://indian-regional-catalog.vercel.app';
  static const _kitsu = 'https://anime-kitsu.strem.fun';
  static const _openSubs = 'https://opensubtitles-v3.strem.io';
  static const _rosetta = 'https://rosettasubs.mwatney.com';
  static const _subDb = 'https://api.thesubtitledb.org/integrations/stremio';

  static const ottPlatforms = <OttPlatform>[
    OttPlatform(id: 'all', label: 'All Apps', colorValue: 0xFFFF6B9D, tasteGenres: []),
    OttPlatform(id: 'nfx', label: 'Netflix', colorValue: 0xFFE50914, tasteGenres: ['Thriller', 'Crime', 'Drama', 'Sci-Fi']),
    OttPlatform(id: 'amp', label: 'Prime Video', colorValue: 0xFF00A8E1, tasteGenres: ['Action', 'Thriller', 'Comedy', 'Adventure']),
    OttPlatform(id: 'dnp', label: 'Disney+', colorValue: 0xFF1F80E0, tasteGenres: ['Animation', 'Fantasy', 'Family', 'Adventure']),
    OttPlatform(id: 'atp', label: 'Apple TV+', colorValue: 0xFFE5E7EB, tasteGenres: ['Sci-Fi', 'Drama', 'Mystery', 'Thriller']),
    OttPlatform(id: 'hbm', label: 'Max', colorValue: 0xFF6366F1, tasteGenres: ['Drama', 'Crime', 'Fantasy', 'History']),
    OttPlatform(id: 'hstzee', label: 'Hotstar+', colorValue: 0xFF8B5CF6, tasteGenres: ['Action', 'Drama', 'Comedy', 'Thriller']),
    OttPlatform(id: 'mubi', label: 'MUBI', colorValue: 0xFFE2E8F0, tasteGenres: ['Drama', 'Biography', 'Mystery', 'Romance']),
    OttPlatform(id: 'cru', label: 'Crunchyroll', colorValue: 0xFFF47521, tasteGenres: ['Animation', 'Action', 'Fantasy']),
    OttPlatform(id: 'imdb', label: 'IMDb Top', colorValue: 0xFFF5C518, tasteGenres: ['Drama', 'Crime', 'Sci-Fi', 'Action']),
    OttPlatform(id: 'rt', label: 'Fresh Hits', colorValue: 0xFFFA320A, tasteGenres: ['Drama', 'Comedy', 'Thriller', 'Sci-Fi']),
    OttPlatform(id: 'anime', label: 'Anime', colorValue: 0xFFC084FC, tasteGenres: ['Animation', 'Fantasy', 'Adventure']),
  ];

  static const cs3Repos = <CloudStreamRepo>[
    CloudStreamRepo(
      name: 'Phisher Repo',
      shortcode: 'phisherrepo',
      url: 'https://raw.githubusercontent.com/phisher98/cloudstream-extensions-phisher/refs/heads/builds/repo.json',
      description: '89+ Indian regional, South Indian & global plugins (Tamilblasters, Movierulz, UHDmovies).',
      languages: ['Malayalam', 'Tamil', 'Telugu', 'Hindi', 'English'],
    ),
    CloudStreamRepo(
      name: 'CNC Verse',
      shortcode: 'cncverse',
      url: 'https://raw.githubusercontent.com/NivinCNC/CNCVerse-Cloud-Stream-Extension/refs/heads/builds/CNC.json',
      description: 'Einthusan, Tamilian, Moviezwap & SunGo.',
      languages: ['Malayalam', 'Tamil', 'Telugu', 'Hindi'],
    ),
    CloudStreamRepo(
      name: 'CloudStream MegaRepo',
      shortcode: 'megarepo',
      url: 'https://raw.githubusercontent.com/self-similarity/MegaRepo/builds/repo.json',
      description: 'All-in-one CloudStream meta repo.',
      languages: ['Multi'],
    ),
    CloudStreamRepo(
      name: 'Raghav Repo',
      shortcode: 'raghav766',
      url: 'https://raw.githubusercontent.com/KSHITIJ8473/raghav/builds/repo.json',
      description: 'Indian regional, Bollywood, Hollywood & anime.',
      languages: ['Malayalam', 'Hindi', 'Tamil', 'English'],
    ),
    CloudStreamRepo(
      name: 'Indflix Repo',
      shortcode: 'indflix',
      url: 'https://raw.githubusercontent.com/dipender98/Indflix/builds/repo.json',
      description: 'Multi-audio Indian regional providers.',
      languages: ['Malayalam', 'Tamil', 'Telugu', 'Hindi', 'Kannada'],
    ),
    CloudStreamRepo(
      name: 'Hexated ML/TA',
      shortcode: 'malayalam',
      url: 'https://raw.githubusercontent.com/JoeTinnySpace/cloudstream-extensions-hexated/builds/repo.json',
      description: 'Malayalam & Tamil prioritized Hexated fork.',
      languages: ['Malayalam', 'Tamil', 'Telugu', 'Hindi'],
    ),
    CloudStreamRepo(
      name: 'CSX / Megix Repo',
      shortcode: 'csx',
      url: 'https://raw.githubusercontent.com/SaurabhKaperwan/CSX/builds/CS.json',
      description: 'Hindi & English movies/series (CineStream, VegaMovies, MultiMovies).',
      languages: ['Hindi', 'English', 'Malayalam', 'Tamil'],
    ),
    CloudStreamRepo(
      name: 'Desi Repo',
      shortcode: 'desi',
      url: 'https://raw.githubusercontent.com/Faisal0786/Desi/main/repo.json',
      description: 'Hindi & Indian regional movie and series repository.',
      languages: ['Hindi', 'Malayalam', 'Tamil', 'Telugu'],
    ),
    CloudStreamRepo(
      name: 'AllForU Repo',
      shortcode: 'allforu',
      url: 'https://raw.githubusercontent.com/RVRBEAST76/allforu-repo/builds/repo.json',
      description: 'Indian & global multi-language collection.',
      languages: ['Multi', 'Hindi', 'English', 'Tamil'],
    ),
    CloudStreamRepo(
      name: 'Redowan BDIX',
      shortcode: 'redowanbdix',
      url: 'https://raw.githubusercontent.com/redowan99/Redowan-CloudStream/master/repo.json',
      description: 'South Asian & BDIX peering servers.',
      languages: ['Bengali', 'Hindi', 'English'],
    ),
    CloudStreamRepo(
      name: 'Mamun015 BDIX',
      shortcode: 'mamunbdix',
      url: 'https://raw.githubusercontent.com/Mamun015/mamun015-cloudstream-bdix/master/repo.json',
      description: 'Additional BDIX high-speed servers.',
      languages: ['Bengali', 'Hindi', 'English'],
    ),
    CloudStreamRepo(
      name: 'CloudStream Master DB (40+)',
      shortcode: 'csreposdb',
      url: 'https://raw.githubusercontent.com/recloudstream/cs-repos/master/repos-db.json',
      description: 'Official index JSON listing 40 verified community repos.',
      languages: ['Multi'],
    ),
  ];

  static const skyRepos = <CloudStreamRepo>[
    CloudStreamRepo(
      name: 'Sky-Universe Mega Repo',
      shortcode: 'universe',
      url: 'https://raw.githubusercontent.com/akashdh11/sky-universe/main/mega_repo.json',
      description: 'Imports all 4 official & community SkyStream repos in one step.',
      languages: ['Multi', 'Malayalam', 'Hindi', 'Tamil', 'English'],
    ),
    CloudStreamRepo(
      name: 'SkyStream Official Plugins',
      shortcode: 'official',
      url: 'https://raw.githubusercontent.com/akashdh11/skystream-plugins/main/repo.json',
      description: 'Official plugins incl. HDHub4u, MoviesDrive, 4KHDHub & Castle.',
      languages: ['Multi', 'Hindi', 'English', 'Malayalam'],
    ),
    CloudStreamRepo(
      name: 'TJ-Plugins',
      shortcode: 'tjplugins',
      url: 'https://raw.githubusercontent.com/Skywave22/TJ-Plugins/main/repo.json',
      description: '30 multilingual & South Indian plugins incl. All-in-One.',
      languages: ['Malayalam', 'Tamil', 'Telugu', 'Hindi', 'English'],
    ),
    CloudStreamRepo(
      name: 'MiraiExt',
      shortcode: 'miraiext',
      url: 'https://raw.githubusercontent.com/arranoust/MiraiExt-SkyStream/main/repo.json',
      description: 'Movies, Anime, Asian Dramas & Torrentio.',
      languages: ['Japanese', 'Korean', 'English'],
    ),
    CloudStreamRepo(
      name: 'Hindmovie',
      shortcode: 'hindmovie',
      url: 'https://raw.githubusercontent.com/likhithkrishna1103-tech/Hindmovie/main/repo.json',
      description: 'Hindi & Indian regional movies and series.',
      languages: ['Hindi', 'Malayalam', 'Tamil'],
    ),
    CloudStreamRepo(
      name: 'BDIX Plugins',
      shortcode: 'bdix',
      url: 'https://raw.githubusercontent.com/Niloy-Sarker/skystream-bdix-plugins/main/repo.json',
      description: 'BDIX peering fast servers.',
      languages: ['Bengali', 'Hindi', 'English'],
    ),
    CloudStreamRepo(
      name: 'Turkish-SkyStream',
      shortcode: 'turkish',
      url: 'https://raw.githubusercontent.com/agnogad/Turkish-SkyStream/main/repo.json',
      description: 'Community Turkish .sky providers.',
      languages: ['Turkish'],
    ),
  ];

  static const nuvioRepos = <CloudStreamRepo>[
    CloudStreamRepo(
      name: 'All-in-One Nuvio (66)',
      shortcode: 'aio',
      url: 'https://raw.githubusercontent.com/NuvioPlugin/All-in-One-Nuvio/refs/heads/main/manifest.json',
      description: '66 multi-source Nuvio scrapers incl. Movy & Castle.',
      languages: ['Multi', 'English', 'Hindi', 'Malayalam'],
    ),
    CloudStreamRepo(
      name: 'Yoruix Nuvio Providers (29)',
      shortcode: 'yoruix',
      url: 'https://raw.githubusercontent.com/yoruix/nuvio-providers/refs/heads/main/manifest.json',
      description: '29 general English, Hindi & global movie/series scrapers.',
      languages: ['English', 'Hindi'],
    ),
    CloudStreamRepo(
      name: 'Ray / Hihihihihiiray (18)',
      shortcode: 'ray',
      url: 'https://raw.githubusercontent.com/hihihihihiiray/nuvio-plugins/main/manifest.json',
      description: '18 multi-source community Nuvio scrapers.',
      languages: ['Multi', 'English'],
    ),
    CloudStreamRepo(
      name: 'Hindi-Nuvio (14)',
      shortcode: 'hindinuvio',
      url: 'https://raw.githubusercontent.com/D3adlyRocket/Hindi-Nuvio/refs/heads/main/manifest.json',
      description: '14 Indian scrapers (Movies4u, MoviesDrive, StreamFlix).',
      languages: ['Hindi', 'Malayalam', 'Tamil', 'Telugu'],
    ),
    CloudStreamRepo(
      name: 'Mo7AmMeD64 Nuvio (8)',
      shortcode: 'mo7ammed',
      url: 'https://raw.githubusercontent.com/mo7AmMeD64/nuvio-plugins/main/manifest.json',
      description: '8 direct MP4/HLS movie and anime scrapers.',
      languages: ['English', 'Japanese'],
    ),
    CloudStreamRepo(
      name: 'TJ Nuvio Plugins',
      shortcode: 'tjnuvio',
      url: 'https://raw.githubusercontent.com/Skywave22/Plugins-TJ/main/manifest.json',
      description: 'TJ multi-language Nuvio manifest.',
      languages: ['Malayalam', 'Tamil', 'Hindi', 'English'],
    ),
  ];

  static const stateLabels = <String, String>{
    'ml': 'Malayalam · Kerala',
    'ta': 'Tamil · Tamil Nadu',
    'te': 'Telugu · Telangana/AP',
    'kn': 'Kannada · Karnataka',
    'bn': 'Bengali · West Bengal',
    'mr': 'Marathi · Maharashtra',
    'gu': 'Gujarati · Gujarat',
    'pa': 'Punjabi · Punjab',
    'hi': 'Hindi · India',
    'ja': 'Anime · Japan',
    'ko': 'Korean · South Korea',
  };

  static Future<Map<String, dynamic>?> _getJson(String url, {int timeoutSec = 7}) async {
    try {
      final r = await http
          .get(Uri.parse(url), headers: {'User-Agent': 'AirBluem/5.0'})
          .timeout(Duration(seconds: timeoutSec));
      if (r.statusCode < 200 || r.statusCode >= 300) return null;
      final d = jsonDecode(utf8.decode(r.bodyBytes));
      return d is Map<String, dynamic> ? d : null;
    } catch (_) {
      return null;
    }
  }

  static Future<List<MediaItem>> fetchCatalog(String url, {String fallbackType = 'movie', int limit = 24}) async {
    final data = await _getJson(url, timeoutSec: 7);
    final metas = data?['metas'];
    if (metas is! List) return [];
    final out = <MediaItem>[];
    final seen = <String>{};
    for (final m in metas) {
      if (m is! Map<String, dynamic>) continue;
      final item = MediaItem.fromStremioMeta(m, fallbackType: fallbackType);
      if (item.title.isEmpty || seen.contains(item.id)) continue;
      seen.add(item.id);
      out.add(item);
      if (out.length >= limit) break;
    }
    return out;
  }

  static Future<RegionInfo> detectRegion() async {
    // 1. Primary: ipwho.is (fast, includes Indian state!)
    final j = await _getJson('https://ipwho.is/', timeoutSec: 4);
    String cc = (j?['country_code'] ?? '').toString().toUpperCase();
    String cn = (j?['country'] ?? '').toString();
    String st = (j?['region'] ?? '').toString();

    // 2. Fallback: geojs.io
    if (cc.isEmpty) {
      final g = await _getJson('https://get.geojs.io/v1/ip/geo.json', timeoutSec: 4);
      cc = (g?['country_code'] ?? '').toString().toUpperCase();
      cn = (g?['country'] ?? '').toString();
      st = (g?['region'] ?? '').toString();
    }

    if (cc.isEmpty) {
      return const RegionInfo(countryCode: 'GLOBAL', countryName: 'Global');
    }

    String lang = 'en';
    String audio = 'English';
    final low = st.toLowerCase();
    if (cc == 'IN') {
      if (low.contains('kerala') || low.contains('lakshadweep')) {
        lang = 'ml'; audio = 'Malayalam';
      } else if (low.contains('tamil nadu') || low.contains('puducherry')) {
        lang = 'ta'; audio = 'Tamil';
      } else if (low.contains('telangana') || low.contains('andhra')) {
        lang = 'te'; audio = 'Telugu';
      } else if (low.contains('karnataka')) {
        lang = 'kn'; audio = 'Kannada';
      } else if (low.contains('west bengal')) {
        lang = 'bn'; audio = 'Bengali';
      } else if (low.contains('maharashtra') || low.contains('goa')) {
        lang = 'mr'; audio = 'Marathi';
      } else if (low.contains('gujarat')) {
        lang = 'gu'; audio = 'Gujarati';
      } else if (low.contains('punjab')) {
        lang = 'pa'; audio = 'Punjabi';
      } else {
        lang = 'hi'; audio = 'Hindi';
      }
    } else if (cc == 'JP') {
      lang = 'ja'; audio = 'Japanese';
    } else if (cc == 'KR') {
      lang = 'ko'; audio = 'Korean';
    }
    return RegionInfo(
      countryCode: cc,
      countryName: cn.isNotEmpty ? cn : cc,
      regionName: st,
      suggestedLang: lang,
      suggestedAudio: audio,
    );
  }

  static Future<({List<MediaItem> dailyTop10, List<MediaItem> stateTrending, List<MediaItem> regionalTrending, List<FeedSection> homeShelves})>
      fetchHomeDashboard({required String regionCode, required String stateLang}) async {
    final results = await Future.wait([
      fetchCatalog('$_trakt/catalog/trakt/trakt_trending_movies.json', fallbackType: 'movie'),
      fetchCatalog('$_trakt/catalog/trakt/trakt_trending_series.json', fallbackType: 'series'),
      fetchCatalog('$_cinemeta/catalog/movie/imdbRating.json', fallbackType: 'movie'),
      fetchCatalog('$_cinemeta/catalog/series/imdbRating.json', fallbackType: 'series'),
      fetchCatalog('$_india/catalog/movie/trendingmovies.json', fallbackType: 'movie'),
      stateLang == 'ml'
          ? fetchCatalog('$_mlHub/catalog/movie/ml_movies_latest.json', fallbackType: 'movie')
          : ['ta', 'te', 'hi', 'kn', 'bn', 'mr', 'gu', 'pa'].contains(stateLang)
              ? fetchCatalog('$_inReg/catalog/movie/$stateLang.json', fallbackType: 'movie')
              : stateLang == 'ja'
                  ? fetchCatalog('$_kitsu/catalog/anime/kitsu-anime-trending.json', fallbackType: 'anime')
                  : Future.value(<MediaItem>[]),
      fetchCatalog('$_kitsu/catalog/anime/kitsu-anime-trending.json', fallbackType: 'anime'),
    ]);

    final dailyMov = results[0];
    final dailySer = results[1];
    final imdbMov = results[2];
    final imdbSer = results[3];
    final indiaTrend = results[4];
    final stateList = results[5];
    final anime = results[6];

    final top10 = <MediaItem>[];
    final seen = <String>{};
    for (var i = 0; i < 10; i++) {
      for (final c in [if (i < dailyMov.length) dailyMov[i], if (i < dailySer.length) dailySer[i]]) {
        if (seen.add(c.id)) top10.add(c);
      }
    }

    final shelves = <FeedSection>[
      if (indiaTrend.isNotEmpty) FeedSection(title: 'Trending in India', badge: 'IN', items: indiaTrend),
      if (imdbMov.isNotEmpty) FeedSection(title: 'Popular Movies (IMDb)', badge: 'IMDb', items: imdbMov),
      if (imdbSer.isNotEmpty) FeedSection(title: 'Popular Series (IMDb)', badge: 'IMDb', items: imdbSer),
      if (anime.isNotEmpty) FeedSection(title: 'Trending Anime', badge: 'ANIME', items: anime),
    ];

    return (
      dailyTop10: top10.take(10).toList(),
      stateTrending: stateList,
      regionalTrending: regionCode == 'IN' ? indiaTrend : <MediaItem>[],
      homeShelves: shelves,
    );
  }

  static Future<List<FeedSection>> fetchOttRecommendations(OttPlatform plat) async {
    final tasks = <(String, String?, Future<List<MediaItem>>)>[];
    if (plat.id == 'imdb') {
      tasks.addAll([
        ('IMDb · Daily Trending Movies', 'TODAY', fetchCatalog('$_trakt/catalog/trakt/trakt_trending_movies.json', fallbackType: 'movie')),
        ('IMDb · Daily Trending Series', 'TODAY', fetchCatalog('$_trakt/catalog/trakt/trakt_trending_series.json', fallbackType: 'series')),
        ('IMDb · Top Rated Movies', 'IMDb', fetchCatalog('$_cinemeta/catalog/movie/imdbRating.json', fallbackType: 'movie')),
        ('IMDb · Top Rated Series', 'IMDb', fetchCatalog('$_cinemeta/catalog/series/imdbRating.json', fallbackType: 'series')),
      ]);
    } else if (plat.id == 'rt') {
      tasks.addAll([
        ('Fresh Hits · Certified Fresh Movies', 'FRESH', fetchCatalog('$_rt/catalog/movie/rtfresh_movie.json', fallbackType: 'movie')),
        ('Fresh Hits · Certified Fresh Series', 'FRESH', fetchCatalog('$_rt/catalog/series/rtfresh_series.json', fallbackType: 'series')),
      ]);
    } else if (plat.id == 'hstzee') {
      tasks.addAll([
        ('Hotstar+ · Movies', 'Hotstar+', fetchCatalog('$_india/catalog/movie/hstzee.json', fallbackType: 'movie')),
        ('Hotstar+ · Series & TV', 'Hotstar+', fetchCatalog('$_india/catalog/series/hstzeetv.json', fallbackType: 'series')),
        ('Hotstar+ · Recommended Indian Hits', 'FOR YOU', fetchCatalog('$_india/catalog/movie/recmov.json', fallbackType: 'movie')),
      ]);
    } else if (plat.id == 'mubi') {
      tasks.addAll([
        ('MUBI · Curated Series', 'MUBI', fetchCatalog('$_india/catalog/series/atpmub.json', fallbackType: 'series')),
        ('MUBI · Critics Drama', 'IMDb', fetchCatalog('$_cinemeta/catalog/movie/imdbRating/genre=Drama.json', fallbackType: 'movie')),
      ]);
    } else if (plat.id == 'cru' || plat.id == 'anime') {
      tasks.addAll([
        ('${plat.label} · Popular Anime', plat.label, fetchCatalog('$_kitsu/catalog/anime/kitsu-anime-popular.json', fallbackType: 'anime')),
        ('${plat.label} · Trending Anime', 'TODAY', fetchCatalog('$_kitsu/catalog/anime/kitsu-anime-trending.json', fallbackType: 'anime')),
      ]);
    } else {
      tasks.addAll([
        ('${plat.label} · Movies', plat.label, fetchCatalog('$_sc/catalog/movie/${plat.id}.json', fallbackType: 'movie')),
        ('${plat.label} · Series', plat.label, fetchCatalog('$_sc/catalog/series/${plat.id}.json', fallbackType: 'series')),
      ]);
    }

    final resolved = await Future.wait(tasks.map((t) async {
      final list = await t.$3;
      return FeedSection(title: t.$1, badge: t.$2, items: list);
    }));
    final base = resolved.where((s) => s.items.isNotEmpty).toList();
    if (base.isEmpty) return [];

    // Build per-app IMDb Highest Rated & Fresh Releases & Taste-Matched Recommendations
    final poolMap = <String, MediaItem>{};
    for (final s in base) {
      for (final it in s.items) {
        poolMap.putIfAbsent(it.id, () => it);
      }
    }
    final pool = poolMap.values.toList();
    final highestRated = pool.where((x) => (x.score ?? 0) > 0).toList()
      ..sort((a, b) => (b.score ?? 0).compareTo(a.score ?? 0));
    final fresh = pool.where((x) => (x.year ?? 0) >= 2022).toList()
      ..sort((a, b) => (b.year ?? 0).compareTo(a.year ?? 0));

    final tasteSet = plat.tasteGenres.map((g) => g.toLowerCase()).toSet();
    final recs = [...pool]..sort((a, b) {
        double sc(MediaItem m) {
          var v = (m.score ?? 6.8) * 4;
          for (final g in m.genres) {
            if (tasteSet.contains(g.toLowerCase())) v += 22;
          }
          if ((m.year ?? 0) >= 2024) v += 10;
          return v;
        }
        return sc(b).compareTo(sc(a));
      });

    return [
      ...base,
      if (highestRated.length >= 4) FeedSection(title: '${plat.label} · Highest Rated (IMDb)', badge: 'IMDb', items: highestRated.take(18).toList()),
      if (fresh.length >= 4) FeedSection(title: '${plat.label} · Fresh Releases', badge: 'NEW', items: fresh.take(18).toList()),
      if (recs.length >= 4) FeedSection(title: '${plat.label} · Recommended For You', badge: 'FOR YOU', items: recs.take(18).toList()),
    ];
  }

  static Future<List<MediaItem>> fetchLanguageFeed(String langId) async {
    if (langId == 'ml') {
      final res = await Future.wait([
        fetchCatalog('$_mlHub/catalog/movie/ml_movies_latest.json', fallbackType: 'movie'),
        fetchCatalog('$_inReg/catalog/movie/ml.json', fallbackType: 'movie'),
      ]);
      final seen = <String>{};
      return [...res[0], ...res[1]].where((x) => seen.add(x.id)).toList();
    }
    if (['ta', 'te', 'hi', 'kn', 'bn', 'mr', 'gu', 'pa'].contains(langId)) {
      return fetchCatalog('$_inReg/catalog/movie/$langId.json', fallbackType: 'movie');
    }
    if (langId == 'ja') {
      return fetchCatalog('$_kitsu/catalog/anime/kitsu-anime-trending.json', fallbackType: 'anime');
    }
    return fetchCatalog('$_cinemeta/catalog/movie/top.json', fallbackType: 'movie');
  }

  static Future<List<MediaItem>> search(String query, {int? year}) async {
    final q = query.trim();
    if (q.isEmpty) return [];
    final eq = Uri.encodeComponent(q);
    final res = await Future.wait([
      fetchCatalog('$_cinemeta/catalog/movie/top/search=$eq.json', fallbackType: 'movie'),
      fetchCatalog('$_cinemeta/catalog/series/top/search=$eq.json', fallbackType: 'series'),
      fetchCatalog('$_kitsu/catalog/anime/kitsu-anime-trending/search=$eq.json', fallbackType: 'anime'),
    ]);
    final out = <MediaItem>[];
    final seen = <String>{};
    for (final list in res) {
      for (final it in list) {
        if (year != null && it.year != null && it.year != year) continue;
        if (seen.add(it.id)) out.add(it);
      }
    }
    return out;
  }

  static Future<MediaItem> enrichItemDetails(MediaItem base) async {
    MediaItem merged = base;
    // 1. Cinemeta full meta if IMDb ID present
    if (base.imdbId.startsWith('tt')) {
      final stType = base.type == 'series' ? 'series' : 'movie';
      final cm = await _getJson('$_cinemeta/meta/$stType/${base.imdbId}.json', timeoutSec: 5);
      final meta = cm?['meta'];
      if (meta is Map<String, dynamic>) {
        final full = MediaItem.fromStremioMeta(meta, fallbackType: stType);
        merged = base.copyWith(
          description: (full.description?.isNotEmpty == true) ? full.description : base.description,
          director: full.director ?? base.director,
          writer: full.writer ?? base.writer,
          country: full.country ?? base.country,
          genres: full.genres.isNotEmpty ? full.genres : base.genres,
          cast: full.cast.isNotEmpty ? full.cast : base.cast,
          episodes: full.episodes.isNotEmpty ? full.episodes : base.episodes,
          score: full.score ?? base.score,
          year: full.year ?? base.year,
          runtime: full.runtime ?? base.runtime,
          bannerUrl: full.bannerUrl.isNotEmpty ? full.bannerUrl : base.bannerUrl,
          posterUrl: full.posterUrl.isNotEmpty ? full.posterUrl : base.posterUrl,
        );
      }
    }

    // 2. Wikipedia plot synopsis + language + country + REAL actor portraits (zero API key!)
    final slug = merged.year != null
        ? '${merged.title.replaceAll(' ', '_')}_(${merged.year}_${merged.type == 'series' ? 'TV_series' : 'film'})'
        : merged.title.replaceAll(' ', '_');
    var wiki = await _getJson('https://en.wikipedia.org/api/rest_v1/page/summary/${Uri.encodeComponent(slug)}', timeoutSec: 4);
    final extract0 = (wiki?['extract'] ?? '').toString();
    if (extract0.isEmpty || wiki?['type'] == 'disambiguation') {
      final hint = [merged.title, merged.year?.toString() ?? '', merged.director ?? '', 'film'].where((e) => e.isNotEmpty).join(' ');
      final s = await _getJson('https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${Uri.encodeComponent(hint)}&srlimit=2&format=json', timeoutSec: 4);
      final hits = s?['query']?['search'];
      if (hits is List && hits.isNotEmpty) {
        final t = (hits[0]['title'] ?? '').toString().replaceAll(' ', '_');
        wiki = await _getJson('https://en.wikipedia.org/api/rest_v1/page/summary/${Uri.encodeComponent(t)}', timeoutSec: 4);
      }
    }
    final extract = (wiki?['extract'] ?? '').toString();
    final low = extract.toLowerCase();
    String? langCode = merged.languageCode;
    String? langName = merged.languageName;
    const langPairs = [
      ('malayalam', 'ml', 'Malayalam'),
      ('tamil', 'ta', 'Tamil'),
      ('telugu', 'te', 'Telugu'),
      ('hindi', 'hi', 'Hindi'),
      ('kannada', 'kn', 'Kannada'),
      ('bengali', 'bn', 'Bengali'),
      ('marathi', 'mr', 'Marathi'),
      ('korean', 'ko', 'Korean'),
      ('japanese', 'ja', 'Japanese'),
    ];
    for (final lp in langPairs) {
      if (low.contains('${lp.$1}-language') || low.contains(' ${lp.$1} film')) {
        langCode = lp.$2;
        langName = lp.$3;
        break;
      }
    }
    final castToFetch = merged.cast.take(8).toList();
    final castRes = await Future.wait(castToFetch.map((c) async {
      if (c.image != null && c.image!.isNotEmpty) return c;
      final cj = await _getJson(
        'https://en.wikipedia.org/api/rest_v1/page/summary/${Uri.encodeComponent(c.name.replaceAll(' ', '_'))}',
        timeoutSec: 3,
      );
      final thumb = cj?['thumbnail']?['source']?.toString();
      return thumb != null && thumb.isNotEmpty ? c.copyWith(image: thumb) : c;
    }));
    final mergedCast = [...castRes, ...merged.cast.skip(8)];

    final inferredGenres = <String>[...merged.genres];
    if (inferredGenres.isEmpty && extract.isNotEmpty) {
      for (final g in ['Crime', 'Thriller', 'Action', 'Drama', 'Comedy', 'Horror', 'Mystery', 'Romance', 'Sci-Fi', 'Fantasy']) {
        if (low.contains(g.toLowerCase()) && !inferredGenres.contains(g)) inferredGenres.add(g);
      }
    }
    final country = merged.country ?? (low.contains('indian') ? 'India' : (low.contains('american') ? 'United States' : null));

    return merged.copyWith(
      description: (merged.description?.trim().length ?? 0) > 20 ? merged.description : (extract.isNotEmpty ? extract : merged.description),
      languageCode: langCode,
      languageName: langName,
      country: country,
      genres: inferredGenres,
      cast: mergedCast,
    );
  }

  static Future<List<MediaItem>> fetchSimilar(MediaItem item) async {
    final tasks = <Future<List<MediaItem>>>[];
    if (item.languageCode == 'ml') {
      tasks.add(fetchCatalog('$_mlHub/catalog/movie/ml_movies_latest.json', fallbackType: 'movie', limit: 20));
      tasks.add(fetchCatalog('$_inReg/catalog/movie/ml.json', fallbackType: 'movie', limit: 20));
    } else if (item.languageCode != null && ['ta', 'te', 'hi', 'kn', 'bn', 'mr', 'pa'].contains(item.languageCode)) {
      tasks.add(fetchCatalog('$_inReg/catalog/movie/${item.languageCode}.json', fallbackType: 'movie', limit: 20));
    } else if (item.languageCode == 'ja' || item.type == 'anime') {
      tasks.add(fetchCatalog('$_kitsu/catalog/anime/kitsu-anime-popular.json', fallbackType: 'anime', limit: 20));
    } else {
      final stType = item.type == 'series' ? 'series' : 'movie';
      final g = item.genres.isNotEmpty ? item.genres.first : 'Action';
      tasks.add(fetchCatalog('$_cinemeta/catalog/$stType/imdbRating/genre=${Uri.encodeComponent(g)}.json', fallbackType: stType, limit: 20));
      tasks.add(fetchCatalog('$_trakt/catalog/trakt/${stType == 'series' ? 'trakt_trending_series' : 'trakt_trending_movies'}.json', fallbackType: stType, limit: 20));
    }
    final res = await Future.wait(tasks);
    final seen = <String>{item.id, item.imdbId};
    final out = <MediaItem>[];
    for (final list in res) {
      for (final x in list) {
        if (x.title.toLowerCase() == item.title.toLowerCase()) continue;
        if (seen.add(x.id)) out.add(x);
      }
    }
    return out.take(16).toList();
  }

  static Future<List<RemoteSubtitle>> fetchSubtitles(MediaItem item, {EpisodeItem? episode, String preferredLang = 'en'}) async {
    if (!item.imdbId.startsWith('tt')) return [];
    final stType = item.type == 'series' ? 'series' : 'movie';
    final subId = (episode != null && item.type == 'series')
        ? '${item.imdbId}:${episode.season}:${episode.episode}'
        : item.imdbId;

    final sources = [
      ('OpenSubtitles v3', '$_openSubs/subtitles/$stType/$subId.json'),
      ('RosettaSubs', '$_rosetta/subtitles/$stType/$subId.json'),
      ('TheSubtitleDB', '$_subDb/subtitles/$stType/$subId.json'),
    ];
    final out = <RemoteSubtitle>[];
    final seen = <String>{};
    await Future.wait(sources.map((src) async {
      final d = await _getJson(src.$2, timeoutSec: 5);
      final list = d?['subtitles'];
      if (list is! List) return;
      for (final s in list) {
        if (s is! Map) continue;
        final url = (s['url'] ?? '').toString().trim();
        if (url.isEmpty || !seen.add(url)) continue;
        final lang = (s['lang'] ?? 'en').toString();
        final rel = (s['movieReleaseName'] ?? s['subtitleFileName'] ?? s['label'] ?? '').toString();
        final shortRel = rel.length > 26 ? '${rel.substring(0, 26)}…' : rel;
        out.add(RemoteSubtitle(
          id: '${src.$1}_${out.length}',
          url: url,
          lang: lang,
          label: shortRel.isNotEmpty ? '${lang.toUpperCase()} · $shortRel · ${src.$1}' : '${lang.toUpperCase()} · ${src.$1}',
          release: rel,
        ));
      }
    }));

    final pref = preferredLang.toLowerCase();
    int rank(RemoteSubtitle s) {
      final l = s.lang.toLowerCase();
      if (l.startsWith(pref.substring(0, pref.length >= 2 ? 2 : 1))) return 0;
      if (l.startsWith('en')) return 1;
      return 2;
    }

    out.sort((a, b) => rank(a).compareTo(rank(b)));
    return out.take(60).toList();
  }

  static void wakeBackend(String serverUrl) {
    final base = serverUrl.replaceAll(RegExp(r'/$'), '');
    unawaited(
      http.get(Uri.parse('$base/api/health')).timeout(const Duration(seconds: 6)).catchError((_) => http.Response('', 204)),
    );
  }

  static final Map<String, ({int atMs, List<StreamSource> streams})> _streamCache = {};
  static const _streamCacheTtlMs = 5 * 60 * 1000;

  static String _streamCacheKey(MediaItem item, EpisodeItem? episode, String qualityProfile, String serverUrl, List<String> customAddons) =>
      '${item.id}|${item.imdbId}|${episode?.season ?? 0}|${episode?.episode ?? 0}|$qualityProfile|$serverUrl|${customAddons.join(',')}';

  static void prewarmStreams({
    required MediaItem item,
    EpisodeItem? episode,
    required String serverUrl,
  }) {
    final base = serverUrl.replaceAll(RegExp(r'/$'), '');
    unawaited(
      http
          .post(
            Uri.parse('$base/api/streams/prewarm'),
            headers: {'Content-Type': 'application/json'},
            body: jsonEncode({
              'title': item.title,
              'imdbId': item.imdbId.isNotEmpty ? item.imdbId : null,
              'year': item.year,
              'type': item.type,
              'season': episode?.season,
              'episode': episode?.episode,
            }),
          )
          .timeout(const Duration(seconds: 4))
          .catchError((_) => http.Response('', 204)),
    );
  }

  /// Progressive SSE server discovery (emits verified mirrors live as each arrives, ~0.7s first hit).
  /// Automatically falls back to POST /api/streams/fast (18s timeout + 1 retry) if SSE disconnects.
  static Stream<List<StreamSource>> streamRealServers({
    required MediaItem item,
    EpisodeItem? episode,
    required String serverUrl,
    required String qualityProfile,
    List<String> customAddons = const [],
    String debridProvider = 'none',
    String debridApiKey = '',
    bool forceRefresh = false,
    String cascade = 'default',
    List<String> excludeKeys = const [],
    void Function(List<Map<String, dynamic>> statuses)? onProviderStatus,
    void Function(String phase, String label)? onPhase,
  }) {
    final controller = StreamController<List<StreamSource>>();
    http.Client? activeSseClient;
    controller.onCancel = () {
      activeSseClient?.close();
      activeSseClient = null;
    };
    final base = serverUrl.replaceAll(RegExp(r'/$'), '');
    final hasDebrid = debridProvider != 'none' && debridApiKey.trim().isNotEmpty;
    final cKey = '${_streamCacheKey(item, episode, qualityProfile, base, customAddons)}${hasDebrid ? '|$debridProvider' : ''}';
    final cleanImdb = RegExp(r'^tt\d{5,12}$', caseSensitive: false).hasMatch(item.imdbId.trim()) ? item.imdbId.trim() : '';

    bool isHtmlPageUrl(String u) {
      final s = u.trim();
      if (s.isEmpty) return true;
      if (s.startsWith('/api/') || s.contains('/api/proxy?')) return false;
      if (RegExp(r'\.(m3u8|mp4|mkv|webm|mov|m4v|ts|mpd|avi)(\?|$|#)', caseSensitive: false).hasMatch(s)) return false;
      if (RegExp(r'\.(html?|php|aspx?|jsp)(\?|$|#)', caseSensitive: false).hasMatch(s)) return true;
      final uri = Uri.tryParse(s);
      if (uri != null && uri.path.length > 2 && uri.path.endsWith('/') && !RegExp(r'/hls/?$', caseSensitive: false).hasMatch(uri.path)) {
        return true;
      }
      return false;
    }

    () async {
      final merged = <StreamSource>[];
      final seen = <String>{};

      void addAllAndEmit(Iterable<StreamSource> incoming) {
        var changed = false;
        for (final s in incoming) {
          final k = s.url.isNotEmpty ? s.url : s.proxyUrl;
          if (k.isEmpty || isHtmlPageUrl(k) || !seen.add(k)) continue;
          merged.add(s);
          changed = true;
        }
        if (changed && !controller.isClosed) {
          controller.add(List<StreamSource>.unmodifiable(merged));
        }
      }

      if (!forceRefresh) {
        final cached = _streamCache[cKey];
        if (cached != null && DateTime.now().millisecondsSinceEpoch - cached.atMs < _streamCacheTtlMs && cached.streams.isNotEmpty) {
          addAllAndEmit(cached.streams);
        }
      }

      // 1. Default built-in on-device Stremio stream add-ons (Torrentio, MediaFusion, Comet) + user add-ons
      // Run DIRECTLY from the phone/TV's own IP — zero install clutter & defeats Render datacenter IP blocks!
      final defaultAddons = <String>[
        'https://torrentio.strem.fun/manifest.json',
        'https://mediafusion.elfhosted.com/manifest.json',
        'https://comet.elfhosted.com/manifest.json',
      ];
      final allAddons = <String>{...defaultAddons, ...customAddons}.toList();
      final customFuture = Future.wait(allAddons.map((manifestUrl) async {
        if (cleanImdb.isEmpty) return;
        final cleanBase = manifestUrl.replaceAll(RegExp(r'/manifest\.json.*$', caseSensitive: false), '');
        final stType = item.type == 'series' ? 'series' : 'movie';
        final id = (episode != null && item.type == 'series') ? '$cleanImdb:${episode.season}:${episode.episode}' : cleanImdb;
        final d = await _getJson('$cleanBase/stream/$stType/$id.json', timeoutSec: 9);
        final list = d?['streams'];
        if (list is! List) return;
        final found = <StreamSource>[];
        for (final s in list) {
          if (s is Map<String, dynamic> && s['url'] != null) {
            final u = s['url'].toString();
            final txt = '${s['name'] ?? ''} ${s['title'] ?? ''} ${s['description'] ?? ''}';
            if (isHtmlPageUrl(u)) continue;
            if (RegExp(r'real-?debrid|alldebrid|premiumize|torbox|not[\s._-]*configured|api[\s._-]*key', caseSensitive: false).hasMatch(txt)) {
              continue;
            }
            final provName = cleanBase.contains('torrentio')
                ? 'Torrentio'
                : cleanBase.contains('mediafusion')
                    ? 'MediaFusion'
                    : cleanBase.contains('comet')
                        ? 'Comet'
                        : 'Stremio';
            final parsed = StreamSource.fromJson({
              ...s,
              'provider': provName,
              'ecosystem': 'stremio',
              'tier': 'main',
            }, base);
            if (parsed.url.isNotEmpty || parsed.proxyUrl.isNotEmpty) found.add(parsed);
          }
        }
        if (found.isNotEmpty) addAllAndEmit(found.take(8));
      }));

      // 2. Live SSE stream race (emits mirrors in real time — never loses results to a 9s timeout!)
      var sseGotStreams = false;
      var sseCompleted = false;
      // When user configures a Debrid key, POST carries it cleanly in body (never in URL query logs!)
      if (!hasDebrid) {
        try {
          final qp = <String, String>{
            'title': item.title,
            if (item.imdbId.isNotEmpty) 'imdbId': item.imdbId,
            if (item.year != null) 'year': item.year.toString(),
            'type': item.type,
            if (episode != null) 'season': episode.season.toString(),
            if (episode != null) 'episode': episode.episode.toString(),
            if (item.languageName != null && item.languageName!.isNotEmpty) 'language': item.languageName!,
            'qualityProfile': qualityProfile,
            if (cascade == 'deep') 'cascade': 'deep',
            if (excludeKeys.isNotEmpty) 'excludeKeys': excludeKeys.join(','),
          };
          final uri = Uri.parse('$base/api/streams/live').replace(queryParameters: qp);
          final req = http.Request('GET', uri);
          req.headers['Accept'] = 'text/event-stream';
          req.headers['Cache-Control'] = 'no-cache';
          req.headers['X-AirBluem-Client'] = 'native';
          req.headers['User-Agent'] =
              'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 AirBluem/6.1';

          final client = http.Client();
          activeSseClient = client;
          try {
            final streamed = await client.send(req).timeout(const Duration(seconds: 12));
            if (streamed.statusCode == 200) {
              String currentEvent = '';
              final dataBuf = StringBuffer();

              void flushEvent() {
                if (dataBuf.isEmpty) return;
                final raw = dataBuf.toString();
                dataBuf.clear();
                if (currentEvent == 'provider_status') {
                  try {
                    final j = jsonDecode(raw) as Map<String, dynamic>;
                    final list = j['statuses'];
                    if (list is List && onProviderStatus != null) {
                      onProviderStatus(list.whereType<Map<String, dynamic>>().toList());
                    }
                  } catch (_) {}
                  return;
                }
                if (currentEvent == 'phase') {
                  try {
                    final j = jsonDecode(raw) as Map<String, dynamic>;
                    final ph = (j['phase'] ?? '').toString();
                    final lb = (j['label'] ?? '').toString();
                    if (ph.isNotEmpty && onPhase != null) onPhase(ph, lb);
                  } catch (_) {}
                  return;
                }
                if (currentEvent == 'streams' || currentEvent.isEmpty) {
                  try {
                    final j = jsonDecode(raw) as Map<String, dynamic>;
                    final list = j['streams'];
                    if (list is List && list.isNotEmpty) {
                      final batch = list
                          .whereType<Map<String, dynamic>>()
                          .map((s) => StreamSource.fromJson(s, base))
                          .where((s) => s.url.isNotEmpty || s.proxyUrl.isNotEmpty)
                          .toList();
                      if (batch.isNotEmpty) {
                        sseGotStreams = true;
                        final next = <StreamSource>[];
                        final batchSeen = <String>{};
                        for (final b in batch) {
                          final k = b.url.isNotEmpty ? b.url : b.proxyUrl;
                          if (batchSeen.add(k)) next.add(b);
                        }
                        for (final prev in merged) {
                          final k = prev.url.isNotEmpty ? prev.url : prev.proxyUrl;
                          if (batchSeen.add(k)) next.add(prev);
                        }
                        merged
                          ..clear()
                          ..addAll(next);
                        seen
                          ..clear()
                          ..addAll(batchSeen);
                        if (!controller.isClosed) controller.add(List<StreamSource>.unmodifiable(merged));
                      }
                    }
                  } catch (_) {}
                } else if (currentEvent == 'done') {
                  sseCompleted = true;
                }
              }

              await for (final line in streamed.stream
                  .transform(utf8.decoder)
                  .transform(const LineSplitter())
                  .timeout(const Duration(seconds: 18))) {
                if (controller.isClosed) break;
                if (line.startsWith('event:')) {
                  currentEvent = line.substring(6).trim();
                } else if (line.startsWith('data:')) {
                  dataBuf.write(line.substring(5).trim());
                } else if (line.isEmpty) {
                  flushEvent();
                  if (sseCompleted) break;
                }
              }
              flushEvent();
            }
          } finally {
            client.close();
          }
        } catch (_) {
          // Fall through to POST fallback below
        }
      }

      // 3. Fallback ONLY if SSE transport failed (NOT when SSE completed cleanly with 0 streams!) or Debrid POST is required
      if (!sseGotStreams && !sseCompleted && !controller.isClosed) {
        for (var attempt = 0; attempt < 2; attempt++) {
          try {
            final r = await http
                .post(
                  Uri.parse('$base/api/streams/fast'),
                  headers: {'Content-Type': 'application/json'},
                  body: jsonEncode({
                    'title': item.title,
                    'imdbId': item.imdbId.isNotEmpty ? item.imdbId : null,
                    'year': item.year,
                    'type': item.type,
                    'season': episode?.season,
                    'episode': episode?.episode,
                    'language': item.languageName,
                    'qualityProfile': qualityProfile,
                    if (hasDebrid) 'debridProvider': debridProvider,
                    if (hasDebrid) 'debridApiKey': debridApiKey.trim(),
                  }),
                )
                .timeout(const Duration(seconds: 18));
            if (r.statusCode == 200) {
              final j = jsonDecode(r.body) as Map<String, dynamic>;
              final list = j['streams'];
              if (list is List) {
                final found = list
                    .whereType<Map<String, dynamic>>()
                    .map((s) => StreamSource.fromJson(s, base))
                    .where((s) => s.url.isNotEmpty || s.proxyUrl.isNotEmpty)
                    .toList();
                if (found.isNotEmpty) {
                  addAllAndEmit(found);
                }
              }
              // HTTP 200 already ran all backend waves — never trigger a duplicate full scrape!
              break;
            }
          } catch (_) {
            if (attempt == 0) await Future.delayed(const Duration(milliseconds: 500));
          }
        }
      }

      await customFuture;
      if (merged.isNotEmpty) {
        _streamCache[cKey] = (atMs: DateTime.now().millisecondsSinceEpoch, streams: List<StreamSource>.from(merged));
      }
      if (!controller.isClosed) {
        controller.add(List<StreamSource>.unmodifiable(merged));
        await controller.close();
      }
    }();

    return controller.stream;
  }

  static Future<List<StreamSource>> fetchRealStreams({
    required MediaItem item,
    EpisodeItem? episode,
    required String serverUrl,
    required String qualityProfile,
    List<String> customAddons = const [],
    String debridProvider = 'none',
    String debridApiKey = '',
    bool forceRefresh = false,
  }) async {
    var latest = <StreamSource>[];
    await for (final batch in streamRealServers(
      item: item,
      episode: episode,
      serverUrl: serverUrl,
      qualityProfile: qualityProfile,
      customAddons: customAddons,
      debridProvider: debridProvider,
      debridApiKey: debridApiKey,
      forceRefresh: forceRefresh,
    )) {
      latest = batch;
    }
    return latest;
  }

  static Future<List<SkipSegment>> fetchSkipSegments(String imdbId, int season, int episode) async {
    if (!imdbId.startsWith('tt')) return [];
    final d = await _getJson('https://api.introdb.app/segments?imdb_id=$imdbId&season=$season&episode=$episode', timeoutSec: 4);
    if (d == null) return [];
    final out = <SkipSegment>[];
    for (final entry in [('intro', 'Intro'), ('recap', 'Recap'), ('outro', 'Outro')]) {
      final seg = d[entry.$1];
      if (seg is Map && seg['start_sec'] is num && seg['end_sec'] is num) {
        final s = (seg['start_sec'] as num).toDouble();
        final e = (seg['end_sec'] as num).toDouble();
        if (e > s) out.add(SkipSegment(type: entry.$1, label: entry.$2, startSec: s, endSec: e));
      }
    }
    return out;
  }

  static Future<List<MediaItem>> fetchAnilistAnime({String? genre, int? year, String sort = 'TRENDING_DESC'}) async {
    try {
      const gql = r'''
        query ($sort: [MediaSort], $genre: String, $seasonYear: Int) {
          Page(page: 1, perPage: 20) {
            media(type: ANIME, sort: $sort, genre: $genre, seasonYear: $seasonYear, isAdult: false) {
              id title { romaji english } coverImage { large extraLarge } bannerImage
              description averageScore seasonYear genres
            }
          }
        }
      ''';
      final vars = <String, dynamic>{
        'sort': [sort],
        if (genre != null && genre.isNotEmpty) 'genre': genre,
        if (year != null) 'seasonYear': year,
      };
      final r = await http
          .post(
            Uri.parse('https://graphql.anilist.co'),
            headers: {'Content-Type': 'application/json', 'User-Agent': 'AirBluem/5.1'},
            body: jsonEncode({'query': gql, 'variables': vars}),
          )
          .timeout(const Duration(seconds: 6));
      if (r.statusCode != 200) return [];
      final j = jsonDecode(utf8.decode(r.bodyBytes)) as Map<String, dynamic>;
      final list = j['data']?['Page']?['media'];
      if (list is! List) return [];
      return list.whereType<Map<String, dynamic>>().map((m) {
        final t = m['title'] is Map ? (m['title']['english'] ?? m['title']['romaji'] ?? 'Anime') : 'Anime';
        final img = m['coverImage'] is Map ? (m['coverImage']['extraLarge'] ?? m['coverImage']['large'] ?? '') : '';
        final score = m['averageScore'] is num ? (m['averageScore'] as num).toDouble() / 10.0 : null;
        return MediaItem(
          id: 'anilist:${m['id']}',
          imdbId: '',
          title: t.toString(),
          type: 'anime',
          posterUrl: img.toString(),
          bannerUrl: (m['bannerImage'] ?? img).toString(),
          description: (m['description'] ?? '').toString().replaceAll(RegExp(r'<[^>]+>'), ''),
          year: m['seasonYear'] is num ? (m['seasonYear'] as num).toInt() : null,
          score: score,
          genres: m['genres'] is List ? (m['genres'] as List).map((e) => e.toString()).toList() : const [],
        );
      }).toList();
    } catch (_) {
      return [];
    }
  }

  static Future<bool> testDohConnection(String provider, String customUrl) async {
    final endpoint = switch (provider) {
      'google' => 'https://dns.google/resolve?name=example.com&type=A',
      'quad9' => 'https://dns.quad9.net:5053/dns-query?name=example.com&type=A',
      'adguard' => 'https://dns.adguard-dns.com/resolve?name=example.com&type=A',
      'custom' => customUrl.isNotEmpty ? '$customUrl?name=example.com&type=A' : 'https://cloudflare-dns.com/dns-query?name=example.com&type=A',
      _ => 'https://cloudflare-dns.com/dns-query?name=example.com&type=A',
    };
    try {
      final r = await http
          .get(Uri.parse(endpoint), headers: {'Accept': 'application/dns-json'})
          .timeout(const Duration(seconds: 4));
      return r.statusCode == 200;
    } catch (_) {
      return false;
    }
  }

  /// Live multi-provider SSE search via GET /api/search/live (Castle TV, NetMirror, HDHub4u, IMDb, AniList).
  /// Falls back automatically to direct Cinemeta/Kitsu search if backend is unreachable.
  static Stream<List<FeedSection>> streamLiveSearch({
    required String query,
    required String serverUrl,
    int? year,
    String lang = '',
    String mode = 'default',
    void Function(int searched, int total, int responded, int wave)? onStats,
  }) {
    final controller = StreamController<List<FeedSection>>();
    http.Client? activeClient;
    controller.onCancel = () {
      activeClient?.close();
      activeClient = null;
    };

    () async {
      final base = serverUrl.replaceAll(RegExp(r'/$'), '');
      var gotAny = false;
      try {
        final qp = <String, String>{
          'q': query.trim(),
          if (year != null) 'year': year.toString(),
          if (lang.isNotEmpty) 'lang': lang,
          if (mode == 'all') 'mode': 'all',
        };
        final uri = Uri.parse('$base/api/search/live').replace(queryParameters: qp);
        final req = http.Request('GET', uri);
        req.headers['Accept'] = 'text/event-stream';
        req.headers['Cache-Control'] = 'no-cache';
        req.headers['X-AirBluem-Client'] = 'native';
        req.headers['User-Agent'] =
            'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 AirBluem/6.1';

        final client = http.Client();
        activeClient = client;
        try {
          final streamed = await client.send(req).timeout(const Duration(seconds: 12));
          if (streamed.statusCode == 200) {
            String curEvent = '';
            final buf = StringBuffer();
            final singleMap = <String, FeedSection>{};

            FeedSection? parseSection(dynamic s) {
              if (s is! Map<String, dynamic>) return null;
              final src = (s['source'] ?? 'Provider').toString();
              final badge = s['fastBadge']?.toString();
              final kind = (s['kind'] ?? '').toString();
              final pkg = s['packageName']?.toString();
              final metaType = (s['metaType'] ?? (kind == 'anilist' ? 'anime' : 'movie')).toString();
              final itemsRaw = s['items'];
              if (itemsRaw is! List) return null;
              final items = <MediaItem>[];
              for (final it in itemsRaw) {
                if (it is! Map<String, dynamic>) continue;
                if (kind == 'anilist') {
                  final t = it['title'] is Map ? (it['title']['english'] ?? it['title']['romaji'] ?? 'Anime') : (it['name'] ?? 'Anime');
                  final img = it['coverImage'] is Map ? (it['coverImage']['extraLarge'] ?? it['coverImage']['large'] ?? '') : '';
                  final score = it['averageScore'] is num ? (it['averageScore'] as num).toDouble() / 10.0 : null;
                  items.add(MediaItem(
                    id: 'anilist:${it['id']}',
                    imdbId: '',
                    title: t.toString(),
                    type: 'anime',
                    posterUrl: img.toString(),
                    bannerUrl: (it['bannerImage'] ?? img).toString(),
                    year: it['seasonYear'] is num ? (it['seasonYear'] as num).toInt() : null,
                    score: score,
                    sourceOrigin: 'anilist',
                  ));
                } else if (kind == 'extension' && pkg != null && pkg.isNotEmpty) {
                  final parsed = MediaItem.fromExtensionMeta(it, pkg);
                  if (parsed.title.isNotEmpty) items.add(parsed);
                } else {
                  final parsed = MediaItem.fromStremioMeta(it, fallbackType: metaType);
                  if (parsed.title.isNotEmpty) items.add(parsed);
                }
              }
              return items.isNotEmpty ? FeedSection(title: src, badge: badge, items: items) : null;
            }

            void emitOrdered(List<dynamic> rawSections) {
              final secs = <FeedSection>[];
              for (final s in rawSections) {
                final sec = parseSection(s);
                if (sec != null) secs.add(sec);
              }
              if (secs.isNotEmpty && !controller.isClosed) {
                gotAny = true;
                controller.add(secs);
              }
            }

            void flush() {
              if (buf.isEmpty) return;
              final raw = buf.toString();
              buf.clear();
              try {
                final j = jsonDecode(raw) as Map<String, dynamic>;
                final evType = curEvent.isNotEmpty ? curEvent : (j['type'] ?? '').toString();
                if (evType == 'stats') {
                  onStats?.call(
                    (j['searched'] is num ? (j['searched'] as num).toInt() : 0),
                    (j['total'] is num ? (j['total'] as num).toInt() : 0),
                    (j['responded'] is num ? (j['responded'] as num).toInt() : 0),
                    (j['wave'] is num ? (j['wave'] as num).toInt() : 1),
                  );
                } else if (evType == 'section' && j['orderedSections'] is List) {
                  emitOrdered(j['orderedSections'] as List);
                } else if (evType == 'section' && j['section'] is Map<String, dynamic>) {
                  final sec = parseSection(j['section']);
                  if (sec != null && !controller.isClosed) {
                    singleMap[sec.title] = sec;
                    gotAny = true;
                    controller.add(singleMap.values.toList());
                  }
                } else if (evType == 'done' && j['sections'] is List) {
                  emitOrdered(j['sections'] as List);
                }
              } catch (_) {}
            }

            await for (final line in streamed.stream
                .transform(utf8.decoder)
                .transform(const LineSplitter())
                .timeout(Duration(seconds: mode == 'all' ? 35 : 22))) {
              if (controller.isClosed) break;
              if (line.startsWith('event:')) {
                curEvent = line.substring(6).trim();
              } else if (line.startsWith('data:')) {
                buf.write(line.substring(5).trim());
              } else if (line.isEmpty) {
                flush();
                if (curEvent == 'done') break;
              }
            }
            flush();
          }
        } finally {
          client.close();
        }
      } catch (_) {
        // Fallback below if backend unreachable
      }

      if (!gotAny && !controller.isClosed) {
        final fb = await search(query, year: year);
        if (fb.isNotEmpty && !controller.isClosed) {
          controller.add([FeedSection(title: 'Movies & Series (Direct)', badge: 'Direct', items: fb)]);
        }
      }
      if (!controller.isClosed) await controller.close();
    }();

    return controller.stream;
  }

  /// Directly load streams from an extension search result (e.g., Castle TV `castle://media/...` or NetMirror JSON).
  static Future<List<StreamSource>> fetchExtensionStreams({
    required MediaItem item,
    required String serverUrl,
  }) async {
    final pkg = item.packageName;
    final url = item.extUrl;
    if (pkg == null || pkg.isEmpty || url == null || url.isEmpty) return [];
    final base = serverUrl.replaceAll(RegExp(r'/$'), '');
    try {
      final loadRes = await http
          .post(
            Uri.parse('$base/api/extensions/run'),
            headers: {'Content-Type': 'application/json', 'X-AirBluem-Client': 'native'},
            body: jsonEncode({'packageName': pkg, 'fn': 'load', 'args': [url]}),
          )
          .timeout(const Duration(seconds: 10));
      if (loadRes.statusCode != 200) return [];
      final loadJson = jsonDecode(utf8.decode(loadRes.bodyBytes));
      final data = loadJson is Map ? loadJson['data'] : null;
      final out = <StreamSource>[];
      final rawStreams = data is Map && data['streams'] is List ? data['streams'] as List : const [];
      for (final s in rawStreams) {
        if (s is Map<String, dynamic>) {
          final parsed = StreamSource.fromJson({...s, 'provider': s['provider'] ?? pkg}, base);
          if (parsed.url.isNotEmpty) out.add(parsed);
        }
      }
      if (out.isNotEmpty) return out;
      // Fallback: call loadStreams(url) directly for plugins that separate load() and loadStreams()
      final stRes = await http
          .post(
            Uri.parse('$base/api/extensions/run'),
            headers: {'Content-Type': 'application/json', 'X-AirBluem-Client': 'native'},
            body: jsonEncode({'packageName': pkg, 'fn': 'loadStreams', 'args': [url]}),
          )
          .timeout(const Duration(seconds: 10));
      if (stRes.statusCode != 200) return [];
      final stJson = jsonDecode(utf8.decode(stRes.bodyBytes));
      final stList = stJson is Map && stJson['data'] is List ? stJson['data'] as List : const [];
      for (final s in stList) {
        if (s is Map<String, dynamic>) {
          final parsed = StreamSource.fromJson({...s, 'provider': s['provider'] ?? pkg}, base);
          if (parsed.url.isNotEmpty) out.add(parsed);
        }
      }
      return out;
    } catch (_) {
      return [];
    }
  }

  /// Live SkyStream featured shelves for Home (Castle TV, NetMirror, HiCine).
  static Future<List<FeedSection>> fetchSkyHomeShelves(String serverUrl) async {
    final base = serverUrl.replaceAll(RegExp(r'/$'), '');
    final d = await _getJson('$base/api/home/sky-shelves', timeoutSec: 8);
    final raw = d?['shelves'];
    if (raw is! List) return [];
    final out = <FeedSection>[];
    for (final s in raw) {
      if (s is! Map<String, dynamic>) continue;
      final pkg = (s['packageName'] ?? '').toString();
      final title = (s['title'] ?? 'SkyStream').toString();
      final badge = (s['badge'] ?? 'SKY').toString();
      final itemsRaw = s['items'];
      if (itemsRaw is! List) continue;
      final items = <MediaItem>[];
      for (final it in itemsRaw) {
        if (it is Map<String, dynamic>) {
          final parsed = MediaItem.fromExtensionMeta(it, pkg);
          if (parsed.title.isNotEmpty) items.add(parsed);
        }
      }
      if (items.length >= 2) out.add(FeedSection(title: title, badge: badge, items: items));
    }
    return out;
  }

  /// Pull live installed repository & extension counts from GET /api/state
  static Future<({int skyCount, int nuvioCount, int csCount, int addonCount, List<String> skyNames})?>
      fetchInstalledRepos(String serverUrl) async {
    final base = serverUrl.replaceAll(RegExp(r'/$'), '');
    final d = await _getJson('$base/api/state', timeoutSec: 7);
    if (d == null) return null;
    final exts = (d['extensions'] is List ? d['extensions'] as List : const []);
    final nuvioList = (d['nuvioPlugins'] is List ? d['nuvioPlugins'] as List : const []);
    final nuvioCount = d['nuvioPluginsCount'] is num ? (d['nuvioPluginsCount'] as num).toInt() : nuvioList.length;
    final cs = (d['cloudstreamRepos'] is List ? d['cloudstreamRepos'] as List : const []);
    final addons = (d['addons'] is List ? d['addons'] as List : const []);
    final names = exts
        .whereType<Map>()
        .where((e) => e['enabled'] != false)
        .map((e) => (e['name'] ?? '').toString())
        .where((n) => n.isNotEmpty)
        .toList();
    return (
      skyCount: exts.length,
      nuvioCount: nuvioCount,
      csCount: cs.length,
      addonCount: addons.length,
      skyNames: names,
    );
  }
}
