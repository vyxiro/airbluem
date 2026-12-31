class CastMember {
  final String name;
  final String? role;
  final String? image;

  const CastMember({required this.name, this.role, this.image});

  CastMember copyWith({String? image, String? role}) => CastMember(
        name: name,
        role: role ?? this.role,
        image: image ?? this.image,
      );

  Map<String, dynamic> toJson() => {'name': name, 'role': role, 'image': image};
  factory CastMember.fromJson(Map<String, dynamic> j) => CastMember(
        name: (j['name'] ?? '').toString(),
        role: j['role']?.toString(),
        image: j['image']?.toString(),
      );
}

class TrailerItem {
  final String name;
  final String url;
  final String? youtubeId;

  const TrailerItem({required this.name, required this.url, this.youtubeId});
}

class SkipSegment {
  final String type; // intro | recap | outro
  final String label;
  final double startSec;
  final double endSec;

  const SkipSegment({
    required this.type,
    required this.label,
    required this.startSec,
    required this.endSec,
  });
}

class EpisodeItem {
  final String id;
  final String name;
  final int season;
  final int episode;
  final String? description;
  final String? posterUrl;
  final String? released;
  final String? runtime;

  const EpisodeItem({
    required this.id,
    required this.name,
    required this.season,
    required this.episode,
    this.description,
    this.posterUrl,
    this.released,
    this.runtime,
  });

  bool get isUpcoming {
    if (released == null || released!.isEmpty) return false;
    final dt = DateTime.tryParse(released!);
    return dt != null && dt.isAfter(DateTime.now());
  }
}

class StreamSource {
  final String url;
  final String proxyUrl;
  final String source;
  final String quality;
  final String provider;
  final int? latencyMs;
  final String? description;
  final Map<String, String> headers;
  final List<String> languages;
  final bool isDualAudio;
  final bool verified;
  final String ecosystem; // skystream | nuvio | stremio
  final String tier; // main | cascade

  const StreamSource({
    required this.url,
    this.proxyUrl = '',
    required this.source,
    this.quality = 'Auto',
    this.provider = 'Direct',
    this.latencyMs,
    this.description,
    this.headers = const {},
    this.languages = const [],
    this.isDualAudio = false,
    this.verified = true,
    this.ecosystem = 'nuvio',
    this.tier = 'main',
  });

  String get ecosystemLabel => ecosystem == 'skystream' ? 'SKY' : ecosystem.toUpperCase();

  /// True when the CDN typically rejects bare client requests (needs Referer/Origin headers or ISP bypass).
  bool get prefersProxy {
    if (proxyUrl.isEmpty) return false;
    final lowerKeys = headers.keys.map((k) => k.toLowerCase()).toSet();
    if (lowerKeys.contains('referer') || lowerKeys.contains('origin') || lowerKeys.contains('cookie')) {
      return true;
    }
    return RegExp(r'\.(top|sx|xyz|cyou|cfd|shop)(/|$)', caseSensitive: false).hasMatch(url);
  }

  /// Ordered unique URLs to attempt (tries best route first, automatically falls back to alternate route).
  List<String> playbackCandidates() {
    final out = <String>[];
    void add(String candidate) {
      if (candidate.isNotEmpty && !out.contains(candidate)) out.add(candidate);
    }

    if (prefersProxy) {
      add(proxyUrl);
      add(url);
    } else {
      add(url);
      add(proxyUrl);
    }
    return out;
  }

  /// Human-readable label without leaking raw signed URLs.
  String get cleanLabel => '$quality · $provider${latencyMs != null ? ' · ${latencyMs}ms' : ''}';

  factory StreamSource.fromJson(Map<String, dynamic> j, String serverBase) {
    final base = serverBase.replaceAll(RegExp(r'/$'), '');
    final jUrl = (j['url'] ?? '').toString().trim();
    final jRaw = (j['rawUrl'] ?? '').toString().trim();

    String resolvedProxy = '';
    if (jUrl.startsWith('/api/')) {
      resolvedProxy = '$base$jUrl';
    } else if (jUrl.startsWith('$base/api/')) {
      resolvedProxy = jUrl;
    }

    String resolvedDirect = '';
    if (jRaw.startsWith('http://') || jRaw.startsWith('https://')) {
      resolvedDirect = jRaw;
    } else if (jUrl.startsWith('http://') || jUrl.startsWith('https://')) {
      resolvedDirect = jUrl;
    } else if (jUrl.startsWith('/')) {
      resolvedDirect = '$base$jUrl';
    }

    final primaryUrl = resolvedDirect.isNotEmpty ? resolvedDirect : resolvedProxy;
    final rawHeaders = j['headers'];
    final hdrs = <String, String>{};
    if (rawHeaders is Map) {
      rawHeaders.forEach((k, v) {
        if (v != null) hdrs[k.toString()] = v.toString();
      });
    }
    final langs = <String>[];
    if (j['languages'] is List) {
      for (final l in j['languages'] as List) {
        langs.add(l.toString());
      }
    }
    return StreamSource(
      url: primaryUrl,
      proxyUrl: resolvedProxy,
      source: (j['source'] ?? j['name'] ?? 'Fast Mirror').toString(),
      quality: (j['quality'] ?? 'Auto').toString(),
      provider: (j['provider'] ?? 'Mirror').toString(),
      latencyMs: j['latencyMs'] is num ? (j['latencyMs'] as num).toInt() : null,
      description: j['description']?.toString(),
      headers: hdrs,
      languages: langs,
      isDualAudio: j['isDualAudio'] == true,
      verified: j['verified'] != false,
      ecosystem: (j['ecosystem'] ?? (j['providerKey']?.toString().startsWith('sky:') == true ? 'skystream' : j['providerKey']?.toString().startsWith('stremio:') == true ? 'stremio' : 'nuvio')).toString(),
      tier: (j['tier'] ?? 'main').toString(),
    );
  }
}

class RemoteSubtitle {
  final String id;
  final String url;
  final String lang;
  final String label;
  final String? release;

  const RemoteSubtitle({
    required this.id,
    required this.url,
    required this.lang,
    required this.label,
    this.release,
  });
}

class MediaItem {
  final String id;
  final String imdbId;
  final String title;
  final String type; // movie | series | anime
  final String posterUrl;
  final String bannerUrl;
  final String logoUrl;
  final String? description;
  final int? year;
  final double? score;
  final String? runtime;
  final String? director;
  final String? writer;
  final String? languageCode;
  final String? languageName;
  final String? country;
  final List<String> genres;
  final List<CastMember> cast;
  final List<TrailerItem> trailers;
  final List<EpisodeItem> episodes;
  final String? sourceOrigin; // 'stremio' | 'anilist' | 'extension'
  final String? packageName;
  final String? extUrl;

  const MediaItem({
    required this.id,
    required this.imdbId,
    required this.title,
    this.type = 'movie',
    this.posterUrl = '',
    this.bannerUrl = '',
    this.logoUrl = '',
    this.description,
    this.year,
    this.score,
    this.runtime,
    this.director,
    this.writer,
    this.languageCode,
    this.languageName,
    this.country,
    this.genres = const [],
    this.cast = const [],
    this.trailers = const [],
    this.episodes = const [],
    this.sourceOrigin,
    this.packageName,
    this.extUrl,
  });

  List<String> get posterCandidates {
    final out = <String>[];
    final clean = posterUrl.trim();
    if (clean.isNotEmpty && !clean.startsWith('/api/poster?')) {
      out.add(clean.replaceAll('/poster/small/', '/poster/medium/'));
    }
    if (RegExp(r'^tt\d{5,12}$').hasMatch(imdbId)) {
      final m = 'https://images.metahub.space/poster/medium/$imdbId/img';
      final r = 'https://api.ratingposterdb.com/t0-free-rpdb/imdb/poster-default/$imdbId.jpg';
      if (!out.contains(m)) out.add(m);
      if (!out.contains(r)) out.add(r);
    }
    return out;
  }

  MediaItem copyWith({
    String? description,
    String? director,
    String? writer,
    String? languageCode,
    String? languageName,
    String? country,
    List<String>? genres,
    List<CastMember>? cast,
    List<TrailerItem>? trailers,
    List<EpisodeItem>? episodes,
    double? score,
    int? year,
    String? runtime,
    String? bannerUrl,
    String? posterUrl,
    String? sourceOrigin,
    String? packageName,
    String? extUrl,
  }) =>
      MediaItem(
        id: id,
        imdbId: imdbId,
        title: title,
        type: type,
        posterUrl: posterUrl ?? this.posterUrl,
        bannerUrl: bannerUrl ?? this.bannerUrl,
        logoUrl: logoUrl,
        description: description ?? this.description,
        year: year ?? this.year,
        score: score ?? this.score,
        runtime: runtime ?? this.runtime,
        director: director ?? this.director,
        writer: writer ?? this.writer,
        languageCode: languageCode ?? this.languageCode,
        languageName: languageName ?? this.languageName,
        country: country ?? this.country,
        genres: genres ?? this.genres,
        cast: cast ?? this.cast,
        trailers: trailers ?? this.trailers,
        episodes: episodes ?? this.episodes,
        sourceOrigin: sourceOrigin ?? this.sourceOrigin,
        packageName: packageName ?? this.packageName,
        extUrl: extUrl ?? this.extUrl,
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'imdbId': imdbId,
        'title': title,
        'type': type,
        'posterUrl': posterUrl,
        'bannerUrl': bannerUrl,
        'logoUrl': logoUrl,
        'description': description,
        'year': year,
        'score': score,
        'runtime': runtime,
        'director': director,
        'writer': writer,
        'languageCode': languageCode,
        'languageName': languageName,
        'country': country,
        'genres': genres,
        'cast': cast.map((c) => c.toJson()).toList(),
        if (sourceOrigin != null) 'sourceOrigin': sourceOrigin,
        if (packageName != null) 'packageName': packageName,
        if (extUrl != null) 'extUrl': extUrl,
      };

  factory MediaItem.fromJson(Map<String, dynamic> j) => MediaItem(
        id: (j['id'] ?? '').toString(),
        imdbId: (j['imdbId'] ?? '').toString(),
        title: (j['title'] ?? 'Untitled').toString(),
        type: (j['type'] ?? 'movie').toString(),
        posterUrl: (j['posterUrl'] ?? '').toString(),
        bannerUrl: (j['bannerUrl'] ?? '').toString(),
        logoUrl: (j['logoUrl'] ?? '').toString(),
        description: j['description']?.toString(),
        year: j['year'] is num ? (j['year'] as num).toInt() : null,
        score: j['score'] is num ? (j['score'] as num).toDouble() : null,
        runtime: j['runtime']?.toString(),
        director: j['director']?.toString(),
        writer: j['writer']?.toString(),
        languageCode: j['languageCode']?.toString(),
        languageName: j['languageName']?.toString(),
        country: j['country']?.toString(),
        genres: j['genres'] is List ? (j['genres'] as List).map((e) => e.toString()).toList() : const [],
        cast: j['cast'] is List
            ? (j['cast'] as List).whereType<Map<String, dynamic>>().map(CastMember.fromJson).toList()
            : const [],
        sourceOrigin: j['sourceOrigin']?.toString(),
        packageName: j['packageName']?.toString(),
        extUrl: j['extUrl']?.toString(),
      );

  factory MediaItem.fromExtensionMeta(Map<String, dynamic> m, String packageName) {
    final extUrl = (m['url'] ?? '').toString();
    final title = (m['title'] ?? m['name'] ?? 'Untitled').toString().trim();
    final rawType = (m['type'] ?? 'movie').toString().toLowerCase();
    final type = rawType == 'series' || rawType == 'tv'
        ? 'series'
        : rawType == 'anime'
            ? 'anime'
            : 'movie';
    final poster = (m['posterUrl'] ?? m['poster'] ?? '').toString();
    final banner = (m['bannerUrl'] ?? m['background'] ?? poster).toString();
    final yr = m['year'] is num ? (m['year'] as num).toInt() : int.tryParse((m['releaseInfo'] ?? '').toString());
    final sc = m['score'] is num ? (m['score'] as num).toDouble() : null;
    final imdb = (m['imdbId'] ?? m['imdb_id'] ?? '').toString();
    return MediaItem(
      id: 'ext:$packageName:${extUrl.isNotEmpty ? extUrl : title}',
      imdbId: imdb.startsWith('tt') ? imdb : '',
      title: title,
      type: type,
      posterUrl: poster,
      bannerUrl: banner,
      description: m['description']?.toString(),
      year: yr,
      score: sc,
      sourceOrigin: 'extension',
      packageName: packageName,
      extUrl: extUrl.isNotEmpty ? extUrl : null,
    );
  }

  factory MediaItem.fromStremioMeta(Map<String, dynamic> m, {String fallbackType = 'movie'}) {
    final rawId = (m['imdb_id'] ?? m['id'] ?? '').toString().trim();
    final imdb = rawId.startsWith('tt') ? rawId : '';
    final type = (m['type'] ?? fallbackType).toString() == 'series' ? 'series' : fallbackType;
    final title = (m['name'] ?? m['title'] ?? 'Untitled').toString().trim();
    final rel = (m['releaseInfo'] ?? m['year'] ?? '').toString();
    final ym = RegExp(r'\b(19|20)\d{2}\b').firstMatch(rel);
    final rating = double.tryParse((m['imdbRating'] ?? '').toString());
    final rawPoster = (m['poster'] ?? (imdb.isNotEmpty ? 'https://images.metahub.space/poster/medium/$imdb/img' : ''))
        .toString()
        .replaceAll('/poster/small/', '/poster/medium/');
    final rawBanner = (m['background'] ?? (imdb.isNotEmpty ? 'https://images.metahub.space/background/medium/$imdb/img' : '')).toString();
    final rawLogo = imdb.isNotEmpty ? 'https://images.metahub.space/logo/medium/$imdb/img' : '';
    final genres = m['genres'] is List
        ? (m['genres'] as List).map((e) => e.toString()).toList()
        : (m['genre'] is List ? (m['genre'] as List).map((e) => e.toString()).toList() : <String>[]);
    final cast = <CastMember>[];
    if (m['cast'] is List) {
      for (final c in m['cast'] as List) {
        if (c is String && c.trim().isNotEmpty) {
          cast.add(CastMember(name: c.trim()));
        } else if (c is Map && c['name'] != null) {
          cast.add(CastMember(name: c['name'].toString(), role: c['role']?.toString(), image: c['image']?.toString()));
        }
      }
    }
    String? director;
    if (m['director'] is List && (m['director'] as List).isNotEmpty) {
      director = (m['director'] as List).map((e) => e.toString()).join(', ');
    } else if (m['director'] is String) {
      director = m['director'] as String;
    }
    String? writer;
    if (m['writer'] is List && (m['writer'] as List).isNotEmpty) {
      writer = (m['writer'] as List).map((e) => e.toString()).join(', ');
    }
    final trailers = <TrailerItem>[];
    if (m['trailers'] is List) {
      for (final t in m['trailers'] as List) {
        if (t is Map && t['source'] != null) {
          final yt = t['source'].toString();
          trailers.add(TrailerItem(
            name: (t['type'] ?? 'Trailer').toString(),
            url: 'https://www.youtube.com/watch?v=$yt',
            youtubeId: yt,
          ));
        }
      }
    }
    final eps = <EpisodeItem>[];
    if (type != 'movie' && m['videos'] is List) {
      for (final v in m['videos'] as List) {
        if (v is! Map) continue;
        final s = (v['season'] is num ? (v['season'] as num).toInt() : 1);
        final e = (v['episode'] is num ? (v['episode'] as num).toInt() : 1);
        eps.add(EpisodeItem(
          id: (v['id'] ?? '$rawId:$s:$e').toString(),
          name: (v['title'] ?? v['name'] ?? 'Episode $e').toString(),
          season: s,
          episode: e,
          description: v['overview']?.toString(),
          posterUrl: v['thumbnail']?.toString(),
          released: v['released']?.toString(),
          runtime: v['runtime']?.toString(),
        ));
      }
    }
    return MediaItem(
      id: rawId.isNotEmpty ? rawId : title,
      imdbId: imdb,
      title: title,
      type: type,
      posterUrl: rawPoster,
      bannerUrl: rawBanner,
      logoUrl: rawLogo,
      description: m['description']?.toString(),
      year: ym != null ? int.tryParse(ym.group(0)!) : null,
      score: (rating != null && rating > 0) ? rating : null,
      runtime: m['runtime']?.toString(),
      director: director,
      writer: writer,
      country: m['country']?.toString(),
      genres: genres,
      cast: cast,
      trailers: trailers,
      episodes: eps,
    );
  }
}

class HistoryEntry {
  final MediaItem item;
  final int positionSec;
  final int durationSec;
  final int updatedAt;
  final String? episodeKey;

  const HistoryEntry({
    required this.item,
    this.positionSec = 0,
    this.durationSec = 0,
    required this.updatedAt,
    this.episodeKey,
  });

  Map<String, dynamic> toJson() => {
        'item': item.toJson(),
        'positionSec': positionSec,
        'durationSec': durationSec,
        'updatedAt': updatedAt,
        if (episodeKey != null) 'episodeKey': episodeKey,
      };

  factory HistoryEntry.fromJson(Map<String, dynamic> j) => HistoryEntry(
        item: MediaItem.fromJson((j['item'] as Map<String, dynamic>)),
        positionSec: (j['positionSec'] is num ? (j['positionSec'] as num).toInt() : 0),
        durationSec: (j['durationSec'] is num ? (j['durationSec'] as num).toInt() : 0),
        updatedAt: (j['updatedAt'] is num ? (j['updatedAt'] as num).toInt() : 0),
        episodeKey: j['episodeKey']?.toString(),
      );
}

class RegionInfo {
  final String countryCode;
  final String countryName;
  final String regionName;
  final String suggestedLang;
  final String suggestedAudio;

  const RegionInfo({
    required this.countryCode,
    required this.countryName,
    this.regionName = '',
    this.suggestedLang = 'en',
    this.suggestedAudio = 'English',
  });
}

class FeedSection {
  final String title;
  final String? badge;
  final List<MediaItem> items;

  const FeedSection({required this.title, this.badge, required this.items});
}

class OttPlatform {
  final String id;
  final String label;
  final int colorValue;
  final List<String> tasteGenres;

  const OttPlatform({
    required this.id,
    required this.label,
    required this.colorValue,
    required this.tasteGenres,
  });
}

class CloudStreamRepo {
  final String name;
  final String shortcode;
  final String url;
  final String description;
  final List<String> languages;

  const CloudStreamRepo({
    required this.name,
    required this.shortcode,
    required this.url,
    required this.description,
    required this.languages,
  });
}

class AppSettings {
  final String regionMode; // auto | manual
  final String preferredRegion;
  final String preferredStateLang;
  final String preferredCatalogLang;
  final String detectedRegion;
  final String detectedRegionName;
  final String detectedState;
  final String preferredAudioLang;
  final String preferredSubLang;
  final String qualityProfile; // tv_hq | auto | data_saver
  final bool crispEnhancer;
  final String titlePosition; // below | hidden
  final bool autoPlayNext;
  final String defaultOrientation; // auto | portrait | landscape
  final double defaultPlaybackSpeed;
  final double subFontSize;
  final String subColor;
  final double subBgOpacity;
  final bool dohEnabled;
  final String dohProvider;
  final String dohCustomUrl;
  final String debridProvider;
  final String debridApiKey;
  final String openSubtitlesApiKey;
  final String subdlApiKey;
  final String wyzieApiKey;
  final String serverUrl;
  final List<String> customAddons;

  const AppSettings({
    this.regionMode = 'auto',
    this.preferredRegion = '',
    this.preferredStateLang = '',
    this.preferredCatalogLang = 'all',
    this.detectedRegion = '',
    this.detectedRegionName = '',
    this.detectedState = '',
    this.preferredAudioLang = 'Original',
    this.preferredSubLang = 'en',
    this.qualityProfile = 'auto',
    this.crispEnhancer = true,
    this.titlePosition = 'below',
    this.autoPlayNext = true,
    this.defaultOrientation = 'auto',
    this.defaultPlaybackSpeed = 1.0,
    this.subFontSize = 20.0,
    this.subColor = '#FFFFFF',
    this.subBgOpacity = 0.65,
    this.dohEnabled = false,
    this.dohProvider = 'cloudflare',
    this.dohCustomUrl = '',
    this.debridProvider = 'none',
    this.debridApiKey = '',
    this.openSubtitlesApiKey = '',
    this.subdlApiKey = '',
    this.wyzieApiKey = '',
    this.serverUrl = 'https://cinehole.onrender.com',
    this.customAddons = const [],
  });

  AppSettings copyWith({
    String? regionMode,
    String? preferredRegion,
    String? preferredStateLang,
    String? preferredCatalogLang,
    String? detectedRegion,
    String? detectedRegionName,
    String? detectedState,
    String? preferredAudioLang,
    String? preferredSubLang,
    String? qualityProfile,
    bool? crispEnhancer,
    String? titlePosition,
    bool? autoPlayNext,
    String? defaultOrientation,
    double? defaultPlaybackSpeed,
    double? subFontSize,
    String? subColor,
    double? subBgOpacity,
    bool? dohEnabled,
    String? dohProvider,
    String? dohCustomUrl,
    String? debridProvider,
    String? debridApiKey,
    String? openSubtitlesApiKey,
    String? subdlApiKey,
    String? wyzieApiKey,
    String? serverUrl,
    List<String>? customAddons,
  }) =>
      AppSettings(
        regionMode: regionMode ?? this.regionMode,
        preferredRegion: preferredRegion ?? this.preferredRegion,
        preferredStateLang: preferredStateLang ?? this.preferredStateLang,
        preferredCatalogLang: preferredCatalogLang ?? this.preferredCatalogLang,
        detectedRegion: detectedRegion ?? this.detectedRegion,
        detectedRegionName: detectedRegionName ?? this.detectedRegionName,
        detectedState: detectedState ?? this.detectedState,
        preferredAudioLang: preferredAudioLang ?? this.preferredAudioLang,
        preferredSubLang: preferredSubLang ?? this.preferredSubLang,
        qualityProfile: qualityProfile ?? this.qualityProfile,
        crispEnhancer: crispEnhancer ?? this.crispEnhancer,
        titlePosition: titlePosition ?? this.titlePosition,
        autoPlayNext: autoPlayNext ?? this.autoPlayNext,
        defaultOrientation: defaultOrientation ?? this.defaultOrientation,
        defaultPlaybackSpeed: defaultPlaybackSpeed ?? this.defaultPlaybackSpeed,
        subFontSize: subFontSize ?? this.subFontSize,
        subColor: subColor ?? this.subColor,
        subBgOpacity: subBgOpacity ?? this.subBgOpacity,
        dohEnabled: dohEnabled ?? this.dohEnabled,
        dohProvider: dohProvider ?? this.dohProvider,
        dohCustomUrl: dohCustomUrl ?? this.dohCustomUrl,
        debridProvider: debridProvider ?? this.debridProvider,
        debridApiKey: debridApiKey ?? this.debridApiKey,
        openSubtitlesApiKey: openSubtitlesApiKey ?? this.openSubtitlesApiKey,
        subdlApiKey: subdlApiKey ?? this.subdlApiKey,
        wyzieApiKey: wyzieApiKey ?? this.wyzieApiKey,
        serverUrl: serverUrl ?? this.serverUrl,
        customAddons: customAddons ?? this.customAddons,
      );

  Map<String, dynamic> toJson() => {
        'regionMode': regionMode,
        'preferredRegion': preferredRegion,
        'preferredStateLang': preferredStateLang,
        'preferredCatalogLang': preferredCatalogLang,
        'detectedRegion': detectedRegion,
        'detectedRegionName': detectedRegionName,
        'detectedState': detectedState,
        'preferredAudioLang': preferredAudioLang,
        'preferredSubLang': preferredSubLang,
        'qualityProfile': qualityProfile,
        'crispEnhancer': crispEnhancer,
        'titlePosition': titlePosition,
        'autoPlayNext': autoPlayNext,
        'defaultOrientation': defaultOrientation,
        'defaultPlaybackSpeed': defaultPlaybackSpeed,
        'subFontSize': subFontSize,
        'subColor': subColor,
        'subBgOpacity': subBgOpacity,
        'dohEnabled': dohEnabled,
        'dohProvider': dohProvider,
        'dohCustomUrl': dohCustomUrl,
        'debridProvider': debridProvider,
        'debridApiKey': debridApiKey,
        'openSubtitlesApiKey': openSubtitlesApiKey,
        'subdlApiKey': subdlApiKey,
        'wyzieApiKey': wyzieApiKey,
        'serverUrl': serverUrl,
        'customAddons': customAddons,
      };

  factory AppSettings.fromJson(Map<String, dynamic> j) => AppSettings(
        regionMode: (j['regionMode'] ?? 'auto').toString(),
        preferredRegion: (j['preferredRegion'] ?? '').toString(),
        preferredStateLang: (j['preferredStateLang'] ?? '').toString(),
        preferredCatalogLang: (j['preferredCatalogLang'] ?? 'all').toString(),
        detectedRegion: (j['detectedRegion'] ?? '').toString(),
        detectedRegionName: (j['detectedRegionName'] ?? '').toString(),
        detectedState: (j['detectedState'] ?? '').toString(),
        preferredAudioLang: (j['preferredAudioLang'] ?? 'Original').toString(),
        preferredSubLang: (j['preferredSubLang'] ?? 'en').toString(),
        qualityProfile: (j['qualityProfile'] ?? 'auto').toString(),
        crispEnhancer: j['crispEnhancer'] != false,
        titlePosition: (j['titlePosition'] ?? 'below').toString(),
        autoPlayNext: j['autoPlayNext'] != false,
        defaultOrientation: (j['defaultOrientation'] ?? 'auto').toString(),
        defaultPlaybackSpeed: j['defaultPlaybackSpeed'] is num ? (j['defaultPlaybackSpeed'] as num).toDouble() : 1.0,
        subFontSize: j['subFontSize'] is num ? (j['subFontSize'] as num).toDouble() : 20.0,
        subColor: (j['subColor'] ?? '#FFFFFF').toString(),
        subBgOpacity: j['subBgOpacity'] is num ? (j['subBgOpacity'] as num).toDouble() : 0.65,
        dohEnabled: j['dohEnabled'] == true,
        dohProvider: (j['dohProvider'] ?? 'cloudflare').toString(),
        dohCustomUrl: (j['dohCustomUrl'] ?? '').toString(),
        debridProvider: (j['debridProvider'] ?? 'none').toString(),
        debridApiKey: (j['debridApiKey'] ?? '').toString(),
        openSubtitlesApiKey: (j['openSubtitlesApiKey'] ?? '').toString(),
        subdlApiKey: (j['subdlApiKey'] ?? '').toString(),
        wyzieApiKey: (j['wyzieApiKey'] ?? '').toString(),
        serverUrl: (j['serverUrl'] ?? 'https://cinehole.onrender.com').toString(),
        customAddons: j['customAddons'] is List
            ? (j['customAddons'] as List).map((e) => e.toString()).toList()
            : const [],
      );
}
